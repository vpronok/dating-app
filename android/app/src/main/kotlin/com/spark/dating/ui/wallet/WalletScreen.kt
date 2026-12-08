package com.spark.dating.ui.wallet

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.MonetizationOn
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Shop
import androidx.compose.material.icons.filled.WorkspacePremium
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkRose
import com.spark.dating.ui.theme.SparkSlate200
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkViolet
import kotlinx.coroutines.launch
import java.util.Locale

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
  val playReady by billingManager.isReady.collectAsState()
  val playDetails by billingManager.productDetails.collectAsState()

  var walletDetail by remember { mutableStateOf<WalletDetailResponse?>(null) }
  var products by remember { mutableStateOf<List<GooglePlayProductDto>>(emptyList()) }
  var sandboxEnabled by remember { mutableStateOf(false) }
  var loading by remember { mutableStateOf(true) }
  var busyProductId by remember { mutableStateOf<String?>(null) }
  var boosting by remember { mutableStateOf(false) }
  var banner by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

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

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(SparkBg),
  ) {
    TopAppBar(
      title = { Text("Wallet & Premium", fontWeight = FontWeight.Bold, color = SparkSlate900) },
      actions = {
        IconButton(onClick = { loadData() }) {
          Icon(Icons.Filled.Refresh, contentDescription = "Refresh Wallet", tint = SparkSlate500)
        }
      },
      colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.White),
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
      if (banner != null) {
        val (ok, msg) = banner!!
        item {
          Surface(
            shape = RoundedCornerShape(14.dp),
            color = if (ok) SparkGreen.copy(alpha = 0.12f) else SparkRed.copy(alpha = 0.1f),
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

      // Balance & Plan Hero Card
      item {
        Card(
          shape = RoundedCornerShape(22.dp),
          colors = CardDefaults.cardColors(containerColor = Color.Transparent),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Box(
            modifier = Modifier
              .fillMaxWidth()
              .background(Brush.linearGradient(listOf(SparkPink, SparkRose)))
              .padding(20.dp),
          ) {
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Column {
                  Text(
                    "COIN BALANCE",
                    color = Color.White.copy(alpha = 0.8f),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 1.sp,
                  )
                  Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                      Icons.Filled.MonetizationOn,
                      contentDescription = null,
                      tint = Color(0xFFFDE047),
                      modifier = Modifier.size(28.dp),
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                      "${wallet.coinBalance}",
                      color = Color.White,
                      fontSize = 34.sp,
                      fontWeight = FontWeight.ExtraBold,
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                      "coins",
                      color = Color.White.copy(alpha = 0.85f),
                      fontSize = 15.sp,
                      fontWeight = FontWeight.Medium,
                    )
                  }
                }

                Surface(
                  shape = RoundedCornerShape(50),
                  color = Color.White.copy(alpha = 0.2f),
                ) {
                  Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                  ) {
                    Icon(
                      Icons.Filled.Shop,
                      contentDescription = null,
                      tint = Color.White,
                      modifier = Modifier.size(14.dp),
                    )
                    Spacer(Modifier.width(5.dp))
                    Text(
                      "Google Play",
                      color = Color.White,
                      fontSize = 11.sp,
                      fontWeight = FontWeight.SemiBold,
                    )
                  }
                }
              }

              Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color.White.copy(alpha = 0.16f),
                modifier = Modifier.fillMaxWidth(),
              ) {
                Row(
                  modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                  horizontalArrangement = Arrangement.SpaceBetween,
                  verticalAlignment = Alignment.CenterVertically,
                ) {
                  Column {
                    Text(
                      if (wallet.isPremium) "Monthly Premium Active" else "Free Messages Remaining",
                      color = Color.White.copy(alpha = 0.85f),
                      fontSize = 12.sp,
                    )
                    Text(
                      if (wallet.isPremium) {
                        "Unlimited chat · Contacts unlocked"
                      } else {
                        "${wallet.freeMessagesRemaining} of ${wallet.freeMessageLimit} left · ${wallet.pricing.messageCoinCost} coin/msg after"
                      },
                      color = Color.White,
                      fontSize = 13.sp,
                      fontWeight = FontWeight.Bold,
                    )
                  }
                  if (wallet.isPremium) {
                    Icon(
                      Icons.Filled.CheckCircle,
                      contentDescription = null,
                      tint = Color(0xFFA7F3D0),
                      modifier = Modifier.size(22.dp),
                    )
                  }
                }
              }
            }
          }
        }
      }

      // Profile Boost Action Card
      item {
        Card(
          shape = RoundedCornerShape(18.dp),
          colors = CardDefaults.cardColors(containerColor = Color.White),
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
                .background(SparkViolet.copy(alpha = 0.12f)),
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
                "Get featured first in Discover for ${wallet.pricing.boostDurationMinutes} min (${wallet.pricing.boostCoinCost} coins).",
                fontSize = 12.sp,
                color = SparkSlate500,
              )
            }
            Spacer(Modifier.width(8.dp))
            Button(
              onClick = { activateBoost() },
              enabled = !boosting,
              colors = ButtonDefaults.buttonColors(containerColor = SparkViolet),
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

      // Monthly Premium Card (Google Play Subscription)
      if (premiumProduct != null) {
        item {
          val playPrice = playDetails[premiumProduct.productId]
            ?.subscriptionOfferDetails
            ?.firstOrNull()
            ?.pricingPhases
            ?.pricingPhaseList
            ?.firstOrNull()
            ?.formattedPrice
          val priceLabel = playPrice ?: String.format(Locale.US, "$%.2f / mo", premiumProduct.amountUsd)

          Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = SparkPinkSoft),
            border = BorderStroke(1.5.dp, SparkPink.copy(alpha = 0.4f)),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Column(
              modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
              verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                  Icon(
                    Icons.Filled.WorkspacePremium,
                    contentDescription = null,
                    tint = SparkPink,
                    modifier = Modifier.size(22.dp),
                  )
                  Spacer(Modifier.width(8.dp))
                  Text(
                    "Monthly Premium",
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 17.sp,
                    color = SparkSlate900,
                  )
                }
                Text(
                  priceLabel,
                  fontWeight = FontWeight.ExtraBold,
                  fontSize = 16.sp,
                  color = SparkPink,
                )
              }
              Text(
                "Unlimited messaging across all matches + full contact sharing unlocked for 30 days. Billed securely via Google Play.",
                fontSize = 13.sp,
                color = SparkSlate500,
              )
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
              ) {
                Button(
                  onClick = { handlePurchase(premiumProduct) },
                  enabled = busyProductId == null,
                  colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
                  modifier = Modifier.weight(1f),
                ) {
                  Text(
                    if (busyProductId == premiumProduct.productId) {
                      "Verifying…"
                    } else if (wallet.isPremium) {
                      "Extend 30 Days"
                    } else {
                      "Subscribe via Google Play"
                    },
                    fontWeight = FontWeight.Bold,
                  )
                }
              }
            }
          }
        }
      }

      // Google Play Coin Packs Section
      item {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
          Text(
            "Buy Coins via Google Play",
            fontWeight = FontWeight.Bold,
            fontSize = 16.sp,
            color = SparkSlate900,
          )
          Text(
            if (BuildConfig.DEBUG && sandboxEnabled && !playReady) {
              "Android payments use Google Play Billing. Debug Sandbox verification is enabled for local testing."
            } else {
              "Coins unlock messaging, Super Likes (${wallet.pricing.superLikeCoinCost}c), Boosts (${wallet.pricing.boostCoinCost}c), and contact sharing."
            },
            fontSize = 12.sp,
            color = SparkSlate500,
          )
        }
      }

      items(coinPacks, key = { it.productId }) { pack ->
        val playPrice = playDetails[pack.productId]?.oneTimePurchaseOfferDetails?.formattedPrice
        val priceLabel = playPrice ?: String.format(Locale.US, "$%.2f", pack.amountUsd)
        val perCoin = if (pack.coins > 0) pack.amountUsd / pack.coins else 0.0
        val isBusy = busyProductId == pack.productId

        Card(
          shape = RoundedCornerShape(16.dp),
          colors = CardDefaults.cardColors(containerColor = Color.White),
          border = BorderStroke(1.dp, SparkSlate200),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Box(
              modifier = Modifier
                .size(42.dp)
                .clip(CircleShape)
                .background(SparkAmber.copy(alpha = 0.14f)),
              contentAlignment = Alignment.Center,
            ) {
              Icon(
                Icons.Filled.MonetizationOn,
                contentDescription = null,
                tint = SparkAmber,
                modifier = Modifier.size(22.dp),
              )
            }
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
              Text(
                "${pack.coins} Coins",
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                color = SparkSlate900,
              )
              Text(
                String.format(Locale.US, "$%.2f / coin · %s", perCoin, pack.productId),
                fontSize = 11.sp,
                color = SparkSlate500,
              )
            }
            OutlinedButton(
              onClick = { handlePurchase(pack) },
              enabled = busyProductId == null,
              border = BorderStroke(1.dp, SparkPink),
              colors = ButtonDefaults.outlinedButtonColors(contentColor = SparkPink),
              contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
            ) {
              Text(
                if (isBusy) "…" else priceLabel,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp,
              )
            }
          }
        }
      }

      // Recent Transactions
      item {
        Row(
          verticalAlignment = Alignment.CenterVertically,
          modifier = Modifier.padding(top = 6.dp),
        ) {
          Icon(
            Icons.AutoMirrored.Filled.ReceiptLong,
            contentDescription = null,
            tint = SparkSlate500,
            modifier = Modifier.size(18.dp),
          )
          Spacer(Modifier.width(6.dp))
          Text(
            "Recent Coin Activity",
            fontWeight = FontWeight.Bold,
            fontSize = 15.sp,
            color = SparkSlate900,
          )
        }
      }

      if (wallet.recentTransactions.isEmpty()) {
        item {
          Surface(
            shape = RoundedCornerShape(14.dp),
            color = Color.White,
            border = BorderStroke(1.dp, SparkSlate200),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              "No coin transactions yet.",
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
}

@Composable
private fun TransactionRow(tx: CoinTransactionDto) {
  val isCredit = tx.amount >= 0
  Surface(
    shape = RoundedCornerShape(14.dp),
    color = Color.White,
    border = BorderStroke(1.dp, SparkSlate200),
    modifier = Modifier.fillMaxWidth(),
  ) {
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 14.dp, vertical = 10.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Column(modifier = Modifier.weight(1f)) {
        Text(
          tx.description.ifBlank { tx.type },
          fontSize = 13.sp,
          fontWeight = FontWeight.Medium,
          color = SparkSlate900,
        )
        Text(
          tx.createdAt.take(16).replace("T", " "),
          fontSize = 11.sp,
          color = SparkSlate500,
        )
      }
      Spacer(Modifier.width(8.dp))
      Column(horizontalAlignment = Alignment.End) {
        Text(
          if (isCredit) "+${tx.amount}" else "${tx.amount}",
          fontSize = 14.sp,
          fontWeight = FontWeight.Bold,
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
