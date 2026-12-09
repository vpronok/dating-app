package com.spark.dating.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.spark.dating.AppContainer
import com.spark.dating.data.ApiResult
import com.spark.dating.data.MatchOtherUserDto
import com.spark.dating.data.MeResponse
import com.spark.dating.data.WalletSummaryDto
import com.spark.dating.push.SparkFirebaseMessagingService
import com.spark.dating.ui.auth.AuthScreen
import com.spark.dating.ui.chat.ChatScreen
import com.spark.dating.ui.discover.DiscoverScreen
import com.spark.dating.ui.matches.MatchesScreen
import com.spark.dating.ui.profile.ProfileScreen
import com.spark.dating.ui.settings.SettingsScreen
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.wallet.WalletScreen
import kotlinx.coroutines.launch

private enum class MainTab(val label: String, val icon: ImageVector) {
  DISCOVER("Discover", Icons.Filled.Explore),
  MATCHES("Matches", Icons.Filled.ChatBubble),
  WALLET("Wallet", Icons.Filled.AccountBalanceWallet),
  PROFILE("Profile", Icons.Filled.Person),
}

private sealed class ActiveOverlay {
  data object None : ActiveOverlay()
  data object Settings : ActiveOverlay()
  data class Chat(val conversationId: String, val otherUser: MatchOtherUserDto) : ActiveOverlay()
}

