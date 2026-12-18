package com.spark.dating.push

import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.spark.dating.SparkApplication
import com.spark.dating.data.SparkRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/**
 * Handles Firebase Cloud Messaging (FCM) token rotation and background/killed-app pushes
 * from the SparkLovo backend (https://sparklovo.com & https://ws.sparklovo.com).
 *
 * Activates automatically once android/app/google-services.json is present.
 * Safe no-op if Firebase is not yet configured.
 */
class SparkFirebaseMessagingService : FirebaseMessagingService() {
  private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

  override fun onNewToken(token: String) {
    super.onNewToken(token)
    val app = application as? SparkApplication ?: return
    serviceScope.launch {
      runCatching { app.container.repository.registerFcmToken(token) }
    }
  }

  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    super.onMessageReceived(remoteMessage)
    val data = remoteMessage.data
    val type = data["type"]
    val convoId = data["conversationId"].orEmpty()
    val title = remoteMessage.notification?.title ?: data["title"].orEmpty()
    val body = remoteMessage.notification?.body ?: data["body"].orEmpty()

    val socketManager = (application as? SparkApplication)?.container?.socketManager
    when (type) {
      "INCOMING_CALL" -> {
        val callId = data["callId"].orEmpty()
        val mode = data["mode"] ?: "VIDEO"
        val callerName = data["callerName"] ?: title.ifBlank { "Someone" }
        val roomName = data["roomName"].orEmpty()
        if (callId.isNotBlank() && convoId.isNotBlank() && roomName.isNotBlank()) {
          socketManager?.hydrateIncomingCallFromPush(
            callId = callId,
            conversationId = convoId,
            roomName = roomName,
            mode = mode,
            callerId = data["callerId"].orEmpty(),
            callerName = callerName,
            callerPhoto = data["callerPhoto"],
            coinsPerMinute = data["coinsPerMinute"]?.toIntOrNull() ?: 10,
          )
        }
        if (socketManager?.isHandlingCallInForeground(callId) == true) return
        socketManager?.syncPendingCall()
        PushNotificationHelper.showIncomingCallNotification(
          context = applicationContext,
          conversationId = convoId,
          callerName = callerName,
          mode = mode,
        )
      }
      "LIKED_ONLINE" -> {
        if (convoId.isNotBlank() && socketManager?.isViewingConversation(convoId) == true) return
        PushNotificationHelper.showMatchNotification(
          context = applicationContext,
          conversationId = convoId.ifBlank { null },
          title = title.ifBlank { "Someone you liked is online!" },
          body = body.ifBlank { "Someone you liked just came online on SparkLovo." },
        )
      }
      "NEW_MATCH" -> {
        PushNotificationHelper.showMatchNotification(
          context = applicationContext,
          conversationId = convoId.ifBlank { null },
          title = title.ifBlank { "It's a Match on SparkLovo!" },
          body = body.ifBlank { "Open SparkLovo to say hello." },
        )
      }
      else -> {
        if (convoId.isNotBlank()) {
          if (socketManager?.isViewingConversation(convoId) == true) return
          PushNotificationHelper.showMessageNotification(
            context = applicationContext,
            conversationId = convoId,
            senderName = title.ifBlank { "New message" },
            preview = body.ifBlank { "Sent you a message" },
          )
        } else {
          PushNotificationHelper.showMatchNotification(
            context = applicationContext,
            conversationId = null,
            title = title.ifBlank { "SparkLovo" },
            body = body.ifBlank { "You have new activity on SparkLovo." },
          )
        }
      }
    }
  }

  companion object {
    /**
     * Fetches the current FCM registration token (if google-services.json is configured)
     * and registers it with POST /api/devices/register. Safely no-ops if Firebase isn't initialized yet.
     */
    suspend fun syncCurrentToken(repository: SparkRepository) {
      val token = runCatching {
        FirebaseMessaging.getInstance().token.await()
      }.getOrNull()
      if (!token.isNullOrBlank()) {
        runCatching { repository.registerFcmToken(token) }
      }
    }
  }
}
