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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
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
    val container = (application as SparkApplication).container
    if (intent != null && intent.getBooleanExtra(PushNotificationHelper.EXTRA_INCOMING_CALL, false)) {
      setLockScreenCallVisibility(true)
      intent.removeExtra(PushNotificationHelper.EXTRA_INCOMING_CALL)
      container.socketManager.syncPendingCall()
      // Don't navigate away from incoming call overlay to chat yet
      intent.removeExtra(PushNotificationHelper.EXTRA_CONVERSATION_ID)
      return
    }
    val convoId = intent?.getStringExtra(PushNotificationHelper.EXTRA_CONVERSATION_ID)
      ?: intent?.getStringExtra("conversationId")
    if (!convoId.isNullOrBlank()) {
      container.pendingNotificationConvoId.value = convoId
      intent?.removeExtra(PushNotificationHelper.EXTRA_CONVERSATION_ID)
      intent?.removeExtra("conversationId")
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    val container = (application as SparkApplication).container
    handleNotificationIntent(intent)

    // Always use light system bar styling (dark clock/battery/network icons) on our light theme,
    // even if the user's phone is in OS Dark Mode.
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
    )
    setContent {
      SparkTheme {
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
