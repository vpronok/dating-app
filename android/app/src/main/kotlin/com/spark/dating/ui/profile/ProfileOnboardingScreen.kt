package com.spark.dating.ui.profile

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Public
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.spark.dating.data.ApiResult
import com.spark.dating.data.ProfileDto
import com.spark.dating.data.ProfileUpdateRequest
import com.spark.dating.data.SparkRepository
import com.spark.dating.data.resolveMediaUrl
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkSlate200
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkSurface
import kotlinx.coroutines.launch
import java.util.Calendar

private val WIZARD_GENDERS = listOf(
  "female" to "Female",
  "male" to "Male",
  "non-binary" to "Non-binary",
  "other" to "Other",
)

private val WIZARD_COUNTRIES = listOf(
  "Kenya", "Uganda", "Tanzania", "Rwanda", "Ethiopia",
  "Nigeria", "South Africa", "Ghana", "Egypt",
  "United Kingdom", "United States", "Canada",
  "Germany", "France", "Netherlands", "Australia",
  "United Arab Emirates", "India", "Other",
)

private val WIZARD_MONTHS = listOf(
  1 to "January", 2 to "February", 3 to "March", 4 to "April",
  5 to "May", 6 to "June", 7 to "July", 8 to "August",
  9 to "September", 10 to "October", 11 to "November", 12 to "December",
)

private val WIZARD_INTERESTS = listOf(
  "Travel", "Coffee", "Music", "Fitness", "Foodie", "Hiking", "Movies", "Reading", "Art", "Tech",
)

