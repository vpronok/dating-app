package com.spark.dating.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import java.util.UUID

private val Context.sparkDataStore by preferencesDataStore(name = "spark_session")

data class StoredSession(
  val accessToken: String? = null,
  val refreshToken: String? = null,
  val userId: String? = null,
  val email: String? = null,
  val deviceId: String = "",
  val fcmToken: String? = null,
  val themeMode: String = "SYSTEM", // "SYSTEM" | "LIGHT" | "DARK"
) {
  val isLoggedIn: Boolean get() = !accessToken.isNullOrBlank() && !refreshToken.isNullOrBlank()
}

class SessionStore(private val context: Context) {
  private val keyAccess = stringPreferencesKey("access_token")
  private val keyRefresh = stringPreferencesKey("refresh_token")
  private val keyUserId = stringPreferencesKey("user_id")
  private val keyEmail = stringPreferencesKey("user_email")
  private val keyDeviceId = stringPreferencesKey("device_id")
  private val keyFcmToken = stringPreferencesKey("fcm_token")
  private val keyThemeMode = stringPreferencesKey("theme_mode")

  val sessionFlow: Flow<StoredSession> = context.sparkDataStore.data.map { prefs ->
    StoredSession(
      accessToken = prefs[keyAccess],
      refreshToken = prefs[keyRefresh],
      userId = prefs[keyUserId],
      email = prefs[keyEmail],
      deviceId = prefs[keyDeviceId].orEmpty(),
      fcmToken = prefs[keyFcmToken],
      themeMode = prefs[keyThemeMode] ?: "SYSTEM",
    )
  }

  suspend fun getSession(): StoredSession = sessionFlow.first()

  suspend fun getOrCreateDeviceId(): String {
    val existing = context.sparkDataStore.data.first()[keyDeviceId]
    if (!existing.isNullOrBlank()) return existing
    val created = "android-${UUID.randomUUID()}"
    context.sparkDataStore.edit { it[keyDeviceId] = created }
    return created
  }

  suspend fun saveAuth(
    accessToken: String,
    refreshToken: String,
    userId: String,
    email: String,
  ) {
    context.sparkDataStore.edit { prefs ->
      prefs[keyAccess] = accessToken
      prefs[keyRefresh] = refreshToken
      prefs[keyUserId] = userId
      prefs[keyEmail] = email
    }
  }

  suspend fun saveFcmToken(token: String) {
    context.sparkDataStore.edit { it[keyFcmToken] = token }
  }

  suspend fun saveThemeMode(mode: String) {
    val safe = if (mode in listOf("LIGHT", "DARK", "SYSTEM")) mode else "SYSTEM"
    context.sparkDataStore.edit { it[keyThemeMode] = safe }
  }

  suspend fun clearAuth() {
    context.sparkDataStore.edit { prefs ->
      prefs.remove(keyAccess)
      prefs.remove(keyRefresh)
      prefs.remove(keyUserId)
      prefs.remove(keyEmail)
    }
  }
}
