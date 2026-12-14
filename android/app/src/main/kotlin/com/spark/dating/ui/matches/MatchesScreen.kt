package com.spark.dating.ui.matches

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.material.icons.automirrored.filled.PhoneMissed
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.spark.dating.data.ApiResult
import com.spark.dating.data.CallLogFormatter
import com.spark.dating.data.LastMessageDto
import com.spark.dating.data.MatchItemDto
import com.spark.dating.data.MatchOtherUserDto
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.resolveMediaUrl
import com.spark.dating.ui.theme.SparkAmber
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkSky
import com.spark.dating.ui.theme.SparkSlate200
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkSurface
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MatchesScreen(
  repository: SparkRepository,
  currentUserId: String,
  onOpenChat: (conversationId: String, otherUser: MatchOtherUserDto) -> Unit,
  onGoDiscover: () -> Unit,
) {
  val scope = rememberCoroutineScope()
  val socketManager = repository.socketManager
  val connected by socketManager.connected.collectAsState()
  val onlineUsers by socketManager.onlineUsers.collectAsState()
  val unreadByConvo by socketManager.unreadByConvo.collectAsState()

  var matches by remember { mutableStateOf<List<MatchItemDto>>(emptyList()) }
  var loading by remember { mutableStateOf(true) }
  var error by remember { mutableStateOf<String?>(null) }

  fun loadMatches() {
    scope.launch {
      loading = true
      error = null
      when (val res = repository.getMatches()) {
        is ApiResult.Success -> {
          matches = res.data.matches
          socketManager.queryPresence(res.data.matches.map { it.otherUser.id })
          socketManager.refreshUnread()
        }
        is ApiResult.Error -> error = res.message
      }
      loading = false
    }
  }

  LaunchedEffect(Unit) {
    loadMatches()
  }

  // Re-query presence whenever socket reconnects
  LaunchedEffect(connected, matches.size) {
    if (connected && matches.isNotEmpty()) {
      socketManager.queryPresence(matches.map { it.otherUser.id })
    }
  }

  // Live-update last message preview when an incoming message arrives
  LaunchedEffect(Unit) {
    socketManager.incomingMessages.collect { msg ->
      matches = matches
        .map { item ->
          if (item.conversationId == msg.conversationId) {
            item.copy(
              lastMessage = LastMessageDto(
                id = msg.id,
                senderId = msg.senderId,
                type = msg.type,
                content = msg.content,
                hasRedactedContact = msg.hasRedactedContact,
                createdAt = msg.createdAt,
              ),
              lastActivityAt = msg.createdAt.ifBlank { item.lastActivityAt },
            )
          } else {
            item
          }
        }
        .sortedByDescending { it.lastActivityAt }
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
          Text("Matches", fontWeight = FontWeight.Bold, color = SparkSlate900)
          Spacer(Modifier.width(8.dp))
          Box(
            modifier = Modifier
              .size(8.dp)
              .clip(CircleShape)
              .background(if (connected) SparkGreen else SparkSlate500.copy(alpha = 0.5f)),
          )
        }
      },
      actions = {
        IconButton(onClick = { loadMatches() }) {
          Icon(Icons.Filled.Refresh, contentDescription = "Refresh Matches", tint = SparkSlate500)
        }
      },
      colors = TopAppBarDefaults.topAppBarColors(containerColor = SparkSurface),
    )

    if (error != null) {
      Surface(
        color = SparkRed.copy(alpha = 0.1f),
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 16.dp, vertical = 8.dp),
      ) {
        Text(
          error!!,
          color = SparkRed,
          fontSize = 13.sp,
          modifier = Modifier.padding(12.dp),
        )
      }
    }

    when {
      loading -> {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
          CircularProgressIndicator(color = SparkPink)
        }
      }
      matches.isEmpty() -> {
        Box(
          modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
          contentAlignment = Alignment.Center,
        ) {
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
                  Icons.Filled.ChatBubbleOutline,
                  contentDescription = null,
                  tint = SparkPink,
                  modifier = Modifier.size(30.dp),
                )
              }
              Spacer(Modifier.height(14.dp))
              Text(
                "No matches yet",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = SparkSlate900,
              )
              Spacer(Modifier.height(6.dp))
              Text(
                "Start liking profiles in Discover. Mutual likes appear right here for real-time chat.",
                color = SparkSlate500,
                fontSize = 14.sp,
                textAlign = TextAlign.Center,
              )
              Spacer(Modifier.height(18.dp))
              Button(
                onClick = onGoDiscover,
                colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
              ) {
                Icon(Icons.Filled.Favorite, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("Explore Discover")
              }
            }
          }
        }
      }
      else -> {
        LazyColumn(
          modifier = Modifier.fillMaxSize(),
          contentPadding = PaddingValues(16.dp),
          verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          items(matches, key = { it.conversationId }) { item ->
            val isOnline = onlineUsers[item.otherUser.id] == true
            val unread = unreadByConvo[item.conversationId] ?: 0
            MatchRowCard(
              item = item,
              currentUserId = currentUserId,
              isOnline = isOnline,
              unreadCount = unread,
              onClick = { onOpenChat(item.conversationId, item.otherUser) },
            )
          }
        }
      }
    }
  }
}

