package com.spark.dating.ui.call

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import android.view.WindowManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.AspectRatio
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.CallEnd
import androidx.compose.material.icons.filled.Cameraswitch
import androidx.compose.material.icons.filled.Hearing
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Report
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.VideocamOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import coil3.compose.AsyncImage
import com.spark.dating.data.ApiResult
import com.spark.dating.data.IncomingCallEvent
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.resolveMediaUrl
import com.spark.dating.push.PushNotificationHelper
import com.spark.dating.ui.theme.SparkAmber
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkRose
import com.spark.dating.ui.theme.SparkSky
import com.spark.dating.ui.theme.SparkSlate900
import com.twilio.audioswitch.AudioDevice
import io.livekit.android.ConnectOptions
import io.livekit.android.LiveKit
import io.livekit.android.RoomOptions
import io.livekit.android.audio.AudioSwitchHandler
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.renderer.TextureViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.room.participant.VideoTrackPublishDefaults
import io.livekit.android.room.track.CameraPosition
import io.livekit.android.room.track.LocalVideoTrack
import io.livekit.android.room.track.LocalVideoTrackOptions
import io.livekit.android.room.track.RemoteTrackPublication
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.VideoCaptureParameter
import io.livekit.android.room.track.VideoEncoding
import io.livekit.android.room.track.VideoPreset
import io.livekit.android.room.track.VideoPreset169
import io.livekit.android.room.track.VideoQuality
import io.livekit.android.room.track.VideoTrack
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import livekit.org.webrtc.RendererCommon

private const val TAG = "SparkLovoCall"
private val CallCanvasBg = Color(0xFF0A0D14)
private val CallGlassSurface = Color(0xCC111827)
private val CallGlassBorder = Color(0x26FFFFFF)
private val CallControlMutedBg = Color(0x38EF4444)
private val CallControlMutedBorder = Color(0x80F87171)

data class ActiveCallSession(
  val callId: String,
  val conversationId: String,
  val roomName: String,
  val mode: String, // "AUDIO" | "VIDEO"
  val role: String, // "CALLER" | "CALLEE"
  val otherUserId: String,
  val otherName: String,
  val otherPhoto: String?,
  val phase: String, // "RINGING" | "CONNECTING" | "CONNECTED"
  val coinsPerMinute: Int,
  val isPremium: Boolean,
  val coinBalance: Int?,
  val initialQuality: String = "DATA_SAVER",
)

private data class VideoQualityPreset(
  val key: String,
  val shortLabel: String,
  val label: String,
  val description: String,
  val capture: VideoCaptureParameter?,
  val encoding: VideoEncoding?,
  val simulcast: Boolean,
  val simulcastLayers: List<VideoPreset>,
  val receiveQuality: VideoQuality?,
)

private val QUALITY_PRESETS = listOf(
  VideoQualityPreset(
    key = "DATA_SAVER",
    shortLabel = "240p",
    label = "Data Saver (240p)",
    description = "Default · Ultra-low mobile data (~1.2 MB/min)",
    capture = VideoCaptureParameter(426, 240, 15, adaptOutputToDimensions = true),
    encoding = VideoEncoding(150_000, 15),
    simulcast = false,
    simulcastLayers = emptyList(),
    receiveQuality = VideoQuality.LOW,
  ),
  VideoQualityPreset(
    key = "STANDARD",
    shortLabel = "540p",
    label = "Standard (540p)",
    description = "Balanced clarity & data (~5 MB/min)",
    capture = VideoCaptureParameter(960, 540, 24, adaptOutputToDimensions = true),
    encoding = VideoEncoding(700_000, 24),
    simulcast = true,
    simulcastLayers = listOf(VideoPreset169.H180, VideoPreset169.H360),
    receiveQuality = VideoQuality.MEDIUM,
  ),
  VideoQualityPreset(
    key = "HD",
    shortLabel = "720p",
    label = "High Quality (720p)",
    description = "Crisp HD — best on Wi-Fi (~13 MB/min)",
    capture = VideoCaptureParameter(1280, 720, 30, adaptOutputToDimensions = true),
    encoding = VideoEncoding(1_800_000, 30),
    simulcast = true,
    simulcastLayers = listOf(VideoPreset169.H180, VideoPreset169.H360, VideoPreset169.H540),
    receiveQuality = VideoQuality.HIGH,
  ),
  VideoQualityPreset(
    key = "AUDIO_ONLY",
    shortLabel = "Audio",
    label = "Audio Only",
    description = "Minimal data · Video off (send & receive)",
    capture = null,
    encoding = null,
    simulcast = false,
    simulcastLayers = emptyList(),
    receiveQuality = null,
  ),
)

private fun presetFor(key: String): VideoQualityPreset =
  QUALITY_PRESETS.firstOrNull { it.key == key } ?: QUALITY_PRESETS.first()

private tailrec fun Context.findActivity(): Activity? = when (this) {
  is Activity -> this
  is ContextWrapper -> baseContext.findActivity()
  else -> null
}

private fun formatDuration(seconds: Int): String {
  val m = seconds / 60
  val s = seconds % 60
  return "%02d:%02d".format(m, s)
}

private fun setSpeakerOutput(context: Context, room: Room?, speakerOn: Boolean) {
  runCatching {
    val handler = room?.audioHandler as? AudioSwitchHandler
    if (handler != null) {
      val devices = handler.availableAudioDevices
      val target = if (speakerOn) {
        devices.firstOrNull { it is AudioDevice.Speakerphone }
      } else {
        devices.firstOrNull { it is AudioDevice.BluetoothHeadset }
          ?: devices.firstOrNull { it is AudioDevice.WiredHeadset }
          ?: devices.firstOrNull { it is AudioDevice.Earpiece }
      }
      if (target != null) {
        handler.selectDevice(target)
      }
    }
    val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    if (am != null) {
      am.mode = AudioManager.MODE_IN_COMMUNICATION
      @Suppress("DEPRECATION")
      am.isSpeakerphoneOn = speakerOn
    }
  }
}

