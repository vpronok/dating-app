package com.spark.dating.data

import com.spark.dating.BuildConfig
import kotlinx.serialization.Serializable

fun resolveMediaUrl(url: String?): String? {
  if (url.isNullOrBlank()) return null
  if (url.startsWith("http://") || url.startsWith("https://")) return url
  val base = BuildConfig.API_BASE_URL.trimEnd('/')
  return if (url.startsWith("/")) "$base$url" else "$base/$url"
}

// ---- Auth ----
@Serializable
data class AuthRequest(
  val email: String,
  val password: String,
  val deviceId: String? = null,
)

@Serializable
data class RefreshRequest(
  val refreshToken: String,
  val deviceId: String? = null,
)

@Serializable
data class LogoutRequest(
  val refreshToken: String? = null,
  val deviceToken: String? = null,
)

@Serializable
data class DeleteAccountRequest(
  val password: String,
)

@Serializable
data class EmailOnlyRequest(
  val email: String,
)

@Serializable
data class VerifyEmailRequest(
  val email: String,
  val token: String,
)

@Serializable
data class VerifyEmailChangeRequest(
  val token: String,
)

@Serializable
data class VerifyEmailResponse(
  val ok: Boolean = false,
  val alreadyVerified: Boolean = false,
  val message: String? = null,
  val error: String? = null,
)

@Serializable
data class AuthUserDto(
  val id: String,
  val email: String,
  val pendingEmail: String? = null,
  val role: String = "MEMBER",
)

@Serializable
data class UpdateEmailRequest(
  val newEmail: String,
  val currentPassword: String,
)

@Serializable
data class UpdateEmailResponse(
  val ok: Boolean = false,
  val pendingEmail: String? = null,
  val message: String? = null,
  val error: String? = null,
)

@Serializable
data class AuthResponse(
  val accessToken: String,
  val refreshToken: String,
  val expiresIn: Int = 900,
  val user: AuthUserDto,
)

@Serializable
data class OkResponse(
  val ok: Boolean = true,
  val error: String? = null,
)

// ---- Bootstrap / Profile / Preferences ----
@Serializable
data class PhotoDto(
  val id: String,
  val url: String,
  val order: Int = 0,
  val isPrimary: Boolean = false,
  val status: String = "APPROVED",
)

@Serializable
data class ProfileDto(
  val id: String = "",
  val userId: String = "",
  val displayName: String = "",
  val bio: String? = null,
  val birthDate: String = "",
  val gender: String = "",
  val city: String? = null,
  val country: String? = null,
  val phoneNumber: String? = null,
  val latitude: Double? = null,
  val longitude: Double? = null,
  val interests: List<String> = emptyList(),
  val isVerified: Boolean = false,
  val photos: List<PhotoDto> = emptyList(),
)

@Serializable
data class ProfileResponse(
  val profile: ProfileDto? = null,
)

@Serializable
data class ProfileUpdateRequest(
  val displayName: String,
  val bio: String? = null,
  val birthDate: String,
  val gender: String,
  val city: String? = null,
  val country: String? = null,
  val phoneNumber: String? = null,
  val interests: List<String> = emptyList(),
)

@Serializable
data class PhotoUploadResponse(
  val photo: PhotoDto,
)

@Serializable
data class VerificationDto(
  val id: String,
  val status: String,
  val selfieUrl: String,
  val createdAt: String? = null,
)

@Serializable
data class VerificationResponse(
  val request: VerificationDto,
)

@Serializable
data class PreferenceDto(
  val minAge: Int = 18,
  val maxAge: Int = 99,
  val maxDistanceKm: Int = 50,
  val seekingGenders: List<String> = emptyList(),
  val videoCallQuality: String = "DATA_SAVER",
)

@Serializable
data class PreferenceResponse(
  val preference: PreferenceDto? = null,
)

@Serializable
data class LocationUpdateRequest(
  val latitude: Double,
  val longitude: Double,
  val city: String? = null,
)

@Serializable
data class PricingDto(
  val messageCoinCost: Int = 1,
  val superLikeCoinCost: Int = 3,
  val boostCoinCost: Int = 10,
  val boostDurationMinutes: Int = 30,
  val callCoinsPerMinute: Int = 10,
  val premiumMonthlyPriceUsd: Double = 19.99,
  val usdToKesRate: Double = 130.0,
)

@Serializable
data class WalletSummaryDto(
  val coinBalance: Int = 0,
  val freeMessagesUsed: Int = 0,
  val freeMessageLimit: Int = 6,
  val freeMessagesRemaining: Int = 6,
  val isPremium: Boolean = false,
  val premiumUntil: String? = null,
  val isBoosted: Boolean = false,
  val boostedUntil: String? = null,
  val country: String? = null,
  val pricing: PricingDto = PricingDto(),
)

