package com.spark.dating.ui.discover

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.MonetizationOn
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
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
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.spark.dating.data.ApiResult
import com.spark.dating.data.CandidateDto
import com.spark.dating.data.MatchOtherUserDto
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.VideoCallUserDto
import com.spark.dating.data.WalletSummaryDto
import com.spark.dating.data.resolveMediaUrl
import com.spark.dating.ui.theme.SparkAmber
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkEmerald
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkRose
import com.spark.dating.ui.theme.SparkSky
import com.spark.dating.ui.theme.SparkSlate100
import com.spark.dating.ui.theme.SparkSlate200
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkSurface
import com.spark.dating.ui.theme.SparkViolet
import kotlinx.coroutines.launch
import kotlin.math.abs

private enum class DiscoverView(val label: String) {
  DECK("Discover"),
  VIDEO_CALL("Video Call"),
}

private data class MatchCelebration(
  val conversationId: String,
  val otherUser: MatchOtherUserDto,
)

private data class MessageRequestTarget(
  val otherUser: MatchOtherUserDto,
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun DiscoverScreen(
  repository: SparkRepository,
  wallet: WalletSummaryDto,
  onWalletRefresh: () -> Unit,
  onOpenWallet: () -> Unit,
  onOpenSettings: () -> Unit,
  onOpenChat: (conversationId: String, otherUser: MatchOtherUserDto) -> Unit,
  onStartVideoCall: (conversationId: String, otherUser: MatchOtherUserDto) -> Unit = { _, _ -> },
) {
  val scope = rememberCoroutineScope()
  val socketManager = repository.socketManager
  val onlineUsers by socketManager.onlineUsers.collectAsState()
  var activeView by remember { mutableStateOf(DiscoverView.DECK) }

  var candidates by remember { mutableStateOf<List<CandidateDto>>(emptyList()) }
  var loading by remember { mutableStateOf(true) }

  var videoUsers by remember { mutableStateOf<List<VideoCallUserDto>>(emptyList()) }
  var videoLoading by remember { mutableStateOf(false) }
  var callingUserId by remember { mutableStateOf<String?>(null) }

  var swiping by remember { mutableStateOf(false) }
  var boosting by remember { mutableStateOf(false) }
  var statusMessage by remember { mutableStateOf<String?>(null) }
  var errorMessage by remember { mutableStateOf<String?>(null) }
  var insufficientCoinsPrompt by remember { mutableStateOf<String?>(null) }
  var matchCelebration by remember { mutableStateOf<MatchCelebration?>(null) }

  // Direct Message Request modal state
  var messageTarget by remember { mutableStateOf<MessageRequestTarget?>(null) }
  var messageDraft by remember { mutableStateOf("") }
  var messageSending by remember { mutableStateOf(false) }
  var messageError by remember { mutableStateOf<String?>(null) }

  fun loadCandidates() {
    scope.launch {
      loading = true
      errorMessage = null
      when (val res = repository.getDiscover()) {
        is ApiResult.Success -> candidates = res.data.candidates
        is ApiResult.Error -> errorMessage = res.message
      }
      loading = false
    }
  }

  fun loadVideoUsers() {
    scope.launch {
      videoLoading = true
      errorMessage = null
      when (val res = repository.getVideoCallUsers()) {
        is ApiResult.Success -> {
          videoUsers = res.data.users
          if (res.data.users.isNotEmpty()) {
            socketManager.queryPresence(res.data.users.map { it.userId })
          }
        }
        is ApiResult.Error -> errorMessage = res.message
      }
      videoLoading = false
    }
  }

  fun startDirectVideoCall(user: VideoCallUserDto) {
    if (callingUserId != null) return
    val fallbackOther = MatchOtherUserDto(
      id = user.userId,
      displayName = user.displayName,
      city = user.city,
      bio = user.bio,
      isVerified = user.isVerified,
      photo = user.photo,
      lastActiveAt = user.lastActiveAt,
    )
    if (!user.conversationId.isNullOrBlank()) {
      onStartVideoCall(user.conversationId, fallbackOther)
      return
    }
    scope.launch {
      callingUserId = user.userId
      errorMessage = null
      when (val res = repository.prepareDirectVideoCall(user.userId)) {
        is ApiResult.Success -> {
          val convoId = res.data.conversationId
          val other = res.data.otherUser ?: fallbackOther
          if (!convoId.isNullOrBlank()) {
            videoUsers = videoUsers.map {
              if (it.userId == user.userId) it.copy(conversationId = convoId, isMatched = true) else it
            }
            onStartVideoCall(convoId, other)
          } else {
            errorMessage = "Could not start video call right now."
          }
        }
        is ApiResult.Error -> errorMessage = res.message
      }
      callingUserId = null
    }
  }

  LaunchedEffect(Unit) {
    loadCandidates()
  }

  LaunchedEffect(activeView) {
    when (activeView) {
      DiscoverView.DECK -> Unit
      DiscoverView.VIDEO_CALL -> loadVideoUsers()
    }
  }

  fun performSwipe(candidate: CandidateDto, type: String) {
    if (swiping) return
    scope.launch {
      swiping = true
      errorMessage = null
      statusMessage = null
      when (val res = repository.swipe(candidate.userId, type)) {
        is ApiResult.Success -> {
          candidates = candidates.filterNot { it.userId == candidate.userId }
          if (type == "SUPERLIKE") {
            onWalletRefresh()
          }
          if (res.data.match && !res.data.conversationId.isNullOrBlank()) {
            matchCelebration = MatchCelebration(
              conversationId = res.data.conversationId,
              otherUser = MatchOtherUserDto(
                id = candidate.userId,
                displayName = candidate.displayName,
                city = candidate.city,
                bio = candidate.bio,
                isVerified = candidate.isVerified,
                photo = candidate.photos.firstOrNull(),
              ),
            )
          }
          if (candidates.size <= 1) {
            val more = repository.getDiscover()
            if (more is ApiResult.Success) {
              val existingIds = candidates.map { it.userId }.toSet()
              candidates = candidates + more.data.candidates.filter { it.userId !in existingIds }
            }
          }
        }
        is ApiResult.Error -> {
          if (res.statusCode == 402 || res.errorCode == "INSUFFICIENT_COINS") {
            insufficientCoinsPrompt =
              "A Super Like costs ${wallet.pricing.superLikeCoinCost} coins. Top up your wallet to stand out!"
          } else {
            errorMessage = res.message
          }
        }
      }
      swiping = false
    }
  }

  fun submitMessageRequest() {
    val target = messageTarget ?: return
    val text = messageDraft.trim()
    if (text.isBlank() || messageSending) return
    scope.launch {
      messageSending = true
      messageError = null
      when (val res = repository.sendMessageRequest(target.otherUser.id, text)) {
        is ApiResult.Success -> {
          val convoId = res.data.conversationId
          candidates = candidates.filterNot { it.userId == target.otherUser.id }
          messageTarget = null
          messageDraft = ""
          onWalletRefresh()
          if (!convoId.isNullOrBlank()) {
            onOpenChat(convoId, target.otherUser)
          } else {
            statusMessage = "Message request sent to ${target.otherUser.displayName}!"
          }
        }
        is ApiResult.Error -> {
          if (res.statusCode == 402 || res.errorCode == "INSUFFICIENT_CREDITS") {
            messageTarget = null
            insufficientCoinsPrompt = res.message
          } else {
            messageError = res.message
          }
        }
      }
      messageSending = false
    }
  }

  fun triggerBoost() {
    if (boosting) return
    scope.launch {
      boosting = true
      errorMessage = null
      statusMessage = null
      when (val res = repository.boostProfile()) {
        is ApiResult.Success -> {
          statusMessage = "Profile boosted for ${wallet.pricing.boostDurationMinutes} minutes!"
          onWalletRefresh()
        }
        is ApiResult.Error -> {
          if (res.statusCode == 402 || res.errorCode == "INSUFFICIENT_COINS") {
            insufficientCoinsPrompt =
              "Boosting your profile costs ${wallet.pricing.boostCoinCost} coins. Top up via Google Play to get seen first!"
          } else {
            errorMessage = res.message
          }
        }
      }
      boosting = false
    }
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(SparkBg),
  ) {
    TopAppBar(
      title = {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Box(
            modifier = Modifier
              .size(30.dp)
              .clip(CircleShape)
              .background(Brush.linearGradient(listOf(SparkPink, SparkRose))),
            contentAlignment = Alignment.Center,
          ) {
            Icon(
              Icons.Filled.Favorite,
              contentDescription = null,
              tint = Color.White,
              modifier = Modifier.size(16.dp),
            )
          }
          Spacer(Modifier.width(8.dp))
          Text(
            "SparkLovo",
            fontWeight = FontWeight.Bold,
            color = SparkSlate900,
          )
        }
      },
      actions = {
        Surface(
          shape = RoundedCornerShape(50),
          color = if (wallet.isBoosted) SparkViolet else Color.White,
          border = BorderStroke(1.dp, if (wallet.isBoosted) SparkViolet else SparkSlate200),
          modifier = Modifier
            .padding(end = 6.dp)
            .clickable(enabled = !boosting) { triggerBoost() },
        ) {
          Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Icon(
              Icons.Filled.Bolt,
              contentDescription = "Boost Profile",
              tint = if (wallet.isBoosted) Color.White else SparkViolet,
              modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(4.dp))
            Text(
              if (wallet.isBoosted) "Boosted" else "Boost",
              fontSize = 12.sp,
              fontWeight = FontWeight.SemiBold,
              color = if (wallet.isBoosted) Color.White else SparkSlate900,
            )
          }
        }

        Surface(
          shape = RoundedCornerShape(50),
          color = SparkPinkSoft,
          border = BorderStroke(1.dp, SparkPink.copy(alpha = 0.25f)),
          modifier = Modifier
            .padding(end = 8.dp)
            .clickable { onOpenWallet() },
        ) {
          Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Icon(
              Icons.Filled.MonetizationOn,
              contentDescription = "Coins",
              tint = SparkAmber,
              modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(4.dp))
            Text(
              "${wallet.coinBalance}",
              fontSize = 12.sp,
              fontWeight = FontWeight.Bold,
              color = SparkSlate900,
            )
          }
        }

        IconButton(onClick = onOpenSettings) {
          Icon(
            Icons.Filled.Tune,
            contentDescription = "Discovery Filters",
            tint = SparkSlate500,
          )
        }
      },
      colors = TopAppBarDefaults.topAppBarColors(containerColor = SparkSurface),
    )

    // Segmented switcher: Discover | Video Call
    Surface(
      color = SparkSurface,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 16.dp, vertical = 8.dp)
          .clip(RoundedCornerShape(14.dp))
          .background(SparkSlate100)
          .padding(3.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
      ) {
        DiscoverView.entries.forEach { tab ->
          val selected = activeView == tab
          Surface(
            shape = RoundedCornerShape(11.dp),
            color = if (selected) SparkSurface else Color.Transparent,
            shadowElevation = if (selected) 1.dp else 0.dp,
            modifier = Modifier
              .weight(1f)
              .clickable { activeView = tab },
          ) {
            Row(
              modifier = Modifier.padding(vertical = 9.dp),
              horizontalArrangement = Arrangement.Center,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Icon(
                imageVector = if (tab == DiscoverView.DECK) Icons.Filled.Explore else Icons.Filled.Videocam,
                contentDescription = null,
                tint = if (selected) SparkPink else SparkSlate500,
                modifier = Modifier.size(16.dp),
              )
              Spacer(Modifier.width(6.dp))
              Text(
                text = tab.label,
                fontSize = 13.sp,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                color = if (selected) SparkPink else SparkSlate500,
              )
            }
          }
        }
      }
    }

    if (statusMessage != null) {
      Surface(
        color = SparkGreen.copy(alpha = 0.12f),
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 16.dp, vertical = 6.dp),
        shape = RoundedCornerShape(12.dp),
      ) {
        Text(
          statusMessage!!,
          color = SparkGreen,
          fontSize = 13.sp,
          fontWeight = FontWeight.Medium,
          modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
        )
      }
    }

    if (errorMessage != null) {
      Surface(
        color = SparkRed.copy(alpha = 0.1f),
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 16.dp, vertical = 6.dp),
        shape = RoundedCornerShape(12.dp),
      ) {
        Text(
          errorMessage!!,
          color = SparkRed,
          fontSize = 13.sp,
          modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
        )
      }
    }

    if (activeView == DiscoverView.VIDEO_CALL) {
      VideoCallListSection(
        users = videoUsers,
        onlineUsers = onlineUsers,
        loading = videoLoading,
        callingUserId = callingUserId,
        onRefresh = { loadVideoUsers() },
        onVideoCall = { startDirectVideoCall(it) },
      )
    } else {
      Box(
        modifier = Modifier
          .weight(1f)
          .fillMaxWidth()
          .padding(horizontal = 16.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
      ) {
        when {
          loading -> {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
              CircularProgressIndicator(color = SparkPink)
              Spacer(Modifier.height(12.dp))
              Text("Finding people near you…", color = SparkSlate500, fontSize = 14.sp)
            }
          }
          candidates.isEmpty() -> {
            Card(
              shape = RoundedCornerShape(24.dp),
              colors = CardDefaults.cardColors(containerColor = SparkSurface),
              elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
              modifier = Modifier.fillMaxWidth(),
            ) {
              Column(
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
              ) {
                Box(
                  modifier = Modifier
                    .size(64.dp)
                    .clip(CircleShape)
                    .background(SparkPinkSoft),
                  contentAlignment = Alignment.Center,
                ) {
                  Icon(
                    Icons.Filled.Favorite,
                    contentDescription = null,
                    tint = SparkPink,
                    modifier = Modifier.size(32.dp),
                  )
                }
                Spacer(Modifier.height(16.dp))
                Text(
                  "No more profiles right now",
                  style = MaterialTheme.typography.titleMedium,
                  fontWeight = FontWeight.Bold,
                  color = SparkSlate900,
                )
                Spacer(Modifier.height(6.dp))
                Text(
                  "Expand your filters, check back soon, or revisit people in your Liked & Passed tabs to send a message request.",
                  color = SparkSlate500,
                  fontSize = 14.sp,
                  textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(20.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                  OutlinedButton(onClick = onOpenSettings) {
                    Icon(Icons.Filled.Tune, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Preferences")
                  }
                  Button(
                    onClick = { loadCandidates() },
                    colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
                  ) {
                    Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Refresh")
                  }
                }
              }
            }
          }
          else -> {
            val topCandidate = candidates.first()
            val nextCandidate = candidates.getOrNull(1)

            if (nextCandidate != null) {
              Surface(
                shape = RoundedCornerShape(26.dp),
                color = Color.White,
                shadowElevation = 2.dp,
                modifier = Modifier
                  .fillMaxSize()
                  .padding(horizontal = 8.dp, vertical = 10.dp)
                  .graphicsLayer {
                    scaleX = 0.95f
                    scaleY = 0.95f
                    alpha = 0.7f
                  },
              ) {
                val nextPhoto = resolveMediaUrl(nextCandidate.photos.firstOrNull())
                if (nextPhoto != null) {
                  AsyncImage(
                    model = nextPhoto,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                  )
                }
              }
            }

            SwipeableCandidateCard(
              candidate = topCandidate,
              enabled = !swiping,
              onSwipe = { type -> performSwipe(topCandidate, type) },
            )
          }
        }
      }

      // Bottom swipe action buttons: Pass | Message Request | Super Like | Like
      if (!loading && candidates.isNotEmpty()) {
        val current = candidates.first()
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp, vertical = 12.dp),
          horizontalArrangement = Arrangement.SpaceEvenly,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          // PASS
          Surface(
            shape = CircleShape,
            color = Color.White,
            shadowElevation = 4.dp,
            border = BorderStroke(1.dp, SparkSlate200),
            modifier = Modifier
              .size(58.dp)
              .clickable(enabled = !swiping) { performSwipe(current, "PASS") },
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                Icons.Filled.Close,
                contentDescription = "Pass",
                tint = SparkRed,
                modifier = Modifier.size(28.dp),
              )
            }
          }

          // MESSAGE REQUEST (direct message without waiting for mutual like)
          Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Surface(
              shape = CircleShape,
              color = Color.White,
              shadowElevation = 4.dp,
              border = BorderStroke(1.dp, SparkViolet.copy(alpha = 0.35f)),
              modifier = Modifier
                .size(52.dp)
                .clickable(enabled = !swiping) {
                  messageDraft = ""
                  messageError = null
                  messageTarget = MessageRequestTarget(
                    MatchOtherUserDto(
                      id = current.userId,
                      displayName = current.displayName,
                      city = current.city,
                      bio = current.bio,
                      isVerified = current.isVerified,
                      photo = current.photos.firstOrNull(),
                    )
                  )
                },
            ) {
              Box(contentAlignment = Alignment.Center) {
                Icon(
                  Icons.Filled.ChatBubble,
                  contentDescription = "Message Request",
                  tint = SparkViolet,
                  modifier = Modifier.size(22.dp),
                )
              }
            }
            Spacer(Modifier.height(3.dp))
            Text(
              "Message",
              fontSize = 11.sp,
              fontWeight = FontWeight.Medium,
              color = SparkSlate500,
            )
          }

          // SUPER LIKE
          Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Surface(
              shape = CircleShape,
              color = Color.White,
              shadowElevation = 4.dp,
              border = BorderStroke(1.dp, SparkSky.copy(alpha = 0.35f)),
              modifier = Modifier
                .size(52.dp)
                .clickable(enabled = !swiping) { performSwipe(current, "SUPERLIKE") },
            ) {
              Box(contentAlignment = Alignment.Center) {
                Icon(
                  Icons.Filled.Star,
                  contentDescription = "Super Like",
                  tint = SparkSky,
                  modifier = Modifier.size(24.dp),
                )
              }
            }
            Spacer(Modifier.height(3.dp))
            Text(
              "${wallet.pricing.superLikeCoinCost} coins",
              fontSize = 11.sp,
              fontWeight = FontWeight.Medium,
              color = SparkSlate500,
            )
          }

          // LIKE
          Surface(
            shape = CircleShape,
            color = SparkPink,
            shadowElevation = 6.dp,
            modifier = Modifier
              .size(58.dp)
              .clickable(enabled = !swiping) { performSwipe(current, "LIKE") },
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                Icons.Filled.Favorite,
                contentDescription = "Like",
                tint = Color.White,
                modifier = Modifier.size(28.dp),
              )
            }
          }
        }
      }
    }
  }

  // Direct Message Request dialog
  messageTarget?.let { target ->
    AlertDialog(
      onDismissRequest = { if (!messageSending) messageTarget = null },
      title = {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(Icons.Filled.ChatBubble, contentDescription = null, tint = SparkViolet, modifier = Modifier.size(20.dp))
          Spacer(Modifier.width(8.dp))
          Text("Message ${target.otherUser.displayName}", fontWeight = FontWeight.Bold)
        }
      },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text(
            "Send a direct message request without waiting for a mutual match.",
            fontSize = 13.sp,
            color = SparkSlate500,
          )
          OutlinedTextField(
            value = messageDraft,
            onValueChange = { messageDraft = it.take(1000) },
            placeholder = { Text("Say hello and introduce yourself…") },
            minLines = 2,
            maxLines = 4,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          )
          if (messageError != null) {
            Text(
              text = messageError!!,
              color = SparkRed,
              fontSize = 12.sp,
              fontWeight = FontWeight.Medium,
            )
          }
        }
      },
      confirmButton = {
        Button(
          enabled = !messageSending && messageDraft.trim().isNotBlank(),
          onClick = { submitMessageRequest() },
          colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
        ) {
          Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(Modifier.width(6.dp))
          Text(if (messageSending) "Sending…" else "Send")
        }
      },
      dismissButton = {
        TextButton(onClick = { if (!messageSending) messageTarget = null }) {
          Text("Cancel")
        }
      },
    )
  }

  // Insufficient coins dialog
  if (insufficientCoinsPrompt != null) {
    AlertDialog(
      onDismissRequest = { insufficientCoinsPrompt = null },
      icon = {
        Icon(Icons.Filled.MonetizationOn, contentDescription = null, tint = SparkAmber)
      },
      title = { Text("More Coins Needed", fontWeight = FontWeight.Bold) },
      text = { Text(insufficientCoinsPrompt!!) },
      confirmButton = {
        Button(
          onClick = {
            insufficientCoinsPrompt = null
            onOpenWallet()
          },
          colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
        ) {
          Text("Open Wallet")
        }
      },
      dismissButton = {
        TextButton(onClick = { insufficientCoinsPrompt = null }) {
          Text("Not now")
        }
      },
    )
  }

  // Match celebration modal
  matchCelebration?.let { celebration ->
    AlertDialog(
      onDismissRequest = { matchCelebration = null },
      title = {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.Center,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Icon(Icons.Filled.Favorite, contentDescription = null, tint = SparkPink)
          Spacer(Modifier.width(8.dp))
          Text(
            "It's a Match!",
            fontWeight = FontWeight.ExtraBold,
            color = SparkSlate900,
          )
        }
      },
      text = {
        Column(
          modifier = Modifier.fillMaxWidth(),
          horizontalAlignment = Alignment.CenterHorizontally,
        ) {
          val photo = resolveMediaUrl(celebration.otherUser.photo)
          Box(
            modifier = Modifier
              .size(104.dp)
              .clip(CircleShape)
              .background(SparkPinkSoft),
            contentAlignment = Alignment.Center,
          ) {
            if (photo != null) {
              AsyncImage(
                model = photo,
                contentDescription = celebration.otherUser.displayName,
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
          Spacer(Modifier.height(14.dp))
          Text(
            "You and ${celebration.otherUser.displayName} liked each other.",
            textAlign = TextAlign.Center,
            color = SparkSlate500,
          )
        }
      },
      confirmButton = {
        Button(
          onClick = {
            val target = celebration
            matchCelebration = null
            onOpenChat(target.conversationId, target.otherUser)
          },
          colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
        ) {
          Text("Send a Message")
        }
      },
      dismissButton = {
        TextButton(onClick = { matchCelebration = null }) {
          Text("Keep Swiping")
        }
      },
    )
  }
}

@Composable
private fun VideoCallListSection(
  users: List<VideoCallUserDto>,
  onlineUsers: Map<String, Boolean>,
  loading: Boolean,
  callingUserId: String?,
  onRefresh: () -> Unit,
  onVideoCall: (VideoCallUserDto) -> Unit,
) {
  if (loading) {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
      CircularProgressIndicator(color = SparkPink)
    }
    return
  }

  val sortedUsers = remember(users, onlineUsers) {
    users.sortedByDescending { onlineUsers[it.userId] == true }
  }

  if (sortedUsers.isEmpty()) {
    Box(
      modifier = Modifier
        .fillMaxSize()
        .padding(24.dp),
      contentAlignment = Alignment.Center,
    ) {
      Card(
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(
          modifier = Modifier
            .fillMaxWidth()
            .padding(24.dp),
          horizontalAlignment = Alignment.CenterHorizontally,
          verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          Box(
            modifier = Modifier
              .size(52.dp)
              .clip(CircleShape)
              .background(SparkPinkSoft),
            contentAlignment = Alignment.Center,
          ) {
            Icon(
              Icons.Filled.Videocam,
              contentDescription = null,
              tint = SparkPink,
              modifier = Modifier.size(26.dp),
            )
          }
          Text(
            text = "No one available right now",
            fontWeight = FontWeight.Bold,
            fontSize = 16.sp,
            color = SparkSlate900,
          )
          Text(
            text = "Check back shortly or swipe in Discover to meet more people.",
            fontSize = 13.sp,
            color = SparkSlate500,
            textAlign = TextAlign.Center,
          )
          OutlinedButton(onClick = onRefresh) {
            Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text("Refresh")
          }
        }
      }
    }
    return
  }

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    item {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(bottom = 2.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Text(
          text = "Tap Video Call to connect face-to-face",
          fontSize = 12.sp,
          fontWeight = FontWeight.Medium,
          color = SparkSlate500,
        )
        TextButton(onClick = onRefresh, contentPadding = PaddingValues(horizontal = 8.dp)) {
          Icon(Icons.Filled.Refresh, contentDescription = null, tint = SparkPink, modifier = Modifier.size(15.dp))
          Spacer(Modifier.width(4.dp))
          Text("Refresh", color = SparkPink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        }
      }
    }

    items(sortedUsers, key = { it.userId }) { user ->
      val isOnline = onlineUsers[user.userId] == true
      val isCalling = callingUserId == user.userId

      Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        border = BorderStroke(1.dp, SparkSlate200),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .padding(12.dp),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Box(modifier = Modifier.size(56.dp)) {
            val photo = resolveMediaUrl(user.photo)
            Box(
              modifier = Modifier
                .fillMaxSize()
                .clip(CircleShape)
                .background(SparkPinkSoft),
              contentAlignment = Alignment.Center,
            ) {
              if (photo != null) {
                AsyncImage(
                  model = photo,
                  contentDescription = user.displayName,
                  contentScale = ContentScale.Crop,
                  modifier = Modifier.fillMaxSize(),
                )
              } else {
                Icon(
                  Icons.Filled.Person,
                  contentDescription = null,
                  tint = SparkPink,
                  modifier = Modifier.size(28.dp),
                )
              }
            }
            Box(
              modifier = Modifier
                .size(14.dp)
                .align(Alignment.BottomEnd)
                .clip(CircleShape)
                .background(if (isOnline) SparkGreen else SparkSlate500.copy(alpha = 0.55f))
                .border(2.dp, SparkSurface, CircleShape),
            )
          }

          Spacer(Modifier.width(12.dp))

          Column(modifier = Modifier.weight(1f)) {
            Row(
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
              Text(
                "${user.displayName}, ${user.age}",
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                color = SparkSlate900,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
              )
              if (user.isVerified) {
                Icon(
                  Icons.Filled.Verified,
                  contentDescription = "Verified",
                  tint = SparkSky,
                  modifier = Modifier.size(15.dp),
                )
              }
            }
            val sub = buildList {
              add(if (isOnline) "Online" else "Offline")
              user.city?.takeIf { it.isNotBlank() }?.let { add(it) }
              user.distanceKm?.let { add("$it km") }
            }.joinToString(" · ")
            Text(
              text = sub,
              fontSize = 12.sp,
              color = if (isOnline) SparkGreen else SparkSlate500,
              maxLines = 1,
              overflow = TextOverflow.Ellipsis,
            )
          }

          Spacer(Modifier.width(8.dp))

          Button(
            onClick = { onVideoCall(user) },
            enabled = callingUserId == null,
            shape = RoundedCornerShape(50),
            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
            colors = ButtonDefaults.buttonColors(
              containerColor = SparkEmerald,
              contentColor = Color(0xFF052E16),
            ),
          ) {
            if (isCalling) {
              CircularProgressIndicator(
                color = Color(0xFF052E16),
                strokeWidth = 2.dp,
                modifier = Modifier.size(14.dp),
              )
            } else {
              Icon(Icons.Filled.Videocam, contentDescription = null, modifier = Modifier.size(16.dp))
              Spacer(Modifier.width(5.dp))
              Text("Call", fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
            }
          }
        }
      }
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SwipeableCandidateCard(
  candidate: CandidateDto,
  enabled: Boolean,
  onSwipe: (String) -> Unit,
) {
  var photoIndex by remember(candidate.userId) { mutableIntStateOf(0) }
  var dragX by remember(candidate.userId) { mutableFloatStateOf(0f) }
  var dragY by remember(candidate.userId) { mutableFloatStateOf(0f) }

  val animatedX by animateFloatAsState(
    targetValue = dragX,
    animationSpec = spring(stiffness = 450f, dampingRatio = 0.8f),
    label = "cardDragX",
  )
  val animatedY by animateFloatAsState(
    targetValue = dragY,
    animationSpec = spring(stiffness = 450f, dampingRatio = 0.8f),
    label = "cardDragY",
  )

  val photos = candidate.photos
  val currentPhotoUrl = resolveMediaUrl(photos.getOrNull(photoIndex))

  Card(
    shape = RoundedCornerShape(26.dp),
    elevation = CardDefaults.cardElevation(defaultElevation = 8.dp),
    colors = CardDefaults.cardColors(containerColor = Color(0xFF14171D)),
    modifier = Modifier
      .fillMaxSize()
      .graphicsLayer {
        translationX = animatedX
        translationY = animatedY
        rotationZ = (animatedX / 28f).coerceIn(-16f, 16f)
      }
      .pointerInput(candidate.userId, enabled) {
        if (!enabled) return@pointerInput
        detectDragGestures(
          onDragEnd = {
            val thresholdX = 220f
            val thresholdY = -220f
            when {
              dragX > thresholdX -> onSwipe("LIKE")
              dragX < -thresholdX -> onSwipe("PASS")
              dragY < thresholdY && abs(dragX) < 160f -> onSwipe("SUPERLIKE")
            }
            dragX = 0f
            dragY = 0f
          },
          onDragCancel = {
            dragX = 0f
            dragY = 0f
          },
          onDrag = { change, dragAmount ->
            change.consume()
            dragX += dragAmount.x
            dragY += dragAmount.y
          },
        )
      },
  ) {
    Box(modifier = Modifier.fillMaxSize()) {
      if (currentPhotoUrl != null) {
        AsyncImage(
          model = currentPhotoUrl,
          contentDescription = candidate.displayName,
          contentScale = ContentScale.Crop,
          modifier = Modifier.fillMaxSize(),
        )
      } else {
        Box(
          modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(SparkPink, SparkRose))),
          contentAlignment = Alignment.Center,
        ) {
          Icon(
            Icons.Filled.Person,
            contentDescription = null,
            tint = Color.White.copy(alpha = 0.7f),
            modifier = Modifier.size(96.dp),
          )
        }
      }

      if (photos.size > 1) {
        Row(modifier = Modifier.fillMaxSize()) {
          Box(
            modifier = Modifier
              .weight(1f)
              .fillMaxHeight()
              .clickable {
                photoIndex = if (photoIndex > 0) photoIndex - 1 else photos.lastIndex
              },
          )
          Box(
            modifier = Modifier
              .weight(1f)
              .fillMaxHeight()
              .clickable {
                photoIndex = (photoIndex + 1) % photos.size
              },
          )
        }
      }

      if (photos.size > 1) {
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 12.dp)
            .align(Alignment.TopCenter),
          horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
          photos.forEachIndexed { idx, _ ->
            Box(
              modifier = Modifier
                .weight(1f)
                .height(3.5.dp)
                .clip(RoundedCornerShape(50))
                .background(
                  if (idx == photoIndex) Color.White else Color.White.copy(alpha = 0.35f)
                ),
            )
          }
        }
      }

      if (candidate.previouslyLiked) {
        Surface(
          shape = RoundedCornerShape(50),
          color = SparkPink.copy(alpha = 0.9f),
          modifier = Modifier
            .align(Alignment.TopStart)
            .padding(top = 24.dp, start = 14.dp),
        ) {
          Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
          ) {
            Icon(
              Icons.Filled.Favorite,
              contentDescription = null,
              tint = Color.White,
              modifier = Modifier.size(12.dp),
            )
            Text(
              text = if (candidate.likedType == "SUPERLIKE") "Super Liked" else "Liked",
              color = Color.White,
              fontSize = 11.sp,
              fontWeight = FontWeight.Bold,
            )
          }
        }
      }

      val likeAlpha = ((animatedX - 40f) / 160f).coerceIn(0f, 1f)
      val nopeAlpha = ((-animatedX - 40f) / 160f).coerceIn(0f, 1f)
      val superAlpha = ((-animatedY - 60f) / 160f).coerceIn(0f, 1f)

      if (likeAlpha > 0.05f) {
        SwipeStamp(
          label = "LIKE",
          color = SparkGreen,
          alpha = likeAlpha,
          rotation = -14f,
          modifier = Modifier
            .align(Alignment.TopStart)
            .padding(top = 42.dp, start = 22.dp),
        )
      }
      if (nopeAlpha > 0.05f) {
        SwipeStamp(
          label = "NOPE",
          color = SparkRed,
          alpha = nopeAlpha,
          rotation = 14f,
          modifier = Modifier
            .align(Alignment.TopEnd)
            .padding(top = 42.dp, end = 22.dp),
        )
      }
      if (superAlpha > 0.05f && likeAlpha < 0.3f && nopeAlpha < 0.3f) {
        SwipeStamp(
          label = "SUPER LIKE",
          color = SparkSky,
          alpha = superAlpha,
          rotation = 0f,
          modifier = Modifier
            .align(Alignment.Center)
            .padding(bottom = 80.dp),
        )
      }

      Box(
        modifier = Modifier
          .fillMaxWidth()
          .align(Alignment.BottomCenter)
          .background(
            Brush.verticalGradient(
              colors = listOf(
                Color.Transparent,
                Color.Black.copy(alpha = 0.55f),
                Color.Black.copy(alpha = 0.88f),
              ),
            )
          )
          .padding(horizontal = 20.dp, vertical = 20.dp),
      ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
          if (candidate.isBoosted) {
            Surface(
              shape = RoundedCornerShape(50),
              color = SparkViolet,
            ) {
              Row(
                modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Icon(
                  Icons.Filled.Bolt,
                  contentDescription = null,
                  tint = Color.White,
                  modifier = Modifier.size(13.dp),
                )
                Spacer(Modifier.width(3.dp))
                Text(
                  "Spotlight",
                  color = Color.White,
                  fontSize = 11.sp,
                  fontWeight = FontWeight.Bold,
                )
              }
            }
          }

          Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            Text(
              "${candidate.displayName}, ${candidate.age}",
              color = Color.White,
              fontSize = 26.sp,
              fontWeight = FontWeight.ExtraBold,
            )
            if (candidate.isVerified) {
              Icon(
                Icons.Filled.Verified,
                contentDescription = "Verified",
                tint = SparkSky,
                modifier = Modifier.size(22.dp),
              )
            }
          }

          val locationText = buildList {
            candidate.city?.takeIf { it.isNotBlank() }?.let { add(it) }
            candidate.distanceKm?.let { add("$it km away") }
          }.joinToString(" · ")

          if (locationText.isNotBlank()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Icon(
                Icons.Filled.LocationOn,
                contentDescription = null,
                tint = Color.White.copy(alpha = 0.85f),
                modifier = Modifier.size(15.dp),
              )
              Spacer(Modifier.width(4.dp))
              Text(
                locationText,
                color = Color.White.copy(alpha = 0.9f),
                fontSize = 14.sp,
              )
            }
          }

          if (!candidate.bio.isNullOrBlank()) {
            Text(
              candidate.bio,
              color = Color.White.copy(alpha = 0.9f),
              fontSize = 14.sp,
              maxLines = 3,
              overflow = TextOverflow.Ellipsis,
            )
          }

          if (candidate.interests.isNotEmpty()) {
            Spacer(Modifier.height(2.dp))
            FlowRow(
              horizontalArrangement = Arrangement.spacedBy(6.dp),
              verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
              candidate.interests.take(5).forEach { tag ->
                Surface(
                  shape = RoundedCornerShape(50),
                  color = Color.White.copy(alpha = 0.18f),
                  border = BorderStroke(1.dp, Color.White.copy(alpha = 0.3f)),
                ) {
                  Text(
                    tag,
                    color = Color.White,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                  )
                }
              }
            }
          }
        }
      }
    }
  }
}

@Composable
private fun SwipeStamp(
  label: String,
  color: Color,
  alpha: Float,
  rotation: Float,
  modifier: Modifier = Modifier,
) {
  Surface(
    shape = RoundedCornerShape(10.dp),
    color = Color.Black.copy(alpha = 0.25f * alpha),
    border = BorderStroke(3.dp, color.copy(alpha = alpha)),
    modifier = modifier.graphicsLayer {
      this.alpha = alpha
      rotationZ = rotation
    },
  ) {
    Text(
      label,
      color = color,
      fontSize = 24.sp,
      fontWeight = FontWeight.ExtraBold,
      letterSpacing = 2.sp,
      modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
    )
  }
}
