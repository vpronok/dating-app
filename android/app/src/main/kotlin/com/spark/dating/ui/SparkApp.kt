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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.spark.dating.AppContainer
import com.spark.dating.DeepLinkEvent
import com.spark.dating.MainActivity
import com.spark.dating.data.ApiResult
import com.spark.dating.data.IncomingCallEvent
import com.spark.dating.data.MatchOtherUserDto
import com.spark.dating.data.MeResponse
import com.spark.dating.data.WalletSummaryDto
import com.spark.dating.push.SparkFirebaseMessagingService
import com.spark.dating.ui.auth.AuthScreen
import com.spark.dating.ui.call.ActiveCallScreen
import com.spark.dating.ui.call.ActiveCallSession
import com.spark.dating.ui.call.IncomingCallOverlay
import com.spark.dating.ui.chat.ChatScreen
import com.spark.dating.ui.discover.DiscoverScreen
import com.spark.dating.ui.matches.MatchesScreen
import com.spark.dating.ui.profile.ProfileOnboardingScreen
import com.spark.dating.ui.profile.ProfileScreen
import com.spark.dating.ui.settings.SettingsScreen
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSurface
import com.spark.dating.ui.wallet.WalletScreen
import kotlinx.coroutines.launch

private enum class MainTab(val label: String, val icon: ImageVector) {
  DISCOVER("Match", Icons.Filled.Explore),
  MATCHES("Matches", Icons.Filled.ChatBubble),
  WALLET("Credit", Icons.Filled.AccountBalanceWallet),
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

  val context = LocalContext.current
  val sessionState by container.sessionStore.sessionFlow.collectAsState(initial = null)
  val unreadByConvo by socketManager.unreadByConvo.collectAsState()
  val pendingIncomingCall by socketManager.pendingIncomingCall.collectAsState()
  val totalUnread = unreadByConvo.values.sum()

  var me by remember { mutableStateOf<MeResponse?>(null) }
  var loadingMe by remember { mutableStateOf(false) }
  var selectedTab by remember { mutableStateOf(MainTab.DISCOVER) }
  var overlay by remember { mutableStateOf<ActiveOverlay>(ActiveOverlay.None) }
  var initialTabResolved by remember { mutableStateOf(false) }

