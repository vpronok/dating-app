package com.spark.dating.data

import android.content.Context
import android.os.PowerManager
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
import kotlinx.coroutines.withTimeoutOrNull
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

data class IncomingCallEvent(
  val callId: String,
  val conversationId: String,
  val roomName: String,
  val mode: String, // "AUDIO" | "VIDEO"
  val coinsPerMinute: Int,
  val callerId: String,
  val callerName: String,
  val callerPhoto: String?,
  val callerVerified: Boolean,
)

data class CallAcceptedEvent(
  val callId: String,
  val conversationId: String,
  val roomName: String,
  val mode: String,
  val coinsPerMinute: Int,
  val callerIsPremium: Boolean,
)

data class CallBillingEvent(
  val callId: String,
  val coinBalance: Int?,
  val minutesBilled: Int,
  val coinsPerMinute: Int,
  val isPremium: Boolean,
)

data class CallLowBalanceEvent(
  val callId: String,
  val message: String,
)

data class CallEndedEvent(
  val callId: String,
  val conversationId: String,
  val reason: String,
  val durationSeconds: Int,
)

data class CallInviteResult(
  val ok: Boolean,
  val callId: String? = null,
  val roomName: String? = null,
  val coinsPerMinute: Int = 10,
  val isPremium: Boolean = false,
  val coinBalance: Int? = null,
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
  private var appInForeground: Boolean = false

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

  private val _incomingCalls = MutableSharedFlow<IncomingCallEvent>(extraBufferCapacity = 8)
  val incomingCalls: SharedFlow<IncomingCallEvent> = _incomingCalls.asSharedFlow()

  private val _pendingIncomingCall = MutableStateFlow<IncomingCallEvent?>(null)
  val pendingIncomingCall: StateFlow<IncomingCallEvent?> = _pendingIncomingCall.asStateFlow()

  private val _callAccepted = MutableSharedFlow<CallAcceptedEvent>(extraBufferCapacity = 8)
  val callAccepted: SharedFlow<CallAcceptedEvent> = _callAccepted.asSharedFlow()

  private val _callBilling = MutableSharedFlow<CallBillingEvent>(extraBufferCapacity = 16)
  val callBilling: SharedFlow<CallBillingEvent> = _callBilling.asSharedFlow()

  private val _callLowBalance = MutableSharedFlow<CallLowBalanceEvent>(extraBufferCapacity = 8)
  val callLowBalance: SharedFlow<CallLowBalanceEvent> = _callLowBalance.asSharedFlow()

  private val _callEnded = MutableSharedFlow<CallEndedEvent>(extraBufferCapacity = 8)
  val callEnded: SharedFlow<CallEndedEvent> = _callEnded.asSharedFlow()

  fun setActiveConversation(conversationId: String?) {
    activeConversationId = conversationId
    if (conversationId != null) {
      PushNotificationHelper.cancelConversationNotification(context, conversationId)
    }
  }

  fun isViewingConversation(conversationId: String): Boolean {
    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val isScreenOn = pm?.isInteractive ?: true
    return appInForeground && isScreenOn && activeConversationId == conversationId
  }

  fun isHandlingCallInForeground(callId: String): Boolean {
    if (callId.isBlank()) return false
    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val isScreenOn = pm?.isInteractive ?: true
    return appInForeground && isScreenOn && _pendingIncomingCall.value?.callId == callId
  }

  fun setAppInForeground(inForeground: Boolean) {
    appInForeground = inForeground
    if (inForeground) {
      val active = activeConversationId
      if (active != null) {
        PushNotificationHelper.cancelConversationNotification(context, active)
        markConversationRead(active)
      }
      syncPendingCall()
    }
  }

  fun syncPendingCall() {
    val s = socket
    if (s != null && s.connected()) {
      s.emit("call:sync")
    } else {
      scope.launch { connect() }
    }
  }

  fun clearPendingIncomingCall(callId: String? = null) {
    if (callId == null || _pendingIncomingCall.value?.callId == callId) {
      _pendingIncomingCall.value = null
    }
    PushNotificationHelper.cancelIncomingCallNotification(context)
  }

  fun hydrateIncomingCallFromPush(
    callId: String,
    conversationId: String,
    roomName: String,
    mode: String,
    callerId: String,
    callerName: String,
    callerPhoto: String?,
    coinsPerMinute: Int,
  ) {
    if (callId.isBlank() || conversationId.isBlank() || roomName.isBlank()) return
    if (_pendingIncomingCall.value?.callId == callId) return
    val evt = IncomingCallEvent(
      callId = callId,
      conversationId = conversationId,
      roomName = roomName,
      mode = if (mode == "AUDIO") "AUDIO" else "VIDEO",
      coinsPerMinute = coinsPerMinute,
      callerId = callerId,
      callerName = callerName.ifBlank { "SparkLovo Member" },
      callerPhoto = callerPhoto?.takeIf { it.isNotBlank() && it != "null" },
      callerVerified = false,
    )
    _pendingIncomingCall.value = evt
    _incomingCalls.tryEmit(evt)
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
      instance.emit("call:sync")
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
        val preview = when (msgType) {
          "IMAGE" -> "Sent you a photo"
          "CALL" -> CallLogFormatter.formatPreview(msgObj?.optString("content"), isMine = false)
          else -> msgObj?.optString("content").takeIf { !it.isNullOrBlank() } ?: "Sent you a message"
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

    instance.on("notification:liked-online") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val displayName = obj.optString("displayName").takeIf { it.isNotBlank() && it != "null" }
        ?: "Someone you liked"
      val convoId = obj.optString("conversationId").takeIf { it.isNotBlank() && it != "null" }
      if (convoId != null && isViewingConversation(convoId)) return@on
      PushNotificationHelper.showMatchNotification(
        context = context,
        conversationId = convoId,
        title = "$displayName is online now!",
        body = "Someone you liked just came online on SparkLovo.",
      )
    }

    instance.on("call:incoming") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val callId = obj.optString("callId")
      val convoId = obj.optString("conversationId")
      val roomName = obj.optString("roomName")
      if (callId.isBlank() || convoId.isBlank() || roomName.isBlank()) return@on
      val mode = obj.optString("mode", "VIDEO")
      val callerObj = obj.optJSONObject("caller")
      val callerName = callerObj?.optString("displayName").takeIf { !it.isNullOrBlank() } ?: "SparkLovo Member"
      val evt = IncomingCallEvent(
        callId = callId,
        conversationId = convoId,
        roomName = roomName,
        mode = mode,
        coinsPerMinute = obj.optInt("coinsPerMinute", 10),
        callerId = callerObj?.optString("id").orEmpty(),
        callerName = callerName,
        callerPhoto = callerObj?.optString("photo")?.takeIf { it.isNotBlank() && it != "null" },
        callerVerified = callerObj?.optBoolean("isVerified", false) ?: false,
      )
      _pendingIncomingCall.value = evt
      _incomingCalls.tryEmit(evt)
      val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
      val isScreenOn = pm?.isInteractive ?: true
      if (!appInForeground || !isScreenOn) {
        PushNotificationHelper.showIncomingCallNotification(
          context = context,
          conversationId = convoId,
          callerName = callerName,
          mode = mode,
        )
      }
    }

    instance.on("call:accepted") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val callId = obj.optString("callId")
      if (callId.isBlank()) return@on
      _callAccepted.tryEmit(
        CallAcceptedEvent(
          callId = callId,
          conversationId = obj.optString("conversationId"),
          roomName = obj.optString("roomName"),
          mode = obj.optString("mode", "VIDEO"),
          coinsPerMinute = obj.optInt("coinsPerMinute", 10),
          callerIsPremium = obj.optBoolean("callerIsPremium", false),
        )
      )
    }

    instance.on("call:billing") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val callId = obj.optString("callId")
      if (callId.isBlank()) return@on
      val bal = if (obj.has("coinBalance") && !obj.isNull("coinBalance")) obj.optInt("coinBalance") else null
      _callBilling.tryEmit(
        CallBillingEvent(
          callId = callId,
          coinBalance = bal,
          minutesBilled = obj.optInt("minutesBilled", 0),
          coinsPerMinute = obj.optInt("coinsPerMinute", 10),
          isPremium = obj.optBoolean("isPremium", false),
        )
      )
    }

    instance.on("call:low-balance") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val callId = obj.optString("callId")
      if (callId.isBlank()) return@on
      _callLowBalance.tryEmit(
        CallLowBalanceEvent(
          callId = callId,
          message = obj.optString("message", "Low balance: less than 1 minute remaining."),
        )
      )
    }

    instance.on("call:ended") { args ->
      val obj = args.firstOrNull() as? JSONObject ?: return@on
      val callId = obj.optString("callId")
      if (callId.isBlank()) return@on
      if (_pendingIncomingCall.value?.callId == callId) {
        _pendingIncomingCall.value = null
      }
      PushNotificationHelper.cancelIncomingCallNotification(context)
      _callEnded.tryEmit(
        CallEndedEvent(
          callId = callId,
          conversationId = obj.optString("conversationId"),
          reason = obj.optString("reason", "ENDED"),
          durationSeconds = obj.optInt("durationSeconds", 0),
        )
      )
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
    _pendingIncomingCall.value = null
    PushNotificationHelper.cancelIncomingCallNotification(context)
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

  suspend fun inviteCall(conversationId: String, mode: String): CallInviteResult {
    val s = socket
    if (s == null || !s.connected()) {
      scope.launch { connect() }
      return CallInviteResult(
        ok = false,
        error = "Reconnecting to SparkLovo real-time server. Please tap call again in a moment.",
      )
    }
    val payload = JSONObject()
      .put("conversationId", conversationId)
      .put("mode", mode)
    return withTimeoutOrNull(8_000L) {
      suspendCancellableCoroutine { cont ->
        s.emit("call:invite", payload, Ack { ackArgs ->
          val obj = ackArgs.firstOrNull() as? JSONObject
          if (obj == null) {
            if (cont.isActive) cont.resume(CallInviteResult(ok = false, error = "No server reply"))
            return@Ack
          }
          val bal = if (obj.has("coinBalance") && !obj.isNull("coinBalance")) obj.optInt("coinBalance") else null
          if (cont.isActive) {
            cont.resume(
              CallInviteResult(
                ok = obj.optBoolean("ok", false),
                callId = obj.optString("callId").takeIf { it.isNotBlank() && it != "null" },
                roomName = obj.optString("roomName").takeIf { it.isNotBlank() && it != "null" },
                coinsPerMinute = obj.optInt("coinsPerMinute", 10),
                isPremium = obj.optBoolean("isPremium", false),
                coinBalance = bal,
                error = obj.optString("error").takeIf { it.isNotBlank() && it != "null" },
                code = obj.optString("code").takeIf { it.isNotBlank() && it != "null" },
              )
            )
          }
        })
      }
    } ?: CallInviteResult(
      ok = false,
      error = "The call server did not respond. Make sure the latest SparkLovo update is deployed and try again.",
    )
  }

  suspend fun acceptCall(callId: String): Pair<Boolean, String?> {
    clearPendingIncomingCall(callId)
    val s = socket
    if (s == null || !s.connected()) {
      scope.launch { connect() }
      return false to "Reconnecting to server. Please try again."
    }
    val payload = JSONObject().put("callId", callId)
    return withTimeoutOrNull(8_000L) {
      suspendCancellableCoroutine { cont ->
        s.emit("call:accept", payload, Ack { ackArgs ->
          val obj = ackArgs.firstOrNull() as? JSONObject
          val ok = obj?.optBoolean("ok", false) ?: false
          val err = obj?.optString("error")?.takeIf { it.isNotBlank() && it != "null" }
          if (cont.isActive) cont.resume(ok to err)
        })
      }
    } ?: (false to "The call server did not respond in time.")
  }

  fun declineCall(callId: String) {
    clearPendingIncomingCall(callId)
    socket?.emit("call:decline", JSONObject().put("callId", callId))
  }

  fun cancelCall(callId: String) {
    socket?.emit("call:cancel", JSONObject().put("callId", callId))
  }

  fun endCall(callId: String, reason: String = "ENDED") {
    socket?.emit("call:end", JSONObject().put("callId", callId).put("reason", reason))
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
