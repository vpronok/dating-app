package com.spark.dating

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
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
  private fun handleNotificationIntent(intent: Intent?) {
    val convoId = intent?.getStringExtra(PushNotificationHelper.EXTRA_CONVERSATION_ID)
    if (!convoId.isNullOrBlank()) {
      (application as SparkApplication).container.pendingNotificationConvoId.value = convoId
      intent.removeExtra(PushNotificationHelper.EXTRA_CONVERSATION_ID)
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