@Composable
private fun MatchRowCard(
  item: MatchItemDto,
  currentUserId: String,
  isOnline: Boolean,
  unreadCount: Int,
  onClick: () -> Unit,
) {
  Card(
    shape = RoundedCornerShape(18.dp),
    colors = CardDefaults.cardColors(containerColor = SparkSurface),
    border = BorderStroke(
      width = 1.dp,
      color = if (unreadCount > 0) SparkPink.copy(alpha = 0.35f) else SparkSlate200,
    ),
    modifier = Modifier
      .fillMaxWidth()
      .clickable(onClick = onClick),
  ) {
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(14.dp),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      // Avatar + Online/Offline indicator dot
      Box(modifier = Modifier.size(56.dp)) {
        val photo = resolveMediaUrl(item.otherUser.photo)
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
              contentDescription = item.otherUser.displayName,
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
            .border(2.dp, Color.White, CircleShape),
        )
      }

      Spacer(Modifier.width(12.dp))

      Column(modifier = Modifier.weight(1f)) {
        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
          Text(
            item.otherUser.displayName,
            fontWeight = FontWeight.Bold,
            fontSize = 16.sp,
            color = SparkSlate900,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
          )
          if (item.otherUser.isVerified) {
            Icon(
              Icons.Filled.Verified,
              contentDescription = "Verified",
              tint = SparkSky,
              modifier = Modifier.size(16.dp),
            )
          }
          Text(
            if (isOnline) "Online" else "Offline",
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            color = if (isOnline) SparkGreen else SparkSlate500,
          )
        }

        Spacer(Modifier.height(3.dp))

        val last = item.lastMessage
        when {
          last == null -> {
            Text(
              "New match! Say hi to start chatting.",
              color = SparkPink,
              fontSize = 13.sp,
              fontWeight = FontWeight.Medium,
              maxLines = 1,
              overflow = TextOverflow.Ellipsis,
            )
          }
          last.type == "CALL" -> {
            val callInfo = CallLogFormatter.parse(last.content, last.senderId == currentUserId)
            val preview = CallLogFormatter.formatPreview(last.content, last.senderId == currentUserId)
            Row(verticalAlignment = Alignment.CenterVertically) {
              Icon(
                imageVector = when {
                  callInfo.isMissed -> Icons.AutoMirrored.Filled.PhoneMissed
                  callInfo.isVideo -> Icons.Filled.Videocam
                  else -> Icons.Filled.Call
                },
                contentDescription = null,
                tint = if (callInfo.isMissed) SparkRed else SparkSlate500,
                modifier = Modifier.size(14.dp),
              )
              Spacer(Modifier.width(5.dp))
              Text(
                preview,
                color = if (callInfo.isMissed) SparkRed else if (unreadCount > 0) SparkSlate900 else SparkSlate500,
                fontWeight = if (unreadCount > 0 || callInfo.isMissed) FontWeight.SemiBold else FontWeight.Normal,
                fontSize = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
              )
            }
          }
          last.type == "IMAGE" -> {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Icon(
                Icons.Filled.PhotoCamera,
                contentDescription = null,
                tint = SparkSlate500,
                modifier = Modifier.size(14.dp),
              )
              Spacer(Modifier.width(5.dp))
              Text(
                if (last.senderId == currentUserId) "You sent a photo" else "Sent a photo",
                color = SparkSlate500,
                fontSize = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
              )
            }
          }
          else -> {
            Row(verticalAlignment = Alignment.CenterVertically) {
              if (last.hasRedactedContact && last.senderId != currentUserId) {
                Icon(
                  Icons.Filled.Lock,
                  contentDescription = null,
                  tint = SparkAmber,
                  modifier = Modifier.size(13.dp),
                )
                Spacer(Modifier.width(4.dp))
              }
              val prefix = if (last.senderId == currentUserId) "You: " else ""
              Text(
                "$prefix${last.content.orEmpty()}",
                color = if (unreadCount > 0) SparkSlate900 else SparkSlate500,
                fontWeight = if (unreadCount > 0) FontWeight.SemiBold else FontWeight.Normal,
                fontSize = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
              )
            }
          }
        }
      }

      if (unreadCount > 0) {
        Spacer(Modifier.width(8.dp))
        Surface(
          shape = CircleShape,
          color = SparkPink,
        ) {
          Text(
            if (unreadCount > 99) "99+" else "$unreadCount",
            color = Color.White,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
          )
        }
      }
    }
  }
}