private fun findRemoteVideoTrack(room: Room, qualityKey: String): VideoTrack? {
  if (qualityKey == "AUDIO_ONLY") return null
  for (participant in room.remoteParticipants.values) {
    for ((pub, track) in participant.videoTrackPublications) {
      if (!pub.muted && track is VideoTrack) {
        return track
      }
    }
    val cam = participant.getTrackPublication(Track.Source.CAMERA)
    if (cam != null && !cam.muted && cam.track is VideoTrack) {
      return cam.track as VideoTrack
    }
  }
  return null
}

private fun applyRemoteReceiveQuality(room: Room, presetKey: String) {
  val preset = presetFor(presetKey)
  for (participant in room.remoteParticipants.values) {
    for ((pub, _) in participant.videoTrackPublications) {
      val remotePub = pub as? RemoteTrackPublication ?: continue
      runCatching {
        if (preset.receiveQuality == null || preset.capture == null) {
          remotePub.setEnabled(false)
        } else {
          remotePub.setEnabled(true)
          remotePub.setVideoQuality(preset.receiveQuality)
          remotePub.setVideoDimensions(
            Track.Dimensions(preset.capture.width, preset.capture.height)
          )
        }
      }
    }
  }
}

@Composable
private fun LiveKitVideoView(
  room: Room,
  videoTrack: VideoTrack,
  mirror: Boolean,
  fitContain: Boolean,
  modifier: Modifier = Modifier,
) {
  val scaling = if (fitContain) {
    RendererCommon.ScalingType.SCALE_ASPECT_FIT
  } else {
    RendererCommon.ScalingType.SCALE_ASPECT_FILL
  }
  AndroidView(
    factory = { ctx ->
      TextureViewRenderer(ctx).apply {
        room.initVideoRenderer(this)
        setScalingType(scaling)
        setMirror(mirror)
        videoTrack.addRenderer(this)
        tag = videoTrack
      }
    },
    update = { renderer ->
      renderer.setMirror(mirror)
      renderer.setScalingType(scaling)
      val current = renderer.tag as? VideoTrack
      if (current !== videoTrack) {
        current?.removeRenderer(renderer)
        videoTrack.addRenderer(renderer)
        renderer.tag = videoTrack
      }
    },
    onRelease = { renderer ->
      (renderer.tag as? VideoTrack)?.removeRenderer(renderer)
      renderer.tag = null
      renderer.release()
    },
    modifier = modifier,
  )
}

@Composable
private fun PulsingAvatarStage(
  name: String,
  photoUrl: String?,
  isVerified: Boolean = false,
  subtitle: String,
  pulseActive: Boolean = true,
) {
  val infiniteTransition = rememberInfiniteTransition(label = "callPulse")
  val ringScale by infiniteTransition.animateFloat(
    initialValue = 0.96f,
    targetValue = 1.24f,
    animationSpec = infiniteRepeatable(
      animation = tween(durationMillis = 1900),
      repeatMode = RepeatMode.Restart,
    ),
    label = "ringScale",
  )
  val ringAlpha by infiniteTransition.animateFloat(
    initialValue = 0.34f,
    targetValue = 0f,
    animationSpec = infiniteRepeatable(
      animation = tween(durationMillis = 1900),
      repeatMode = RepeatMode.Restart,
    ),
    label = "ringAlpha",
  )

  Column(
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.Center,
  ) {
    Box(contentAlignment = Alignment.Center, modifier = Modifier.size(168.dp)) {
      if (pulseActive) {
        Box(
          modifier = Modifier
            .size(132.dp)
            .scale(ringScale)
            .clip(CircleShape)
            .background(SparkPink.copy(alpha = ringAlpha)),
        )
      }
      Box(
        modifier = Modifier
          .size(134.dp)
          .clip(CircleShape)
          .background(SparkPink.copy(alpha = 0.16f)),
      )
      Box(
        modifier = Modifier
          .size(116.dp)
          .clip(CircleShape)
          .border(2.dp, Color.White.copy(alpha = 0.28f), CircleShape)
          .background(Brush.linearGradient(listOf(SparkPink, SparkRose))),
        contentAlignment = Alignment.Center,
      ) {
        if (photoUrl != null) {
          AsyncImage(
            model = photoUrl,
            contentDescription = name,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
          )
        } else {
          Icon(
            Icons.Filled.Person,
            contentDescription = null,
            tint = Color.White,
            modifier = Modifier.size(50.dp),
          )
        }
      }
    }

    Spacer(Modifier.height(14.dp))

    Row(
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      Text(
        name,
        color = Color.White,
        fontSize = 26.sp,
        fontWeight = FontWeight.Bold,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
      )
      if (isVerified) {
        Icon(
          Icons.Filled.Verified,
          contentDescription = "Verified",
          tint = SparkSky,
          modifier = Modifier.size(20.dp),
        )
      }
    }

    Spacer(Modifier.height(6.dp))

    Text(
      text = subtitle,
      color = Color.White.copy(alpha = 0.72f),
      fontSize = 14.sp,
      textAlign = TextAlign.Center,
    )
  }
}

