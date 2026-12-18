package com.spark.dating.ui.wallet

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.telephony.TelephonyManager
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MonetizationOn
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Shop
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
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.text.input.KeyboardType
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
import com.spark.dating.data.ProfileDto
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.WalletDetailResponse
import com.spark.dating.ui.theme.SparkAmber
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkEmerald
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkSky
import com.spark.dating.ui.theme.SparkSlate100
import com.spark.dating.ui.theme.SparkSlate200
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkSurface
import com.spark.dating.ui.theme.SparkSurfaceElevated
import com.spark.dating.ui.theme.SparkViolet
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.NumberFormat
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt

private tailrec fun Context.findActivity(): Activity? = when (this) {
  is Activity -> this
  is ContextWrapper -> baseContext.findActivity()
  else -> null
}

private val KENYA_CITY_KEYWORDS = listOf(
  "kenya", "nairobi", "mombasa", "kisumu", "nakuru", "eldoret",
  "thika", "naivasha", "nyeri", "machakos", "malindi", "nanyuki",
  "kitale", "kericho", "kakamega", "kiambu", "kajiado", "meru",
  "embu", "garissa", "kilifi", "lamu", "kisii", "bungoma",
)

private fun isUserInKenya(context: Context, profile: ProfileDto?): Boolean {
  val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
  val simIso = runCatching { tm?.simCountryIso }.getOrNull()
  val netIso = runCatching { tm?.networkCountryIso }.getOrNull()
  if (simIso.equals("ke", ignoreCase = true) || netIso.equals("ke", ignoreCase = true)) {
    return true
  }
  if (Locale.getDefault().country.equals("KE", ignoreCase = true)) {
    return true
  }
  if (TimeZone.getDefault().id.equals("Africa/Nairobi", ignoreCase = true)) {
    return true
  }
  val lat = profile?.latitude
  val lng = profile?.longitude
  if (lat != null && lng != null && lat in -4.75..5.10 && lng in 33.90..41.95) {
    return true
  }
  val cityLower = profile?.city?.lowercase(Locale.US).orEmpty()
  if (cityLower.isNotBlank() && KENYA_CITY_KEYWORDS.any { cityLower.contains(it) }) {
    return true
  }
  return false
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WalletScreen(
  repository: SparkRepository,
  billingManager: PlayBillingManager,
  profile: ProfileDto? = null,
  onWalletUpdated: () -> Unit,
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val playDetails by billingManager.productDetails.collectAsState()
  val isInKenya = remember(profile) { isUserInKenya(context, profile) }

  var walletDetail by remember { mutableStateOf<WalletDetailResponse?>(null) }
  var products by remember { mutableStateOf<List<GooglePlayProductDto>>(emptyList()) }
  var sandboxEnabled by remember { mutableStateOf(false) }
  var loading by remember { mutableStateOf(true) }
  var busyProductId by remember { mutableStateOf<String?>(null) }
  var boosting by remember { mutableStateOf(false) }
  var banner by remember { mutableStateOf<Pair<String, String>?>(null) } // "success"|"info"|"error" to msg

  // Pull-up "Buy credit" sheet state
  var showRechargeSheet by remember { mutableStateOf(false) }
  var selectedProductId by remember { mutableStateOf<String?>(null) }
  var mpesaPhone by remember { mutableStateOf("") }
  var mpesaPolling by remember { mutableStateOf(false) }

  fun loadData() {
    scope.launch {
      loading = true
      val wRes = repository.getWallet()
      if (wRes is ApiResult.Success) {
        walletDetail = wRes.data
      } else if (wRes is ApiResult.Error) {
        banner = "error" to wRes.message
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
          banner = "success" to event.message
          showRechargeSheet = false
          onWalletUpdated()
          loadData()
        }
        is BillingEvent.Error -> {
          banner = "error" to event.message
        }
      }
    }
  }

  fun handlePlayPurchase(product: GooglePlayProductDto, forceSandbox: Boolean = false) {
    val activity = context.findActivity()
    val hasPlaySku = playDetails.containsKey(product.productId)

    if (!forceSandbox && hasPlaySku && activity != null) {
      val launched = billingManager.launchPurchase(activity, product.productId)
      if (!launched) {
        banner = "error" to "Could not open Google Play checkout."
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
            banner = "success" to if (product.kind == "PREMIUM_MONTHLY") {
              "Dev Sandbox: Monthly Premium activated!"
            } else {
              "Dev Sandbox: +${product.coins} coins added! Balance: ${res.data.coinBalance}"
            }
            showRechargeSheet = false
            onWalletUpdated()
            loadData()
          }
          is ApiResult.Error -> banner = "error" to res.message
        }
        busyProductId = null
      }
    } else {
      banner = "error" to "Google Play product '${product.productId}' is not active on this device yet. Upload a signed build to Google Play Internal Testing to complete live purchases."
    }
  }

  fun handleMpesaPremiumCheckout(product: GooglePlayProductDto) {
    val trimmed = mpesaPhone.trim()
    if (trimmed.length < 9) {
      banner = "error" to "Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678)."
      return
    }
    scope.launch {
      busyProductId = product.productId
      banner = null
      when (val res = repository.startMpesaPremiumCheckout(trimmed)) {
        is ApiResult.Success -> {
          val data = res.data
          when (data.status) {
            "COMPLETED" -> {
              banner = "success" to (data.message ?: "Monthly Premium is now active for 30 days!")
              showRechargeSheet = false
              onWalletUpdated()
              loadData()
            }
            "PENDING" -> {
              val paymentId = data.payment?.id.orEmpty()
              banner = "info" to (data.message ?: "Check your phone and enter your M-Pesa PIN to complete Monthly Premium.")
              if (paymentId.isNotBlank()) {
                mpesaPolling = true
                var settled = false
                for (attempt in 1..20) {
                  delay(3000L)
                  when (val st = repository.getMpesaStatus(paymentId)) {
                    is ApiResult.Success -> {
                      if (st.data.status == "COMPLETED") {
                        banner = "success" to (st.data.message ?: "M-Pesa payment confirmed! Monthly Premium is now active.")
                        showRechargeSheet = false
                        onWalletUpdated()
                        loadData()
                        settled = true
                        break
                      } else if (st.data.status == "FAILED") {
                        banner = "error" to (st.data.message ?: "M-Pesa payment failed or was cancelled.")
                        settled = true
                        break
                      }
                    }
                    is ApiResult.Error -> Unit
                  }
                }
                mpesaPolling = false
                if (!settled) {
                  banner = "info" to "Still waiting for M-Pesa confirmation. If you entered your PIN, tap Refresh in a moment."
                  loadData()
                }
              }
            }
            else -> {
              banner = "error" to (data.error ?: data.message ?: "M-Pesa checkout could not be started.")
            }
          }
        }
        is ApiResult.Error -> banner = "error" to res.message
      }
      busyProductId = null
    }
  }

  fun activateBoost() {
    if (boosting) return
    scope.launch {
      boosting = true
      banner = null
      when (val res = repository.boostProfile()) {
        is ApiResult.Success -> {
          banner = "success" to "Profile Boost activated! You're now featured at the top of Discover."
          onWalletUpdated()
          loadData()
        }
        is ApiResult.Error -> banner = "error" to res.message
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
  val mpesaAvailable = walletDetail?.gateways?.mpesaConfigured == true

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
        val (kind, msg) = banner!!
        val tint = when (kind) {
          "success" -> SparkGreen
          "info" -> SparkSky
          else -> SparkRed
        }
        item {
          Surface(
            shape = RoundedCornerShape(14.dp),
            color = tint.copy(alpha = 0.14f),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              msg,
              color = tint,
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

  // Pull-Up Full-Screen "Buy credit" Sheet
  if (showRechargeSheet) {
    BuyCreditSheet(
      options = orderedOptions,
      playDetails = playDetails,
      usdToKesRate = walletDetail?.pricing?.usdToKesRate ?: 130.0,
      selectedProductId = selectedProductId ?: orderedOptions.firstOrNull()?.productId,
      busyProductId = busyProductId,
      mpesaPolling = mpesaPolling,
      canUseMpesaForPremium = isInKenya && mpesaAvailable,
      mpesaPhone = mpesaPhone,
      onMpesaPhoneChange = { mpesaPhone = it },
      sandboxEnabled = BuildConfig.DEBUG && sandboxEnabled,
      banner = banner,
      onSelect = { selectedProductId = it },
      onClose = {
        if (!mpesaPolling) showRechargeSheet = false
      },
      onProceedPlayPayment = { product, forceSandbox ->
        handlePlayPurchase(product, forceSandbox)
      },
      onProceedMpesaPremium = { product ->
        handleMpesaPremiumCheckout(product)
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
  mpesaPolling: Boolean,
  canUseMpesaForPremium: Boolean,
  mpesaPhone: String,
  onMpesaPhoneChange: (String) -> Unit,
  sandboxEnabled: Boolean,
  banner: Pair<String, String>?,
  onSelect: (String) -> Unit,
  onClose: () -> Unit,
  onProceedPlayPayment: (GooglePlayProductDto, Boolean) -> Unit,
  onProceedMpesaPremium: (GooglePlayProductDto) -> Unit,
) {
  val selectedProduct = options.firstOrNull { it.productId == selectedProductId } ?: options.firstOrNull()
  val isPremiumSelected = selectedProduct?.kind == "PREMIUM_MONTHLY"
  val showMpesaOption = isPremiumSelected && canUseMpesaForPremium
  var selectedGateway by remember { mutableStateOf("GOOGLE_PLAY") }

  // Coin packs always use Google Play Billing; M-Pesa is strictly for Monthly Premium in Kenya
  LaunchedEffect(showMpesaOption) {
    if (!showMpesaOption) {
      selectedGateway = "GOOGLE_PLAY"
    }
  }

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
        .navigationBarsPadding()
        .imePadding(),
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
        IconButton(onClick = onClose, enabled = !mpesaPolling) {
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
                .clickable(enabled = !mpesaPolling) { onSelect(product.productId) },
            ) {
              Row(
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.Top,
              ) {
                // Circular Radio Indicator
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
                  Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                  ) {
                    Text(
                      text = titleText,
                      color = SparkSlate900,
                      fontSize = 15.5.sp,
                      fontWeight = FontWeight.Bold,
                    )
                    if (isPremium && canUseMpesaForPremium) {
                      Surface(
                        shape = RoundedCornerShape(50),
                        color = SparkEmerald.copy(alpha = 0.16f),
                      ) {
                        Text(
                          text = "M-Pesa / Play",
                          color = SparkEmerald,
                          fontSize = 10.sp,
                          fontWeight = FontWeight.Bold,
                          modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
                        )
                      }
                    }
                  }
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
        verticalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        // Gateway selector appears ONLY for Monthly Premium when user is in Kenya
        if (showMpesaOption) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            val isPlay = selectedGateway == "GOOGLE_PLAY"
            Surface(
              shape = RoundedCornerShape(12.dp),
              color = if (isPlay) SparkEmerald.copy(alpha = 0.15f) else SparkSurface,
              border = BorderStroke(
                1.dp,
                if (isPlay) SparkEmerald else SparkSlate200,
              ),
              modifier = Modifier
                .weight(1f)
                .clickable(enabled = !mpesaPolling) { selectedGateway = "GOOGLE_PLAY" },
            ) {
              Row(
                modifier = Modifier.padding(vertical = 10.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Icon(
                  Icons.Filled.Shop,
                  contentDescription = null,
                  tint = if (isPlay) SparkEmerald else SparkSlate500,
                  modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                  "Google Play",
                  color = if (isPlay) SparkEmerald else SparkSlate900,
                  fontSize = 13.sp,
                  fontWeight = FontWeight.Bold,
                )
              }
            }

            val isMpesa = selectedGateway == "MPESA"
            Surface(
              shape = RoundedCornerShape(12.dp),
              color = if (isMpesa) SparkEmerald.copy(alpha = 0.15f) else SparkSurface,
              border = BorderStroke(
                1.dp,
                if (isMpesa) SparkEmerald else SparkSlate200,
              ),
              modifier = Modifier
                .weight(1f)
                .clickable(enabled = !mpesaPolling) { selectedGateway = "MPESA" },
            ) {
              Row(
                modifier = Modifier.padding(vertical = 10.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Icon(
                  Icons.Filled.PhoneAndroid,
                  contentDescription = null,
                  tint = if (isMpesa) SparkEmerald else SparkSlate500,
                  modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                  "M-Pesa",
                  color = if (isMpesa) SparkEmerald else SparkSlate900,
                  fontSize = 13.sp,
                  fontWeight = FontWeight.Bold,
                )
              }
            }
          }

          if (selectedGateway == "MPESA") {
            OutlinedTextField(
              value = mpesaPhone,
              onValueChange = onMpesaPhoneChange,
              enabled = !mpesaPolling && busyProductId == null,
              singleLine = true,
              placeholder = { Text("M-Pesa phone (e.g. 0712345678)", fontSize = 14.sp) },
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
              shape = RoundedCornerShape(12.dp),
              colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = SparkEmerald,
                unfocusedBorderColor = SparkSlate200,
                focusedContainerColor = SparkSurface,
                unfocusedContainerColor = SparkSurface,
              ),
              modifier = Modifier.fillMaxWidth(),
            )
          }
        }

        if (banner != null) {
          val (kind, msg) = banner
          val tint = when (kind) {
            "success" -> SparkGreen
            "info" -> SparkSky
            else -> SparkRed
          }
          Surface(
            shape = RoundedCornerShape(10.dp),
            color = tint.copy(alpha = 0.14f),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              text = msg,
              color = tint,
              fontSize = 12.sp,
              fontWeight = FontWeight.Medium,
              modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            )
          }
        }

        val isBusy = busyProductId != null || mpesaPolling
        val useMpesaNow = showMpesaOption && selectedGateway == "MPESA"
        val selectedEstKes = selectedProduct?.let {
          (it.amountUsd * usdToKesRate).roundToInt().coerceAtLeast(1)
        } ?: 0

        Button(
          onClick = {
            selectedProduct?.let { prod ->
              if (useMpesaNow) {
                onProceedMpesaPremium(prod)
              } else {
                onProceedPlayPayment(prod, false)
              }
            }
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
            if (mpesaPolling) {
              Spacer(Modifier.width(10.dp))
              Text(
                text = "Waiting for M-Pesa PIN…",
                fontSize = 14.5.sp,
                fontWeight = FontWeight.Bold,
              )
            }
          } else {
            Text(
              text = if (useMpesaNow) {
                "Pay with M-Pesa · Ksh ${kesFmt.format(selectedEstKes)}"
              } else {
                "Go to Google payment"
              },
              fontSize = 15.5.sp,
              fontWeight = FontWeight.Bold,
            )
          }
        }

        if (sandboxEnabled && !useMpesaNow && selectedProduct != null) {
          TextButton(
            onClick = { onProceedPlayPayment(selectedProduct, true) },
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
