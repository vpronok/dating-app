package com.spark.dating

import android.content.Context
import com.spark.dating.billing.PlayBillingManager
import com.spark.dating.data.BearerAuthInterceptor
import com.spark.dating.data.SessionStore
import com.spark.dating.data.SocketManager
import com.spark.dating.data.SparkApi
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.TokenRefreshAuthenticator
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.concurrent.TimeUnit

sealed class DeepLinkEvent {
  data class VerifyEmail(val email: String, val token: String) : DeepLinkEvent()
  data class VerifyEmailChange(val token: String) : DeepLinkEvent()
  data class VerifiedNotice(val type: String, val email: String?) : DeepLinkEvent()
}

class AppContainer(context: Context) {
  val json: Json = Json {
    ignoreUnknownKeys = true
    isLenient = true
    coerceInputValues = true
    explicitNulls = false
    encodeDefaults = true
  }

  val sessionStore = SessionStore(context)

  private val _sessionExpired = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
  val sessionExpired: SharedFlow<Unit> = _sessionExpired.asSharedFlow()

  val pendingNotificationConvoId = MutableStateFlow<String?>(null)
  val pendingDeepLink = MutableStateFlow<DeepLinkEvent?>(null)

  private val okHttpClient: OkHttpClient = OkHttpClient.Builder()
    .addInterceptor(BearerAuthInterceptor(sessionStore))
    .authenticator(
      TokenRefreshAuthenticator(
        sessionStore = sessionStore,
        json = json,
        onSessionExpired = { _sessionExpired.tryEmit(Unit) },
      )
    )
    .apply {
      if (BuildConfig.DEBUG) {
        addInterceptor(
          HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
          }
        )
      }
    }
    .connectTimeout(12, TimeUnit.SECONDS)
    .readTimeout(15, TimeUnit.SECONDS)
    .writeTimeout(15, TimeUnit.SECONDS)
    .callTimeout(20, TimeUnit.SECONDS)
    .retryOnConnectionFailure(true)
    .build()

  private val retrofit: Retrofit = Retrofit.Builder()
    .baseUrl("${BuildConfig.API_BASE_URL}/")
    .client(okHttpClient)
    .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
    .build()

  val api: SparkApi = retrofit.create(SparkApi::class.java)
  val socketManager = SocketManager(context, api)
  val repository = SparkRepository(
    context = context,
    api = api,
    sessionStore = sessionStore,
    socketManager = socketManager,
    json = json,
  )
  val billingManager = PlayBillingManager(context, repository)
}
