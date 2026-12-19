package com.spark.dating

import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import com.spark.dating.push.PushNotificationHelper
import com.spark.dating.ui.SparkApp
import com.spark.dating.ui.theme.SparkTheme

class MainActivity : ComponentActivity() {
  fun setLockScreenCallVisibility(enabled: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(enabled)
      setTurnScreenOn(enabled)
    } else {
      @Suppress("DEPRECATION")
      if (enabled) {
        window.addFlags(
          WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
        )
      } else {
        window.clearFlags(
          WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
        )
      }
    }
  }

  private fun handleNotificationIntent(intent: Intent?) {
    if (intent == null) return
    val container = (application as SparkApplication).container

    // 1. Handle email verification App Links (https://sparklovo.com/verify-email...) and sparklovo:// deep links
    val uri = intent.data
    if (uri != null) {
      val scheme = uri.scheme.orEmpty().lowercase()
      val host = uri.host.orEmpty().lowercase()
      val path = uri.path.orEmpty().lowercase().trimEnd('/')
      val isHttpsVerify = (scheme == "https" || scheme == "http") &&
        (host == "sparklovo.com" || host == "www.sparklovo.com")

      when {
        (isHttpsVerify && path == "/verify-email-change") ||
          (scheme == "sparklovo" && host == "verify-email-change") -> {
          val token = uri.getQueryParameter("token").orEmpty()
          if (token.isNotBlank()) {
            container.pendingDeepLink.value = DeepLinkEvent.VerifyEmailChange(token)
          }
          intent.data = null
          return
        }
        (isHttpsVerify && path == "/verify-email") ||
          (scheme == "sparklovo" && host == "verify-email") -> {
          val email = uri.getQueryParameter("email").orEmpty()
          val token = uri.getQueryParameter("token").orEmpty()
          if (email.isNotBlank() && token.isNotBlank()) {
            container.pendingDeepLink.value = DeepLinkEvent.VerifyEmail(email, token)
          }
          intent.data = null
          return
        }
        scheme == "sparklovo" && host == "verified" -> {
          val type = uri.getQueryParameter("type") ?: "signup"
          val email = uri.getQueryParameter("email")
          container.pendingDeepLink.value = DeepLinkEvent.VerifiedNotice(type, email)
          intent.data = null
          return
        }
      }
    }

    val fcmType = intent.getStringExtra("type")
    val isIncomingCall =
      intent.getBooleanExtra(PushNotificationHelper.EXTRA_INCOMING_CALL, false) ||
        fcmType == "INCOMING_CALL"
    if (isIncomingCall) {
      setLockScreenCallVisibility(true)
      PushNotificationHelper.cancelIncomingCallNotification(this)

      val callId = intent.getStringExtra("callId").orEmpty()
      val convoId = intent.getStringExtra(PushNotificationHelper.EXTRA_CONVERSATION_ID)
        ?: intent.getStringExtra("conversationId").orEmpty()
      val roomName = intent.getStringExtra("roomName").orEmpty()
      if (callId.isNotBlank() && convoId.isNotBlank() && roomName.isNotBlank()) {
        container.socketManager.hydrateIncomingCallFromPush(
          callId = callId,
          conversationId = convoId,
          roomName = roomName,
          mode = intent.getStringExtra("mode") ?: "VIDEO",
          callerId = intent.getStringExtra("callerId").orEmpty(),
          callerName = intent.getStringExtra("callerName") ?: "SparkLovo Member",
          callerPhoto = intent.getStringExtra("callerPhoto"),
          coinsPerMinute = intent.getStringExtra("coinsPerMinute")?.toIntOrNull() ?: 10,
        )
      }

      intent.removeExtra(PushNotificationHelper.EXTRA_INCOMING_CALL)
      intent.removeExtra(PushNotificationHelper.EXTRA_CONVERSATION_ID)
      intent.removeExtra("type")
      intent.removeExtra("conversationId")
      container.socketManager.syncPendingCall()
      return
    }
    val convoId = intent.getStringExtra(PushNotificationHelper.EXTRA_CONVERSATION_ID)
      ?: intent.getStringExtra("conversationId")
    if (!convoId.isNullOrBlank()) {
      container.pendingNotificationConvoId.value = convoId
      intent.removeExtra(PushNotificationHelper.EXTRA_CONVERSATION_ID)
      intent.removeExtra("conversationId")
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    val container = (application as SparkApplication).container
    handleNotificationIntent(intent)

    setContent {
      val session by container.sessionStore.sessionFlow.collectAsState(initial = null)
      val systemDark = isSystemInDarkTheme()
      val isDark = when (session?.themeMode) {
        "DARK" -> true
        "LIGHT" -> false
        else -> systemDark
      }

      LaunchedEffect(isDark) {
        val barStyle = if (isDark) {
          SystemBarStyle.dark(Color.TRANSPARENT)
        } else {
          SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        }
        enableEdgeToEdge(
          statusBarStyle = barStyle,
          navigationBarStyle = barStyle,
        )
      }

      SparkTheme(darkTheme = isDark) {
        Surface(
          modifier = Modifier.fillMaxSize(),
          color = MaterialTheme.colorScheme.background,
        ) {
          SparkApp(container = container)
        }
      }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleNotificationIntent(intent)
  }
}
