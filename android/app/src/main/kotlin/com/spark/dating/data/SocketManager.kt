package com.spark.dating.data

import android.content.Context
import com.spark.dating.BuildConfig
import com.spark.dating.push.PushNotificationHelper
import io.socket.client.Ack
import io.socket.client.IO
import io.socket.client.Socket
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import org.json.JSONArray
import org.json.JSONObject
import kotlin.coroutines.resume

data class TypingEvent(
  val conversationId: String,
  val userId: String,
  val isTyping: Boolean,
)

data class ReadReceiptEvent(
  val conversationId: String,
  val readerId: String,
)

data class SocketWalletUpdate(
  val coinBalance: Int,
  val freeMessagesRemaining: Int,
  val isPremium: Boolean,
)

data class SendMessageResult(
  val ok: Boolean,
  val message: ChatMessageDto? = null,
  val wallet: SocketWalletUpdate? = null,
  val error: String? = null,
  val code: String? = null,
)

class SocketManager(
  private val context: Context,
  private val api: SparkApi,
) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private var socket: Socket? = null
  @Volatile
  private var activeConversationId: String? = null
  @Volatile
  private var appInForeground: Boolean = true

  private val _connected = MutableStateFlow(false)
  val connected: StateFlow<Boolean> = _connected.asStateFlow()

  private val _onlineUsers = MutableStateFlow<Map<String, Boolean>>(emptyMap())
  val onlineUsers: StateFlow<Map<String, Boolean>> = _onlineUsers.asStateFlow()

  private val _lastSeenByUser = MutableStateFlow<Map<String, String>>(emptyMap())
  val lastSeenByUser: StateFlow<Map<String, String>> = _lastSeenByUser.asStateFlow()

  private val _unreadByConvo = MutableStateFlow<Map<String, Int>>(emptyMap())
  val unreadByConvo: StateFlow<Map<String, Int>> = _unreadByConvo.asStateFlow()

  private val _incomingMessages = MutableSharedFlow<ChatMessageDto>(extraBufferCapacity = 64)
  val incomingMessages: SharedFlow<ChatMessageDto> = _incomingMessages.asSharedFlow()

  private val _typingEvents = MutableSharedFlow<TypingEvent>(extraBufferCapacity = 32)
  val typingEvents: SharedFlow<TypingEvent> = _typingEvents.asSharedFlow()

  private val _readReceiptEvents = MutableSharedFlow<ReadReceiptEvent>(extraBufferCapacity = 32)
  val readReceiptEvents: SharedFlow<ReadReceiptEvent> = _readReceiptEvents.asSharedFlow()

  fun setActiveConversation(conversationId: String?) {
    activeConversationId = conversationId
    if (conversationId != null) {
      PushNotificationHelper.cancelConversationNotification(context, conversationId)
    }
  }

  fun setAppInForeground(inForeground: Boolean) {
    appInForeground = inForeground
    if (inForeground) {
      val active = activeConversationId
      if (active != null) {
        PushNotificationHelper.cancelConversationNotification(context, active)
        markConversationRead(active)
      }
    }
  }

  suspend fun refreshUnread() {
    runCatching {
      val res = api.getUnread()
      if (res.isSuccessful) {
        _unreadByConvo.value = res.body()?.byConversation ?: emptyMap()
      }
    }
  }

  suspend fun connect() {
    if (socket?.connected() == true) return
    val tokenRes = runCatching { api.getSocketToken() }.getOrNull() ?: return
    val token = tokenRes.body()?.token ?: return

    disconnect()

    val opts = IO.Options.builder()
      .setAuth(mapOf("token" to token))
      .setReconnection(true)
      .setReconnectionAttempts(Int.MAX_VALUE)
      .setReconnectionDelay(1000)
      .setReconnectionDelayMax(10000)
      .build()

    val instance = IO.socket(BuildConfig.SOCKET_URL, opts)

    instance.on(Socket.EVENT_CONNECT) {
      _connected.value = true
      scope.launch { refreshUnread() }
      activeConversationId?.let { joinConversation(it) }
    }

    instance.on(Socket.EVENT_DISCONNECT) {
      _connected.value = false
    }

    instance.on("message:new") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      parseMessage(obj)?.let { msg ->
        _incomingMessages.tryEmit(msg)
        if (appInForeground && activeConversationId == msg.conversationId) {
          markConversationRead(msg.conversationId)
        }
      }
    }

    instance.on("notification:message") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val convoId = obj.optString("conversationId")
      if (convoId.isBlank()) return@on
      if (appInForeground && activeConversationId == convoId) {
        markConversationRead(convoId)
      } else {
        _unreadByConvo.update { current ->
          current + (convoId to ((current[convoId] ?: 0) + 1))
        }
        val senderName = obj.optString("senderName").takeIf { it.isNotBlank() && it != "null" }
          ?: "New message"
        val msgObj = obj.optJSONObject("message")
        val msgType = msgObj?.optString("type", "TEXT") ?: "TEXT"
        val preview = if (msgType == "IMAGE") {
          "Sent you a photo"
        } else {
          msgObj?.optString("content").takeIf { !it.isNullOrBlank() } ?: "Sent you a message"
        }
        PushNotificationHelper.showMessageNotification(
          context = context,
          conversationId = convoId,
          senderName = senderName,
          preview = preview,
        )
      }
    }

    instance.on("typing:update") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val convoId = obj.optString("conversationId")
      val userId = obj.optString("userId")
      val isTyping = obj.optBoolean("isTyping", false)
      if (convoId.isNotBlank() && userId.isNotBlank()) {
        _typingEvents.tryEmit(TypingEvent(convoId, userId, isTyping))
      }
    }

    instance.on("messages:read") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val convoId = obj.optString("conversationId")
      val readerId = obj.optString("readerId")
      if (convoId.isNotBlank() && readerId.isNotBlank()) {
        _readReceiptEvents.tryEmit(ReadReceiptEvent(convoId, readerId))
      }
    }

    instance.on("presence:update") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val uid = obj.optString("userId")
      val online = obj.optBoolean("online", false)
      val lastSeen = obj.optString("lastSeenAt").takeIf { it.isNotBlank() && it != "null" }
      if (uid.isNotBlank()) {
        _onlineUsers.update { it + (uid to online) }
        if (!online && lastSeen != null) {
          _lastSeenByUser.update { it + (uid to lastSeen) }
        }
      }
    }

    socket = instance
    instance.connect()
  }

  fun disconnect() {
    socket?.off()
    socket?.disconnect()
    socket = null
    _connected.value = false
    _onlineUsers.value = emptyMap()
    _unreadByConvo.value = emptyMap()
    activeConversationId = null
  }

  fun joinConversation(conversationId: String) {
    val payload = JSONObject().put("conversationId", conversationId)
    socket?.emit("conversation:join", payload, Ack {
      markConversationRead(conversationId)
    })
  }

  fun leaveConversation(conversationId: String) {
    val payload = JSONObject().put("conversationId", conversationId)
    socket?.emit("conversation:leave", payload)
  }

  fun setTyping(conversationId: String, isTyping: Boolean) {
    val payload = JSONObject().put("conversationId", conversationId)
    socket?.emit(if (isTyping) "typing:start" else "typing:stop", payload)
  }

  fun markConversationRead(conversationId: String) {
    _unreadByConvo.update { it - conversationId }
    val payload = JSONObject().put("conversationId", conversationId)
    socket?.emit("messages:read", payload)
  }

  fun queryPresence(userIds: List<String>) {
    val unique = userIds.filter { it.isNotBlank() }.distinct()
    if (unique.isEmpty()) return
    val arr = JSONArray()
    unique.forEach { arr.put(it) }
    val payload = JSONObject().put("userIds", arr)
    socket?.emit("presence:query", payload, Ack { ackArgs ->
      val obj = ackArgs.firstOrNull() as? JSONObject ?: return@Ack
      val mapObj = obj.optJSONObject("onlineMap") ?: return@Ack
      val updates = mutableMapOf<String, Boolean>()
      val keys = mapObj.keys()
      while (keys.hasNext()) {
        val k = keys.next()
        updates[k] = mapObj.optBoolean(k, false)
      }
      if (updates.isNotEmpty()) {
        _onlineUsers.update { it + updates }
      }
    })
  }

  suspend fun sendMessage(
    conversationId: String,
    type: String,
    content: String,
    mediaUrl: String? = null,
  ): SendMessageResult {
    val s = socket ?: return SendMessageResult(ok = false, error = "Connecting to chat…")
    val payload = JSONObject()
      .put("conversationId", conversationId)
      .put("type", type)
      .put("content", content)
    if (mediaUrl != null) payload.put("mediaUrl", mediaUrl)

    return suspendCancellableCoroutine { cont ->
      s.emit("message:send", payload, Ack { ackArgs ->
        val obj = ackArgs.firstOrNull() as? JSONObject
        if (obj == null) {
          if (cont.isActive) cont.resume(SendMessageResult(ok = false, error = "No server reply"))
          return@Ack
        }
        val ok = obj.optBoolean("ok", false)
        val walletObj = obj.optJSONObject("wallet")
        val wallet = walletObj?.let {
          SocketWalletUpdate(
            coinBalance = it.optInt("coinBalance", 0),
            freeMessagesRemaining = it.optInt("freeMessagesRemaining", 0),
            isPremium = it.optBoolean("isPremium", false),
          )
        }
        val msg = obj.optJSONObject("message")?.let(::parseMessage)
        val err = obj.optString("error").takeIf { it.isNotBlank() && it != "null" }
        val code = obj.optString("code").takeIf { it.isNotBlank() && it != "null" }
        if (cont.isActive) {
          cont.resume(
            SendMessageResult(
              ok = ok,
              message = msg,
              wallet = wallet,
              error = err,
              code = code,
            )
          )
        }
      })
    }
  }

  private fun parseMessage(obj: JSONObject): ChatMessageDto? {
    val id = obj.optString("id")
    val convoId = obj.optString("conversationId")
    val senderId = obj.optString("senderId")
    if (id.isBlank() || convoId.isBlank()) return null
    val media = obj.optString("mediaUrl").takeIf { it.isNotBlank() && it != "null" }
    return ChatMessageDto(
      id = id,
      conversationId = convoId,
      senderId = senderId,
      content = obj.optString("content", ""),
      mediaUrl = media,
      type = obj.optString("type", "TEXT"),
      status = obj.optString("status", "SENT"),
      createdAt = obj.optString("createdAt", ""),
      hasRedactedContact = obj.optBoolean("hasRedactedContact", false),
    )
  }
}