private const val WIZARD_TOTAL_STEPS = 7

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProfileOnboardingScreen(
  repository: SparkRepository,
  initialProfile: ProfileDto?,
  onCompleted: () -> Unit,
  onSignOut: () -> Unit,
) {
  val scope = rememberCoroutineScope()

  val parsedDob = remember(initialProfile?.birthDate) {
    val raw = initialProfile?.birthDate.orEmpty().take(10)
    val parts = raw.split("-")
    if (parts.size == 3) {
      Triple(parts[0].toIntOrNull() ?: 2000, parts[1].toIntOrNull() ?: 1, parts[2].toIntOrNull() ?: 1)
    } else {
      Triple(2000, 1, 1)
    }
  }

  var step by remember { mutableIntStateOf(0) }
  var displayName by remember { mutableStateOf(initialProfile?.displayName.orEmpty()) }
  var birthYear by remember { mutableIntStateOf(parsedDob.first) }
  var birthMonth by remember { mutableIntStateOf(parsedDob.second) }
  var birthDay by remember { mutableIntStateOf(parsedDob.third) }
  var dobTouched by remember { mutableStateOf(!initialProfile?.birthDate.isNullOrBlank()) }
  var gender by remember { mutableStateOf(initialProfile?.gender.orEmpty()) }
  var country by remember { mutableStateOf(initialProfile?.country.orEmpty()) }
  var city by remember { mutableStateOf(initialProfile?.city.orEmpty()) }
  var phoneNumber by remember { mutableStateOf(initialProfile?.phoneNumber.orEmpty()) }
  var bio by remember { mutableStateOf(initialProfile?.bio.orEmpty()) }
  var interests by remember { mutableStateOf(initialProfile?.interests.orEmpty()) }
  var pickedPhotoUri by remember { mutableStateOf<Uri?>(null) }
  val existingPhotoUrl = remember(initialProfile) {
    resolveMediaUrl(initialProfile?.photos?.firstOrNull()?.url)
  }

  var error by remember { mutableStateOf<String?>(null) }
  var saving by remember { mutableStateOf(false) }

  var dayMenu by remember { mutableStateOf(false) }
  var monthMenu by remember { mutableStateOf(false) }
  var yearMenu by remember { mutableStateOf(false) }
  var countryMenu by remember { mutableStateOf(false) }

  val currentYear = remember { Calendar.getInstance().get(Calendar.YEAR) }
  val years = remember(currentYear) { (currentYear - 18 downTo currentYear - 95).toList() }

  val photoPicker = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.PickVisualMedia(),
  ) { uri ->
    if (uri != null) {
      pickedPhotoUri = uri
    }
  }

  fun calcAge(): Int {
    val today = Calendar.getInstance()
    var a = today.get(Calendar.YEAR) - birthYear
    val mDiff = (today.get(Calendar.MONTH) + 1) - birthMonth
    if (mDiff < 0 || (mDiff == 0 && today.get(Calendar.DAY_OF_MONTH) < birthDay)) {
      a -= 1
    }
    return a
  }

  fun validateStep(idx: Int): String? = when (idx) {
    0 -> if (displayName.trim().length < 2) "Please enter your display name (at least 2 characters)." else null
    1 -> if (calcAge() < 18) "You must be at least 18 years old to use SparkLovo." else null
    2 -> if (gender.isBlank()) "Please select how you identify." else null
    3 -> if (country.isBlank()) "Please select your country." else null
    4 -> if (city.trim().isBlank()) "Please enter your city." else null
    5 -> {
      val c = phoneNumber.trim()
      if (c.isNotBlank() && c.replace(Regex("[^0-9+]"), "").length < 7) {
        "Enter a valid phone number or tap Skip."
      } else null
    }
    else -> null
  }

  fun nextStep() {
    val err = validateStep(step)
    if (err != null) {
      error = err
      return
    }
    error = null
    if (step < WIZARD_TOTAL_STEPS - 1) step += 1
  }

  fun finishSetup() {
    for (i in 0..4) {
      val err = validateStep(i)
      if (err != null) {
        step = i
        error = err
        return
      }
    }
    if (saving) return
    saving = true
    error = null
    scope.launch {
      val dobStr = "%04d-%02d-%02d".format(birthYear, birthMonth, birthDay)
      val res = repository.updateProfile(
        ProfileUpdateRequest(
          displayName = displayName.trim(),
          bio = bio.trim().ifBlank { null },
          birthDate = dobStr,
          gender = gender,
          city = city.trim(),
          country = country.trim(),
          phoneNumber = phoneNumber.trim().ifBlank { null },
          interests = interests,
        )
      )
      when (res) {
        is ApiResult.Success -> {
          pickedPhotoUri?.let { uri ->
            repository.uploadProfilePhoto(uri)
          }
          saving = false
          onCompleted()
        }
        is ApiResult.Error -> {
          saving = false
          error = res.message
        }
      }
    }
  }

  val progress = (step + 1).toFloat() / WIZARD_TOTAL_STEPS.toFloat()

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(SparkBg)
      .statusBarsPadding()
      .navigationBarsPadding()
      .imePadding(),
  ) {
    // Top bar with step counter + sign out
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 20.dp, vertical = 14.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Column(modifier = Modifier.weight(1f)) {
        Text(
          text = "Step ${step + 1} of $WIZARD_TOTAL_STEPS",
          fontSize = 12.sp,
          fontWeight = FontWeight.Bold,
          color = SparkPink,
        )
        Spacer(Modifier.height(6.dp))
        LinearProgressIndicator(
          progress = { progress },
          color = SparkPink,
          trackColor = SparkSlate200,
          modifier = Modifier
            .fillMaxWidth()
            .height(6.dp)
            .clip(RoundedCornerShape(50)),
        )
      }
      Spacer(Modifier.width(12.dp))
      IconButton(onClick = onSignOut) {
        Icon(
          Icons.AutoMirrored.Filled.Logout,
          contentDescription = "Sign out",
          tint = SparkSlate500,
        )
      }
    }

    // Centered single-question card
    Box(
      modifier = Modifier
        .weight(1f)
        .fillMaxWidth()
        .verticalScroll(rememberScrollState())
        .padding(horizontal = 20.dp, vertical = 12.dp),
      contentAlignment = Alignment.Center,
    ) {
      Card(
        shape = RoundedCornerShape(26.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        border = BorderStroke(1.dp, SparkSlate200),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(
          modifier = Modifier
            .fillMaxWidth()
            .padding(24.dp),
          verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
          when (step) {
            0 -> {
              Box(
                modifier = Modifier
                  .size(46.dp)
                  .clip(RoundedCornerShape(14.dp))
                  .background(SparkPinkSoft),
                contentAlignment = Alignment.Center,
              ) {
                Icon(Icons.Filled.Person, contentDescription = null, tint = SparkPink)
              }
              Text(
                "What should we call you?",
                fontSize = 24.sp,
                fontWeight = FontWeight.ExtraBold,
                color = SparkSlate900,
              )
              Text(
                "This is the name people will see on your SparkLovo profile.",
                fontSize = 14.sp,
                color = SparkSlate500,
              )
              OutlinedTextField(
                value = displayName,
                onValueChange = { displayName = it.take(40) },
                placeholder = { Text("e.g. Amina") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
              )
            }

            1 -> {
              Text(
                "When's your birthday?",
                fontSize = 24.sp,
                fontWeight = FontWeight.ExtraBold,
                color = SparkSlate900,
              )
              Text(
                "Your profile only shows your age, never your exact date of birth.",
                fontSize = 14.sp,
                color = SparkSlate500,
              )
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
              ) {
                // Day
                Box(modifier = Modifier.weight(1f)) {
                  OutlinedButton(
                    onClick = { dayMenu = true },
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth(),
                  ) {
                    Text("$birthDay", color = SparkSlate900, fontWeight = FontWeight.SemiBold)
                  }
                  DropdownMenu(expanded = dayMenu, onDismissRequest = { dayMenu = false }) {
                    (1..31).forEach { d ->
                      DropdownMenuItem(
                        text = { Text("$d") },
                        onClick = {
                          birthDay = d
                          dobTouched = true
                          dayMenu = false
                        },
                      )
                    }
                  }
                }
                // Month
                Box(modifier = Modifier.weight(1.3f)) {
                  OutlinedButton(
                    onClick = { monthMenu = true },
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth(),
                  ) {
                    Text(
                      WIZARD_MONTHS.firstOrNull { it.first == birthMonth }?.second?.take(3) ?: "Jan",
                      color = SparkSlate900,
                      fontWeight = FontWeight.SemiBold,
                    )
                  }
                  DropdownMenu(expanded = monthMenu, onDismissRequest = { monthMenu = false }) {
                    WIZARD_MONTHS.forEach { (num, label) ->
                      DropdownMenuItem(
                        text = { Text(label) },
                        onClick = {
                          birthMonth = num
                          dobTouched = true
                          monthMenu = false
                        },
                      )
                    }
                  }
                }
                // Year
                Box(modifier = Modifier.weight(1.2f)) {
                  OutlinedButton(
                    onClick = { yearMenu = true },
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth(),
                  ) {
                    Text("$birthYear", color = SparkSlate900, fontWeight = FontWeight.SemiBold)
                  }
                  DropdownMenu(expanded = yearMenu, onDismissRequest = { yearMenu = false }) {
                    years.forEach { y ->
                      DropdownMenuItem(
                        text = { Text("$y") },
                        onClick = {
                          birthYear = y
                          dobTouched = true
                          yearMenu = false
                        },
                      )
                    }
                  }
                }
              }
              val computedAge = calcAge()
              if (dobTouched && computedAge >= 18) {
                Text(
                  "You'll appear as $computedAge years old.",
                  fontSize = 13.sp,
                  fontWeight = FontWeight.SemiBold,
                  color = SparkGreen,
                )
              }
            }

            2 -> {
              Text(
                "How do you identify?",
                fontSize = 24.sp,
                fontWeight = FontWeight.ExtraBold,
                color = SparkSlate900,
              )
              Text(
                "Choose the option that best describes you.",
                fontSize = 14.sp,
                color = SparkSlate500,
              )
              Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                WIZARD_GENDERS.forEach { (value, label) ->
                  val selected = gender == value
                  Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = if (selected) SparkPinkSoft else SparkSurface,
                    border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) SparkPink else SparkSlate200),
                    modifier = Modifier
                      .fillMaxWidth()
                      .clickable {
                        gender = value
                        error = null
                      },
                  ) {
                    Row(
                      modifier = Modifier.padding(horizontal = 18.dp, vertical = 16.dp),
                      horizontalArrangement = Arrangement.SpaceBetween,
                      verticalAlignment = Alignment.CenterVertically,
                    ) {
                      Text(
                        label,
                        fontSize = 16.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        color = if (selected) SparkPink else SparkSlate900,
                      )
                      if (selected) {
                        Icon(Icons.Filled.Check, contentDescription = null, tint = SparkPink)
                      }
                    }
                  }
                }
              }
            }

            3 -> {
              Box(
                modifier = Modifier
                  .size(46.dp)
                  .clip(RoundedCornerShape(14.dp))
                  .background(SparkPinkSoft),
                contentAlignment = Alignment.Center,
              ) {
                Icon(Icons.Filled.Public, contentDescription = null, tint = SparkPink)
              }
              Text(
                "Which country are you in?",
                fontSize = 24.sp,
                fontWeight = FontWeight.ExtraBold,
                color = SparkSlate900,
              )
              Text(
                "Helps match you nearby and enable local payment methods.",
                fontSize = 14.sp,
                color = SparkSlate500,
              )
              FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
              ) {
                listOf("Kenya", "Uganda", "Tanzania", "Rwanda", "Nigeria", "South Africa").forEach { quick ->
                  FilterChip(
                    selected = country == quick,
                    onClick = {
                      country = quick
                      error = null
                    },
                    label = { Text(quick) },
                    colors = FilterChipDefaults.filterChipColors(
                      selectedContainerColor = SparkPinkSoft,
                      selectedLabelColor = SparkPink,
                    ),
                  )
                }
              }
              Box {
                OutlinedButton(
                  onClick = { countryMenu = true },
                  shape = RoundedCornerShape(16.dp),
                  modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
                ) {
                  Text(
                    if (country.isBlank()) "Choose from all countries…" else country,
                    color = if (country.isBlank()) SparkSlate500 else SparkSlate900,
                    fontWeight = FontWeight.SemiBold,
                  )
                }
                DropdownMenu(expanded = countryMenu, onDismissRequest = { countryMenu = false }) {
                  WIZARD_COUNTRIES.forEach { c ->
                    DropdownMenuItem(
                      text = { Text(c) },
                      onClick = {
                        country = c
                        error = null
                        countryMenu = false
                      },
                    )
                  }
                }
              }
            }

            4 -> {
              Box(
                modifier = Modifier
                  .size(46.dp)
                  .clip(RoundedCornerShape(14.dp))
                  .background(SparkPinkSoft),
                contentAlignment = Alignment.Center,
              ) {
                Icon(Icons.Filled.LocationOn, contentDescription = null, tint = SparkPink)
              }
              Text(
                "Which city do you live in?",
                fontSize = 24.sp,
                fontWeight = FontWeight.ExtraBold,
                color = SparkSlate900,
              )
              Text(
                "Helps people in Find your Match see how close you are.",
                fontSize = 14.sp,
                color = SparkSlate500,
              )
              OutlinedTextField(
                value = city,
                onValueChange = { city = it.take(60) },
                placeholder = {
                  Text(if (country == "Kenya") "e.g. Nairobi, Mombasa, Kisumu" else "Enter your city")
                },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
              )
            }

            5 -> {
              Box(
                modifier = Modifier
                  .size(46.dp)
                  .clip(RoundedCornerShape(14.dp))
                  .background(SparkPinkSoft),
                contentAlignment = Alignment.Center,
              ) {
                Icon(Icons.Filled.Phone, contentDescription = null, tint = SparkPink)
              }
              Text(
                "Add your phone number",
                fontSize = 24.sp,
                fontWeight = FontWeight.ExtraBold,
                color = SparkSlate900,
              )
              Text(
                "Optional and private — never shown publicly on your profile.",
                fontSize = 14.sp,
                color = SparkSlate500,
              )
              OutlinedTextField(
                value = phoneNumber,
                onValueChange = { phoneNumber = it.take(30) },
                placeholder = { Text("+254 712 345 678") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
              )
            }

            6 -> {
              Text(
                "Add your finishing touches",
                fontSize = 24.sp,
                fontWeight = FontWeight.ExtraBold,
                color = SparkSlate900,
              )
              Text(
                "Optional — add a photo, bio, or interests, then jump straight into Find your Match!",
                fontSize = 14.sp,
                color = SparkSlate500,
              )

              // Quick Photo Picker
              Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
              ) {
                Box(
                  modifier = Modifier
                    .size(72.dp)
                    .clip(RoundedCornerShape(18.dp))
                    .background(SparkPinkSoft)
                    .clickable {
                      photoPicker.launch(
                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                      )
                    },
                  contentAlignment = Alignment.Center,
                ) {
                  val previewModel: Any? = pickedPhotoUri ?: existingPhotoUrl
                  if (previewModel != null) {
                    AsyncImage(
                      model = previewModel,
                      contentDescription = "Profile photo",
                      contentScale = ContentScale.Crop,
                      modifier = Modifier.fillMaxSize(),
                    )
                  } else {
                    Icon(Icons.Filled.CameraAlt, contentDescription = null, tint = SparkPink, modifier = Modifier.size(28.dp))
                  }
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                  OutlinedButton(
                    onClick = {
                      photoPicker.launch(
                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                      )
                    },
                    shape = RoundedCornerShape(12.dp),
                  ) {
                    Text(if (pickedPhotoUri != null || existingPhotoUrl != null) "Change photo" else "Add profile photo")
                  }
                  Text("Profiles with photos get more matches.", fontSize = 11.sp, color = SparkSlate500)
                }
              }

              OutlinedTextField(
                value = bio,
                onValueChange = { bio = it.take(500) },
                label = { Text("Short bio (optional)") },
                minLines = 2,
                maxLines = 3,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
              )

              FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
              ) {
                WIZARD_INTERESTS.forEach { tag ->
                  val active = tag in interests
                  FilterChip(
                    selected = active,
                    onClick = {
                      interests = if (active) {
                        interests - tag
                      } else if (interests.size < 10) {
                        interests + tag
                      } else interests
                    },
                    label = { Text(tag, fontSize = 12.sp) },
                    colors = FilterChipDefaults.filterChipColors(
                      selectedContainerColor = SparkPinkSoft,
                      selectedLabelColor = SparkPink,
                    ),
                  )
                }
              }
            }
          }

          if (error != null) {
            Surface(
              color = SparkRed.copy(alpha = 0.1f),
              shape = RoundedCornerShape(12.dp),
              modifier = Modifier.fillMaxWidth(),
            ) {
              Text(
                error!!,
                color = SparkRed,
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium,
                modifier = Modifier.padding(12.dp),
              )
            }
          }
        }
      }
    }

    // Bottom Navigation Buttons
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 20.dp, vertical = 16.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      if (step > 0) {
        OutlinedButton(
          onClick = {
            error = null
            step -= 1
          },
          enabled = !saving,
          shape = RoundedCornerShape(50),
        ) {
          Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp))
          Spacer(Modifier.width(4.dp))
          Text("Back")
        }
      } else {
        Spacer(Modifier.width(1.dp))
      }

      Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        if (step == 5) {
          TextButton(
            onClick = {
              phoneNumber = ""
              error = null
              step = 6
            },
          ) {
            Text("Skip", color = SparkSlate500, fontWeight = FontWeight.SemiBold)
          }
        }

        if (step < WIZARD_TOTAL_STEPS - 1) {
          Button(
            onClick = { nextStep() },
            shape = RoundedCornerShape(50),
            colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
          ) {
            Text("Continue", fontWeight = FontWeight.Bold)
            Spacer(Modifier.width(6.dp))
            Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(16.dp))
          }
        } else {
          Button(
            onClick = { finishSetup() },
            enabled = !saving,
            shape = RoundedCornerShape(50),
            colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
          ) {
            if (saving) {
              CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(16.dp))
              Spacer(Modifier.width(8.dp))
              Text("Saving…", fontWeight = FontWeight.Bold)
            } else {
              Text("Find your Match", fontWeight = FontWeight.Bold)
              Spacer(Modifier.width(6.dp))
              Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(16.dp))
            }
          }
        }
      }
    }
  }
}