  // Global Voice & Video Call state (works from any tab!)
  var incomingCall by remember { mutableStateOf<IncomingCallEvent?>(null) }
  var activeCall by remember { mutableStateOf<ActiveCallSession?>(null) }
  var startingCall by remember { mutableStateOf(false) }
  var callLowBalanceWarning by remember { mutableStateOf<String?>(null) }
  var callNoticeDialog by remember { mutableStateOf<Triple<String, String, Boolean>?>(null) }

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
            selectedTab = MainTab.DISCOVER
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
      incomingCall = null
      activeCall = null
      initialTabResolved = false
    }
  }

  // Sync state-backed pending incoming call (survives screen-off & lock-screen wakeups)
  LaunchedEffect(pendingIncomingCall, activeCall) {
    val inc = pendingIncomingCall
    if (inc != null) {
      if (activeCall != null) {
        socketManager.declineCall(inc.callId)
      } else {
        incomingCall = inc
      }
    } else if (incomingCall != null) {
      incomingCall = null
    }
  }

  // Toggle lock-screen visibility dynamically only while an incoming or active call is live
  LaunchedEffect(incomingCall, activeCall) {
    val activity = context as? MainActivity
    activity?.setLockScreenCallVisibility(incomingCall != null || activeCall != null)
  }

  // Global Socket.io Voice & Video call listeners
  LaunchedEffect(Unit) {
    socketManager.incomingCalls.collect { evt ->
      if (activeCall != null) {
        socketManager.declineCall(evt.callId)
      } else {
        incomingCall = evt
      }
    }
  }

  LaunchedEffect(Unit) {
    socketManager.callAccepted.collect { evt ->
      val cur = activeCall
      if (cur != null && cur.callId == evt.callId && cur.role == "CALLER" && cur.phase == "RINGING") {
        activeCall = cur.copy(phase = "CONNECTING")
      }
    }
  }

  LaunchedEffect(Unit) {
    socketManager.callBilling.collect { evt ->
      val cur = activeCall
      if (cur != null && cur.callId == evt.callId) {
        activeCall = cur.copy(
          coinBalance = evt.coinBalance ?: cur.coinBalance,
          isPremium = evt.isPremium,
        )
        evt.coinBalance?.let { newBal ->
          me = me?.let { m -> m.copy(wallet = m.wallet.copy(coinBalance = newBal)) }
        }
      }
    }
  }

  LaunchedEffect(Unit) {
    socketManager.callLowBalance.collect { evt ->
      if (activeCall?.callId == evt.callId) {
        callLowBalanceWarning = evt.message
      }
    }
  }

  LaunchedEffect(Unit) {
    socketManager.callEnded.collect { evt ->
      if (incomingCall?.callId == evt.callId) {
        incomingCall = null
      }
      val cur = activeCall
      if (cur != null && cur.callId == evt.callId) {
        activeCall = null
        callLowBalanceWarning = null
        refreshMe()
        when (evt.reason) {
          "INSUFFICIENT_COINS" -> callNoticeDialog = Triple(
            "Call ended — out of coins",
            "Top up coins or upgrade to Premium via Google Play for unlimited free voice & video calls.",
            true,
          )
          "NO_ANSWER" -> callNoticeDialog = Triple(
            "No answer",
            "${cur.otherName} didn't answer right now.",
            false,
          )
          "DECLINED" -> callNoticeDialog = Triple(
            "Call declined",
            "${cur.otherName} declined the call.",
            false,
          )
          "PARTNER_DISCONNECTED" -> callNoticeDialog = Triple(
            "Call ended",
            "${cur.otherName} disconnected from the call.",
            false,
          )
        }
      }
    }
  }

  // Bootstrap when auth state transitions to logged in
  val isLoggedIn = sessionState?.isLoggedIn == true
  val latestIsLoggedIn by androidx.compose.runtime.rememberUpdatedState(isLoggedIn)
  val pendingNotificationConvoId by container.pendingNotificationConvoId.collectAsState()

  var authPrefillEmail by remember { mutableStateOf<String?>(null) }
  var authVerificationNotice by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
  var deepLinkNoticeDialog by remember { mutableStateOf<Pair<String, String>?>(null) }

  // Handle email confirmation App Links (https://sparklovo.com/verify-email...) and sparklovo:// deep links.
  // Keyed on Unit + launched on scope so clearing pendingDeepLink.value = null NEVER cancels the HTTP verification call!
  LaunchedEffect(Unit) {
    container.pendingDeepLink.collect { event ->
      if (event == null) return@collect
      container.pendingDeepLink.value = null
      scope.launch {
        when (event) {
          is DeepLinkEvent.VerifyEmail -> {
            authPrefillEmail = event.email
            if (!latestIsLoggedIn) {
              authVerificationNotice = true to "Confirming your email address…"
            }
            when (val res = repository.verifyEmail(event.email, event.token)) {
              is ApiResult.Success -> {
                val msg = if (res.data.alreadyVerified) {
                  "Your email is already verified. Log in to continue!"
                } else {
                  "Your email is confirmed! Log in to complete your profile and find your match."
                }
                if (latestIsLoggedIn) {
                  deepLinkNoticeDialog = "Email Verified" to msg
                  refreshMe()
                } else {
                  authVerificationNotice = true to msg
                }
              }
              is ApiResult.Error -> {
                if (latestIsLoggedIn) {
                  deepLinkNoticeDialog = "Verification Failed" to res.message
                } else {
                  authVerificationNotice = false to res.message
                }
              }
            }
          }
          is DeepLinkEvent.VerifyEmailChange -> {
            when (val res = repository.verifyEmailChange(event.token)) {
              is ApiResult.Success -> {
                val msg = res.data.message ?: "Your new email address has been verified and updated!"
                if (latestIsLoggedIn) {
                  deepLinkNoticeDialog = "Email Updated" to msg
                  refreshMe()
                } else {
                  authVerificationNotice = true to msg
                }
              }
              is ApiResult.Error -> {
                if (latestIsLoggedIn) {
                  deepLinkNoticeDialog = "Confirmation Failed" to res.message
                } else {
                  authVerificationNotice = false to res.message
                }
              }
            }
          }
          is DeepLinkEvent.VerifiedNotice -> {
            if (!event.email.isNullOrBlank()) {
              authPrefillEmail = event.email
            }
            val msg = if (event.type == "email-change") {
              "Your new email address has been verified and updated!"
            } else {
              "Your email is confirmed! Log in to complete your profile and find your match."
            }
            if (latestIsLoggedIn) {
              deepLinkNoticeDialog = "Email Verified" to msg
              refreshMe()
            } else {
              authVerificationNotice = true to msg
            }
          }
        }
      }
    }
  }

  LaunchedEffect(isLoggedIn, pendingNotificationConvoId) {
    val targetConvoId = pendingNotificationConvoId
    if (isLoggedIn && !targetConvoId.isNullOrBlank()) {
      container.pendingNotificationConvoId.value = null
      scope.launch {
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
      initialEmail = authPrefillEmail,
      verificationNotice = authVerificationNotice,
      onClearVerificationNotice = { authVerificationNotice = null },
      onAuthenticated = {
        authVerificationNotice = null
        selectedTab = MainTab.DISCOVER
        refreshMe()
      },
    )
    return
  }

  if (me == null && loadingMe && incomingCall == null && activeCall == null) {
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

  // Mandatory Typeform-style step-by-step onboarding for first-time users
  // (automatically redirects straight to Find your Match once finished!)
  val profileComplete = me?.profile?.let { p ->
    p.displayName.isNotBlank() &&
      p.birthDate.isNotBlank() &&
      p.gender.isNotBlank() &&
      !p.country.isNullOrBlank() &&
      !p.city.isNullOrBlank()
  } == true

  if (me != null && !profileComplete) {
    ProfileOnboardingScreen(
      repository = repository,
      initialProfile = me?.profile,
      onCompleted = {
        selectedTab = MainTab.DISCOVER
        refreshMe()
      },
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

  deepLinkNoticeDialog?.let { (title, body) ->
    AlertDialog(
      onDismissRequest = { deepLinkNoticeDialog = null },
      title = { Text(title, fontWeight = FontWeight.Bold) },
      text = { Text(body) },
      confirmButton = {
        Button(
          onClick = { deepLinkNoticeDialog = null },
          colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
        ) {
          Text("OK")
        }
      },
    )
  }

  // Full-screen active Voice/Video Call overlay (takes priority over all screens)
  activeCall?.let { session ->
    BackHandler { /* prevent accidental back press during active call */ }
    key(session.callId) {
      ActiveCallScreen(
        repository = repository,
        call = session,
        lowBalanceWarning = callLowBalanceWarning,
        onConnected = {
          activeCall = activeCall?.copy(phase = "CONNECTED")
        },
        onEndCall = {
          if (session.phase == "RINGING" && session.role == "CALLER") {
            socketManager.cancelCall(session.callId)
          } else {
            socketManager.endCall(session.callId, "ENDED")
          }
          activeCall = null
          callLowBalanceWarning = null
          refreshMe()
        },
        onErrorAndClose = { errMsg, showWallet ->
          socketManager.endCall(session.callId, "ERROR")
          activeCall = null
          callLowBalanceWarning = null
          callNoticeDialog = Triple(
            if (showWallet) "More coins needed" else "Call failed",
            errMsg,
            showWallet,
          )
        },
        onBlockedAndEnded = {
          socketManager.endCall(session.callId, "BLOCKED")
          activeCall = null
          callLowBalanceWarning = null
          overlay = ActiveOverlay.None
          selectedTab = MainTab.MATCHES
        },
      )
    }
    return
  }

  // Incoming Call ringing overlay (explicit Accept / Decline consent)
  incomingCall?.let { inc ->
    IncomingCallOverlay(
      incoming = inc,
      onDecline = {
        socketManager.declineCall(inc.callId)
        incomingCall = null
      },
      onAcceptAudio = {
        incomingCall = null
        scope.launch {
          val (ok, err) = socketManager.acceptCall(inc.callId)
          if (ok) {
            activeCall = ActiveCallSession(
              callId = inc.callId,
              conversationId = inc.conversationId,
              roomName = inc.roomName,
              mode = "AUDIO",
              role = "CALLEE",
              otherUserId = inc.callerId,
              otherName = inc.callerName,
              otherPhoto = inc.callerPhoto,
              phase = "CONNECTING",
              coinsPerMinute = inc.coinsPerMinute,
              isPremium = true,
              coinBalance = null,
              initialQuality = me?.preference?.videoCallQuality ?: "DATA_SAVER",
            )
          } else {
            callNoticeDialog = Triple("Call unavailable", err ?: "This call ended.", false)
          }
        }
      },
      onAcceptVideo = {
        incomingCall = null
        scope.launch {
          val (ok, err) = socketManager.acceptCall(inc.callId)
          if (ok) {
            activeCall = ActiveCallSession(
              callId = inc.callId,
              conversationId = inc.conversationId,
              roomName = inc.roomName,
              mode = "VIDEO",
              role = "CALLEE",
              otherUserId = inc.callerId,
              otherName = inc.callerName,
              otherPhoto = inc.callerPhoto,
              phase = "CONNECTING",
              coinsPerMinute = inc.coinsPerMinute,
              isPremium = true,
              coinBalance = null,
              initialQuality = me?.preference?.videoCallQuality ?: "DATA_SAVER",
            )
          } else {
            callNoticeDialog = Triple("Call unavailable", err ?: "This call ended.", false)
          }
        }
      },
    )
    return
  }

  // Call notice / insufficient coins dialog
  callNoticeDialog?.let { (title, body, openWalletCta) ->
    AlertDialog(
      onDismissRequest = { callNoticeDialog = null },
      title = { Text(title, fontWeight = FontWeight.Bold) },
      text = { Text(body) },
      confirmButton = {
        if (openWalletCta) {
          Button(
            onClick = {
              callNoticeDialog = null
              overlay = ActiveOverlay.None
              selectedTab = MainTab.WALLET
            },
            colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
          ) {
            Text("Open Credit")
          }
        } else {
          Button(
            onClick = { callNoticeDialog = null },
            colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
          ) {
            Text("OK")
          }
        }
      },
      dismissButton = if (openWalletCta) {
        { TextButton(onClick = { callNoticeDialog = null }) { Text("Close") } }
      } else {
        null
      },
    )
  }

  // Shared Voice/Video call launcher (used by both ChatScreen and Discover Video Call tab)
  fun launchCall(conversationId: String, otherUser: MatchOtherUserDto, mode: String) {
    if (startingCall || activeCall != null) return
    startingCall = true
    scope.launch {
      try {
        val res = socketManager.inviteCall(conversationId, mode)
        if (res.ok && res.callId != null && res.roomName != null) {
          activeCall = ActiveCallSession(
            callId = res.callId,
            conversationId = conversationId,
            roomName = res.roomName,
            mode = mode,
            role = "CALLER",
            otherUserId = otherUser.id,
            otherName = otherUser.displayName,
            otherPhoto = otherUser.photo,
            phase = "RINGING",
            coinsPerMinute = res.coinsPerMinute,
            isPremium = res.isPremium,
            coinBalance = res.coinBalance,
            initialQuality = me?.preference?.videoCallQuality ?: "DATA_SAVER",
          )
        } else {
          callNoticeDialog = Triple(
            if (res.code == "INSUFFICIENT_COINS") "More coins needed" else "Could not start call",
            res.error ?: "Unable to place call right now.",
            res.code == "INSUFFICIENT_COINS",
          )
        }
      } finally {
        startingCall = false
      }
    }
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
        onStartCall = { mode -> launchCall(active.conversationId, active.otherUser, mode) },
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
        themeMode = sessionState?.themeMode ?: "SYSTEM",
        onThemeModeChange = { next ->
          scope.launch { container.sessionStore.saveThemeMode(next) }
        },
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
        containerColor = SparkSurface,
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
          onStartVideoCall = { convoId, other ->
            launchCall(convoId, other, "VIDEO")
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
          profile = me?.profile,
          onWalletUpdated = { refreshMe() },
        )
        MainTab.PROFILE -> ProfileScreen(
          repository = repository,
          initialProfile = me?.profile,
          initialVerification = me?.latestVerification,
          accountEmail = me?.user?.email.orEmpty(),
          initialPendingEmail = me?.user?.pendingEmail,
          onProfileUpdated = { refreshMe() },
          onOpenSettings = { overlay = ActiveOverlay.Settings },
        )
      }
    }
  }
}
