package com.spark.dating.ui.chat

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.PhoneMissed
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Done
import androidx.compose.material.icons.filled.DoneAll
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.MonetizationOn
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.WorkspacePremium
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import coil3.compose.AsyncImage
import com.spark.dating.data.ApiResult
import com.spark.dating.data.CallLogFormatter
import com.spark.dating.data.ChatMessageDto
import com.spark.dating.data.MatchOtherUserDto
import com.spark.dating.data.SocketWalletUpdate
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.WalletSummaryDto
import com.spark.dating.data.resolveMediaUrl
import com.spark.dating.ui.theme.SparkAmber
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkSky
import com.spark.dating.ui.theme.SparkSlate100
import com.spark.dating.ui.theme.SparkSlate200
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkSurface
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val REPORT_REASONS = listOf(
  "SPAM" to "Spam / Scam",
  "HARASSMENT" to "Harassment",
  "FAKE_PROFILE" to "Fake Profile",
  "INAPPROPRIATE" to "Inappropriate",
  "OTHER" to "Other",
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatScreen(
  repository: SparkRepository,
  conversationId: String,
  otherUser: MatchOtherUserDto,
  currentUserId: String,
  wallet: WalletSummaryDto,
  onWalletSocketUpdate: (SocketWalletUpdate) -> Unit,
  onStartCall: (mode: String) -> Unit,
  onOpenWallet: () -> Unit,
  onBack: () -> Unit,
) {
  val scope = rememberCoroutineScope()
  val socketManager = repository.socketManager
  val onlineUsers by socketManager.onlineUsers.collectAsState()
  val connected by socketManager.connected.collectAsState()
  val isPartnerOnline = onlineUsers[otherUser.id] == true

  var messages by remember { mutableStateOf<List<ChatMessageDto>>(emptyList()) }
  var loading by remember { mutableStateOf(true) }
  var draft by remember { mutableStateOf("") }
  var uploadingImage by remember { mutableStateOf(false) }
  var partnerTyping by remember { mutableStateOf(false) }
  var contactWarning by remember { mutableStateOf<String?>(null) }
  var errorBanner by remember { mutableStateOf<String?>(null) }
  var zoomImageUrl by remember { mutableStateOf<String?>(null) }
  var showMenu by remember { mutableStateOf(false) }
  var showBlockDialog by remember { mutableStateOf(false) }
  var showReportDialog by remember { mutableStateOf(false) }
  var reportReason by remember { mutableStateOf("SPAM") }
  var reportDetails by remember { mutableStateOf("") }
  var safetyBusy by remember { mutableStateOf(false) }
  var typingStopJob by remember { mutableStateOf<Job?>(null) }

  val listState = rememberLazyListState()

  val isReadOnlyPaywalled = !wallet.isPremium &&
    wallet.freeMessagesRemaining <= 0 &&
    wallet.coinBalance < wallet.pricing.messageCoinCost

  // Join conversation & track active conversation
  DisposableEffect(conversationId) {
    socketManager.setActiveConversation(conversationId)
    socketManager.joinConversation(conversationId)
    socketManager.queryPresence(listOf(otherUser.id))
    onDispose {
      socketManager.setTyping(conversationId, false)
      socketManager.leaveConversation(conversationId)
      socketManager.setActiveConversation(null)
    }
  }

  LaunchedEffect(connected) {
    if (connected) {
      socketManager.joinConversation(conversationId)
      socketManager.queryPresence(listOf(otherUser.id))
    }
  }

  // Load initial message history
  LaunchedEffect(conversationId) {
    loading = true
    when (val res = repository.getMessages(conversationId)) {
      is ApiResult.Success -> {
        messages = res.data.messages
        socketManager.markConversationRead(conversationId)
      }
      is ApiResult.Error -> errorBanner = res.message
    }
    loading = false
  }

  // Collect real-time messages
  LaunchedEffect(conversationId) {
    socketManager.incomingMessages.collect { incoming ->
      if (incoming.conversationId != conversationId) return@collect
      messages = if (messages.any { it.id == incoming.id }) {
        messages
      } else {
        messages + incoming
      }
      if (incoming.senderId != currentUserId) {
        partnerTyping = false
        socketManager.markConversationRead(conversationId)
      }
    }
  }

  // Collect typing events
  LaunchedEffect(conversationId) {
    socketManager.typingEvents.collect { evt ->
      if (evt.conversationId == conversationId && evt.userId == otherUser.id) {
        partnerTyping = evt.isTyping
      }
    }
  }

  // Collect read receipts
  LaunchedEffect(conversationId) {
    socketManager.readReceiptEvents.collect { evt ->
      if (evt.conversationId == conversationId && evt.readerId == otherUser.id) {
        messages = messages.map { m ->
          if (m.senderId == currentUserId && m.status != "READ") m.copy(status = "READ") else m
        }
      }
    }
  }

  val imeVisible = WindowInsets.ime.getBottom(LocalDensity.current) > 0

  // Auto-scroll on new messages, typing, or keyboard opening
  LaunchedEffect(messages.size, partnerTyping, imeVisible) {
    val target = messages.size + (if (partnerTyping) 1 else 0)
    if (target > 0) {
      listState.animateScrollToItem(target - 1)
    }
  }

  fun sendTextMessage() {
    val text = draft.trim()
    if (text.isBlank() || isReadOnlyPaywalled) return
    draft = ""
    typingStopJob?.cancel()
    socketManager.setTyping(conversationId, false)
    errorBanner = null
    contactWarning = null

    val tempId = "temp_${System.currentTimeMillis()}"
    val optimistic = ChatMessageDto(
      id = tempId,
      conversationId = conversationId,
      senderId = currentUserId,
      content = text,
      type = "TEXT",
      status = "SENT",
      pending = true,
    )
    messages = messages + optimistic

    scope.launch {
      val ack = socketManager.sendMessage(
        conversationId = conversationId,
        type = "TEXT",
        content = text,
      )
      ack.wallet?.let(onWalletSocketUpdate)
      if (ack.ok && ack.message != null) {
        messages = messages
          .filterNot { it.id == tempId || it.id == ack.message.id } + ack.message
      } else {
        messages = messages.filterNot { it.id == tempId }
        when (ack.code) {
          "CONTACT_RESTRICTED" -> {
            draft = text
            contactWarning = ack.error
              ?: "Sharing phone numbers or social handles requires coins or Premium."
          }
          "PAYWALL_REQUIRED" -> {
            errorBanner = ack.error ?: "Out of free messages. Buy coins or Premium to continue."
          }
          else -> {
            draft = text
            errorBanner = ack.error ?: "Could not send message."
          }
        }
      }
    }
  }

  val photoPicker = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.PickVisualMedia(),
  ) { uri ->
    if (uri == null || isReadOnlyPaywalled) return@rememberLauncherForActivityResult
    scope.launch {
      uploadingImage = true
      errorBanner = null
      when (val up = repository.uploadChatImage(uri)) {
        is ApiResult.Success -> {
          val ack = socketManager.sendMessage(
            conversationId = conversationId,
            type = "IMAGE",
            content = "",
            mediaUrl = up.data.url,
          )
          ack.wallet?.let(onWalletSocketUpdate)
          if (ack.ok && ack.message != null) {
            messages = messages.filterNot { it.id == ack.message.id } + ack.message
          } else {
            errorBanner = ack.error ?: "Failed to send photo"
          }
        }
        is ApiResult.Error -> errorBanner = up.message
      }
      uploadingImage = false
    }
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(SparkBg),
  ) {
    TopAppBar(
      navigationIcon = {
        IconButton(onClick = onBack) {
          Icon(
            Icons.AutoMirrored.Filled.ArrowBack,
            contentDescription = "Back",
            tint = SparkSlate900,
          )
        }
      },
      title = {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Box(modifier = Modifier.size(38.dp)) {
            val photo = resolveMediaUrl(otherUser.photo)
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
                  contentDescription = otherUser.displayName,
                  contentScale = ContentScale.Crop,
                  modifier = Modifier.fillMaxSize(),
                )
              } else {
                Icon(
                  Icons.Filled.Person,
                  contentDescription = null,
                  tint = SparkPink,
                  modifier = Modifier.size(20.dp),
                )
              }
            }
            Box(
              modifier = Modifier
                .size(11.dp)
                .align(Alignment.BottomEnd)
                .clip(CircleShape)
                .background(if (isPartnerOnline) SparkGreen else SparkSlate500.copy(alpha = 0.55f))
                .border(2.dp, Color.White, CircleShape),
            )
          }

          Spacer(Modifier.width(10.dp))

          Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
              Text(
                otherUser.displayName,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = SparkSlate900,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
              )
              if (otherUser.isVerified) {
                Spacer(Modifier.width(4.dp))
                Icon(
                  Icons.Filled.Verified,
                  contentDescription = "Verified",
                  tint = SparkSky,
                  modifier = Modifier.size(15.dp),
                )
              }
            }
            Text(
              text = when {
                partnerTyping -> "Typing…"
                isPartnerOnline -> "Online"
                else -> "Offline"
              },
              fontSize = 12.sp,
              fontWeight = FontWeight.Medium,
              color = when {
                partnerTyping -> SparkPink
                isPartnerOnline -> SparkGreen
                else -> SparkSlate500
              },
            )
          }
        }
      },
      actions = {
        IconButton(onClick = { onStartCall("AUDIO") }) {
          Icon(Icons.Filled.Call, contentDescription = "Voice Call", tint = SparkPink)
        }
        IconButton(onClick = { onStartCall("VIDEO") }) {
          Icon(Icons.Filled.Videocam, contentDescription = "Video Call", tint = SparkPink)
        }
        Box {
          IconButton(onClick = { showMenu = true }) {
            Icon(Icons.Filled.MoreVert, contentDescription = "Options", tint = SparkSlate500)
          }
          DropdownMenu(
            expanded = showMenu,
            onDismissRequest = { showMenu = false },
          ) {
            DropdownMenuItem(
              text = { Text("Report user") },
              leadingIcon = { Icon(Icons.Filled.Flag, contentDescription = null, tint = SparkAmber) },
              onClick = {
                showMenu = false
                showReportDialog = true
              },
            )
            DropdownMenuItem(
              text = { Text("Block user", color = SparkRed) },
              leadingIcon = { Icon(Icons.Filled.Block, contentDescription = null, tint = SparkRed) },
              onClick = {
                showMenu = false
                showBlockDialog = true
              },
            )
          }
        }
      },
      colors = TopAppBarDefaults.topAppBarColors(containerColor = SparkSurface),
    )

    // Slim Monetization / Messaging Status Strip
    Surface(
      color = if (wallet.isPremium) SparkPinkSoft else Color.White,
      border = BorderStroke(0.5.dp, SparkSlate200),
      modifier = Modifier.fillMaxWidth(),
    ) {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 14.dp, vertical = 7.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(
            if (wallet.isPremium) Icons.Filled.WorkspacePremium else Icons.Filled.MonetizationOn,
            contentDescription = null,
            tint = if (wallet.isPremium) SparkPink else SparkAmber,
            modifier = Modifier.size(15.dp),
          )
          Spacer(Modifier.width(6.dp))
          val stripLabel = when {
            wallet.isPremium -> "Premium · Unlimited messaging"
            wallet.freeMessagesRemaining > 0 ->
              "${wallet.freeMessagesRemaining} of ${wallet.freeMessageLimit} free messages left"
            else ->
              "${wallet.coinBalance} coins · ${wallet.pricing.messageCoinCost} coin/msg"
          }
          Text(
            stripLabel,
            fontSize = 12.sp,
            fontWeight = FontWeight.Medium,
            color = SparkSlate900,
          )
        }
        if (!wallet.isPremium) {
          Text(
            "Top up",
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = SparkPink,
            modifier = Modifier
              .clickable { onOpenWallet() }
              .padding(horizontal = 6.dp, vertical = 2.dp),
          )
        }
      }
    }

    if (errorBanner != null) {
      Surface(
        color = SparkRed.copy(alpha = 0.1f),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 8.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.SpaceBetween,
        ) {
          Text(errorBanner!!, color = SparkRed, fontSize = 12.sp, modifier = Modifier.weight(1f))
          IconButton(onClick = { errorBanner = null }, modifier = Modifier.size(24.dp)) {
            Icon(Icons.Filled.Close, contentDescription = "Dismiss", tint = SparkRed, modifier = Modifier.size(16.dp))
          }
        }
      }
    }

    if (contactWarning != null) {
      Surface(
        color = SparkAmber.copy(alpha = 0.15f),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 8.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          Icon(Icons.Filled.Lock, contentDescription = null, tint = SparkAmber, modifier = Modifier.size(16.dp))
          Text(
            contactWarning!!,
            color = SparkSlate900,
            fontSize = 12.sp,
            modifier = Modifier.weight(1f),
          )
          Text(
            "Unlock",
            color = SparkPink,
            fontWeight = FontWeight.Bold,
            fontSize = 12.sp,
            modifier = Modifier.clickable { onOpenWallet() },
          )
        }
      }
    }

    // Message list
    Box(
      modifier = Modifier
        .weight(1f)
        .fillMaxWidth(),
    ) {
      if (loading) {
        CircularProgressIndicator(
          color = SparkPink,
          modifier = Modifier.align(Alignment.Center),
        )
      } else {
        LazyColumn(
          state = listState,
          modifier = Modifier.fillMaxSize(),
          contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
          verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          if (messages.isEmpty()) {
            item {
              Box(
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(vertical = 40.dp),
                contentAlignment = Alignment.Center,
              ) {
                Text(
                  "Say hello to ${otherUser.displayName}!",
                  color = SparkSlate500,
                  fontSize = 14.sp,
                )
              }
            }
          }

          items(messages, key = { it.id }) { msg ->
            MessageBubble(
              message = msg,
              isMine = msg.senderId == currentUserId,
              onImageClick = { zoomImageUrl = it },
              onUnlockClick = onOpenWallet,
              onCallBack = onStartCall,
            )
          }

          if (partnerTyping) {
            item(key = "typing-indicator") {
              Row(modifier = Modifier.fillMaxWidth()) {
                Surface(
                  shape = RoundedCornerShape(18.dp),
                  color = SparkSurface,
                  border = BorderStroke(1.dp, SparkSlate200),
                ) {
                  Text(
                    "${otherUser.displayName} is typing…",
                    fontSize = 12.sp,
                    color = SparkSlate500,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                  )
                }
              }
            }
          }
        }
      }
    }

    // Bottom composer OR read-only paywall upgrade bar
    Surface(
      color = SparkSurface,
      shadowElevation = 6.dp,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Box(
        modifier = Modifier
          .fillMaxWidth()
          .windowInsetsPadding(WindowInsets.ime.union(WindowInsets.navigationBars)),
      ) {
      if (isReadOnlyPaywalled) {
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 12.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          Icon(
            Icons.Filled.Lock,
            contentDescription = null,
            tint = SparkPink,
            modifier = Modifier.size(20.dp),
          )
          Column(modifier = Modifier.weight(1f)) {
            Text(
              "Free messages used",
              fontWeight = FontWeight.Bold,
              fontSize = 13.sp,
              color = SparkSlate900,
            )
            Text(
              "You can still read replies. Buy coins or Premium to send.",
              fontSize = 11.sp,
              color = SparkSlate500,
            )
          }
          Button(
            onClick = onOpenWallet,
            colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
          ) {
            Text("Buy Coins", fontSize = 12.sp, fontWeight = FontWeight.Bold)
          }
        }
      } else {
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 8.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          IconButton(
            enabled = !uploadingImage,
            onClick = {
              photoPicker.launch(
                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
              )
            },
          ) {
            if (uploadingImage) {
              CircularProgressIndicator(
                color = SparkPink,
                strokeWidth = 2.dp,
                modifier = Modifier.size(20.dp),
              )
            } else {
              Icon(
                Icons.Filled.PhotoLibrary,
                contentDescription = "Send photo",
                tint = SparkSlate500,
              )
            }
          }

          OutlinedTextField(
            value = draft,
            onValueChange = { value ->
              draft = value
              socketManager.setTyping(conversationId, value.isNotBlank())
              typingStopJob?.cancel()
              if (value.isNotBlank()) {
                typingStopJob = scope.launch {
                  delay(2200)
                  socketManager.setTyping(conversationId, false)
                }
              }
            },
            placeholder = { Text("Message ${otherUser.displayName}…", fontSize = 14.sp) },
            maxLines = 4,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
            keyboardActions = KeyboardActions(onSend = { sendTextMessage() }),
            shape = RoundedCornerShape(24.dp),
            colors = OutlinedTextFieldDefaults.colors(
              focusedBorderColor = SparkPink,
              unfocusedBorderColor = SparkSlate200,
              focusedContainerColor = SparkSlate100.copy(alpha = 0.45f),
              unfocusedContainerColor = SparkSlate100.copy(alpha = 0.45f),
            ),
            modifier = Modifier.weight(1f),
          )

          Surface(
            shape = CircleShape,
            color = if (draft.isNotBlank()) SparkPink else SparkSlate200,
            modifier = Modifier
              .size(44.dp)
              .clickable(enabled = draft.isNotBlank()) { sendTextMessage() },
          ) {
            Box(contentAlignment = Alignment.Center) {
              Icon(
                Icons.AutoMirrored.Filled.Send,
                contentDescription = "Send",
                tint = if (draft.isNotBlank()) Color.White else SparkSlate500,
                modifier = Modifier.size(20.dp),
              )
            }
          }
        }
      }
      }
    }
  }

  // Fullscreen image viewer
  if (zoomImageUrl != null) {
    Dialog(onDismissRequest = { zoomImageUrl = null }) {
      Box(
        modifier = Modifier
          .fillMaxWidth()
          .clip(RoundedCornerShape(16.dp))
          .background(Color.Black),
      ) {
        AsyncImage(
          model = zoomImageUrl,
          contentDescription = "Shared photo",
          contentScale = ContentScale.Fit,
          modifier = Modifier
            .fillMaxWidth()
            .heightIn(max = 520.dp),
        )
        IconButton(
          onClick = { zoomImageUrl = null },
          modifier = Modifier
            .align(Alignment.TopEnd)
            .padding(6.dp)
            .clip(CircleShape)
            .background(Color.Black.copy(alpha = 0.5f)),
        ) {
          Icon(Icons.Filled.Close, contentDescription = "Close", tint = Color.White)
        }
      }
    }
  }

  // Block dialog
  if (showBlockDialog) {
    AlertDialog(
      onDismissRequest = { if (!safetyBusy) showBlockDialog = false },
      title = { Text("Block ${otherUser.displayName}?", fontWeight = FontWeight.Bold) },
      text = {
        Text("They won't be able to message you or appear in your Discover feed again.")
      },
      confirmButton = {
        Button(
          enabled = !safetyBusy,
          colors = ButtonDefaults.buttonColors(containerColor = SparkRed),
          onClick = {
            scope.launch {
              safetyBusy = true
              val res = repository.blockUser(otherUser.id)
              safetyBusy = false
              showBlockDialog = false
              if (res is ApiResult.Success) {
                onBack()
              } else if (res is ApiResult.Error) {
                errorBanner = res.message
              }
            }
          },
        ) {
          Text("Block")
        }
      },
      dismissButton = {
        TextButton(onClick = { showBlockDialog = false }) { Text("Cancel") }
      },
    )
  }

  // Report dialog
  if (showReportDialog) {
    AlertDialog(
      onDismissRequest = { if (!safetyBusy) showReportDialog = false },
      title = { Text("Report ${otherUser.displayName}", fontWeight = FontWeight.Bold) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text("Choose a reason:", fontSize = 13.sp, color = SparkSlate500)
          REPORT_REASONS.forEach { (key, label) ->
            FilterChip(
              selected = reportReason == key,
              onClick = { reportReason = key },
              label = { Text(label) },
            )
          }
          OutlinedTextField(
            value = reportDetails,
            onValueChange = { reportDetails = it },
            label = { Text("Details (optional)") },
            modifier = Modifier.fillMaxWidth(),
          )
        }
      },
      confirmButton = {
        Button(
          enabled = !safetyBusy,
          colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
          onClick = {
            scope.launch {
              safetyBusy = true
              val res = repository.reportUser(
                targetId = otherUser.id,
                reason = reportReason,
                details = reportDetails.trim().ifBlank { null },
              )
              safetyBusy = false
              showReportDialog = false
              reportDetails = ""
              if (res is ApiResult.Error) {
                errorBanner = res.message
              }
            }
          },
        ) {
          Text("Submit Report")
        }
      },
      dismissButton = {
        TextButton(onClick = { showReportDialog = false }) { Text("Cancel") }
      },
    )
  }
}

