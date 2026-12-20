package com.spark.dating.data

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import retrofit2.Response

sealed class ApiResult<out T> {
  data class Success<T>(val data: T) : ApiResult<T>()
  data class Error(
    val message: String,
    val statusCode: Int = 0,
    val errorCode: String? = null,
    val required: Int? = null,
  ) : ApiResult<Nothing>()
}

class SparkRepository(
  private val context: Context,
  private val api: SparkApi,
  val sessionStore: SessionStore,
  val socketManager: SocketManager,
  private val json: Json,
) {
  private fun <T> parseResponse(res: Response<T>): ApiResult<T> {
    if (res.isSuccessful) {
      val body = res.body()
      if (body != null) return ApiResult.Success(body)
    }
    val rawErr = runCatching { res.errorBody()?.string() }.getOrNull()
    val parsed = rawErr?.let {
      runCatching { json.decodeFromString(ApiErrorResponse.serializer(), it) }.getOrNull()
    }
    return ApiResult.Error(
      message = parsed?.error ?: "Request failed (${res.code()})",
      statusCode = res.code(),
      errorCode = parsed?.code,
      required = parsed?.required,
    )
  }

  private suspend fun <T> safeCall(block: suspend () -> Response<T>): ApiResult<T> =
    withContext(Dispatchers.IO) {
      try {
        parseResponse(block())
      } catch (tce: kotlinx.coroutines.TimeoutCancellationException) {
        ApiResult.Error("Request timed out (${tce.message ?: "timeout"})")
      } catch (ce: kotlinx.coroutines.CancellationException) {
        throw ce
      } catch (e: Exception) {
        ApiResult.Error("${e.javaClass.simpleName}: ${e.message ?: "Network error"}")
      }
    }

  suspend fun login(email: String, password: String): ApiResult<AuthResponse> {
    val deviceId = sessionStore.getOrCreateDeviceId()
    val res = safeCall { api.login(AuthRequest(email.trim(), password, deviceId)) }
    if (res is ApiResult.Success) {
      val d = res.data
      sessionStore.saveAuth(d.accessToken, d.refreshToken, d.user.id, d.user.email)
      registerStoredFcmToken()
      socketManager.connect()
    }
    return res
  }

  suspend fun register(email: String, password: String): ApiResult<AuthResponse> {
    val deviceId = sessionStore.getOrCreateDeviceId()
    val res = safeCall { api.register(AuthRequest(email.trim(), password, deviceId)) }
    if (res is ApiResult.Success) {
      val d = res.data
      sessionStore.saveAuth(d.accessToken, d.refreshToken, d.user.id, d.user.email)
      registerStoredFcmToken()
      socketManager.connect()
    }
    return res
  }

  suspend fun resendVerification(email: String): ApiResult<OkResponse> =
    safeCall { api.resendVerification(EmailOnlyRequest(email.trim().lowercase())) }

  suspend fun verifyEmail(email: String, token: String): ApiResult<VerifyEmailResponse> =
    safeCall { api.verifyEmail(VerifyEmailRequest(email.trim().lowercase(), token.trim())) }

  suspend fun verifyEmailChange(token: String): ApiResult<VerifyEmailResponse> =
    safeCall { api.verifyEmailChange(VerifyEmailChangeRequest(token.trim())) }

  suspend fun forgotPassword(email: String): ApiResult<OkResponse> =
    safeCall { api.forgotPassword(EmailOnlyRequest(email.trim().lowercase())) }

  suspend fun logout() {
    val session = sessionStore.getSession()
    runCatching {
      api.logout(
        LogoutRequest(
          refreshToken = session.refreshToken,
          deviceToken = session.fcmToken,
        )
      )
    }
    socketManager.disconnect()
    sessionStore.clearAuth()
  }

  suspend fun deleteAccount(password: String): ApiResult<OkResponse> {
    val res = safeCall { api.deleteAccount(DeleteAccountRequest(password)) }
    if (res is ApiResult.Success) {
      socketManager.disconnect()
      sessionStore.clearAuth()
    }
    return res
  }

  suspend fun getMe(): ApiResult<MeResponse> = safeCall { api.getMe() }
  suspend fun requestEmailChange(newEmail: String, currentPassword: String): ApiResult<UpdateEmailResponse> =
    safeCall { api.requestEmailChange(UpdateEmailRequest(newEmail.trim(), currentPassword)) }
  suspend fun cancelEmailChange(): ApiResult<OkResponse> = safeCall { api.cancelEmailChange() }
  suspend fun getProfile(): ApiResult<ProfileResponse> = safeCall { api.getProfile() }
  suspend fun updateProfile(req: ProfileUpdateRequest): ApiResult<ProfileResponse> =
    safeCall { api.updateProfile(req) }

  suspend fun setPrimaryPhoto(id: String): ApiResult<OkResponse> =
    safeCall { api.setPrimaryPhoto(id) }

  suspend fun deletePhoto(id: String): ApiResult<OkResponse> =
    safeCall { api.deletePhoto(id) }

  suspend fun updateLocation(lat: Double, lng: Double, city: String?): ApiResult<OkResponse> =
    safeCall { api.updateLocation(LocationUpdateRequest(lat, lng, city)) }

  suspend fun getPreferences(): ApiResult<PreferenceResponse> = safeCall { api.getPreferences() }
  suspend fun updatePreferences(pref: PreferenceDto): ApiResult<PreferenceResponse> =
    safeCall { api.updatePreferences(pref) }

  suspend fun getDiscover(): ApiResult<DiscoverResponse> = safeCall { api.getDiscover() }

  suspend fun getVideoCallUsers(): ApiResult<VideoCallUsersResponse> =
    safeCall { api.getVideoCallUsers() }

  suspend fun prepareDirectVideoCall(targetUserId: String): ApiResult<StartDirectVideoCallResponse> =
    safeCall { api.prepareDirectVideoCall(StartDirectVideoCallRequest(targetUserId)) }

  suspend fun getDiscoverHistory(filter: String = "all"): ApiResult<DiscoverHistoryResponse> =
    safeCall { api.getDiscoverHistory(filter) }

  suspend fun sendMessageRequest(
    targetUserId: String,
    content: String,
  ): ApiResult<MessageRequestResponse> =
    safeCall { api.sendMessageRequest(MessageRequestBody(targetUserId, content.trim())) }

  suspend fun swipe(swipeeId: String, type: String): ApiResult<SwipeResponse> =
    safeCall { api.swipe(SwipeRequest(swipeeId, type)) }

  suspend fun boostProfile(): ApiResult<BoostResponse> = safeCall { api.boostProfile() }
  suspend fun getMatches(): ApiResult<MatchesResponse> = safeCall { api.getMatches() }
  suspend fun getMessages(conversationId: String): ApiResult<MessagesResponse> =
    safeCall { api.getMessages(conversationId) }

  suspend fun blockUser(targetId: String): ApiResult<OkResponse> =
    safeCall { api.blockUser(BlockRequest(targetId)) }

  suspend fun reportUser(targetId: String, reason: String, details: String?): ApiResult<OkResponse> =
    safeCall { api.reportUser(ReportRequest(targetId, reason, details)) }

  suspend fun getCallToken(
    conversationId: String,
    roomName: String,
    mode: String,
    role: String,
  ): ApiResult<CallTokenResponse> = safeCall {
    api.getCallToken(CallTokenRequest(conversationId, roomName, mode, role))
  }

  suspend fun getWallet(): ApiResult<WalletDetailResponse> = safeCall { api.getWallet() }

  suspend fun getGooglePlayProducts(): ApiResult<GooglePlayProductsResponse> =
    safeCall { api.getGooglePlayProducts() }

  suspend fun verifyGooglePlayPurchase(
    productId: String,
    purchaseToken: String,
    orderId: String? = null,
  ): ApiResult<GooglePlayVerifyResponse> = safeCall {
    api.verifyGooglePlayPurchase(GooglePlayVerifyRequest(productId, purchaseToken, orderId))
  }

  suspend fun startMpesaCheckout(
    kind: String,
    amountUsd: Double?,
    phoneNumber: String,
  ): ApiResult<MpesaCheckoutResponse> =
    safeCall {
      api.startMpesaCheckout(
        MpesaCheckoutRequest(
          kind = kind,
          amountUsd = if (kind == "COIN_TOPUP") amountUsd else null,
          method = "MPESA_STK",
          phoneNumber = phoneNumber.trim(),
        )
      )
    }

  suspend fun getMpesaStatus(paymentId: String): ApiResult<MpesaStatusResponse> =
    safeCall { api.getMpesaStatus(paymentId) }

  suspend fun registerFcmToken(token: String) {
    sessionStore.saveFcmToken(token)
    if (sessionStore.getSession().isLoggedIn) {
      safeCall { api.registerDevice(DeviceTokenRequest(token = token, platform = "ANDROID")) }
    }
  }

  private suspend fun registerStoredFcmToken() {
    val fcm = sessionStore.getSession().fcmToken
    if (!fcm.isNullOrBlank()) {
      runCatching { api.registerDevice(DeviceTokenRequest(token = fcm, platform = "ANDROID")) }
    }
  }

  suspend fun uploadProfilePhoto(uri: Uri): ApiResult<PhotoUploadResponse> {
    val part = uriToMultipart(uri) ?: return ApiResult.Error("Could not read selected image")
    return safeCall { api.uploadProfilePhoto(part) }
  }

  suspend fun submitVerificationSelfie(uri: Uri): ApiResult<VerificationResponse> {
    val part = uriToMultipart(uri) ?: return ApiResult.Error("Could not read selfie image")
    return safeCall { api.submitVerificationSelfie(part) }
  }

  suspend fun uploadChatImage(uri: Uri): ApiResult<ChatUploadResponse> {
    val part = uriToMultipart(uri) ?: return ApiResult.Error("Could not read selected image")
    return safeCall { api.uploadChatImage(part) }
  }

  private suspend fun uriToMultipart(uri: Uri): MultipartBody.Part? = withContext(Dispatchers.IO) {
    try {
      val resolver = context.contentResolver
      val mimeType = resolver.getType(uri) ?: "image/jpeg"
      val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: return@withContext null
      val ext = when (mimeType) {
        "image/png" -> ".png"
        "image/webp" -> ".webp"
        "image/gif" -> ".gif"
        else -> ".jpg"
      }
      val body = bytes.toRequestBody(mimeType.toMediaTypeOrNull())
      MultipartBody.Part.createFormData("file", "upload_${System.currentTimeMillis()}$ext", body)
    } catch (_: Exception) {
      null
    }
  }
}
