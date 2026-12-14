package com.spark.dating.data

import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

data class CallLogDisplay(
  val mode: String, // "AUDIO" | "VIDEO"
  val outcome: String, // "COMPLETED" | "MISSED" | "DECLINED" | "CANCELLED"
  val durationSeconds: Int,
  val title: String,
  val subtitle: String?,
  val isMissed: Boolean,
  val isVideo: Boolean,
)

object CallLogFormatter {
  private val localTimeFmt = DateTimeFormatter.ofPattern("h:mm a", Locale.getDefault())

  fun formatLocalTime(iso: String): String {
    if (iso.isBlank()) return ""
    return runCatching {
      Instant.parse(iso).atZone(ZoneId.systemDefault()).format(localTimeFmt)
    }.getOrElse {
      iso.takeIf { it.length >= 16 }?.substring(11, 16) ?: ""
    }
  }

  fun formatDuration(seconds: Int): String {
    val total = seconds.coerceAtLeast(0)
    val hrs = total / 3600
    val mins = (total % 3600) / 60
    val secs = total % 60
    return when {
      hrs > 0 -> "${hrs}h ${mins}m"
      mins > 0 -> "${mins}m ${secs}s"
      else -> "${secs}s"
    }
  }

  fun parse(content: String?, isMine: Boolean): CallLogDisplay {
    var mode = "VIDEO"
    var outcome = "COMPLETED"
    var durationSeconds = 0

    if (!content.isNullOrBlank()) {
      runCatching {
        val obj = JSONObject(content)
        val rawMode = obj.optString("mode")
        if (rawMode == "AUDIO" || rawMode == "VIDEO") mode = rawMode
        val rawOutcome = obj.optString("outcome")
        if (rawOutcome in listOf("COMPLETED", "MISSED", "DECLINED", "CANCELLED")) {
          outcome = rawOutcome
        }
        durationSeconds = obj.optInt("durationSeconds", 0).coerceAtLeast(0)
      }
    }

    val isVideo = mode == "VIDEO"
    val kind = if (isVideo) "video call" else "voice call"
    val capKind = if (isVideo) "Video call" else "Voice call"

    return when (outcome) {
      "COMPLETED" -> CallLogDisplay(
        mode = mode,
        outcome = outcome,
        durationSeconds = durationSeconds,
        title = if (isMine) "Outgoing $kind" else "Incoming $kind",
        subtitle = if (durationSeconds > 0) formatDuration(durationSeconds) else "Connected",
        isMissed = false,
        isVideo = isVideo,
      )
      "DECLINED" -> CallLogDisplay(
        mode = mode,
        outcome = outcome,
        durationSeconds = 0,
        title = "Declined $kind",
        subtitle = if (isMine) "Call was declined" else "You declined",
        isMissed = isMine,
        isVideo = isVideo,
      )
      "CANCELLED" -> CallLogDisplay(
        mode = mode,
        outcome = outcome,
        durationSeconds = 0,
        title = if (isMine) "Cancelled $kind" else "Missed $kind",
        subtitle = if (isMine) "Cancelled before answer" else "Tap to call back",
        isMissed = !isMine,
        isVideo = isVideo,
      )
      else -> CallLogDisplay(
        mode = mode,
        outcome = "MISSED",
        durationSeconds = 0,
        title = if (isMine) "No answer · $capKind" else "Missed $kind",
        subtitle = if (isMine) "Didn't pick up" else "Tap to call back",
        isMissed = !isMine,
        isVideo = isVideo,
      )
    }
  }

  fun formatPreview(content: String?, isMine: Boolean = false): String {
    val parsed = parse(content, isMine)
    return if (parsed.outcome == "COMPLETED" && parsed.durationSeconds > 0) {
      "${if (parsed.isVideo) "Video call" else "Voice call"} · ${formatDuration(parsed.durationSeconds)}"
    } else {
      parsed.title
    }
  }
}