@Composable
private fun MessageBubble(
  message: ChatMessageDto,
  isMine: Boolean,
  onImageClick: (String) -> Unit,
  onUnlockClick: () -> Unit,
  onCallBack: (String) -> Unit,
) {
  if (message.type == "CALL") {
    val callInfo = remember(message.content, isMine) {
      CallLogFormatter.parse(message.content, isMine)
    }
    val localTime = remember(message.createdAt) {
      CallLogFormatter.formatLocalTime(message.createdAt)
    }
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = if (isMine) Arrangement.End else Arrangement.Start,
    ) {
      Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (callInfo.isMissed) SparkRed.copy(alpha = 0.12f) else SparkSurface,
        border = BorderStroke(
          1.dp,
          if (callInfo.isMissed) SparkRed.copy(alpha = 0.30f) else SparkSlate200,
        ),
        modifier = Modifier
          .widthIn(min = 210.dp, max = 285.dp)
          .clickable { onCallBack(callInfo.mode) },
      ) {
        Row(
          modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          Box(
            modifier = Modifier
              .size(38.dp)
              .clip(CircleShape)
              .background(
                if (callInfo.isMissed) SparkRed.copy(alpha = 0.14f)
                else SparkPinkSoft,
              ),
            contentAlignment = Alignment.Center,
          ) {
            Icon(
              imageVector = when {
                callInfo.isMissed -> Icons.AutoMirrored.Filled.PhoneMissed
                callInfo.isVideo -> Icons.Filled.Videocam
                else -> Icons.Filled.Call
              },
              contentDescription = callInfo.title,
              tint = if (callInfo.isMissed) SparkRed else SparkPink,
              modifier = Modifier.size(19.dp),
            )
          }
          Column(modifier = Modifier.weight(1f)) {
            Text(
              text = callInfo.title,
              fontSize = 13.5.sp,
              fontWeight = FontWeight.SemiBold,
              color = if (callInfo.isMissed) SparkRed else SparkSlate900,
              maxLines = 1,
              overflow = TextOverflow.Ellipsis,
            )
            val meta = listOfNotNull(
              callInfo.subtitle?.takeIf { it.isNotBlank() },
              localTime.takeIf { it.isNotBlank() },
            ).joinToString(" · ")
            if (meta.isNotBlank()) {
              Text(
                text = meta,
                fontSize = 11.5.sp,
                color = SparkSlate500,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
              )
            }
          }
        }
      }
    }
    return
  }

  Row(
    modifier = Modifier.fillMaxWidth(),
    horizontalArrangement = if (isMine) Arrangement.End else Arrangement.Start,
  ) {
    Column(
      horizontalAlignment = if (isMine) Alignment.End else Alignment.Start,
      modifier = Modifier.widthIn(max = 290.dp),
    ) {
      Surface(
        shape = RoundedCornerShape(
          topStart = 18.dp,
          topEnd = 18.dp,
          bottomStart = if (isMine) 18.dp else 4.dp,
          bottomEnd = if (isMine) 4.dp else 18.dp,
        ),
        color = if (isMine) SparkPink else SparkSurface,
        border = if (isMine) null else BorderStroke(1.dp, SparkSlate200),
      ) {
        Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
          val mediaUrl = resolveMediaUrl(message.mediaUrl)
          if (message.type == "IMAGE" && mediaUrl != null) {
            AsyncImage(
              model = mediaUrl,
              contentDescription = "Shared photo",
              contentScale = ContentScale.Crop,
              modifier = Modifier
                .width(210.dp)
                .height(210.dp)
                .clip(RoundedCornerShape(12.dp))
                .clickable { onImageClick(mediaUrl) },
            )
            if (message.content.isNotBlank()) {
              Spacer(Modifier.height(6.dp))
            }
          }
          if (message.content.isNotBlank()) {
            Text(
              text = message.content,
              color = if (isMine) Color.White else SparkSlate900,
              fontSize = 14.sp,
            )
          }

          Spacer(Modifier.height(3.dp))
          Row(
            modifier = Modifier.align(Alignment.End),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
          ) {
            val shortTime = remember(message.createdAt) {
              CallLogFormatter.formatLocalTime(message.createdAt)
            }
            if (shortTime.isNotBlank()) {
              Text(
                shortTime,
                fontSize = 10.sp,
                color = if (isMine) Color.White.copy(alpha = 0.78f) else SparkSlate500,
              )
            }
            if (isMine) {
              val icon = when {
                message.pending -> Icons.Filled.Schedule
                message.status == "READ" -> Icons.Filled.DoneAll
                else -> Icons.Filled.Done
              }
              Icon(
                icon,
                contentDescription = message.status,
                tint = if (message.status == "READ") Color(0xFFBAE6FD) else Color.White.copy(alpha = 0.85f),
                modifier = Modifier.size(13.dp),
              )
            }
          }
        }
      }

      if (!isMine && message.hasRedactedContact) {
        Spacer(Modifier.height(4.dp))
        Surface(
          shape = RoundedCornerShape(10.dp),
          color = SparkAmber.copy(alpha = 0.14f),
          border = BorderStroke(1.dp, SparkAmber.copy(alpha = 0.35f)),
          modifier = Modifier.clickable { onUnlockClick() },
        ) {
          Row(
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Icon(
              Icons.Filled.Lock,
              contentDescription = null,
              tint = SparkAmber,
              modifier = Modifier.size(13.dp),
            )
            Spacer(Modifier.width(5.dp))
            Text(
              "Contact hidden · Tap to unlock in Credit",
              fontSize = 11.sp,
              fontWeight = FontWeight.SemiBold,
              color = SparkSlate900,
            )
          }
        }
      }
    }
  }
}
