package com.spark.dating.ui.call

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import android.view.WindowManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.CallEnd
import androidx.compose.material.icons.filled.Cameraswitch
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
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import coil3.compose.AsyncImage
import com.spark.dating.data.ApiResult
import com.spark.dating.data.IncomingCallEvent
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.resolveMediaUrl
import com.spark.dating.ui.theme.SparkAmber
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkRose
import com.spark.dating.ui.theme.SparkSky
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import io.livekit.android.LiveKit
import io.livekit.android.RoomOptions
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.renderer.SurfaceViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.room.participant.VideoTrackPublishDefaults
import io.livekit.android.room.track.LocalVideoTrack
import io.livekit.android.room.track.LocalVideoTrackOptions
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.VideoCaptureParameter
import io.livekit.android.room.track.VideoEncoding
import io.livekit.android.room.track.VideoTrack
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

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
  val width: Int,
  val height: Int,
  val fps: Int,
  val maxBitrate: Int,
)

private val QUALITY_PRESETS = listOf(
  VideoQualityPreset("DATA_SAVER", "360p", "Data Saver (360p · Default)", 640, 360, 20, 300_000),
  VideoQualityPreset("STANDARD", "480p", "Standard (480p)", 854, 480, 24, 650_000),
  VideoQualityPreset("HD", "720p", "High Quality (720p · Wi-Fi)", 1280, 720, 30, 1_500_000),
  VideoQualityPreset("AUDIO_ONLY", "Audio", "Audio Only (Min Data)", 0, 0, 0, 0),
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

@Composable
fun IncomingCallOverlay(
  incoming: IncomingCallEvent,
  onAcceptAudio: () -> Unit,
  onAcceptVideo: () -> Unit,
  onDecline: () -> Unit,
) {
  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xE60F172A))
      .statusBarsPadding()
      .navigationBarsPadding()
      .padding(24.dp),
    contentAlignment = Alignment.Center,
  ) {
    Card(
      shape = RoundedCornerShape(28.dp),
      colors = CardDefaults.cardColors(containerColor = Color.White),
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        Surface(
          shape = RoundedCornerShape(50),
          color = SparkPinkSoft,
        ) {
          Text(
            text = if (incoming.mode == "VIDEO") "Incoming Video Call" else "Incoming Voice Call",
            color = SparkPink,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
          )
        }

        val photoUrl = resolveMediaUrl(incoming.callerPhoto)
        Box(
          modifier = Modifier
            .size(96.dp)
            .clip(CircleShape)
            .background(SparkPinkSoft),
          contentAlignment = Alignment.Center,
        ) {
          if (photoUrl != null) {
            AsyncImage(
              model = photoUrl,
              contentDescription = incoming.callerName,
              contentScale = ContentScale.Crop,
              modifier = Modifier.fillMaxSize(),
            )
          } else {
            Icon(
              Icons.Filled.Person,
              contentDescription = null,
              tint = SparkPink,
              modifier = Modifier.size(44.dp),
            )
          }
        }

        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
          Text(
            incoming.callerName,
            fontSize = 22.sp,
            fontWeight = FontWeight.ExtraBold,
            color = SparkSlate900,
          )
          if (incoming.callerVerified) {
            Icon(
              Icons.Filled.Verified,
              contentDescription = "Verified",
              tint = SparkSky,
              modifier = Modifier.size(20.dp),
            )
          }
        }

        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(
            Icons.Filled.Shield,
            contentDescription = null,
            tint = SparkGreen,
            modifier = Modifier.size(15.dp),
          )
          Spacer(Modifier.width(5.dp))
          Text(
            "Private live call · Not recorded · Free to answer",
            fontSize = 12.sp,
            color = SparkSlate500,
            textAlign = TextAlign.Center,
          )
        }

        Spacer(Modifier.height(6.dp))

        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceEvenly,
        ) {
          Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Surface(
              shape = CircleShape,
              color = SparkRed,
              modifier = Modifier
                .size(58.dp)
                .clickable { onDecline() },
            ) {
              Box(contentAlignment = Alignment.Center) {
                Icon(Icons.Filled.CallEnd, contentDescription = "Decline", tint = Color.White)
              }
            }
            Spacer(Modifier.height(4.dp))
            Text("Decline", fontSize = 12.sp, color = SparkSlate500)
          }

          Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Surface(
              shape = CircleShape,
              color = SparkGreen,
              modifier = Modifier
                .size(58.dp)
                .clickable { onAcceptAudio() },
            ) {
              Box(contentAlignment = Alignment.Center) {
                Icon(Icons.Filled.Call, contentDescription = "Answer Audio", tint = Color.White)
              }
            }
            Spacer(Modifier.height(4.dp))
            Text("Audio", fontSize = 12.sp, color = SparkSlate500)
          }

          if (incoming.mode == "VIDEO") {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
              Surface(
                shape = CircleShape,
                color = SparkPink,
                modifier = Modifier
                  .size(58.dp)
                  .clickable { onAcceptVideo() },
              ) {
                Box(contentAlignment = Alignment.Center) {
                  Icon(Icons.Filled.Videocam, contentDescription = "Answer Video", tint = Color.White)
                }
              }
              Spacer(Modifier.height(4.dp))
              Text("Video", fontSize = 12.sp, color = SparkSlate500)
            }
          }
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

  var room by remember { mutableStateOf<Room?>(null) }
  var remoteVideoTrack by remember { mutableStateOf<VideoTrack?>(null) }
  var localVideoTrack by remember { mutableStateOf<LocalVideoTrack?>(null) }
  var micMuted by remember { mutableStateOf(false) }
  var camEnabled by remember { mutableStateOf(call.mode == "VIDEO" && call.initialQuality != "AUDIO_ONLY") }
  var quality by remember { mutableStateOf(call.initialQuality) }
  var showQualityMenu by remember { mutableStateOf(false) }
  var showBlockConfirm by remember { mutableStateOf(false) }
  var elapsedSeconds by remember { mutableIntStateOf(0) }
  var permissionsGranted by remember { mutableStateOf(false) }
  var connectAttempted by remember { mutableStateOf(false) }

  // Keep screen awake during active call (Google Play & UX best practice)
  DisposableEffect(Unit) {
    val window = context.findActivity()?.window
    window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    onDispose {
      window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      room?.disconnect()
      room?.release()
      room = null
    }
  }

  // Runtime permission request (only when joining/starting a call — never at app launch)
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

  LaunchedEffect(call.phase) {
    if (call.phase != "CONNECTING") return@LaunchedEffect
    val hasAll = requiredPerms.all {
      ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
    }
    if (hasAll) {
      permissionsGranted = true
    } else {
      permLauncher.launch(requiredPerms)
    }
  }

  // Connect to LiveKit once permissions are granted & phase == CONNECTING
  LaunchedEffect(call.phase, permissionsGranted) {
    if (call.phase != "CONNECTING" || !permissionsGranted || connectAttempted) return@LaunchedEffect
    connectAttempted = true

    when (val tokenRes = repository.getCallToken(call.conversationId, call.roomName, call.mode, call.role)) {
      is ApiResult.Error -> {
        onErrorAndClose(tokenRes.message, tokenRes.statusCode == 402 || tokenRes.errorCode == "INSUFFICIENT_COINS")
      }
      is ApiResult.Success -> {
        val data = tokenRes.data
        quality = data.videoCallQuality
        val preset = presetFor(data.videoCallQuality)
        val wantVideo = call.mode == "VIDEO" &&
          preset.key != "AUDIO_ONLY" &&
          ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

        try {
          val captureParams = if (preset.width > 0) {
            VideoCaptureParameter(preset.width, preset.height, preset.fps)
          } else {
            VideoCaptureParameter(640, 360, 20)
          }
          val encoding = if (preset.maxBitrate > 0) {
            VideoEncoding(preset.maxBitrate, preset.fps)
          } else {
            VideoEncoding(300_000, 20)
          }

          val lkRoom = LiveKit.create(
            appContext = context.applicationContext,
            options = RoomOptions(
              adaptiveStream = true,
              dynacast = true,
              videoTrackCaptureDefaults = LocalVideoTrackOptions(captureParams = captureParams),
              videoTrackPublishDefaults = VideoTrackPublishDefaults(videoEncoding = encoding),
            ),
          )
          room = lkRoom

          // Listen for remote video tracks
          scope.launch {
            lkRoom.events.collect { event ->
              when (event) {
                is RoomEvent.TrackSubscribed -> {
                  val t = event.track
                  if (t is VideoTrack) {
                    remoteVideoTrack = t
                  }
                }
                is RoomEvent.TrackUnsubscribed -> {
                  if (event.track == remoteVideoTrack) {
                    remoteVideoTrack = null
                  }
                }
                else -> Unit
              }
            }
          }

          lkRoom.connect(data.url, data.token)
          lkRoom.localParticipant.setMicrophoneEnabled(true)
          micMuted = false

          if (wantVideo) {
            lkRoom.localParticipant.setCameraEnabled(true)
            camEnabled = true
            val pub = lkRoom.localParticipant.getTrackPublication(Track.Source.CAMERA)
            localVideoTrack = pub?.track as? LocalVideoTrack
          } else {
            lkRoom.localParticipant.setCameraEnabled(false)
            camEnabled = false
          }

          // Pick up any already-published remote video track
          lkRoom.remoteParticipants.values.forEach { p ->
            val pub = p.getTrackPublication(Track.Source.CAMERA)
            val vt = pub?.track as? VideoTrack
            if (vt != null) remoteVideoTrack = vt
          }

          onConnected()
        } catch (e: Exception) {
          onErrorAndClose(e.message ?: "Failed to connect to LiveKit call.", false)
        }
      }
    }
  }

  // Call elapsed timer
  LaunchedEffect(call.phase) {
    if (call.phase != "CONNECTED") return@LaunchedEffect
    while (true) {
      delay(1000)
      elapsedSeconds += 1
    }
  }

  fun changeQuality(nextKey: String) {
    showQualityMenu = false
    quality = nextKey
    val r = room ?: return
    val preset = presetFor(nextKey)
    scope.launch {
      if (nextKey == "AUDIO_ONLY") {
        runCatching { r.localParticipant.setCameraEnabled(false) }
        camEnabled = false
        localVideoTrack = null
      } else {
        val hasCam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (!hasCam) return@launch
        runCatching {
          if (!camEnabled) {
            r.localParticipant.setCameraEnabled(true)
            camEnabled = true
          }
          val pub = r.localParticipant.getTrackPublication(Track.Source.CAMERA)
          val track = pub?.track as? LocalVideoTrack
          track?.restartTrack(
            LocalVideoTrackOptions(
              captureParams = VideoCaptureParameter(preset.width, preset.height, preset.fps),
            )
          )
          localVideoTrack = track
        }
      }
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFF0F172A)),
  ) {
    // Remote Video or Voice Avatar Fallback
    val activeRoom = room
    val rTrack = remoteVideoTrack
    if (activeRoom != null && rTrack != null) {
      AndroidView(
        factory = { ctx ->
          SurfaceViewRenderer(ctx).also { renderer ->
            activeRoom.initVideoRenderer(renderer)
            rTrack.addRenderer(renderer)
          }
        },
        update = { renderer ->
          rTrack.removeRenderer(renderer)
          rTrack.addRenderer(renderer)
        },
        onRelease = { renderer ->
          rTrack.removeRenderer(renderer)
          renderer.release()
        },
        modifier = Modifier.fillMaxSize(),
      )
    } else {
      Column(
        modifier = Modifier
          .fillMaxSize()
          .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
      ) {
        val photo = resolveMediaUrl(call.otherPhoto)
        Box(
          modifier = Modifier
            .size(120.dp)
            .clip(CircleShape)
            .background(Brush.linearGradient(listOf(SparkPink, SparkRose))),
          contentAlignment = Alignment.Center,
        ) {
          if (photo != null) {
            AsyncImage(
              model = photo,
              contentDescription = call.otherName,
              contentScale = ContentScale.Crop,
              modifier = Modifier.fillMaxSize(),
            )
          } else {
            Icon(
              Icons.Filled.Person,
              contentDescription = null,
              tint = Color.White,
              modifier = Modifier.size(54.dp),
            )
          }
        }
        Spacer(Modifier.height(16.dp))
        Text(
          call.otherName,
          color = Color.White,
          fontSize = 24.sp,
          fontWeight = FontWeight.Bold,
        )
        Spacer(Modifier.height(6.dp))
        Text(
          text = when (call.phase) {
            "RINGING" -> "Ringing…"
            "CONNECTING" -> "Connecting encrypted call…"
            else -> "Voice connected · ${formatDuration(elapsedSeconds)}"
          },
          color = Color.White.copy(alpha = 0.78f),
          fontSize = 14.sp,
        )
      }
    }

    // Local Picture-in-Picture Camera Preview
    val lTrack = localVideoTrack
    if (activeRoom != null && lTrack != null && camEnabled) {
      Box(
        modifier = Modifier
          .align(Alignment.BottomEnd)
          .navigationBarsPadding()
          .padding(end = 16.dp, bottom = 112.dp)
          .size(width = 104.dp, height = 148.dp)
          .clip(RoundedCornerShape(16.dp))
          .background(Color.Black),
      ) {
        AndroidView(
          factory = { ctx ->
            SurfaceViewRenderer(ctx).also { renderer ->
              activeRoom.initVideoRenderer(renderer)
              renderer.setZOrderMediaOverlay(true)
              lTrack.addRenderer(renderer)
            }
          },
          update = { renderer ->
            lTrack.removeRenderer(renderer)
            lTrack.addRenderer(renderer)
          },
          onRelease = { renderer ->
            lTrack.removeRenderer(renderer)
            renderer.release()
          },
          modifier = Modifier.fillMaxSize(),
        )
      }
    }

    // Top Header Bar (Timer, Not Recorded Badge, Quality Switcher, 1-Tap Report & Block)
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .align(Alignment.TopCenter)
        .background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.72f), Color.Transparent)))
        .statusBarsPadding()
        .padding(horizontal = 16.dp, vertical = 12.dp),
    ) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(call.otherName, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            Surface(shape = RoundedCornerShape(50), color = Color.White.copy(alpha = 0.18f)) {
              Text(
                text = if (call.phase == "CONNECTED") formatDuration(elapsedSeconds) else call.phase.lowercase().replaceFirstChar { it.uppercase() },
                color = Color.White,
                fontSize = 11.sp,
                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
              )
            }
          }
          Spacer(Modifier.height(3.dp))
          Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Shield, contentDescription = null, tint = SparkGreen, modifier = Modifier.size(13.dp))
            Spacer(Modifier.width(4.dp))
            val rateInfo = if (call.role == "CALLER") {
              if (call.isPremium) " · Premium (Free)" else " · ${call.coinsPerMinute}c/min" + (call.coinBalance?.let { " · Bal: $it" } ?: "")
            } else {
              " · Free to answer"
            }
            Text("Not recorded$rateInfo", color = Color.White.copy(alpha = 0.8f), fontSize = 11.sp)
          }
        }

        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
          Box {
            Surface(
              shape = RoundedCornerShape(50),
              color = Color.White.copy(alpha = 0.18f),
              modifier = Modifier.clickable { showQualityMenu = true },
            ) {
              Row(
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Icon(Icons.Filled.Tune, contentDescription = "Quality", tint = Color.White, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text(presetFor(quality).shortLabel, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
              }
            }
            DropdownMenu(expanded = showQualityMenu, onDismissRequest = { showQualityMenu = false }) {
              QUALITY_PRESETS.forEach { preset ->
                DropdownMenuItem(
                  text = {
                    Text(
                      preset.label,
                      fontWeight = if (quality == preset.key) FontWeight.Bold else FontWeight.Normal,
                      color = if (quality == preset.key) SparkPink else SparkSlate900,
                    )
                  },
                  onClick = { changeQuality(preset.key) },
                )
              }
            }
          }

          IconButton(
            onClick = { showBlockConfirm = true },
            modifier = Modifier
              .size(36.dp)
              .clip(CircleShape)
              .background(SparkRed.copy(alpha = 0.3f)),
          ) {
            Icon(Icons.Filled.Report, contentDescription = "Report and Block", tint = Color(0xFFFCA5A5), modifier = Modifier.size(18.dp))
          }
        }
      }

      if (lowBalanceWarning != null) {
        Spacer(Modifier.height(8.dp))
        Surface(
          shape = RoundedCornerShape(12.dp),
          color = SparkAmber,
          modifier = Modifier.fillMaxWidth(),
        ) {
          Text(
            text = lowBalanceWarning,
            color = SparkSlate900,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
          )
        }
      }
    }

    // Bottom Call Action Controls
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .align(Alignment.BottomCenter)
        .background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.85f))))
        .navigationBarsPadding()
        .padding(horizontal = 24.dp, vertical = 22.dp),
      horizontalArrangement = Arrangement.SpaceEvenly,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      // Mute / Unmute Mic
      Surface(
        shape = CircleShape,
        color = if (micMuted) Color.White else Color.White.copy(alpha = 0.18f),
        modifier = Modifier
          .size(54.dp)
          .clickable {
            val next = !micMuted
            scope.launch {
              runCatching { room?.localParticipant?.setMicrophoneEnabled(!next) }
              micMuted = next
            }
          },
      ) {
        Box(contentAlignment = Alignment.Center) {
          Icon(
            if (micMuted) Icons.Filled.MicOff else Icons.Filled.Mic,
            contentDescription = "Microphone",
            tint = if (micMuted) SparkSlate900 else Color.White,
          )
        }
      }

      // Camera On / Off
      Surface(
        shape = CircleShape,
        color = if (!camEnabled) Color.White else Color.White.copy(alpha = 0.18f),
        modifier = Modifier
          .size(54.dp)
          .clickable {
            val next = !camEnabled
            if (next && quality == "AUDIO_ONLY") {
              changeQuality("DATA_SAVER")
            } else {
              scope.launch {
                runCatching { room?.localParticipant?.setCameraEnabled(next) }
                camEnabled = next
                if (next) {
                  val pub = room?.localParticipant?.getTrackPublication(Track.Source.CAMERA)
                  localVideoTrack = pub?.track as? LocalVideoTrack
                } else {
                  localVideoTrack = null
                }
              }
            }
          },
      ) {
        Box(contentAlignment = Alignment.Center) {
          Icon(
            if (camEnabled) Icons.Filled.Videocam else Icons.Filled.VideocamOff,
            contentDescription = "Camera",
            tint = if (!camEnabled) SparkSlate900 else Color.White,
          )
        }
      }

      // Flip Camera
      Surface(
        shape = CircleShape,
        color = Color.White.copy(alpha = 0.18f),
        modifier = Modifier
          .size(54.dp)
          .clickable(enabled = camEnabled && localVideoTrack != null) {
            runCatching { localVideoTrack?.switchCamera() }
          },
      ) {
        Box(contentAlignment = Alignment.Center) {
          Icon(
            Icons.Filled.Cameraswitch,
            contentDescription = "Flip Camera",
            tint = if (camEnabled) Color.White else Color.White.copy(alpha = 0.4f),
          )
        }
      }

      // End Call
      Surface(
        shape = CircleShape,
        color = SparkRed,
        modifier = Modifier
          .size(62.dp)
          .clickable { onEndCall() },
      ) {
        Box(contentAlignment = Alignment.Center) {
          Icon(Icons.Filled.CallEnd, contentDescription = "End Call", tint = Color.White, modifier = Modifier.size(28.dp))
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
