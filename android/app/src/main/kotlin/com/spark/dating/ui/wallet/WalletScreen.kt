package com.spark.dating.ui.wallet

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MonetizationOn
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.WorkspacePremium
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.android.billingclient.api.ProductDetails
import com.spark.dating.BuildConfig
import com.spark.dating.billing.BillingEvent
import com.spark.dating.billing.PlayBillingManager
import com.spark.dating.data.ApiResult
import com.spark.dating.data.CoinTransactionDto
import com.spark.dating.data.GooglePlayProductDto
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.WalletDetailResponse
import com.spark.dating.ui.theme.SparkAmber
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkEmerald
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkSlate100
import com.spark.dating.ui.theme.SparkSlate200
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkSurface
import com.spark.dating.ui.theme.SparkSurfaceElevated
import com.spark.dating.ui.theme.SparkViolet
import kotlinx.coroutines.launch
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.roundToInt

private tailrec fun Context.findActivity(): Activity? = when (this) {
  is Activity -> this
  is ContextWrapper -> baseContext.findActivity()
  else -> null
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WalletScreen(
  repository: SparkRepository,
  billingManager: PlayBillingManager,
  onWalletUpdated: () -> Unit,
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val playDetails by billingManager.productDetails.collectAsState()

  var walletDetail by remember { mutableStateOf<WalletDetailResponse?>(null) }
  var products by remember { mutableStateOf<List<GooglePlayProductDto>>(emptyList()) }
  var sandboxEnabled by remember { mutableStateOf(false) }
  var loading by remember { mutableStateOf(true) }
  var busyProductId by remember { mutableStateOf<String?>(null) }
  var boosting by remember { mutableStateOf(false) }
  var banner by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

  // Pull-up "Buy credit" sheet state
  var showRechargeSheet by remember { mutableStateOf(false) }
  var selectedProductId by remember { mutableStateOf<String?>(null) }

  fun loadData() {
    scope.launch {
      loading = true
      val wRes = repository.getWallet()
      if (wRes is ApiResult.Success) {
        walletDetail = wRes.data
      } else if (wRes is ApiResult.Error) {
        banner = false to wRes.message
      }

      val pRes = repository.getGooglePlayProducts()
      if (pRes is ApiResult.Success) {
        products = pRes.data.products
        sandboxEnabled = pRes.data.sandboxEnabled
        if (selectedProductId == null && pRes.data.products.isNotEmpty()) {
          selectedProductId = pRes.data.products.firstOrNull { it.kind == "COIN_TOPUP" }?.productId
            ?: pRes.data.products.first().productId
        }
        billingManager.connect(pRes.data.products)
      }
      loading = false
    }
  }

  LaunchedEffect(Unit) {
    loadData()
  }

  LaunchedEffect(Unit) {
    billingManager.events.collect { event ->
      when (event) {
        is BillingEvent.Success -> {
          banner = true to event.message
          showRechargeSheet = false
          onWalletUpdated()
          loadData()
        }
        is BillingEvent.Error -> {
          banner = false to event.message
        }
      }
    }
  }

  fun handlePurchase(product: GooglePlayProductDto, forceSandbox: Boolean = false) {
    val activity = context.findActivity()
    val hasPlaySku = playDetails.containsKey(product.productId)

    if (!forceSandbox && hasPlaySku && activity != null) {
      val launched = billingManager.launchPurchase(activity, product.productId)
      if (!launched) {
        banner = false to "Could not open Google Play checkout."
      }
      return
    }

    if (BuildConfig.DEBUG && sandboxEnabled) {
      scope.launch {
        busyProductId = product.productId
        banner = null
        val token = "sandbox_${product.productId}_${System.currentTimeMillis()}"
        when (val res = repository.verifyGooglePlayPurchase(product.productId, token)) {
          is ApiResult.Success -> {
            banner = true to if (product.kind == "PREMIUM_MONTHLY") {
              "Dev Sandbox: Monthly Premium activated!"
            } else {
              "Dev Sandbox: +${product.coins} coins added! Balance: ${res.data.coinBalance}"
            }
            showRechargeSheet = false
            onWalletUpdated()
            loadData()
          }
          is ApiResult.Error -> banner = false to res.message
        }
        busyProductId = null
      }
    } else {
      banner = false to "Google Play product '${product.productId}' is not active on this device yet. Upload a signed build to Google Play Internal Testing to complete live purchases."
    }
  }

  fun activateBoost() {
    if (boosting) return
    scope.launch {
      boosting = true
      banner = null
      when (val res = repository.boostProfile()) {
        is ApiResult.Success -> {
          banner = true to "Profile Boost activated! You're now featured at the top of Discover."
          onWalletUpdated()
          loadData()
        }
        is ApiResult.Error -> banner = false to res.message
      }
      boosting = false
    }
  }

  val coinPacks = products.filter { it.kind == "COIN_TOPUP" }
  val premiumProduct = products.firstOrNull { it.kind == "PREMIUM_MONTHLY" }
  val orderedOptions = remember(coinPacks, premiumProduct) {
    buildList {
      addAll(coinPacks)
      if (premiumProduct != null) add(premiumProduct)
    }
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(SparkBg),
  ) {
    TopAppBar(
      title = { Text("Credit", fontWeight = FontWeight.Bold, color = SparkSlate900) },
      actions = {
        IconButton(onClick = { loadData() }) {
          Icon(Icons.Filled.Refresh, contentDescription = "Refresh Credit", tint = SparkSlate500)
        }
      },
      colors = TopAppBarDefaults.topAppBarColors(containerColor = SparkSurface),
    )

    if (loading && walletDetail == null) {
      Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = SparkPink)
      }
      return
    }

    val wallet = walletDetail ?: WalletDetailResponse()

    LazyColumn(
      modifier = Modifier.fillMaxSize(),
      contentPadding = PaddingValues(16.dp),
      verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
      if (banner != null && !showRechargeSheet) {
        val (ok, msg) = banner!!
        item {
          Surface(
            shape = RoundedCornerShape(14.dp),
            color = if (ok) SparkGreen.copy(alpha = 0.14f) else SparkRed.copy(alpha = 0.14f),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              msg,
              color = if (ok) SparkGreen else SparkRed,
              fontSize = 13.sp,
              fontWeight = FontWeight.Medium,
              modifier = Modifier.padding(12.dp),
            )
          }
        }
      }

      // Clean Credit Balance Card
      item {
        Card(
          shape = RoundedCornerShape(22.dp),
          colors = CardDefaults.cardColors(containerColor = SparkSurface),
          border = BorderStroke(1.dp, SparkSlate200),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Column(
            modifier = Modifier
              .fillMaxWidth()
              .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
          ) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Column {
                Text(
                  "AVAILABLE CREDIT",
                  color = SparkSlate500,
                  fontSize = 11.sp,
                  fontWeight = FontWeight.Bold,
                  letterSpacing = 1.sp,
                )
                Spacer(Modifier.height(4.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                  Icon(
                    Icons.Filled.MonetizationOn,
                    contentDescription = null,
                    tint = SparkAmber,
                    modifier = Modifier.size(28.dp),
                  )
                  Spacer(Modifier.width(6.dp))
                  Text(
                    "${wallet.coinBalance}",
                    color = SparkSlate900,
                    fontSize = 34.sp,
                    fontWeight = FontWeight.ExtraBold,
                  )
                  Spacer(Modifier.width(6.dp))
                  Text(
                    "coins",
                    color = SparkSlate500,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Medium,
                  )
                }
              }

              if (wallet.isPremium) {
                Surface(
                  shape = RoundedCornerShape(50),
                  color = SparkAmber.copy(alpha = 0.16f),
                ) {
                  Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                  ) {
                    Icon(
                      Icons.Filled.CheckCircle,
                      contentDescription = null,
                      tint = SparkAmber,
                      modifier = Modifier.size(14.dp),
                    )
                    Spacer(Modifier.width(4.dp))
                    Text(
                      "Premium",
                      color = SparkAmber,
                      fontSize = 11.sp,
                      fontWeight = FontWeight.Bold,
                    )
                  }
                }
              }
            }

            Surface(
              shape = RoundedCornerShape(14.dp),
              color = SparkSlate100,
              modifier = Modifier.fillMaxWidth(),
            ) {
              Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                Text(
                  if (wallet.isPremium) "Monthly Premium Active" else "Free Messages Remaining",
                  color = SparkSlate500,
                  fontSize = 11.sp,
                  fontWeight = FontWeight.Medium,
                )
                Text(
                  if (wallet.isPremium) {
                    "Unlimited chat & calls · Contacts unlocked"
                  } else {
                    "${wallet.freeMessagesRemaining} of ${wallet.freeMessageLimit} left · ${wallet.pricing.messageCoinCost} coin/msg after"
                  },
                  color = SparkSlate900,
                  fontSize = 13.sp,
                  fontWeight = FontWeight.SemiBold,
                )
              }
            }

            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
              Button(
                onClick = {
                  banner = null
                  if (selectedProductId == null) {
                    selectedProductId = coinPacks.firstOrNull()?.productId
                  }
                  showRechargeSheet = true
                },
                colors = ButtonDefaults.buttonColors(
                  containerColor = SparkEmerald,
                  contentColor = Color(0xFF052E16),
                ),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                  .weight(1f)
                  .height(48.dp),
              ) {
                Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Recharge", fontWeight = FontWeight.Bold, fontSize = 15.sp)
              }

              if (!wallet.isPremium && premiumProduct != null) {
                OutlinedButton(
                  onClick = {
                    banner = null
                    selectedProductId = premiumProduct.productId
                    showRechargeSheet = true
                  },
                  border = BorderStroke(1.dp, SparkSlate200),
                  shape = RoundedCornerShape(14.dp),
                  modifier = Modifier.height(48.dp),
                ) {
                  Icon(
                    Icons.Filled.WorkspacePremium,
                    contentDescription = null,
                    tint = SparkAmber,
                    modifier = Modifier.size(18.dp),
                  )
                  Spacer(Modifier.width(6.dp))
                  Text("Premium", color = SparkSlate900, fontWeight = FontWeight.SemiBold)
                }
              }
            }
          }
        }
      }

      // Compact Profile Boost Card
      item {
        Card(
          shape = RoundedCornerShape(18.dp),
          colors = CardDefaults.cardColors(containerColor = SparkSurface),
          border = BorderStroke(1.dp, SparkSlate200),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Box(
              modifier = Modifier
                .size(44.dp)
                .clip(CircleShape)
                .background(SparkViolet.copy(alpha = 0.14f)),
              contentAlignment = Alignment.Center,
            ) {
              Icon(
                Icons.Filled.Bolt,
                contentDescription = null,
                tint = SparkViolet,
                modifier = Modifier.size(24.dp),
              )
            }
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
              Text(
                if (wallet.isBoosted) "Boost Active" else "Boost Your Profile",
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                color = SparkSlate900,
              )
              Text(
                "Featured first in Discover for ${wallet.pricing.boostDurationMinutes} min (${wallet.pricing.boostCoinCost} coins).",
                fontSize = 12.sp,
                color = SparkSlate500,
              )
            }
            Spacer(Modifier.width(8.dp))
            Button(
              onClick = { activateBoost() },
              enabled = !boosting,
              colors = ButtonDefaults.buttonColors(containerColor = SparkViolet, contentColor = Color.White),
              shape = RoundedCornerShape(12.dp),
              contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
            ) {
              Text(
                if (boosting) "…" else if (wallet.isBoosted) "Extend" else "Boost",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
              )
            }
          }
        }
      }

      // Recent Credit Activity Header
      item {
        Row(
          verticalAlignment = Alignment.CenterVertically,
          modifier = Modifier.padding(top = 4.dp),
        ) {
          Icon(
            Icons.AutoMirrored.Filled.ReceiptLong,
            contentDescription = null,
            tint = SparkSlate500,
            modifier = Modifier.size(18.dp),
          )
          Spacer(Modifier.width(6.dp))
          Text(
            "Recent Activity",
            fontWeight = FontWeight.Bold,
            fontSize = 15.sp,
            color = SparkSlate900,
          )
        }
      }

      if (wallet.recentTransactions.isEmpty()) {
        item {
          Surface(
            shape = RoundedCornerShape(16.dp),
            color = SparkSurface,
            border = BorderStroke(1.dp, SparkSlate200),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              "No credit transactions yet. Tap Recharge above to add credit.",
              color = SparkSlate500,
              fontSize = 13.sp,
              modifier = Modifier.padding(16.dp),
            )
          }
        }
      } else {
        items(wallet.recentTransactions, key = { it.id }) { tx ->
          TransactionRow(tx)
        }
      }
    }
  }

  // Pull-Up Full-Screen "Buy credit" Sheet (matching screenshot design)
  if (showRechargeSheet) {
    BuyCreditSheet(
      options = orderedOptions,
      playDetails = playDetails,
      usdToKesRate = walletDetail?.pricing?.usdToKesRate ?: 130.0,
      selectedProductId = selectedProductId ?: orderedOptions.firstOrNull()?.productId,
      busyProductId = busyProductId,
      sandboxEnabled = BuildConfig.DEBUG && sandboxEnabled,
      banner = banner,
      onSelect = { selectedProductId = it },
      onClose = { showRechargeSheet = false },
      onProceedPayment = { product, forceSandbox ->
        handlePurchase(product, forceSandbox)
      },
    )
  }
}

