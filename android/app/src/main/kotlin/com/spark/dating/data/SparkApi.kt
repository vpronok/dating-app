package com.spark.dating.data

import okhttp3.MultipartBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.HTTP
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Part
import retrofit2.http.Path

interface SparkApi {
  // Mobile Auth
  @POST("/api/mobile/auth/register")
  suspend fun register(@Body body: AuthRequest): Response<AuthResponse>

  @POST("/api/mobile/auth/login")
  suspend fun login(@Body body: AuthRequest): Response<AuthResponse>

  @POST("/api/mobile/auth/refresh")
  suspend fun refresh(@Body body: RefreshRequest): Response<AuthResponse>

  @POST("/api/mobile/auth/logout")
  suspend fun logout(@Body body: LogoutRequest): Response<OkResponse>

  @POST("/api/auth/resend-verification")
  suspend fun resendVerification(@Body body: EmailOnlyRequest): Response<OkResponse>

  @POST("/api/auth/verify-email")
  suspend fun verifyEmail(@Body body: VerifyEmailRequest): Response<VerifyEmailResponse>

  @POST("/api/auth/verify-email-change")
  suspend fun verifyEmailChange(@Body body: VerifyEmailChangeRequest): Response<VerifyEmailResponse>

  @POST("/api/auth/forgot-password")
  suspend fun forgotPassword(@Body body: EmailOnlyRequest): Response<OkResponse>

  @GET("/api/mobile/me")
  suspend fun getMe(): Response<MeResponse>

  @HTTP(method = "DELETE", path = "/api/account", hasBody = true)
  suspend fun deleteAccount(@Body body: DeleteAccountRequest): Response<OkResponse>

  @POST("/api/account/email")
  suspend fun requestEmailChange(@Body body: UpdateEmailRequest): Response<UpdateEmailResponse>

  @DELETE("/api/account/email")
  suspend fun cancelEmailChange(): Response<OkResponse>

  // Profile, Photos, Location, Verification
  @GET("/api/profile")
  suspend fun getProfile(): Response<ProfileResponse>

  @PUT("/api/profile")
  suspend fun updateProfile(@Body body: ProfileUpdateRequest): Response<ProfileResponse>

  @Multipart
  @POST("/api/profile/photo")
  suspend fun uploadProfilePhoto(@Part file: MultipartBody.Part): Response<PhotoUploadResponse>

  @PATCH("/api/profile/photo/{id}")
  suspend fun setPrimaryPhoto(@Path("id") id: String): Response<OkResponse>

  @DELETE("/api/profile/photo/{id}")
  suspend fun deletePhoto(@Path("id") id: String): Response<OkResponse>

  @POST("/api/profile/location")
  suspend fun updateLocation(@Body body: LocationUpdateRequest): Response<OkResponse>

  @Multipart
  @POST("/api/profile/verify")
  suspend fun submitVerificationSelfie(@Part file: MultipartBody.Part): Response<VerificationResponse>

  // Preferences
  @GET("/api/preferences")
  suspend fun getPreferences(): Response<PreferenceResponse>

  @PUT("/api/preferences")
  suspend fun updatePreferences(@Body body: PreferenceDto): Response<PreferenceResponse>

  // Discover, Swiping, History, Message Requests & Boost
  @GET("/api/discover")
  suspend fun getDiscover(): Response<DiscoverResponse>

  @GET("/api/discover/video-call")
  suspend fun getVideoCallUsers(): Response<VideoCallUsersResponse>

  @POST("/api/discover/video-call")
  suspend fun prepareDirectVideoCall(
    @Body body: StartDirectVideoCallRequest,
  ): Response<StartDirectVideoCallResponse>

  @GET("/api/discover/history")
  suspend fun getDiscoverHistory(
    @retrofit2.http.Query("filter") filter: String = "all",
  ): Response<DiscoverHistoryResponse>

  @POST("/api/message-requests")
  suspend fun sendMessageRequest(
    @Body body: MessageRequestBody,
  ): Response<MessageRequestResponse>

  @POST("/api/swipe")
  suspend fun swipe(@Body body: SwipeRequest): Response<SwipeResponse>

  @POST("/api/boost")
  suspend fun boostProfile(): Response<BoostResponse>

  // Matches & Chat
  @GET("/api/matches")
  suspend fun getMatches(): Response<MatchesResponse>

  @GET("/api/conversations/{id}/messages")
  suspend fun getMessages(@Path("id") conversationId: String): Response<MessagesResponse>

  @GET("/api/conversations/unread")
  suspend fun getUnread(): Response<UnreadResponse>

  @GET("/api/socket-token")
  suspend fun getSocketToken(): Response<SocketTokenResponse>

  @Multipart
  @POST("/api/chat/upload")
  suspend fun uploadChatImage(@Part file: MultipartBody.Part): Response<ChatUploadResponse>

  // Safety
  @POST("/api/block")
  suspend fun blockUser(@Body body: BlockRequest): Response<OkResponse>

  @POST("/api/report")
  suspend fun reportUser(@Body body: ReportRequest): Response<OkResponse>

  // Wallet & Google Play Billing
  @GET("/api/wallet")
  suspend fun getWallet(): Response<WalletDetailResponse>

  @GET("/api/payments/google-play/products")
  suspend fun getGooglePlayProducts(): Response<GooglePlayProductsResponse>

  @POST("/api/payments/google-play/verify")
  suspend fun verifyGooglePlayPurchase(
    @Body body: GooglePlayVerifyRequest,
  ): Response<GooglePlayVerifyResponse>

  @POST("/api/payments/checkout")
  suspend fun startMpesaCheckout(
    @Body body: MpesaCheckoutRequest,
  ): Response<MpesaCheckoutResponse>

  @GET("/api/payments/mpesa/status")
  suspend fun getMpesaStatus(
    @retrofit2.http.Query("paymentId") paymentId: String,
  ): Response<MpesaStatusResponse>

  // Voice & Video Calls (LiveKit)
  @POST("/api/calls/token")
  suspend fun getCallToken(@Body body: CallTokenRequest): Response<CallTokenResponse>

  // FCM Device Tokens
  @POST("/api/devices/register")
  suspend fun registerDevice(@Body body: DeviceTokenRequest): Response<OkResponse>
}
