package com.spark.dating.data

import com.spark.dating.BuildConfig
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import okhttp3.Authenticator
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.Route
import java.util.concurrent.TimeUnit

class BearerAuthInterceptor(
  private val sessionStore: SessionStore,
) : Interceptor {
  override fun intercept(chain: Interceptor.Chain): Response {
    val original = chain.request()
    val path = original.url.encodedPath
    if (
      path.startsWith("/api/mobile/auth/login") ||
      path.startsWith("/api/mobile/auth/register") ||
      path.startsWith("/api/mobile/auth/refresh")
    ) {
      return chain.proceed(original)
    }

    val token = runBlocking { sessionStore.getSession().accessToken }
    if (token.isNullOrBlank()) {
      return chain.proceed(original)
    }

    val authed = original.newBuilder()
      .header("Authorization", "Bearer $token")
      .build()
    return chain.proceed(authed)
  }
}

class TokenRefreshAuthenticator(
  private val sessionStore: SessionStore,
  private val json: Json,
  private val onSessionExpired: () -> Unit,
) : Authenticator {
  private val refreshClient = OkHttpClient.Builder()
    .connectTimeout(10, TimeUnit.SECONDS)
    .readTimeout(10, TimeUnit.SECONDS)
    .callTimeout(12, TimeUnit.SECONDS)
    .build()
  private val lock = Any()

  override fun authenticate(route: Route?, response: Response): Request? {
    if (responseCount(response) >= 2) return null
    val path = response.request.url.encodedPath
    if (path.startsWith("/api/mobile/auth/")) return null

    synchronized(lock) {
      val current = runBlocking { sessionStore.getSession() }
      val requestToken = response.request.header("Authorization")?.removePrefix("Bearer ")?.trim()

      // Another concurrent call already refreshed the token
      if (!current.accessToken.isNullOrBlank() && current.accessToken != requestToken) {
        return response.request.newBuilder()
          .header("Authorization", "Bearer ${current.accessToken}")
          .build()
      }

      val refreshToken = current.refreshToken
      if (refreshToken.isNullOrBlank()) {
        runBlocking { sessionStore.clearAuth() }
        onSessionExpired()
        return null
      }

      val bodyStr = json.encodeToString(
        RefreshRequest.serializer(),
        RefreshRequest(refreshToken = refreshToken, deviceId = current.deviceId.ifBlank { null }),
      )
      val refreshReq = Request.Builder()
        .url("${BuildConfig.API_BASE_URL}/api/mobile/auth/refresh")
        .post(bodyStr.toRequestBody("application/json; charset=utf-8".toMediaType()))
        .build()

      return try {
        refreshClient.newCall(refreshReq).execute().use { res ->
          if (!res.isSuccessful) {
            runBlocking { sessionStore.clearAuth() }
            onSessionExpired()
            return null
          }
          val raw = res.body?.string().orEmpty()
          val auth = json.decodeFromString(AuthResponse.serializer(), raw)
          runBlocking {
            sessionStore.saveAuth(
              accessToken = auth.accessToken,
              refreshToken = auth.refreshToken,
              userId = auth.user.id,
              email = auth.user.email,
            )
          }
          response.request.newBuilder()
            .header("Authorization", "Bearer ${auth.accessToken}")
            .build()
        }
      } catch (_: Exception) {
        null
      }
    }
  }

  private fun responseCount(response: Response): Int {
    var count = 1
    var prior = response.priorResponse
    while (prior != null) {
      count++
      prior = prior.priorResponse
    }
    return count
  }
}