@Composable
fun IncomingCallOverlay(
  incoming: IncomingCallEvent,
  onAcceptAudio: () -> Unit,
  onAcceptVideo: () -> Unit,
  onDecline: () -> Unit,
) {
  val context = LocalContext.current

  // Play device ringtone + gentle repeating vibration while ringing, and hand off
  // cleanly from any lock-screen notification ringtone so there is no double-ring echo.
  DisposableEffect(incoming.callId) {
    PushNotificationHelper.cancelIncomingCallNotification(context)

    val ringtone = runCatching {
      val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
      RingtoneManager.getRingtone(context, uri)?.apply {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          isLooping = true
        }
        audioAttributes = AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
        play()
      }
    }.getOrNull()

    val vibrator = runCatching {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
        vm?.defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
      }
    }.getOrNull()

    runCatching {
      val pattern = longArrayOf(0L, 650L, 450L, 650L, 1200L)
      vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0))
    }

    onDispose {
      runCatching { ringtone?.stop() }
      runCatching { vibrator?.cancel() }
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(
        Brush.verticalGradient(
          listOf(Color(0xFF150E1E), CallCanvasBg, Color(0xFF0E1424))
        )
      )
      .statusBarsPadding()
      .navigationBarsPadding()
      .padding(horizontal = 24.dp, vertical = 32.dp),
  ) {
    // Top Badge
    Surface(
      shape = RoundedCornerShape(50),
      color = SparkPink.copy(alpha = 0.18f),
      border = BorderStroke(1.dp, SparkPink.copy(alpha = 0.35f)),
      modifier = Modifier.align(Alignment.TopCenter),
    ) {
      Text(
        text = if (incoming.mode == "VIDEO") "Incoming Video Call" else "Incoming Voice Call",
        color = Color(0xFFF9A8D4),
        fontSize = 12.sp,
        fontWeight = FontWeight.SemiBold,
        modifier = Modifier.padding(horizontal = 16.dp, vertical = 7.dp),
      )
    }

    // Center Caller Stage
    Column(
      modifier = Modifier.align(Alignment.Center),
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      PulsingAvatarStage(
        name = incoming.callerName,
        photoUrl = resolveMediaUrl(incoming.callerPhoto),
        isVerified = incoming.callerVerified,
        subtitle = "SparkLovo encrypted live call",
        pulseActive = true,
      )
      Spacer(Modifier.height(14.dp))
      Surface(
        shape = RoundedCornerShape(50),
        color = Color.White.copy(alpha = 0.08f),
      ) {
        Row(
          modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Icon(
            Icons.Filled.Shield,
            contentDescription = null,
            tint = SparkGreen,
            modifier = Modifier.size(14.dp),
          )
          Spacer(Modifier.width(5.dp))
          Text(
            "Private · Not recorded · Free to answer",
            fontSize = 11.sp,
            color = Color.White.copy(alpha = 0.78f),
          )
        }
      }
    }

    // Bottom Explicit Accept / Decline Controls
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .align(Alignment.BottomCenter)
        .padding(bottom = 12.dp),
      horizontalArrangement = Arrangement.SpaceEvenly,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Surface(
          shape = CircleShape,
          color = SparkRed,
          shadowElevation = 8.dp,
          modifier = Modifier
            .size(64.dp)
            .clickable { onDecline() },
        ) {
          Box(contentAlignment = Alignment.Center) {
            Icon(
              Icons.Filled.CallEnd,
              contentDescription = "Decline",
              tint = Color.White,
              modifier = Modifier.size(28.dp),
            )
          }
        }
        Spacer(Modifier.height(8.dp))
        Text("Decline", fontSize = 12.sp, color = Color.White.copy(alpha = 0.75f))
      }

      Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Surface(
          shape = CircleShape,
          color = SparkGreen,
          shadowElevation = 8.dp,
          modifier = Modifier
            .size(64.dp)
            .clickable { onAcceptAudio() },
        ) {
          Box(contentAlignment = Alignment.Center) {
            Icon(
              Icons.Filled.Call,
              contentDescription = "Answer Audio",
              tint = Color.White,
              modifier = Modifier.size(28.dp),
            )
          }
        }
        Spacer(Modifier.height(8.dp))
        Text("Audio", fontSize = 12.sp, color = Color.White.copy(alpha = 0.75f))
      }

      if (incoming.mode == "VIDEO") {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
          Surface(
            shape = CircleShape,
            color = SparkPink,
            shadowElevation = 8.dp,
            modifier = Modifier
              .size(64.dp)
              .clickable { onAcceptVideo() },
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                Icons.Filled.Videocam,
                contentDescription = "Answer Video",
                tint = Color.White,
                modifier = Modifier.size(28.dp),
              )
            }
          }
          Spacer(Modifier.height(8.dp))
          Text("Video", fontSize = 12.sp, color = Color.White.copy(alpha = 0.75f))
        }
      }
    }
  }
}