@Serializable
data class CoinTransactionDto(
  val id: String,
  val amount: Int,
  val balanceAfter: Int,
  val type: String,
  val description: String,
  val reference: String? = null,
  val createdAt: String,
)

@Serializable
data class PaymentGatewaysDto(
  val sandboxEnabled: Boolean = false,
  val mpesaConfigured: Boolean = false,
  val paystackConfigured: Boolean = false,
)

@Serializable
data class WalletDetailResponse(
  val coinBalance: Int = 0,
  val freeMessagesUsed: Int = 0,
  val freeMessageLimit: Int = 6,
  val freeMessagesRemaining: Int = 6,
  val isPremium: Boolean = false,
  val premiumUntil: String? = null,
  val isBoosted: Boolean = false,
  val boostedUntil: String? = null,
  val country: String? = null,
  val pricing: PricingDto = PricingDto(),
  val gateways: PaymentGatewaysDto = PaymentGatewaysDto(),
  val recentTransactions: List<CoinTransactionDto> = emptyList(),
)

@Serializable
data class MeResponse(
  val user: AuthUserDto,
  val profile: ProfileDto? = null,
  val preference: PreferenceDto? = null,
  val latestVerification: VerificationDto? = null,
  val wallet: WalletSummaryDto = WalletSummaryDto(),
)

// ---- Discover & Swipes ----
@Serializable
data class CandidateDto(
  val userId: String,
  val displayName: String,
  val bio: String? = null,
  val city: String? = null,
  val age: Int = 18,
  val interests: List<String> = emptyList(),
  val isVerified: Boolean = false,
  val isBoosted: Boolean = false,
  val mySwipeType: String? = null, // LIKE, SUPERLIKE, PASS, or null
  val previouslyLiked: Boolean = false,
  val likedType: String? = null,
  val isMatched: Boolean = false,
  val conversationId: String? = null,
  val lastActiveAt: String? = null,
  val photos: List<String> = emptyList(),
  val distanceKm: Int? = null,
)

@Serializable
data class VideoCallUserDto(
  val userId: String,
  val displayName: String,
  val age: Int = 18,
  val city: String? = null,
  val bio: String? = null,
  val isVerified: Boolean = false,
  val isBoosted: Boolean = false,
  val photo: String? = null,
  val distanceKm: Int? = null,
  val isMatched: Boolean = false,
  val conversationId: String? = null,
  val lastActiveAt: String = "",
)

@Serializable
data class VideoCallUsersResponse(
  val users: List<VideoCallUserDto> = emptyList(),
)

@Serializable
data class StartDirectVideoCallRequest(
  val targetUserId: String,
)

@Serializable
data class StartDirectVideoCallResponse(
  val ok: Boolean = false,
  val conversationId: String? = null,
  val otherUser: MatchOtherUserDto? = null,
  val error: String? = null,
)

@Serializable
data class DiscoverResponse(
  val candidates: List<CandidateDto> = emptyList(),
  val totalCount: Int? = null,
)

@Serializable
data class HistoryCandidateDto(
  val userId: String,
  val displayName: String,
  val bio: String? = null,
  val city: String? = null,
  val age: Int = 18,
  val interests: List<String> = emptyList(),
  val isVerified: Boolean = false,
  val photos: List<String> = emptyList(),
  val distanceKm: Int? = null,
  val swipeType: String = "LIKE", // LIKE, SUPERLIKE, PASS
  val swipedAt: String = "",
  val isMatched: Boolean = false,
  val conversationId: String? = null,
)

@Serializable
data class DiscoverHistoryResponse(
  val items: List<HistoryCandidateDto> = emptyList(),
)

@Serializable
data class MessageRequestBody(
  val targetUserId: String,
  val content: String,
)

@Serializable
data class MessageRequestResponse(
  val ok: Boolean = false,
  val matchId: String? = null,
  val conversationId: String? = null,
  val error: String? = null,
  val code: String? = null,
)

@Serializable
data class SwipeRequest(
  val swipeeId: String,
  val type: String, // LIKE, PASS, SUPERLIKE
)

@Serializable
data class SwipeResponse(
  val match: Boolean = false,
  val matchId: String? = null,
  val conversationId: String? = null,
  val coinBalance: Int? = null,
  val error: String? = null,
  val code: String? = null,
  val required: Int? = null,
)

