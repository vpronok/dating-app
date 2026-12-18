package com.spark.dating.ui.profile

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import coil3.compose.AsyncImage
import com.spark.dating.data.ApiResult
import com.spark.dating.data.PhotoDto
import com.spark.dating.data.ProfileDto
import com.spark.dating.data.ProfileUpdateRequest
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.VerificationDto
import com.spark.dating.data.resolveMediaUrl
import com.spark.dating.ui.theme.SparkAmber
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkRose
import com.spark.dating.ui.theme.SparkSky
import com.spark.dating.ui.theme.SparkSlate100
import com.spark.dating.ui.theme.SparkSlate200
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkSurface
import kotlinx.coroutines.launch
import java.io.File
import java.util.Calendar

private val GENDERS = listOf(
  "male" to "Male",
  "female" to "Female",
  "non-binary" to "Non-binary",
  "other" to "Other",
)

private val MONTHS = listOf(
  1 to "Jan", 2 to "Feb", 3 to "Mar", 4 to "Apr",
  5 to "May", 6 to "Jun", 7 to "Jul", 8 to "Aug",
  9 to "Sep", 10 to "Oct", 11 to "Nov", 12 to "Dec",
)

private val SUGGESTED_INTERESTS = listOf(
  "Travel", "Coffee", "Music", "Fitness", "Foodie", "Hiking", "Movies", "Art",
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ProfileScreen(
  repository: SparkRepository,
  initialProfile: ProfileDto?,
  initialVerification: VerificationDto?,
  accountEmail: String = "",
  initialPendingEmail: String? = null,
  isOnboarding: Boolean = false,
  onProfileUpdated: () -> Unit,
  onOpenSettings: () -> Unit,
  onSignOut: (() -> Unit)? = null,
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()

  val initialParts = remember(initialProfile?.birthDate) {
    val raw = initialProfile?.birthDate.orEmpty().take(10).split("-")
    if (raw.size == 3) {
      Triple(raw[0].toIntOrNull() ?: 1998, raw[1].toIntOrNull() ?: 1, raw[2].toIntOrNull() ?: 1)
    } else {
      Triple(1998, 6, 15)
    }
  }

  var hasProfile by remember(initialProfile) { mutableStateOf(initialProfile != null) }
  var displayName by remember(initialProfile) { mutableStateOf(initialProfile?.displayName.orEmpty()) }
  var bio by remember(initialProfile) { mutableStateOf(initialProfile?.bio.orEmpty()) }
  var city by remember(initialProfile) { mutableStateOf(initialProfile?.city.orEmpty()) }
  var country by remember(initialProfile) { mutableStateOf(initialProfile?.country.orEmpty()) }
  var phoneNumber by remember(initialProfile) { mutableStateOf(initialProfile?.phoneNumber.orEmpty()) }
  var countryMenuOpen by remember { mutableStateOf(false) }

  // Account email update state (pending until verified)
  var pendingEmail by remember(initialPendingEmail) { mutableStateOf(initialPendingEmail) }
  var newEmailInput by remember { mutableStateOf("") }
  var emailPassword by remember { mutableStateOf("") }
  var emailBusy by remember { mutableStateOf(false) }
  var emailFeedback by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
  var gender by remember(initialProfile) {
    mutableStateOf(initialProfile?.gender?.trim()?.lowercase().orEmpty())
  }
  var dobYear by remember(initialProfile) { mutableStateOf(initialParts.first) }
  var dobMonth by remember(initialProfile) { mutableStateOf(initialParts.second) }
  var dobDay by remember(initialProfile) { mutableStateOf(initialParts.third) }
  var interests by remember(initialProfile) { mutableStateOf(initialProfile?.interests ?: emptyList()) }
  var interestInput by remember { mutableStateOf("") }
  var photos by remember(initialProfile) { mutableStateOf(initialProfile?.photos ?: emptyList()) }
  var verification by remember(initialVerification) { mutableStateOf(initialVerification) }
  val isVerified = initialProfile?.isVerified == true

  var busy by remember { mutableStateOf(false) }
  var feedback by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
  var pendingCameraUri by remember { mutableStateOf<Uri?>(null) }

  val currentYear = Calendar.getInstance().get(Calendar.YEAR)
  val years = remember(currentYear) { ((currentYear - 18) downTo (currentYear - 99)).toList() }
  val days = remember(dobYear, dobMonth) {
    val cal = Calendar.getInstance().apply { set(dobYear, dobMonth - 1, 1) }
    (1..cal.getActualMaximum(Calendar.DAY_OF_MONTH)).toList()
  }

  val photoPicker = rememberLauncherForActivityResult(
    ActivityResultContracts.PickVisualMedia()
  ) { uri ->
    if (uri == null) return@rememberLauncherForActivityResult
    if (!hasProfile) {
      feedback = false to "Save your profile details first before uploading photos."
      return@rememberLauncherForActivityResult
    }
    busy = true
    scope.launch {
      when (val res = repository.uploadProfilePhoto(uri)) {
        is ApiResult.Success -> {
          photos = photos + res.data.photo
          feedback = true to "Photo uploaded!"
          onProfileUpdated()
        }
        is ApiResult.Error -> feedback = false to res.message
      }
      busy = false
    }
  }

  val selfieGalleryPicker = rememberLauncherForActivityResult(
    ActivityResultContracts.PickVisualMedia()
  ) { uri ->
    if (uri == null) return@rememberLauncherForActivityResult
    busy = true
    scope.launch {
      when (val res = repository.submitVerificationSelfie(uri)) {
        is ApiResult.Success -> {
          verification = res.data.request
          feedback = true to "Verification selfie submitted for review!"
          onProfileUpdated()
        }
        is ApiResult.Error -> feedback = false to res.message
      }
      busy = false
    }
  }

  val selfieCameraLauncher = rememberLauncherForActivityResult(
    ActivityResultContracts.TakePicture()
  ) { ok ->
    val uri = pendingCameraUri
    if (!ok || uri == null) return@rememberLauncherForActivityResult
    busy = true
    scope.launch {
      when (val res = repository.submitVerificationSelfie(uri)) {
        is ApiResult.Success -> {
          verification = res.data.request
          feedback = true to "Verification selfie submitted!"
          onProfileUpdated()
        }
        is ApiResult.Error -> feedback = false to res.message
      }
      busy = false
    }
  }

  fun openCameraWithPermissionGranted() {
    runCatching {
      val dir = File(context.cacheDir, "camera").apply { mkdirs() }
      val file = File(dir, "selfie_${System.currentTimeMillis()}.jpg")
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
      pendingCameraUri = uri
      selfieCameraLauncher.launch(uri)
    }.onFailure { err ->
      feedback = false to (err.message ?: "Could not open camera. Try choosing a selfie from gallery.")
    }
  }

  val cameraPermissionLauncher = rememberLauncherForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) { granted ->
    if (granted) {
      openCameraWithPermissionGranted()
    } else {
      feedback = false to "Camera permission is required to take a selfie. You can also upload from gallery."
    }
  }

  fun launchSelfieCamera() {
    val hasPermission = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.CAMERA,
    ) == PackageManager.PERMISSION_GRANTED
    if (hasPermission) {
      openCameraWithPermissionGranted()
    } else {
      cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
    }
  }

  val primaryPhoto: PhotoDto? = photos.firstOrNull { it.isPrimary && it.status != "REJECTED" }
    ?: photos.firstOrNull { it.status != "REJECTED" }
    ?: photos.firstOrNull()

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(SparkBg)
      .then(if (isOnboarding) Modifier.navigationBarsPadding().imePadding() else Modifier),
  ) {
    TopAppBar(
      title = {
        Text(
          if (isOnboarding) "Complete Your Profile" else "Your Profile",
          fontWeight = FontWeight.Bold,
        )
      },
      colors = TopAppBarDefaults.topAppBarColors(containerColor = SparkSurface),
      actions = {
        if (isOnboarding) {
          if (onSignOut != null) {
            IconButton(onClick = onSignOut) {
              Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Sign out")
            }
          }
        } else {
          IconButton(onClick = onOpenSettings) {
            Icon(Icons.Filled.Settings, contentDescription = "Settings")
          }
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
      if (isOnboarding) {
        Surface(
          color = SparkPinkSoft,
          shape = RoundedCornerShape(18.dp),
          border = BorderStroke(1.dp, SparkPink.copy(alpha = 0.35f)),
          modifier = Modifier.fillMaxWidth(),
        ) {
          Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
          ) {
            Text(
              text = "WELCOME TO SPARKLOVO",
              style = MaterialTheme.typography.labelSmall.copy(
                fontWeight = FontWeight.Bold,
                color = SparkPink,
              ),
            )
            Text(
              text = "Fill in your profile to get started",
              style = MaterialTheme.typography.titleMedium.copy(
                fontWeight = FontWeight.Bold,
                color = SparkSlate900,
              ),
            )
            Text(
              text = "Enter your name, date of birth, gender, city, and a short bio below, then tap Save Profile to unlock Discover, Matches, and Chat.",
              style = MaterialTheme.typography.bodySmall.copy(color = SparkSlate500),
            )
          }
        }
      }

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

      // Live Profile Hero Card
      Card(
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Box(
          modifier = Modifier
            .fillMaxWidth()
            .aspectRatio(4f / 3f)
            .background(Brush.linearGradient(listOf(SparkPinkSoft, SparkSlate100))),
        ) {
          val heroUrl = resolveMediaUrl(primaryPhoto?.url)
          if (heroUrl != null) {
            AsyncImage(
              model = heroUrl,
              contentDescription = displayName,
              contentScale = ContentScale.Crop,
              modifier = Modifier.fillMaxSize(),
            )
          } else {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
              Text(
                text = displayName.ifBlank { "Add a photo" },
                style = MaterialTheme.typography.titleMedium.copy(color = SparkSlate500),
              )
            }
          }

          Box(
            modifier = Modifier
              .align(Alignment.BottomStart)
              .fillMaxWidth()
              .background(
                Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.72f)))
              )
              .padding(16.dp),
          ) {
            Column {
              Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                  text = "${displayName.ifBlank { "Your Name" }}, ${currentYear - dobYear}",
                  style = MaterialTheme.typography.titleLarge.copy(
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                  ),
                )
                if (isVerified) {
                  Spacer(Modifier.width(6.dp))
                  Icon(
                    Icons.Filled.Verified,
                    contentDescription = "Verified",
                    tint = SparkSky,
                    modifier = Modifier.size(20.dp),
                  )
                }
              }
              if (city.isNotBlank()) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                  Icon(
                    Icons.Filled.LocationOn,
                    contentDescription = null,
                    tint = Color.White.copy(alpha = 0.85f),
                    modifier = Modifier.size(14.dp),
                  )
                  Spacer(Modifier.width(2.dp))
                  Text(city, color = Color.White.copy(alpha = 0.9f), style = MaterialTheme.typography.bodySmall)
                }
              }
            }
          }
        }
      }

      // Photo Manager Grid
      Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Column {
              Text("Your Photos", fontWeight = FontWeight.Bold, color = SparkSlate900)
              Text(
                "${photos.size} uploaded",
                style = MaterialTheme.typography.bodySmall,
                color = SparkSlate500,
              )
            }
            Button(
              onClick = {
                photoPicker.launch(
                  PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                )
              },
              enabled = !busy,
              colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
              shape = RoundedCornerShape(50),
            ) {
              Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
              Spacer(Modifier.width(4.dp))
              Text("Upload")
            }
          }

          val rows = photos.chunked(3)
          rows.forEach { rowPhotos ->
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
              rowPhotos.forEach { p ->
                Box(
                  modifier = Modifier
                    .weight(1f)
                    .aspectRatio(1f)
                    .clip(RoundedCornerShape(14.dp))
                    .background(SparkSlate100),
                ) {
                  AsyncImage(
                    model = resolveMediaUrl(p.url),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                  )
                  if (p.isPrimary) {
                    Surface(
                      color = SparkPink,
                      shape = RoundedCornerShape(50),
                      modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(6.dp),
                    ) {
                      Text(
                        "Main",
                        color = Color.White,
                        style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                      )
                    }
                  }
                  Row(
                    modifier = Modifier
                      .align(Alignment.BottomCenter)
                      .fillMaxWidth()
                      .background(Color.Black.copy(alpha = 0.55f))
                      .padding(2.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                  ) {
                    if (!p.isPrimary) {
                      IconButton(
                        onClick = {
                          scope.launch {
                            if (repository.setPrimaryPhoto(p.id) is ApiResult.Success) {
                              photos = photos.map { it.copy(isPrimary = it.id == p.id) }
                              onProfileUpdated()
                            }
                          }
                        },
                        modifier = Modifier.size(28.dp),
                      ) {
                        Icon(
                          Icons.Filled.Star,
                          contentDescription = "Set main",
                          tint = SparkAmber,
                          modifier = Modifier.size(16.dp),
                        )
                      }
                    } else {
                      Spacer(Modifier.size(28.dp))
                    }
                    IconButton(
                      onClick = {
                        scope.launch {
                          if (repository.deletePhoto(p.id) is ApiResult.Success) {
                            photos = photos.filterNot { it.id == p.id }
                            onProfileUpdated()
                          }
                        }
                      },
                      modifier = Modifier.size(28.dp),
                    ) {
                      Icon(
                        Icons.Filled.Delete,
                        contentDescription = "Delete photo",
                        tint = Color.White,
                        modifier = Modifier.size(16.dp),
                      )
                    }
                  }
                }
              }
              repeat(3 - rowPhotos.size) {
                Spacer(Modifier.weight(1f))
              }
            }
          }
        }
      }

      // Selfie Verification Card
      Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Verified, contentDescription = null, tint = SparkSky, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
            Text("Profile Verification", fontWeight = FontWeight.Bold, color = SparkSlate900)
          }
          when {
            isVerified -> Text(
              "Your profile is verified with a blue badge across Discover, Matches, and Chat.",
              style = MaterialTheme.typography.bodySmall,
              color = SparkGreen,
            )
            verification?.status == "PENDING" -> Text(
              "Your selfie is under admin review. You'll receive your badge once approved.",
              style = MaterialTheme.typography.bodySmall,
              color = SparkAmber,
            )
            else -> {
              Text(
                "Submit a quick selfie to earn a verified badge and build trust.",
                style = MaterialTheme.typography.bodySmall,
                color = SparkSlate500,
              )
              Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                  onClick = ::launchSelfieCamera,
                  enabled = !busy && hasProfile,
                  shape = RoundedCornerShape(12.dp),
                  modifier = Modifier.weight(1f),
                ) {
                  Icon(Icons.Filled.CameraAlt, contentDescription = null, modifier = Modifier.size(16.dp))
                  Spacer(Modifier.width(6.dp))
                  Text("Take Selfie")
                }
                OutlinedButton(
                  onClick = {
                    selfieGalleryPicker.launch(
                      PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                    )
                  },
                  enabled = !busy && hasProfile,
                  shape = RoundedCornerShape(12.dp),
                  modifier = Modifier.weight(1f),
                ) {
                  Text("Gallery")
                }
              }
            }
          }
        }
      }

      // Profile Form Card
      Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
          Text("Details", fontWeight = FontWeight.Bold, color = SparkSlate900)

          OutlinedTextField(
            value = displayName,
            onValueChange = { if (it.length <= 50) displayName = it },
            label = { Text("Display name") },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          )

          // Day / Month / Year DOB Dropdowns
          Text("Date of birth", style = MaterialTheme.typography.labelLarge, color = SparkSlate900)
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            DobDropdown(
              label = "Day",
              value = dobDay.toString(),
              options = days.map { it to it.toString() },
              onSelect = { dobDay = it },
              modifier = Modifier.weight(1f),
            )
            DobDropdown(
              label = "Month",
              value = MONTHS.firstOrNull { it.first == dobMonth }?.second ?: "Jan",
              options = MONTHS,
              onSelect = {
                dobMonth = it
                val maxD = Calendar.getInstance().apply { set(dobYear, it - 1, 1) }
                  .getActualMaximum(Calendar.DAY_OF_MONTH)
                if (dobDay > maxD) dobDay = maxD
              },
              modifier = Modifier.weight(1f),
            )
            DobDropdown(
              label = "Year",
              value = dobYear.toString(),
              options = years.map { it to it.toString() },
              onSelect = { dobYear = it },
              modifier = Modifier.weight(1.2f),
            )
          }

          // Gender Pills
          Text("Gender", style = MaterialTheme.typography.labelLarge, color = SparkSlate900)
          FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            GENDERS.forEach { (value, label) ->
              FilterChip(
                selected = gender == value,
                onClick = { gender = value },
                label = { Text(label) },
                colors = FilterChipDefaults.filterChipColors(
                  selectedContainerColor = SparkPinkSoft,
                  selectedLabelColor = SparkPink,
                ),
              )
            }
          }

          // Country Selector
          Box(modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
              onClick = { countryMenuOpen = true },
              shape = RoundedCornerShape(14.dp),
              modifier = Modifier
                .fillMaxWidth()
                .height(54.dp),
            ) {
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Text(
                  text = if (country.isBlank()) "Select Country" else "Country: $country",
                  color = if (country.isBlank()) SparkSlate500 else SparkSlate900,
                )
                Text("▼", color = SparkSlate500, fontSize = 11.sp)
              }
            }
            DropdownMenu(
              expanded = countryMenuOpen,
              onDismissRequest = { countryMenuOpen = false },
            ) {
              listOf(
                "Kenya", "Uganda", "Tanzania", "Rwanda", "Ethiopia",
                "Nigeria", "South Africa", "Ghana", "Egypt",
                "United Kingdom", "United States", "Canada", "Germany",
                "France", "Netherlands", "Australia", "United Arab Emirates",
                "India", "Other",
              ).forEach { c ->
                DropdownMenuItem(
                  text = { Text(c) },
                  onClick = {
                    country = c
                    countryMenuOpen = false
                  },
                )
              }
            }
          }

          OutlinedTextField(
            value = city,
            onValueChange = { city = it },
            label = { Text("City * (e.g. Nairobi)") },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          )

          OutlinedTextField(
            value = phoneNumber,
            onValueChange = { if (it.length <= 30) phoneNumber = it },
            label = { Text("Phone number (private)") },
            leadingIcon = { Icon(Icons.Filled.Phone, contentDescription = null, tint = SparkSlate500, modifier = Modifier.size(18.dp)) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          )

          OutlinedTextField(
            value = bio,
            onValueChange = { if (it.length <= 500) bio = it },
            label = { Text("About me (${bio.length}/500)") },
            minLines = 3,
            maxLines = 5,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          )

          // Interests
          Text("Interests", style = MaterialTheme.typography.labelLarge, color = SparkSlate900)
          if (interests.isNotEmpty()) {
            FlowRow(
              horizontalArrangement = Arrangement.spacedBy(6.dp),
              verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
              interests.forEach { tag ->
                Surface(
                  color = SparkPinkSoft,
                  shape = RoundedCornerShape(50),
                  border = BorderStroke(1.dp, SparkPink.copy(alpha = 0.3f)),
                ) {
                  Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(start = 12.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                  ) {
                    Text(tag, color = SparkPink, style = MaterialTheme.typography.labelMedium)
                    Icon(
                      Icons.Filled.Close,
                      contentDescription = "Remove $tag",
                      tint = SparkPink,
                      modifier = Modifier
                        .padding(start = 4.dp)
                        .size(14.dp)
                        .clickable { interests = interests - tag },
                    )
                  }
                }
              }
            }
          }

          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            OutlinedTextField(
              value = interestInput,
              onValueChange = { interestInput = it },
              placeholder = { Text("Add interest…") },
              singleLine = true,
              shape = RoundedCornerShape(14.dp),
              modifier = Modifier.weight(1f),
            )
            OutlinedButton(
              onClick = {
                val cleaned = interestInput.trim()
                if (cleaned.isNotBlank() && interests.none { it.equals(cleaned, true) }) {
                  interests = interests + cleaned
                }
                interestInput = ""
              },
              shape = RoundedCornerShape(12.dp),
            ) {
              Text("Add")
            }
          }

          FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
          ) {
            SUGGESTED_INTERESTS.filter { s -> interests.none { it.equals(s, true) } }.forEach { s ->
              Surface(
                color = SparkSlate100,
                shape = RoundedCornerShape(50),
                modifier = Modifier.clickable { interests = interests + s },
              ) {
                Text(
                  "+ $s",
                  style = MaterialTheme.typography.labelSmall,
                  color = SparkSlate500,
                  modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                )
              }
            }
          }

          Button(
            onClick = {
              if (displayName.trim().isBlank()) {
                feedback = false to "Please enter your display name."
                return@Button
              }
              if (gender.isBlank()) {
                feedback = false to "Please select your gender."
                return@Button
              }
              if (country.trim().isBlank()) {
                feedback = false to "Please select your country."
                return@Button
              }
              if (city.trim().isBlank()) {
                feedback = false to "Please enter your city."
                return@Button
              }
              val birthDate = "%04d-%02d-%02d".format(dobYear, dobMonth, dobDay)
              busy = true
              feedback = null
              scope.launch {
                val res = repository.updateProfile(
                  ProfileUpdateRequest(
                    displayName = displayName.trim(),
                    bio = bio.trim(),
                    birthDate = birthDate,
                    gender = gender,
                    city = city.trim(),
                    country = country.trim(),
                    phoneNumber = phoneNumber.trim().ifBlank { null },
                    interests = interests,
                  )
                )
                busy = false
                when (res) {
                  is ApiResult.Success -> {
                    hasProfile = true
                    feedback = true to "Profile saved!"
                    onProfileUpdated()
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
              .height(50.dp),
          ) {
            Text(if (busy) "Saving…" else "Save Profile", fontWeight = FontWeight.SemiBold)
          }
        }
      }

      // Account Email Card (Pending until verified)
      Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Icon(Icons.Filled.Email, contentDescription = null, tint = SparkPink, modifier = Modifier.size(18.dp))
            Text("Account Email", fontWeight = FontWeight.Bold, color = SparkSlate900)
          }
          Text(
            text = "Current email: ${accountEmail.ifBlank { "—" }}",
            style = MaterialTheme.typography.bodySmall,
            color = SparkSlate500,
          )

          if (!pendingEmail.isNullOrBlank()) {
            Surface(
              shape = RoundedCornerShape(12.dp),
              color = SparkAmber.copy(alpha = 0.14f),
              border = BorderStroke(1.dp, SparkAmber.copy(alpha = 0.35f)),
              modifier = Modifier.fillMaxWidth(),
            ) {
              Row(
                modifier = Modifier
                  .fillMaxWidth()
                  .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
              ) {
                Column(modifier = Modifier.weight(1f)) {
                  Text(
                    "Pending verification",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = SparkAmber,
                  )
                  Text(
                    pendingEmail!!,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = SparkSlate900,
                  )
                }
                TextButton(
                  enabled = !emailBusy,
                  onClick = {
                    scope.launch {
                      emailBusy = true
                      emailFeedback = null
                      val res = repository.cancelEmailChange()
                      emailBusy = false
                      if (res is ApiResult.Success) {
                        pendingEmail = null
                        emailFeedback = true to "Pending email update cancelled."
                        onProfileUpdated()
                      } else if (res is ApiResult.Error) {
                        emailFeedback = false to res.message
                      }
                    }
                  },
                ) {
                  Text("Cancel", color = SparkRed, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
              }
            }
          }

          if (emailFeedback != null) {
            val (ok, msg) = emailFeedback!!
            Text(
              text = msg,
              color = if (ok) SparkGreen else SparkRed,
              fontSize = 12.sp,
              fontWeight = FontWeight.Medium,
            )
          }

          OutlinedTextField(
            value = newEmailInput,
            onValueChange = { newEmailInput = it },
            label = { Text("New email address") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          )
          OutlinedTextField(
            value = emailPassword,
            onValueChange = { emailPassword = it },
            label = { Text("Current password") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          )
          OutlinedButton(
            onClick = {
              if (newEmailInput.trim().isBlank() || emailPassword.isBlank()) {
                emailFeedback = false to "Enter both your new email and current password."
                return@OutlinedButton
              }
              scope.launch {
                emailBusy = true
                emailFeedback = null
                when (val res = repository.requestEmailChange(newEmailInput.trim(), emailPassword)) {
                  is ApiResult.Success -> {
                    pendingEmail = res.data.pendingEmail ?: newEmailInput.trim()
                    newEmailInput = ""
                    emailPassword = ""
                    emailFeedback = true to (res.data.message ?: "Verification email sent! Your new email stays pending until verified.")
                    onProfileUpdated()
                  }
                  is ApiResult.Error -> emailFeedback = false to res.message
                }
                emailBusy = false
              }
            },
            enabled = !emailBusy,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              if (emailBusy) "Sending…" else "Update Email (Verification Required)",
              fontWeight = FontWeight.SemiBold,
            )
          }
        }
      }

      Spacer(Modifier.height(24.dp))
    }
  }
}

@Composable
private fun <T> DobDropdown(
  label: String,
  value: String,
  options: List<Pair<T, String>>,
  onSelect: (T) -> Unit,
  modifier: Modifier = Modifier,
) {
  var expanded by remember { mutableStateOf(false) }
  Box(modifier = modifier) {
    Surface(
      shape = RoundedCornerShape(12.dp),
      border = BorderStroke(1.dp, SparkSlate200),
      color = SparkSurface,
      modifier = Modifier
        .fillMaxWidth()
        .clickable { expanded = true },
    ) {
      Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = SparkSlate500)
        Text(value, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold))
      }
    }
    DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
      options.forEach { (optVal, optLabel) ->
        DropdownMenuItem(
          text = { Text(optLabel) },
          onClick = {
            onSelect(optVal)
            expanded = false
          },
        )
      }
    }
  }
}