@Composable
fun ActiveCallScreen(
  repository: SparkRepository,
  call: ActiveCallSession,
  lowBalanceWarning: String?,
  onConnected: () -> Unit,
  onEndCall: () -> Unit,
  onErrorAndClose: (String, Boolean) -> Unit,
  onBlockedAndEnded: () -> Unit,
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()

  var room by remember(call.callId) { mutableStateOf<Room?>(null) }
  var remoteVideoTrack by remember(call.callId) { mutableStateOf<VideoTrack?>(null) }
  var localVideoTrack by remember(call.callId) { mutableStateOf<LocalVideoTrack?>(null) }
  var micMuted by remember(call.callId) { mutableStateOf(false) }
  var camEnabled by remember(call.callId) {
    mutableStateOf(call.mode == "VIDEO" && call.initialQuality != "AUDIO_ONLY")
  }
  var isFrontCamera by remember(call.callId) { mutableStateOf(true) }
  var speakerOn by remember(call.callId) { mutableStateOf(call.mode == "VIDEO") }
  var fitRemoteContain by remember(call.callId) { mutableStateOf(false) }
  var quality by remember(call.callId) { mutableStateOf(call.initialQuality) }
  var switchingQuality by remember(call.callId) { mutableStateOf(false) }
  var showQualityMenu by remember { mutableStateOf(false) }
  var showBlockConfirm by remember { mutableStateOf(false) }
  var elapsedSeconds by remember(call.callId) { mutableIntStateOf(0) }
  var permissionsGranted by remember(call.callId) { mutableStateOf(false) }
  var connectJob by remember(call.callId) { mutableStateOf<Job?>(null) }
  var peerDisconnectJob by remember(call.callId) { mutableStateOf<Job?>(null) }
  var statusNote by remember(call.callId) { mutableStateOf("Connecting encrypted call…") }
  var mediaNotice by remember(call.callId) { mutableStateOf<String?>(null) }
  var partnerBanner by remember(call.callId) { mutableStateOf<String?>(null) }
  var canRetryConnect by remember(call.callId) { mutableStateOf(false) }
  var pendingQualityAfterCamGrant by remember { mutableStateOf<String?>(null) }

  // Keep screen awake during active call (Google Play & UX best practice)
  DisposableEffect(call.callId) {
    val window = context.findActivity()?.window
    window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    onDispose {
      connectJob?.cancel()
      connectJob = null
      peerDisconnectJob?.cancel()
      peerDisconnectJob = null
      window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      runCatching {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        am?.mode = AudioManager.MODE_NORMAL
      }
      room?.disconnect()
      room?.release()
      room = null
    }
  }

  /**
   * Crash-proof two-way video quality switching on Android:
   * 1) Updates INCOMING remote video track quality/dimensions (or disables download in AUDIO_ONLY)
   * 2) Safely detaches TextureViewRenderer, updates Room capture + publish defaults (incl. simulcast),
   *    and republishes camera cleanly without Camera2 restartTrack races.
   */
  fun applyCameraPresetSafely(targetRoom: Room, presetKey: String) {
    if (switchingQuality) return
    val preset = presetFor(presetKey)
    switchingQuality = true
    quality = preset.key
    applyRemoteReceiveQuality(targetRoom, preset.key)
    scope.launch {
      try {
        if (preset.capture == null || preset.encoding == null) {
          localVideoTrack = null
          remoteVideoTrack = null
          runCatching { targetRoom.localParticipant.setCameraEnabled(false) }
          camEnabled = false
          return@launch
        }

        val currentPos = if (isFrontCamera) CameraPosition.FRONT else CameraPosition.BACK

        // Detach local renderer and EXPLICITLY unpublish & stop the old track so LiveKit
        // creates a brand-new LocalVideoTrack with the updated resolution & bitrate
        // (setCameraEnabled(false) only mutes the old track without changing resolution!).
        localVideoTrack = null
        val oldTrack = targetRoom.localParticipant.getTrackPublication(Track.Source.CAMERA)?.track
        if (oldTrack != null) {
          runCatching { targetRoom.localParticipant.unpublishTrack(oldTrack, stopOnUnpublish = true) }
          delay(200)
        } else if (camEnabled) {
          runCatching { targetRoom.localParticipant.setCameraEnabled(false) }
          delay(150)
        }

        targetRoom.videoTrackCaptureDefaults = LocalVideoTrackOptions(
          position = currentPos,
          captureParams = preset.capture,
        )
        targetRoom.videoTrackPublishDefaults = VideoTrackPublishDefaults(
          videoEncoding = preset.encoding,
          simulcast = preset.simulcast,
          simulcastLayers = preset.simulcastLayers,
        )

        targetRoom.localParticipant.setCameraEnabled(true)
        camEnabled = true
        mediaNotice = null

        val pub = targetRoom.localParticipant.getTrackPublication(Track.Source.CAMERA)
        localVideoTrack = pub?.track as? LocalVideoTrack
        remoteVideoTrack = findRemoteVideoTrack(targetRoom, preset.key)

        speakerOn = true
        setSpeakerOutput(context, targetRoom, true)
      } catch (e: Throwable) {
        Log.e(TAG, "Safe camera quality switch failed", e)
        camEnabled = false
        localVideoTrack = null
        mediaNotice = "Could not switch video quality: ${e.message ?: "camera busy"}"
      } finally {
        switchingQuality = false
      }
    }
  }

  // Dedicated CAMERA permission launcher when switching from Audio -> Video mid-call
  val cameraPermLauncher = rememberLauncherForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) { granted ->
    val desiredQuality = pendingQualityAfterCamGrant ?: if (quality == "AUDIO_ONLY") "DATA_SAVER" else quality
    pendingQualityAfterCamGrant = null
    if (granted) {
      room?.let { applyCameraPresetSafely(it, desiredQuality) }
    } else {
      camEnabled = false
      mediaNotice = "Camera permission denied. Allow Camera in Android app settings to share video."
    }
  }

  // Runtime permission request when joining/starting a call (never at app launch)
  val requiredPerms = remember(call.mode) {
    if (call.mode == "VIDEO") {
      arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA)
    } else {
      arrayOf(Manifest.permission.RECORD_AUDIO)
    }
  }

  val permLauncher = rememberLauncherForActivityResult(
    ActivityResultContracts.RequestMultiplePermissions()
  ) { result ->
    val audioOk = result[Manifest.permission.RECORD_AUDIO] == true ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    if (audioOk) {
      permissionsGranted = true
    } else {
      onErrorAndClose("Microphone permission is required for voice & video calls.", false)
    }
  }

  val readyForConnect = call.phase == "CONNECTING" || call.phase == "CONNECTED"

  fun beginLiveKitConnect() {
    if (connectJob?.isActive == true || room != null) return
    canRetryConnect = false
    connectJob = scope.launch {
      try {
        statusNote = "2/4 Fetching call token…"
        delay(24)

        val tokenRes = try {
          var first = withTimeout(12_000L) {
            repository.getCallToken(call.conversationId, call.roomName, call.mode, call.role)
          }
          if (first is ApiResult.Error && first.statusCode == 0) {
            statusNote = "2/4 Retrying call token…"
            delay(300)
            first = withTimeout(12_000L) {
              repository.getCallToken(call.conversationId, call.roomName, call.mode, call.role)
            }
          }
          first
        } catch (tce: TimeoutCancellationException) {
          ApiResult.Error("Token request timed out (${tce.message ?: "12s"})")
        } catch (ce: CancellationException) {
          throw ce
        } catch (e: Throwable) {
          ApiResult.Error("${e.javaClass.simpleName}: ${e.message ?: "Token error"}")
        }

        when (tokenRes) {
          is ApiResult.Error -> {
            if (tokenRes.statusCode == 402 || tokenRes.errorCode == "INSUFFICIENT_COINS") {
              onErrorAndClose(tokenRes.message, true)
            } else {
              statusNote = "Token error: ${tokenRes.message}"
              canRetryConnect = true
            }
          }
          is ApiResult.Success -> {
            val data = tokenRes.data
            quality = data.videoCallQuality
            val preset = presetFor(data.videoCallQuality)
            val wantVideo = call.mode == "VIDEO" &&
              preset.key != "AUDIO_ONLY" &&
              ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

            val captureParams = preset.capture ?: VideoCaptureParameter(426, 240, 15, adaptOutputToDimensions = true)
            val encoding = preset.encoding ?: VideoEncoding(150_000, 15)

            statusNote = "3/4 Initializing call engine…"
            delay(32)
            // adaptiveStream = false so manual 360p / 540p / 720p / Audio selections are strictly honored
            val lkRoom = LiveKit.create(
              appContext = context.applicationContext,
              options = RoomOptions(
                adaptiveStream = false,
                dynacast = true,
                videoTrackCaptureDefaults = LocalVideoTrackOptions(
                  position = CameraPosition.FRONT,
                  captureParams = captureParams,
                ),
                videoTrackPublishDefaults = VideoTrackPublishDefaults(
                  videoEncoding = encoding,
                  simulcast = preset.simulcast,
                  simulcastLayers = preset.simulcastLayers,
                ),
              ),
            )
            room = lkRoom

            statusNote = "4/4 Connecting to LiveKit…"
            delay(32)

            // Collect room events (tracks + peer disconnects)
            scope.launch {
              lkRoom.events.collect { event ->
                when (event) {
                  is RoomEvent.TrackSubscribed -> {
                    val t = event.track
                    if (t is VideoTrack) {
                      applyRemoteReceiveQuality(lkRoom, quality)
                      if (quality != "AUDIO_ONLY") {
                        remoteVideoTrack = t
                      }
                    }
                  }
                  is RoomEvent.TrackUnsubscribed -> {
                    if (event.track == remoteVideoTrack) {
                      remoteVideoTrack = findRemoteVideoTrack(lkRoom, quality)
                    }
                  }
                  is RoomEvent.TrackMuted -> {
                    if (event.publication.track == remoteVideoTrack) {
                      remoteVideoTrack = findRemoteVideoTrack(lkRoom, quality)
                    }
                  }
                  is RoomEvent.TrackUnmuted -> {
                    val t = event.publication.track
                    if (t is VideoTrack && event.participant != lkRoom.localParticipant && quality != "AUDIO_ONLY") {
                      remoteVideoTrack = t
                    }
                  }
                  is RoomEvent.TrackPublished -> {
                    val t = event.publication.track
                    if (t is LocalVideoTrack) {
                      localVideoTrack = t
                      camEnabled = true
                    }
                  }
                  is RoomEvent.TrackUnpublished -> {
                    if (event.publication.track == localVideoTrack) {
                      localVideoTrack = null
                    }
                  }
                  is RoomEvent.ParticipantConnected -> {
                    peerDisconnectJob?.cancel()
                    peerDisconnectJob = null
                    partnerBanner = null
                  }
                  is RoomEvent.ParticipantDisconnected -> {
                    remoteVideoTrack = findRemoteVideoTrack(lkRoom, quality)
                    if (lkRoom.remoteParticipants.isEmpty()) {
                      partnerBanner = "${call.otherName} disconnected — ending call…"
                      peerDisconnectJob?.cancel()
                      peerDisconnectJob = scope.launch {
                        delay(4_000L)
                        if (lkRoom.remoteParticipants.isEmpty()) {
                          onEndCall()
                        }
                      }
                    }
                  }
                  else -> Unit
                }
              }
            }

            withTimeout(20_000L) {
              lkRoom.connect(
                url = data.url,
                token = data.token,
                options = ConnectOptions(autoSubscribe = true),
              )
            }

            onConnected()
            statusNote = "Connected"

            speakerOn = wantVideo
            setSpeakerOutput(context, lkRoom, wantVideo)
            applyRemoteReceiveQuality(lkRoom, quality)

            try {
              lkRoom.localParticipant.setMicrophoneEnabled(true)
              micMuted = false
            } catch (micErr: Throwable) {
              Log.e(TAG, "Microphone enable failed", micErr)
              micMuted = true
              mediaNotice = "Microphone failed to start — tap Unmute to retry."
            }

            if (wantVideo) {
              try {
                lkRoom.localParticipant.setCameraEnabled(true)
                camEnabled = true
                val pub = lkRoom.localParticipant.getTrackPublication(Track.Source.CAMERA)
                localVideoTrack = pub?.track as? LocalVideoTrack
              } catch (camErr: Throwable) {
                Log.e(TAG, "Camera enable failed", camErr)
                camEnabled = false
                mediaNotice = "Camera unavailable — continuing with voice."
              }
            } else {
              runCatching { lkRoom.localParticipant.setCameraEnabled(false) }
              camEnabled = false
            }

            findRemoteVideoTrack(lkRoom, quality)?.let { remoteVideoTrack = it }
          }
        }
      } catch (tce: TimeoutCancellationException) {
        Log.e(TAG, "LiveKit timed out at: $statusNote", tce)
        room?.disconnect()
        room?.release()
        room = null
        statusNote = "Timed out at: $statusNote"
        canRetryConnect = true
      } catch (ce: CancellationException) {
        throw ce
      } catch (e: Throwable) {
        Log.e(TAG, "LiveKit connect failed", e)
        room?.disconnect()
        room?.release()
        room = null
        statusNote = "Connect failed: ${e.javaClass.simpleName}: ${e.message ?: "unknown"}"
        canRetryConnect = true
      }
    }
  }

  LaunchedEffect(call.callId, readyForConnect) {
    if (!readyForConnect || permissionsGranted) return@LaunchedEffect
    statusNote = "1/4 Checking permissions…"
    val hasAll = requiredPerms.all {
      ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
    }
    if (hasAll) {
      permissionsGranted = true
    } else {
      permLauncher.launch(requiredPerms)
    }
  }

  LaunchedEffect(call.callId, readyForConnect, permissionsGranted) {
    if (readyForConnect && permissionsGranted && connectJob == null && room == null) {
      beginLiveKitConnect()
    }
  }

  // Call elapsed timer
  LaunchedEffect(call.callId, call.phase) {
    if (call.phase != "CONNECTED") return@LaunchedEffect
    while (true) {
      delay(1000)
      elapsedSeconds += 1
    }
  }

  fun changeQuality(nextKey: String) {
    showQualityMenu = false
    val r = room ?: run {
      quality = nextKey
      return
    }
    if (nextKey == "AUDIO_ONLY") {
      applyCameraPresetSafely(r, "AUDIO_ONLY")
      return
    }
    val hasCam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    if (!hasCam) {
      pendingQualityAfterCamGrant = nextKey
      cameraPermLauncher.launch(Manifest.permission.CAMERA)
      return
    }
    applyCameraPresetSafely(r, nextKey)
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(CallCanvasBg),
  ) {
    // Full-Bleed Remote Video or Modern Pulsing Voice Stage
    val activeRoom = room
    val rTrack = remoteVideoTrack
    if (activeRoom != null && rTrack != null) {
      LiveKitVideoView(
        room = activeRoom,
        videoTrack = rTrack,
        mirror = false,
        fitContain = fitRemoteContain,
        modifier = Modifier.fillMaxSize(),
      )
    } else {
      Box(
        modifier = Modifier
          .fillMaxSize()
          .background(
            Brush.verticalGradient(
              listOf(Color(0xFF140D1D), CallCanvasBg, Color(0xFF0D1323))
            )
          )
          .padding(24.dp),
        contentAlignment = Alignment.Center,
      ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
          PulsingAvatarStage(
            name = call.otherName,
            photoUrl = resolveMediaUrl(call.otherPhoto),
            subtitle = when (call.phase) {
              "RINGING" -> "Ringing ${call.otherName}…"
              "CONNECTING" -> statusNote
              else -> "Voice call connected · ${formatDuration(elapsedSeconds)}"
            },
            pulseActive = call.phase != "CONNECTED",
          )
          if (canRetryConnect) {
            Spacer(Modifier.height(18.dp))
            Button(
              onClick = {
                connectJob = null
                beginLiveKitConnect()
              },
              shape = RoundedCornerShape(50),
              colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
            ) {
              Text("Retry Connection", color = Color.White, fontWeight = FontWeight.Bold)
            }
          }
        }
      }
    }

    // Floating Local Picture-in-Picture Camera Tile (with integrated quick Flip button)
    val lTrack = localVideoTrack
    if (activeRoom != null && lTrack != null && camEnabled) {
      Box(
        modifier = Modifier
          .align(Alignment.BottomEnd)
          .navigationBarsPadding()
          .padding(end = 16.dp, bottom = 104.dp)
          .size(width = 108.dp, height = 156.dp)
          .clip(RoundedCornerShape(20.dp))
          .border(1.5.dp, Color.White.copy(alpha = 0.25f), RoundedCornerShape(20.dp))
          .background(Color.Black),
      ) {
        LiveKitVideoView(
          room = activeRoom,
          videoTrack = lTrack,
          mirror = isFrontCamera,
          fitContain = false,
          modifier = Modifier.fillMaxSize(),
        )
        // Quick Flip Camera micro button on PiP tile
        Surface(
          shape = CircleShape,
          color = Color.Black.copy(alpha = 0.55f),
          modifier = Modifier
            .align(Alignment.TopEnd)
            .padding(6.dp)
            .size(28.dp)
            .clickable {
              runCatching {
                localVideoTrack?.switchCamera()
                isFrontCamera = !isFrontCamera
              }
            },
        ) {
          Box(contentAlignment = Alignment.Center) {
            Icon(
              Icons.Filled.Cameraswitch,
              contentDescription = "Flip Camera",
              tint = Color.White,
              modifier = Modifier.size(15.dp),
            )
          }
        }
        // "You" + muted micro pill
        Surface(
          shape = RoundedCornerShape(50),
          color = Color.Black.copy(alpha = 0.55f),
          modifier = Modifier
            .align(Alignment.BottomStart)
            .padding(6.dp),
        ) {
          Row(
            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(3.dp),
          ) {
            Text("You", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Medium)
            if (micMuted) {
              Icon(
                Icons.Filled.MicOff,
                contentDescription = null,
                tint = Color(0xFFF87171),
                modifier = Modifier.size(10.dp),
              )
            }
          }
        }
      }
    }

    // Floating Frosted Top HUD Bar (Google Meet / Zoom style)
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .align(Alignment.TopCenter)
        .statusBarsPadding()
        .padding(horizontal = 14.dp, vertical = 10.dp),
      verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        // Left Identity + Timer + Privacy Glass Pill
        Surface(
          shape = RoundedCornerShape(22.dp),
          color = CallGlassSurface,
          border = BorderStroke(1.dp, CallGlassBorder),
          modifier = Modifier.weight(1f, fill = false),
        ) {
          Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
            Row(
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.spacedBy(7.dp),
            ) {
              Box(
                modifier = Modifier
                  .size(8.dp)
                  .clip(CircleShape)
                  .background(if (call.phase == "CONNECTED") SparkGreen else SparkAmber),
              )
              Text(
                call.otherName,
                color = Color.White,
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
              )
              Surface(
                shape = RoundedCornerShape(50),
                color = Color.White.copy(alpha = 0.14f),
              ) {
                Text(
                  text = if (call.phase == "CONNECTED") {
                    formatDuration(elapsedSeconds)
                  } else {
                    call.phase.lowercase().replaceFirstChar { it.uppercase() }
                  },
                  color = Color.White,
                  fontSize = 11.sp,
                  fontWeight = FontWeight.Medium,
                  modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
                )
              }
            }
            Spacer(Modifier.height(2.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
              Icon(
                Icons.Filled.Shield,
                contentDescription = null,
                tint = SparkGreen,
                modifier = Modifier.size(11.dp),
              )
              Spacer(Modifier.width(4.dp))
              val rateInfo = if (call.role == "CALLER") {
                if (call.isPremium) {
                  " · Premium (Free)"
                } else {
                  " · ${call.coinsPerMinute}c/min" + (call.coinBalance?.let { " · $it left" } ?: "")
                }
              } else {
                " · Free to answer"
              }
              Text(
                "Not recorded$rateInfo",
                color = Color.White.copy(alpha = 0.72f),
                fontSize = 10.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
              )
            }
          }
        }

        Spacer(Modifier.width(8.dp))

        // Right Quality Pill + Safety Button
        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          Box {
            Surface(
              shape = RoundedCornerShape(50),
              color = CallGlassSurface,
              border = BorderStroke(1.dp, CallGlassBorder),
              modifier = Modifier.clickable(enabled = !switchingQuality) {
                showQualityMenu = true
              },
            ) {
              Row(
                modifier = Modifier.padding(horizontal = 11.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Icon(
                  Icons.Filled.Tune,
                  contentDescription = "Video quality",
                  tint = SparkPink,
                  modifier = Modifier.size(14.dp),
                )
                Spacer(Modifier.width(4.dp))
                Text(
                  if (switchingQuality) "…" else presetFor(quality).shortLabel,
                  color = Color.White,
                  fontSize = 12.sp,
                  fontWeight = FontWeight.SemiBold,
                )
              }
            }
            DropdownMenu(
              expanded = showQualityMenu,
              onDismissRequest = { showQualityMenu = false },
            ) {
              QUALITY_PRESETS.forEach { preset ->
                DropdownMenuItem(
                  text = {
                    Column {
                      Text(
                        preset.label,
                        fontWeight = if (quality == preset.key) FontWeight.Bold else FontWeight.Medium,
                        color = if (quality == preset.key) SparkPink else SparkSlate900,
                        fontSize = 13.sp,
                      )
                      Text(
                        preset.description,
                        color = Color(0xFF64748B),
                        fontSize = 11.sp,
                      )
                    }
                  },
                  onClick = { changeQuality(preset.key) },
                )
              }
            }
          }

          Surface(
            shape = CircleShape,
            color = CallControlMutedBg,
            border = BorderStroke(1.dp, CallControlMutedBorder),
            modifier = Modifier
              .size(36.dp)
              .clickable { showBlockConfirm = true },
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                Icons.Filled.Report,
                contentDescription = "Report and Block",
                tint = Color(0xFFFCA5A5),
                modifier = Modifier.size(17.dp),
              )
            }
          }
        }
      }

      if (partnerBanner != null) {
        Surface(
          shape = RoundedCornerShape(50),
          color = CallGlassSurface,
          border = BorderStroke(1.dp, CallGlassBorder),
          modifier = Modifier.align(Alignment.CenterHorizontally),
        ) {
          Text(
            text = partnerBanner ?: "",
            color = Color.White,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
          )
        }
      }

      if (lowBalanceWarning != null) {
        Surface(
          shape = RoundedCornerShape(50),
          color = SparkAmber,
          modifier = Modifier.align(Alignment.CenterHorizontally),
        ) {
          Text(
            text = lowBalanceWarning,
            color = SparkSlate900,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
          )
        }
      }

      if (mediaNotice != null) {
        Surface(
          shape = RoundedCornerShape(14.dp),
          color = SparkRed.copy(alpha = 0.9f),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Text(
            text = mediaNotice ?: "",
            color = Color.White,
            fontSize = 12.sp,
            fontWeight = FontWeight.Medium,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
          )
        }
      }
    }

    // Floating Google Meet / Zoom-Style Pill Control Dock
    Box(
      modifier = Modifier
        .fillMaxWidth()
        .align(Alignment.BottomCenter)
        .navigationBarsPadding()
        .padding(horizontal = 16.dp, vertical = 20.dp),
      contentAlignment = Alignment.Center,
    ) {
      Surface(
        shape = RoundedCornerShape(38.dp),
        color = CallGlassSurface,
        border = BorderStroke(1.dp, CallGlassBorder),
        shadowElevation = 12.dp,
      ) {
        Row(
          modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
          horizontalArrangement = Arrangement.spacedBy(10.dp),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          // Mute / Unmute Mic
          Surface(
            shape = CircleShape,
            color = if (micMuted) CallControlMutedBg else Color.White.copy(alpha = 0.12f),
            border = if (micMuted) BorderStroke(1.dp, CallControlMutedBorder) else null,
            modifier = Modifier
              .size(48.dp)
              .clickable {
                val r = room ?: return@clickable
                val nextMuted = !micMuted
                scope.launch {
                  try {
                    r.localParticipant.setMicrophoneEnabled(!nextMuted)
                    micMuted = nextMuted
                    if (!nextMuted) mediaNotice = null
                  } catch (e: Throwable) {
                    micMuted = true
                    mediaNotice = "Could not unmute mic: ${e.message ?: "check permissions"}"
                  }
                }
              },
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                if (micMuted) Icons.Filled.MicOff else Icons.Filled.Mic,
                contentDescription = "Microphone",
                tint = if (micMuted) Color(0xFFFCA5A5) else Color.White,
                modifier = Modifier.size(22.dp),
              )
            }
          }

          // Camera On / Off
          Surface(
            shape = CircleShape,
            color = if (!camEnabled) CallControlMutedBg else Color.White.copy(alpha = 0.12f),
            border = if (!camEnabled) BorderStroke(1.dp, CallControlMutedBorder) else null,
            modifier = Modifier
              .size(48.dp)
              .clickable(enabled = !switchingQuality) {
                val r = room ?: return@clickable
                if (camEnabled) {
                  scope.launch {
                    localVideoTrack = null
                    runCatching { r.localParticipant.setCameraEnabled(false) }
                    camEnabled = false
                  }
                } else {
                  val targetQuality = if (quality == "AUDIO_ONLY") "DATA_SAVER" else quality
                  val hasCam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                  if (!hasCam) {
                    pendingQualityAfterCamGrant = targetQuality
                    cameraPermLauncher.launch(Manifest.permission.CAMERA)
                  } else {
                    applyCameraPresetSafely(r, targetQuality)
                  }
                }
              },
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                if (camEnabled) Icons.Filled.Videocam else Icons.Filled.VideocamOff,
                contentDescription = "Camera",
                tint = if (!camEnabled) Color(0xFFFCA5A5) else Color.White,
                modifier = Modifier.size(22.dp),
              )
            }
          }

          // Speakerphone / Earpiece Toggle
          Surface(
            shape = CircleShape,
            color = if (speakerOn) Color.White else Color.White.copy(alpha = 0.12f),
            modifier = Modifier
              .size(48.dp)
              .clickable {
                val next = !speakerOn
                speakerOn = next
                setSpeakerOutput(context, room, next)
              },
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                if (speakerOn) Icons.AutoMirrored.Filled.VolumeUp else Icons.Filled.Hearing,
                contentDescription = if (speakerOn) "Speaker On" else "Earpiece",
                tint = if (speakerOn) Color(0xFF0F172A) else Color.White,
                modifier = Modifier.size(22.dp),
              )
            }
          }

          // Fit / Fill toggle when remote video is visible
          if (rTrack != null) {
            Surface(
              shape = CircleShape,
              color = if (fitRemoteContain) Color.White.copy(alpha = 0.25f) else Color.White.copy(alpha = 0.12f),
              modifier = Modifier
                .size(48.dp)
                .clickable { fitRemoteContain = !fitRemoteContain },
            ) {
              Box(contentAlignment = Alignment.Center) {
                Icon(
                  Icons.Filled.AspectRatio,
                  contentDescription = "Toggle Fit or Fill",
                  tint = Color.White,
                  modifier = Modifier.size(21.dp),
                )
              }
            }
          }

          // Wide Google Meet / Zoom-Style Pill End Call Button
          Surface(
            shape = RoundedCornerShape(24.dp),
            color = SparkRed,
            shadowElevation = 6.dp,
            modifier = Modifier
              .width(70.dp)
              .height(48.dp)
              .clickable { onEndCall() },
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                Icons.Filled.CallEnd,
                contentDescription = "End Call",
                tint = Color.White,
                modifier = Modifier.size(24.dp),
              )
            }
          }
        }
      }
    }
  }

  // 1-Tap In-Call Safety Block & Report Confirmation
  if (showBlockConfirm) {
    AlertDialog(
      onDismissRequest = { showBlockConfirm = false },
      title = { Text("End call, report & block?", fontWeight = FontWeight.Bold) },
      text = {
        Text("This immediately ends the call, submits a safety report, and blocks ${call.otherName} from contacting you again.")
      },
      confirmButton = {
        Button(
          colors = ButtonDefaults.buttonColors(containerColor = SparkRed),
          onClick = {
            showBlockConfirm = false
            scope.launch {
              repository.reportUser(call.otherUserId, "INAPPROPRIATE_CONTENT", "Reported during voice/video call")
              repository.blockUser(call.otherUserId)
              onBlockedAndEnded()
            }
          },
        ) {
          Text("End & Block")
        }
      },
      dismissButton = {
        TextButton(onClick = { showBlockConfirm = false }) { Text("Cancel") }
      },
    )
  }
}
