package com.spark.dating.ui.settings

import android.Manifest
import android.annotation.SuppressLint
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.DeleteForever
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.google.android.gms.location.LocationServices
import com.spark.dating.data.ApiResult
import com.spark.dating.data.PreferenceDto
import com.spark.dating.data.ProfileDto
import com.spark.dating.data.SparkRepository
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkSurface
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlin.math.roundToInt

private val GENDER_FILTERS = listOf(
  "male" to "Male",
  "female" to "Female",
  "non-binary" to "Non-binary",
  "other" to "Other",
)

private val VIDEO_QUALITY_OPTIONS = listOf(
  Triple("DATA_SAVER", "Data Saver (360p)", "Default · Low data, smooth on 3G/4G"),
  Triple("STANDARD", "Standard (480p)", "Balanced clarity & data usage"),
  Triple("HD", "High Quality (720p)", "Crisp HD · Best on Wi-Fi"),
  Triple("AUDIO_ONLY", "Audio Only", "Minimal data · Camera stays off"),
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(
  repository: SparkRepository,
  initialPreference: PreferenceDto?,
  initialProfile: ProfileDto?,
  themeMode: String = "SYSTEM",
  onThemeModeChange: (String) -> Unit = {},
  onBack: () -> Unit,
  onSignedOut: () -> Unit,
  onUpdated: () -> Unit,
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()

  var minAgeText by remember(initialPreference) {
    mutableStateOf((initialPreference?.minAge ?: 18).toString())
  }
  var maxAgeText by remember(initialPreference) {
    mutableStateOf((initialPreference?.maxAge ?: 99).toString())
  }
  var distanceKm by remember(initialPreference) {
    mutableFloatStateOf((initialPreference?.maxDistanceKm ?: 50).coerceIn(5, 500).toFloat())
  }
  var seeking by remember(initialPreference) {
    mutableStateOf(initialPreference?.seekingGenders ?: emptyList())
  }
  var videoCallQuality by remember(initialPreference) {
    mutableStateOf(initialPreference?.videoCallQuality ?: "DATA_SAVER")
  }
  var city by remember(initialProfile) { mutableStateOf(initialProfile?.city.orEmpty()) }
  var lat by remember(initialProfile) { mutableStateOf(initialProfile?.latitude) }
  var lng by remember(initialProfile) { mutableStateOf(initialProfile?.longitude) }

  var busy by remember { mutableStateOf(false) }
  var feedback by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

  // Account deletion dialog (Google Play Store requirement)
  var showDeleteDialog by remember { mutableStateOf(false) }
  var deletePassword by remember { mutableStateOf("") }
  var deleteError by remember { mutableStateOf<String?>(null) }

  @SuppressLint("MissingPermission")
  fun fetchAndSaveLocation() {
    busy = true
    feedback = null
    scope.launch {
      try {
        val fused = LocationServices.getFusedLocationProviderClient(context)
        val loc = fused.lastLocation.await()
        if (loc == null) {
          feedback = false to "Could not get GPS fix yet. Enable location services and retry."
        } else {
          when (val res = repository.updateLocation(loc.latitude, loc.longitude, city.trim().ifBlank { null })) {
            is ApiResult.Success -> {
              lat = loc.latitude
              lng = loc.longitude
              feedback = true to "Location updated!"
              onUpdated()
            }
            is ApiResult.Error -> feedback = false to res.message
          }
        }
      } catch (e: Exception) {
        feedback = false to (e.message ?: "Location error")
      } finally {
        busy = false
      }
    }
  }

  val locationPermissionLauncher = rememberLauncherForActivityResult(
    ActivityResultContracts.RequestMultiplePermissions()
  ) { perms ->
    val granted = perms[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
      perms[Manifest.permission.ACCESS_COARSE_LOCATION] == true
    if (granted) {
      fetchAndSaveLocation()
    } else {
      feedback = false to "Location permission denied."
    }
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(SparkBg),
  ) {
    TopAppBar(
      title = { Text("Settings", fontWeight = FontWeight.Bold, color = SparkSlate900) },
      colors = TopAppBarDefaults.topAppBarColors(containerColor = SparkSurface),
      navigationIcon = {
        IconButton(onClick = onBack) {
          Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = SparkSlate900)
        }
      },
    )

    Column(
      modifier = Modifier
        .weight(1f)
        .verticalScroll(rememberScrollState())
        .padding(16.dp),
      verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
      if (feedback != null) {
        val (ok, msg) = feedback!!
        Surface(
          color = if (ok) SparkGreen.copy(alpha = 0.1f) else SparkRed.copy(alpha = 0.1f),
          shape = RoundedCornerShape(14.dp),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Text(
            text = msg,
            color = if (ok) SparkGreen else SparkRed,
            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
            modifier = Modifier.padding(12.dp),
          )
        }
      }

      // Appearance (Light / Dark / System)
      Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text("Appearance", fontWeight = FontWeight.Bold, color = SparkSlate900)
          Text(
            "Choose Light, Dark, or follow your phone's system theme.",
            style = MaterialTheme.typography.bodySmall,
            color = SparkSlate500,
          )
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            listOf(
              Triple("LIGHT", "Light", Icons.Filled.LightMode),
              Triple("DARK", "Dark", Icons.Filled.DarkMode),
              Triple("SYSTEM", "System", Icons.Filled.PhoneAndroid),
            ).forEach { (key, label, icon) ->
              val selected = themeMode == key
              FilterChip(
                selected = selected,
                onClick = { onThemeModeChange(key) },
                label = { Text(label, fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium) },
                leadingIcon = {
                  Icon(icon, contentDescription = null, modifier = Modifier.size(16.dp))
                },
                colors = FilterChipDefaults.filterChipColors(
                  selectedContainerColor = SparkPinkSoft,
                  selectedLabelColor = SparkPink,
                  selectedLeadingIconColor = SparkPink,
                ),
                modifier = Modifier.weight(1f),
              )
            }
          }
        }
      }

      // Discovery Preferences
      Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
          Text("Discovery Preferences", fontWeight = FontWeight.Bold, color = SparkSlate900)

          Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedTextField(
              value = minAgeText,
              onValueChange = { raw -> minAgeText = raw.filter { it.isDigit() }.take(2) },
              label = { Text("Min age (18-99)") },
              singleLine = true,
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
              shape = RoundedCornerShape(12.dp),
              modifier = Modifier.weight(1f),
            )
            OutlinedTextField(
              value = maxAgeText,
              onValueChange = { raw -> maxAgeText = raw.filter { it.isDigit() }.take(2) },
              label = { Text("Max age (18-99)") },
              singleLine = true,
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
              shape = RoundedCornerShape(12.dp),
              modifier = Modifier.weight(1f),
            )
          }

          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
          ) {
            Text("Max distance", style = MaterialTheme.typography.labelLarge)
            Text(
              "${distanceKm.roundToInt()} km",
              color = SparkPink,
              fontWeight = FontWeight.Bold,
            )
          }
          Slider(
            value = distanceKm,
            onValueChange = { distanceKm = it },
            valueRange = 5f..500f,
            colors = SliderDefaults.colors(thumbColor = SparkPink, activeTrackColor = SparkPink),
          )

          Text("Show me", style = MaterialTheme.typography.labelLarge)
          FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            GENDER_FILTERS.forEach { (value, label) ->
              val selected = seeking.contains(value)
              FilterChip(
                selected = selected,
                onClick = {
                  seeking = if (selected) seeking - value else seeking + value
                },
                label = { Text(label) },
                colors = FilterChipDefaults.filterChipColors(
                  selectedContainerColor = SparkPinkSoft,
                  selectedLabelColor = SparkPink,
                ),
              )
            }
          }
          Text(
            "Leave all unselected to see everyone.",
            style = MaterialTheme.typography.bodySmall,
            color = SparkSlate500,
          )

          Spacer(Modifier.height(4.dp))
          Text("Voice & Video Call Quality", fontWeight = FontWeight.Bold, color = SparkSlate900)
          FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            VIDEO_QUALITY_OPTIONS.forEach { (key, label, _) ->
              val selected = videoCallQuality == key
              FilterChip(
                selected = selected,
                onClick = { videoCallQuality = key },
                label = { Text(label) },
                colors = FilterChipDefaults.filterChipColors(
                  selectedContainerColor = SparkPinkSoft,
                  selectedLabelColor = SparkPink,
                ),
              )
            }
          }
          val selectedQualityDesc = VIDEO_QUALITY_OPTIONS
            .firstOrNull { it.first == videoCallQuality }?.third
            ?: "Default · Low data, smooth on 3G/4G"
          Text(
            "$selectedQualityDesc · Calls are never recorded.",
            style = MaterialTheme.typography.bodySmall,
            color = SparkSlate500,
          )

          Button(
            onClick = {
              val parsedMin = minAgeText.toIntOrNull()
              val parsedMax = maxAgeText.toIntOrNull()
              if (parsedMin == null || parsedMin !in 18..99) {
                feedback = false to "Min age must be between 18 and 99."
                return@Button
              }
              if (parsedMax == null || parsedMax !in 18..99) {
                feedback = false to "Max age must be between 18 and 99."
                return@Button
              }
              if (parsedMin > parsedMax) {
                feedback = false to "Min age cannot exceed max age."
                return@Button
              }
              busy = true
              feedback = null
              scope.launch {
                val res = repository.updatePreferences(
                  PreferenceDto(
                    minAge = parsedMin,
                    maxAge = parsedMax,
                    maxDistanceKm = distanceKm.roundToInt().coerceIn(1, 500),
                    seekingGenders = seeking,
                    videoCallQuality = videoCallQuality,
                  )
                )
                busy = false
                when (res) {
                  is ApiResult.Success -> {
                    feedback = true to "Preferences saved!"
                    onUpdated()
                  }
                  is ApiResult.Error -> feedback = false to res.message
                }
              }
            },
            enabled = !busy,
            colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
              .fillMaxWidth()
              .height(48.dp),
          ) {
            Text("Save preferences", fontWeight = FontWeight.SemiBold)
          }
        }
      }

      // Location Card
      Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
          Text("Location", fontWeight = FontWeight.Bold, color = SparkSlate900)
          Text(
            text = if (lat != null && lng != null) {
              "GPS set: %.4f, %.4f".format(lat, lng)
            } else {
              "No GPS location set — distance filtering is off."
            },
            style = MaterialTheme.typography.bodySmall,
            color = SparkSlate500,
          )
          OutlinedTextField(
            value = city,
            onValueChange = { city = it },
            label = { Text("City label (optional)") },
            singleLine = true,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth(),
          )
          Button(
            onClick = {
              locationPermissionLauncher.launch(
                arrayOf(
                  Manifest.permission.ACCESS_FINE_LOCATION,
                  Manifest.permission.ACCESS_COARSE_LOCATION,
                )
              )
            },
            enabled = !busy,
            colors = ButtonDefaults.buttonColors(containerColor = SparkPink, contentColor = Color.White),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
              .fillMaxWidth()
              .height(48.dp),
          ) {
            Icon(Icons.Filled.MyLocation, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Use my GPS location", fontWeight = FontWeight.SemiBold)
          }
        }
      }

      // Account Card (Sign Out & Delete Account)
      Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text("Account", fontWeight = FontWeight.Bold, color = SparkSlate900)
          OutlinedButton(
            onClick = {
              scope.launch {
                repository.logout()
                onSignedOut()
              }
            },
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Sign out")
          }
          OutlinedButton(
            onClick = {
              deletePassword = ""
              deleteError = null
              showDeleteDialog = true
            },
            colors = ButtonDefaults.outlinedButtonColors(contentColor = SparkRed),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Icon(Icons.Filled.DeleteForever, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Delete account permanently")
          }
        }
      }
      Spacer(Modifier.height(24.dp))
    }
  }

  if (showDeleteDialog) {
    AlertDialog(
      onDismissRequest = { showDeleteDialog = false },
      title = { Text("Delete account?") },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text(
            "This permanently removes your profile, photos, matches, messages, and coin balance.",
            style = MaterialTheme.typography.bodySmall,
          )
          OutlinedTextField(
            value = deletePassword,
            onValueChange = { deletePassword = it },
            label = { Text("Confirm password") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
          )
          if (deleteError != null) {
            Text(deleteError.orEmpty(), color = SparkRed, style = MaterialTheme.typography.bodySmall)
          }
        }
      },
      confirmButton = {
        Button(
          colors = ButtonDefaults.buttonColors(containerColor = SparkRed),
          onClick = {
            scope.launch {
              when (val res = repository.deleteAccount(deletePassword)) {
                is ApiResult.Success -> {
                  showDeleteDialog = false
                  onSignedOut()
                }
                is ApiResult.Error -> deleteError = res.message
              }
            }
          },
        ) {
          Text("Delete")
        }
      },
      dismissButton = {
        TextButton(onClick = { showDeleteDialog = false }) { Text("Cancel") }
      },
    )
  }
}
