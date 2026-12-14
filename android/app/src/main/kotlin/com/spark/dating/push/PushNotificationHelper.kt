package com.spark.dating.push

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.spark.dating.MainActivity
import com.spark.dating.R

/**
 * Configures Android notification channels and posts local heads-up notifications for
 * incoming real-time messages (and matches).
 *
 * Channel IDs match the backend FCM HTTP v1 payload (`spark_default` and `spark_messages`),
 * so adding Firebase (`google-services.json` + `FirebaseMessagingService`) later will
 * seamlessly deliver background/killed-app pushes through the exact same channels.
 */
object PushNotificationHelper {
  const val CHANNEL_MATCHES = "spark_default"
  const val CHANNEL_MESSAGES = "spark_messages"
  const val CHANNEL_CALLS = "spark_calls_v2"
  const val EXTRA_CONVERSATION_ID = "spark_conversation_id"
  const val EXTRA_INCOMING_CALL = "spark_incoming_call"
  const val CALL_NOTIFICATION_ID = 9001

  fun ensureNotificationChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return

    val matchChannel = NotificationChannel(
      CHANNEL_MATCHES,
      "Matches & Activity",
      NotificationManager.IMPORTANCE_HIGH,
    ).apply {
      description = "Notifications when someone matches with you on SparkLovo."
      enableVibration(true)
    }

    val messageChannel = NotificationChannel(
      CHANNEL_MESSAGES,
      "Chat Messages",
      NotificationManager.IMPORTANCE_HIGH,
    ).apply {
      description = "Real-time notifications for new messages."
      enableVibration(true)
    }

    val ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
    val ringtoneAttrs = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

    val callChannel = NotificationChannel(
      CHANNEL_CALLS,
      "Voice & Video Calls",
      NotificationManager.IMPORTANCE_HIGH,
    ).apply {
      description = "Incoming SparkLovo voice and video call alerts."
      enableVibration(true)
      vibrationPattern = longArrayOf(0L, 650L, 450L, 650L, 450L)
      setSound(ringtoneUri, ringtoneAttrs)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      setBypassDnd(true)
    }

    manager.createNotificationChannels(listOf(matchChannel, messageChannel, callChannel))
  }

  fun showMessageNotification(
    context: Context,
    conversationId: String,
    senderName: String,
    preview: String,
  ) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS,
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) return
    }

    ensureNotificationChannels(context)

    val intent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra(EXTRA_CONVERSATION_ID, conversationId)
    }
    val pendingIntent = PendingIntent.getActivity(
      context,
      conversationId.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val notification = NotificationCompat.Builder(context, CHANNEL_MESSAGES)
      .setSmallIcon(R.drawable.ic_notification)
      .setColor(0xFFEC4899.toInt())
      .setContentTitle(senderName.ifBlank { "New message" })
      .setContentText(preview.ifBlank { "Sent you a message" })
      .setStyle(NotificationCompat.BigTextStyle().bigText(preview.ifBlank { "Sent you a message" }))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setDefaults(NotificationCompat.DEFAULT_ALL)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)
      .build()

    runCatching {
      NotificationManagerCompat.from(context).notify(conversationId.hashCode(), notification)
    }
  }

  fun showMatchNotification(
    context: Context,
    conversationId: String?,
    title: String,
    body: String,
  ) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS,
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) return
    }

    ensureNotificationChannels(context)

    val intent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      if (!conversationId.isNullOrBlank()) {
        putExtra(EXTRA_CONVERSATION_ID, conversationId)
      }
    }
    val reqCode = (conversationId ?: "match_${System.currentTimeMillis()}").hashCode()
    val pendingIntent = PendingIntent.getActivity(
      context,
      reqCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val notification = NotificationCompat.Builder(context, CHANNEL_MATCHES)
      .setSmallIcon(R.drawable.ic_notification)
      .setColor(0xFFEC4899.toInt())
      .setContentTitle(title.ifBlank { "It's a Match on SparkLovo!" })
      .setContentText(body.ifBlank { "Open SparkLovo to say hello." })
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_SOCIAL)
      .setDefaults(NotificationCompat.DEFAULT_ALL)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)
      .build()

    runCatching {
      NotificationManagerCompat.from(context).notify(reqCode, notification)
    }
  }

  fun showIncomingCallNotification(
    context: Context,
    conversationId: String,
    callerName: String,
    mode: String,
  ) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS,
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) return
    }

    ensureNotificationChannels(context)

    val intent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or
        Intent.FLAG_ACTIVITY_SINGLE_TOP or
        Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra(EXTRA_CONVERSATION_ID, conversationId)
      putExtra(EXTRA_INCOMING_CALL, true)
    }
    val pendingIntent = PendingIntent.getActivity(
      context,
      CALL_NOTIFICATION_ID,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
    val label = if (mode == "AUDIO") "Voice call" else "Video call"
    val notification = NotificationCompat.Builder(context, CHANNEL_CALLS)
      .setSmallIcon(R.drawable.ic_notification)
      .setColor(0xFFEC4899.toInt())
      .setContentTitle("Incoming $label · SparkLovo")
      .setContentText("${callerName.ifBlank { "Someone" }} is calling you…")
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setSound(ringtoneUri)
      .setVibrate(longArrayOf(0L, 650L, 450L, 650L, 450L))
      .setOngoing(true)
      .setAutoCancel(true)
      .setTimeoutAfter(42_000L)
      .setContentIntent(pendingIntent)
      .setFullScreenIntent(pendingIntent, true)
      .build().apply {
        flags = flags or Notification.FLAG_INSISTENT
      }

    runCatching {
      NotificationManagerCompat.from(context).notify(CALL_NOTIFICATION_ID, notification)
    }
  }

  fun cancelIncomingCallNotification(context: Context) {
    runCatching {
      NotificationManagerCompat.from(context).cancel(CALL_NOTIFICATION_ID)
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      nm?.activeNotifications
        ?.filter { it.tag?.startsWith("spark_call_") == true }
        ?.forEach { nm.cancel(it.tag, it.id) }
    }
  }

  fun cancelConversationNotification(context: Context, conversationId: String) {
    runCatching {
      NotificationManagerCompat.from(context).cancel(conversationId.hashCode())
    }
  }
}
