package com.spark.dating.billing

import android.app.Activity
import android.content.Context
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.ConsumeParams
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.acknowledgePurchase
import com.android.billingclient.api.consumePurchase
import com.android.billingclient.api.queryProductDetails
import com.spark.dating.data.ApiResult
import com.spark.dating.data.GooglePlayProductDto
import com.spark.dating.data.SparkRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed class BillingEvent {
  data class Success(val message: String, val coinBalance: Int) : BillingEvent()
  data class Error(val message: String) : BillingEvent()
}

/**
 * Handles Google Play Billing (v8) for Android-only coin top-ups (consumable INAPP)
 * and Monthly Premium (SUBS), verifying every purchase server-side at
 * POST /api/payments/google-play/verify before consuming/acknowledging.
 */
class PlayBillingManager(
  context: Context,
  private val repository: SparkRepository,
) : PurchasesUpdatedListener {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

  private val billingClient: BillingClient = BillingClient.newBuilder(context)
    .setListener(this)
    .enablePendingPurchases(
      PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
    )
    .enableAutoServiceReconnection()
    .build()

  private val _isReady = MutableStateFlow(false)
  val isReady: StateFlow<Boolean> = _isReady.asStateFlow()

  private val _productDetails = MutableStateFlow<Map<String, ProductDetails>>(emptyMap())
  val productDetails: StateFlow<Map<String, ProductDetails>> = _productDetails.asStateFlow()

  private val _events = MutableSharedFlow<BillingEvent>(extraBufferCapacity = 16)
  val events: SharedFlow<BillingEvent> = _events.asSharedFlow()

  fun connect(catalog: List<GooglePlayProductDto>) {
    if (billingClient.isReady) {
      scope.launch { queryProducts(catalog) }
      return
    }
    billingClient.startConnection(object : BillingClientStateListener {
      override fun onBillingSetupFinished(result: BillingResult) {
        if (result.responseCode == BillingClient.BillingResponseCode.OK) {
          _isReady.value = true
          scope.launch { queryProducts(catalog) }
        } else {
          _isReady.value = false
        }
      }

      override fun onBillingServiceDisconnected() {
        _isReady.value = false
      }
    })
  }

  private suspend fun queryProducts(catalog: List<GooglePlayProductDto>) {
    val map = mutableMapOf<String, ProductDetails>()
    for ((type, items) in catalog.groupBy { it.productType }) {
      val playType = if (type == "subs") {
        BillingClient.ProductType.SUBS
      } else {
        BillingClient.ProductType.INAPP
      }
      val productList = items.map {
        QueryProductDetailsParams.Product.newBuilder()
          .setProductId(it.productId)
          .setProductType(playType)
          .build()
      }
      if (productList.isEmpty()) continue
      val params = QueryProductDetailsParams.newBuilder()
        .setProductList(productList)
        .build()
      val res = billingClient.queryProductDetails(params)
      res.productDetailsList?.forEach { details ->
        map[details.productId] = details
      }
    }
    _productDetails.value = map
  }

  fun launchPurchase(activity: Activity, productId: String): Boolean {
    val details = _productDetails.value[productId] ?: return false
    val paramsBuilder = BillingFlowParams.ProductDetailsParams.newBuilder()
      .setProductDetails(details)
    if (details.productType == BillingClient.ProductType.SUBS) {
      val offerToken = details.subscriptionOfferDetails?.firstOrNull()?.offerToken
      if (offerToken != null) {
        paramsBuilder.setOfferToken(offerToken)
      }
    }
    val flowParams = BillingFlowParams.newBuilder()
      .setProductDetailsParamsList(listOf(paramsBuilder.build()))
      .build()
    val result = billingClient.launchBillingFlow(activity, flowParams)
    return result.responseCode == BillingClient.BillingResponseCode.OK
  }

  override fun onPurchasesUpdated(billingResult: BillingResult, purchases: MutableList<Purchase>?) {
    if (billingResult.responseCode == BillingClient.BillingResponseCode.USER_CANCELED) {
      return
    }
    if (billingResult.responseCode != BillingClient.BillingResponseCode.OK || purchases == null) {
      _events.tryEmit(
        BillingEvent.Error(billingResult.debugMessage.ifBlank { "Google Play purchase failed" })
      )
      return
    }
    for (purchase in purchases) {
      if (purchase.purchaseState == Purchase.PurchaseState.PURCHASED) {
        scope.launch { verifyAndFinalize(purchase) }
      }
    }
  }

  private suspend fun verifyAndFinalize(purchase: Purchase) {
    val productId = purchase.products.firstOrNull() ?: return
    val result = repository.verifyGooglePlayPurchase(
      productId = productId,
      purchaseToken = purchase.purchaseToken,
      orderId = purchase.orderId,
    )
    when (result) {
      is ApiResult.Success -> {
        val details = _productDetails.value[productId]
        if (details?.productType == BillingClient.ProductType.SUBS) {
          if (!purchase.isAcknowledged) {
            billingClient.acknowledgePurchase(
              AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.purchaseToken)
                .build()
            )
          }
        } else {
          billingClient.consumePurchase(
            ConsumeParams.newBuilder()
              .setPurchaseToken(purchase.purchaseToken)
              .build()
          )
        }
        _events.tryEmit(
          BillingEvent.Success(
            message = "Purchase verified! Balance: ${result.data.coinBalance} coins.",
            coinBalance = result.data.coinBalance,
          )
        )
      }
      is ApiResult.Error -> {
        _events.tryEmit(BillingEvent.Error(result.message))
      }
    }
  }
}