@Composable
private fun BuyCreditSheet(
  options: List<GooglePlayProductDto>,
  playDetails: Map<String, ProductDetails>,
  usdToKesRate: Double,
  selectedProductId: String?,
  busyProductId: String?,
  sandboxEnabled: Boolean,
  banner: Pair<Boolean, String>?,
  onSelect: (String) -> Unit,
  onClose: () -> Unit,
  onProceedPayment: (GooglePlayProductDto, Boolean) -> Unit,
) {
  val selectedProduct = options.firstOrNull { it.productId == selectedProductId } ?: options.firstOrNull()
  val kesFmt = remember { NumberFormat.getNumberInstance(Locale.US) }

  Dialog(
    onDismissRequest = onClose,
    properties = DialogProperties(
      usePlatformDefaultWidth = false,
      decorFitsSystemWindows = false,
    ),
  ) {
    Column(
      modifier = Modifier
        .fillMaxSize()
        .background(SparkBg)
        .statusBarsPadding()
        .navigationBarsPadding(),
    ) {
      // Top Header: "Buy credit" + Close (X)
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 20.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Text(
          text = "Buy credit",
          color = SparkSlate900,
          fontSize = 20.sp,
          fontWeight = FontWeight.Bold,
        )
        IconButton(onClick = onClose) {
          Icon(
            Icons.Filled.Close,
            contentDescription = "Close",
            tint = SparkSlate500,
          )
        }
      }

      HorizontalDivider(color = SparkSlate200, thickness = 1.dp)

      // Scrollable Radio Option Cards
      LazyColumn(
        modifier = Modifier
          .weight(1f)
          .fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        if (options.isEmpty()) {
          item {
            Box(
              modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 40.dp),
              contentAlignment = Alignment.Center,
            ) {
              Text("Loading credit packs…", color = SparkSlate500, fontSize = 14.sp)
            }
          }
        } else {
          items(options, key = { it.productId }) { product ->
            val selected = product.productId == selectedProduct?.productId
            val isPremium = product.kind == "PREMIUM_MONTHLY"
            val playPrice = if (isPremium) {
              playDetails[product.productId]
                ?.subscriptionOfferDetails
                ?.firstOrNull()
                ?.pricingPhases
                ?.pricingPhaseList
                ?.firstOrNull()
                ?.formattedPrice
            } else {
              playDetails[product.productId]?.oneTimePurchaseOfferDetails?.formattedPrice
            }
            val estKes = (product.amountUsd * usdToKesRate).roundToInt().coerceAtLeast(1)
            val localPriceText = playPrice ?: "Ksh ${kesFmt.format(estKes)}.00"
            val titleText = if (isPremium) {
              String.format(Locale.US, "$%.2f Monthly Premium", product.amountUsd)
            } else {
              String.format(Locale.US, "$%.2f Credit · %d Coins", product.amountUsd, product.coins)
            }
            val subtitleText = if (isPremium) {
              "Unlimited messaging & calls for ${product.premiumDays} days for $localPriceText"
            } else {
              String.format(
                Locale.US,
                "Adds %d coins ($%.2f) to your account for %s",
                product.coins,
                product.amountUsd,
                localPriceText,
              )
            }

            Surface(
              shape = RoundedCornerShape(14.dp),
              color = if (selected) SparkSurfaceElevated else SparkSurface,
              border = BorderStroke(
                width = if (selected) 1.5.dp else 1.dp,
                color = if (selected) SparkEmerald.copy(alpha = 0.7f) else SparkSlate200,
              ),
              modifier = Modifier
                .fillMaxWidth()
                .clickable { onSelect(product.productId) },
            ) {
              Row(
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.Top,
              ) {
                // Circular Radio Indicator (green ring + dot when selected)
                Box(
                  modifier = Modifier
                    .padding(top = 2.dp)
                    .size(20.dp)
                    .clip(CircleShape)
                    .border(
                      width = 2.dp,
                      color = if (selected) SparkEmerald else SparkSlate500,
                      shape = CircleShape,
                    ),
                  contentAlignment = Alignment.Center,
                ) {
                  if (selected) {
                    Box(
                      modifier = Modifier
                        .size(10.dp)
                        .clip(CircleShape)
                        .background(SparkEmerald),
                    )
                  }
                }

                Spacer(Modifier.width(14.dp))

                Column(modifier = Modifier.weight(1f)) {
                  Text(
                    text = titleText,
                    color = SparkSlate900,
                    fontSize = 15.5.sp,
                    fontWeight = FontWeight.Bold,
                  )
                  Spacer(Modifier.height(3.dp))
                  Text(
                    text = subtitleText,
                    color = SparkSlate500,
                    fontSize = 13.sp,
                    lineHeight = 18.sp,
                  )
                }
              }
            }
          }

          item {
            Text(
              text = "*Includes payment fees.",
              color = SparkSlate500,
              fontSize = 12.sp,
              textAlign = TextAlign.End,
              modifier = Modifier
                .fillMaxWidth()
                .padding(top = 6.dp, end = 4.dp),
            )
          }
        }
      }

      // Sticky Bottom Payment Gateway Footer
      HorizontalDivider(color = SparkSlate200, thickness = 1.dp)
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .background(SparkBg)
          .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
      ) {
        if (banner != null) {
          val (ok, msg) = banner
          Surface(
            shape = RoundedCornerShape(10.dp),
            color = if (ok) SparkGreen.copy(alpha = 0.14f) else SparkRed.copy(alpha = 0.14f),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              text = msg,
              color = if (ok) SparkGreen else SparkRed,
              fontSize = 12.sp,
              fontWeight = FontWeight.Medium,
              modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            )
          }
        }

        val isBusy = busyProductId != null
        Button(
          onClick = {
            selectedProduct?.let { onProceedPayment(it, false) }
          },
          enabled = selectedProduct != null && !isBusy,
          colors = ButtonDefaults.buttonColors(
            containerColor = SparkEmerald,
            contentColor = Color(0xFF052E16),
          ),
          shape = RoundedCornerShape(12.dp),
          modifier = Modifier
            .fillMaxWidth()
            .height(52.dp),
        ) {
          if (isBusy) {
            CircularProgressIndicator(
              color = Color(0xFF052E16),
              strokeWidth = 2.dp,
              modifier = Modifier.size(20.dp),
            )
          } else {
            Text(
              text = "Go to Google payment",
              fontSize = 15.5.sp,
              fontWeight = FontWeight.Bold,
            )
          }
        }

        if (sandboxEnabled && selectedProduct != null) {
          TextButton(
            onClick = { onProceedPayment(selectedProduct, true) },
            enabled = !isBusy,
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              text = "Dev Sandbox: Simulate purchase",
              color = SparkSlate500,
              fontSize = 12.sp,
              fontWeight = FontWeight.SemiBold,
            )
          }
        }
      }
    }
  }
}

@Composable
private fun TransactionRow(tx: CoinTransactionDto) {
  val isCredit = tx.amount >= 0
  Surface(
    shape = RoundedCornerShape(14.dp),
    color = SparkSurface,
    border = BorderStroke(1.dp, SparkSlate200),
    modifier = Modifier.fillMaxWidth(),
  ) {
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 14.dp, vertical = 12.dp),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Column(modifier = Modifier.weight(1f)) {
        Text(
          tx.description.ifBlank { tx.type },
          fontWeight = FontWeight.SemiBold,
          fontSize = 13.sp,
          color = SparkSlate900,
        )
        Text(
          tx.createdAt.take(16).replace("T", " "),
          fontSize = 11.sp,
          color = SparkSlate500,
        )
      }
      Column(horizontalAlignment = Alignment.End) {
        Text(
          if (isCredit) "+${tx.amount}" else "${tx.amount}",
          fontWeight = FontWeight.ExtraBold,
          fontSize = 15.sp,
          color = if (isCredit) SparkGreen else SparkRed,
        )
        Text(
          "Bal: ${tx.balanceAfter}",
          fontSize = 11.sp,
          color = SparkSlate500,
        )
      }
    }
  }
}