@Composable
fun SparkApp(container: AppContainer) {
  val scope = rememberCoroutineScope()
  val repository = container.repository
  val socketManager = container.socketManager

  val sessionState by container.sessionStore.sessionFlow.collectAsState(initial = null)
  val unreadByConvo by socketManager.unreadByConvo.collectAsState()
  val totalUnread = unreadByConvo.values.sum()

  var me by remember { mutableStateOf<MeResponse?>(null) }
  var loadingMe by remember { mutableStateOf(false) }
  var selectedTab by remember { mutableStateOf(MainTab.DISCOVER) }
  var overlay by remember { mutableStateOf<ActiveOverlay>(ActiveOverlay.None) }
  var initialTabResolved by remember { mutableStateOf(false) }

  val notificationPermissionLauncher = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.RequestPermission(),
  ) { /* granted or declined — notifications are optional */ }

  fun refreshMe() {
    scope.launch {
      loadingMe = true
      when (val res = repository.getMe()) {
        is ApiResult.Success -> {
          me = res.data
          if (!initialTabResolved) {
            initialTabResolved = true
            if (res.data.profile == null) {
              selectedTab = MainTab.PROFILE
            }
          }
        }
        is ApiResult.Error -> {
          if (res.statusCode == 401) {
            repository.logout()
          }
        }
      }
      loadingMe = false
    }
  }

  // Handle global session expiry from TokenRefreshAuthenticator
  LaunchedEffect(Unit) {
    container.sessionExpired.collect {
      socketManager.disconnect()
      me = null
      overlay = ActiveOverlay.None
      initialTabResolved = false
    }
  }

  // Bootstrap when auth state transitions to logged in
  val isLoggedIn = sessionState?.isLoggedIn == true
  val pendingNotificationConvoId by container.pendingNotificationConvoId.collectAsState()

  LaunchedEffect(isLoggedIn, pendingNotificationConvoId) {
    val targetConvoId = pendingNotificationConvoId
    if (isLoggedIn && !targetConvoId.isNullOrBlank()) {
      container.pendingNotificationConvoId.value = null
      when (val res = repository.getMatches()) {
        is ApiResult.Success -> {
          val match = res.data.matches.firstOrNull { it.conversationId == targetConvoId }
          if (match != null) {
            overlay = ActiveOverlay.Chat(match.conversationId, match.otherUser)
          } else {
            selectedTab = MainTab.MATCHES
          }
        }
        is ApiResult.Error -> {
          selectedTab = MainTab.MATCHES
        }
      }
    }
  }

  LaunchedEffect(isLoggedIn) {
    if (isLoggedIn) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
      }
      refreshMe()
      socketManager.connect()
      socketManager.refreshUnread()
      SparkFirebaseMessagingService.syncCurrentToken(repository)
    } else {
      socketManager.disconnect()
      me = null
      overlay = ActiveOverlay.None
      initialTabResolved = false
    }
  }

  // Waiting for DataStore initial emission
  if (sessionState == null) {
    Box(
      modifier = Modifier
        .fillMaxSize()
        .background(SparkBg),
      contentAlignment = Alignment.Center,
    ) {
      CircularProgressIndicator(color = SparkPink)
    }
    return
  }

  if (!isLoggedIn) {
    AuthScreen(
      repository = repository,
      onAuthenticated = {
        selectedTab = MainTab.DISCOVER
        refreshMe()
      },
    )
    return
  }

  if (me == null && loadingMe) {
    Box(
      modifier = Modifier
        .fillMaxSize()
        .background(SparkBg),
      contentAlignment = Alignment.Center,
    ) {
      Column(horizontalAlignment = Alignment.CenterHorizontally) {
        CircularProgressIndicator(color = SparkPink)
        Spacer(Modifier.height(12.dp))
        Text("Loading your SparkLovo profile…", color = SparkSlate500, fontSize = 14.sp)
      }
    }
    return
  }

  val currentUserId = me?.user?.id ?: sessionState?.userId.orEmpty()
  val wallet = me?.wallet ?: WalletSummaryDto()

  // Mandatory onboarding gate: newly verified users must fill out their profile
  // before accessing Discover, Matches, Chat, Wallet, or Settings.
  if (me != null && me?.profile == null) {
    ProfileScreen(
      repository = repository,
      initialProfile = null,
      initialVerification = me?.latestVerification,
      isOnboarding = true,
      onProfileUpdated = { refreshMe() },
      onOpenSettings = {},
      onSignOut = {
        scope.launch {
          repository.logout()
          me = null
          overlay = ActiveOverlay.None
        }
      },
    )
    return
  }

  // Full-screen overlay routes (Chat / Settings)
  when (val active = overlay) {
    is ActiveOverlay.Chat -> {
      BackHandler { overlay = ActiveOverlay.None }
      ChatScreen(
        repository = repository,
        conversationId = active.conversationId,
        otherUser = active.otherUser,
        currentUserId = currentUserId,
        wallet = wallet,
        onWalletSocketUpdate = { update ->
          me = me?.copy(
            wallet = wallet.copy(
              coinBalance = update.coinBalance,
              freeMessagesRemaining = update.freeMessagesRemaining,
              isPremium = update.isPremium,
            )
          )
        },
        onOpenWallet = {
          overlay = ActiveOverlay.None
          selectedTab = MainTab.WALLET
        },
        onBack = {
          overlay = ActiveOverlay.None
          scope.launch { socketManager.refreshUnread() }
        },
      )
      return
    }
    is ActiveOverlay.Settings -> {
      BackHandler { overlay = ActiveOverlay.None }
      SettingsScreen(
        repository = repository,
        initialPreference = me?.preference,
        initialProfile = me?.profile,
        onBack = { overlay = ActiveOverlay.None },
        onSignedOut = {
          overlay = ActiveOverlay.None
          me = null
        },
        onUpdated = { refreshMe() },
      )
      return
    }
    ActiveOverlay.None -> Unit
  }

  Scaffold(
    containerColor = SparkBg,
    contentWindowInsets = WindowInsets(0, 0, 0, 0),
    bottomBar = {
      NavigationBar(
        containerColor = Color.White,
        tonalElevation = 4.dp,
      ) {
        MainTab.entries.forEach { tab ->
          val selected = selectedTab == tab
          NavigationBarItem(
            selected = selected,
            onClick = { selectedTab = tab },
            icon = {
              if (tab == MainTab.MATCHES && totalUnread > 0) {
                BadgedBox(
                  badge = {
                    Badge(containerColor = SparkPink, contentColor = Color.White) {
                      Text(if (totalUnread > 99) "99+" else "$totalUnread")
                    }
                  },
                ) {
                  Icon(tab.icon, contentDescription = tab.label)
                }
              } else {
                Icon(tab.icon, contentDescription = tab.label)
              }
            },
            label = {
              Text(
                tab.label,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                fontSize = 11.sp,
              )
            },
            colors = NavigationBarItemDefaults.colors(
              selectedIconColor = SparkPink,
              selectedTextColor = SparkPink,
              indicatorColor = SparkPinkSoft,
              unselectedIconColor = SparkSlate500,
              unselectedTextColor = SparkSlate500,
            ),
          )
        }
      }
    },
  ) { innerPadding ->
    Box(
      modifier = Modifier
        .fillMaxSize()
        .padding(innerPadding),
    ) {
      when (selectedTab) {
        MainTab.DISCOVER -> DiscoverScreen(
          repository = repository,
          wallet = wallet,
          onWalletRefresh = { refreshMe() },
          onOpenWallet = { selectedTab = MainTab.WALLET },
          onOpenSettings = { overlay = ActiveOverlay.Settings },
          onOpenChat = { convoId, other ->
            overlay = ActiveOverlay.Chat(convoId, other)
          },
        )
        MainTab.MATCHES -> MatchesScreen(
          repository = repository,
          currentUserId = currentUserId,
          onOpenChat = { convoId, other ->
            overlay = ActiveOverlay.Chat(convoId, other)
          },
          onGoDiscover = { selectedTab = MainTab.DISCOVER },
        )
        MainTab.WALLET -> WalletScreen(
          repository = repository,
          billingManager = container.billingManager,
          onWalletUpdated = { refreshMe() },
        )
        MainTab.PROFILE -> ProfileScreen(
          repository = repository,
          initialProfile = me?.profile,
          initialVerification = me?.latestVerification,
          onProfileUpdated = { refreshMe() },
          onOpenSettings = { overlay = ActiveOverlay.Settings },
        )
      }
    }
  }
}