@Serializable
data class BoostResponse(
  val ok: Boolean = false,
  val boostedUntil: String? = null,
  val coinBalance: Int? = null,
  val error: String? = null,
  val code: String? = null,
)

// ---- Matches & Chat ----
@Serializable
data class MatchOtherUserDto(
  val id: String,
  val displayName: String,
  val city: String? = null,
  val bio: String? = null,
  val isVerified: Boolean = false,
  val photo: String? = null,
  val lastActiveAt: String? = null,
)

@Serializable
data class LastMessageDto(
  val id: String,
  val senderId: String,
  val type: String = "TEXT",
  val content: String? = null,
  val hasRedactedContact: Boolean = false,
  val createdAt: String,
)

@Serializable
data class MatchItemDto(
  val matchId: String,
  val conversationId: String,
  val otherUser: MatchOtherUserDto,
  val unreadCount: Int = 0,
  val lastMessage: LastMessageDto? = null,
  val lastActivityAt: String,
)

@Serializable
data class MatchesResponse(
  val matches: List<MatchItemDto> = emptyList(),
)

@Serializable
data class ChatMessageDto(
  val id: String,
  val conversationId: String,
  val senderId: String,
  val content: String = "",
  val mediaUrl: String? = null,
  val type: String = "TEXT",
  val status: String = "SENT",
  val createdAt: String = "",
  val hasRedactedContact: Boolean = false,
  val pending: Boolean = false,
)

@Serializable
data class MessagesResponse(
  val messages: List<ChatMessageDto> = emptyList(),
)

@Serializable
data class UnreadResponse(
  val total: Int = 0,
  val byConversation: Map<String, Int> = emptyMap(),
)

@Serializable
data class SocketTokenResponse(
  val token: String,
)

@Serializable
data class ChatUploadResponse(
  val url: String,
)

// ---- Safety ----
@Serializable
data class BlockRequest(
  val targetId: String,
)

@Serializable
data class ReportRequest(
  val targetId: String,
  val reason: String,
  val details: String? = null,
)

// ---- Google Play Billing ----
@Serializable
data class GooglePlayProductDto(
  val productId: String,
  val productType: String, // "inapp" | "subs"
  val kind: String, // "COIN_TOPUP" | "PREMIUM_MONTHLY"
  val title: String,
  val amountUsd: Double,
  val coins: Int = 0,
  val premiumDays: Int = 0,
)

@Serializable
data class GooglePlayProductsResponse(
  val products: List<GooglePlayProductDto> = emptyList(),
  val googlePlayConfigured: Boolean = false,
  val sandboxEnabled: Boolean = false,
)

@Serializable
data class GooglePlayVerifyRequest(
  val productId: String,
  val purchaseToken: String,
  val orderId: String? = null,
)

@Serializable
data class GooglePlayVerifyResponse(
  val ok: Boolean = false,
  val alreadyFulfilled: Boolean = false,
  val coinBalance: Int = 0,
  val premiumUntil: String? = null,
  val error: String? = null,
)

// ---- M-Pesa Checkout (Hashback STK Push for Coin Packs & Monthly Premium) ----
@Serializable
data class MpesaCheckoutRequest(
  val kind: String = "PREMIUM_MONTHLY",
  val amountUsd: Double? = null,
  val method: String = "MPESA_STK",
  val phoneNumber: String,
)

@Serializable
data class MpesaCheckoutPaymentDto(
  val id: String = "",
  val status: String = "PENDING",
)

@Serializable
data class MpesaCheckoutResponse(
  val status: String = "PENDING",
  val message: String? = null,
  val payment: MpesaCheckoutPaymentDto? = null,
  val error: String? = null,
)

@Serializable
data class MpesaStatusResponse(
  val status: String = "PENDING",
  val message: String? = null,
  val error: String? = null,
)

// ---- Voice & Video Calls (LiveKit, No Recording) ----
@Serializable
data class CallTokenRequest(
  val conversationId: String,
  val roomName: String,
  val mode: String = "VIDEO",
  val role: String = "CALLER",
)

@Serializable
data class CallTokenResponse(
  val url: String,
  val token: String,
  val roomName: String,
  val callCoinsPerMinute: Int = 10,
  val isPremium: Boolean = false,
  val coinBalance: Int = 0,
  val videoCallQuality: String = "DATA_SAVER",
  val recorded: Boolean = false,
)

// ---- Devices (FCM) ----
@Serializable
data class DeviceTokenRequest(
  val token: String,
  val platform: String = "ANDROID",
)

@Serializable
data class ApiErrorResponse(
  val error: String? = null,
  val code: String? = null,
  val required: Int? = null,
)
