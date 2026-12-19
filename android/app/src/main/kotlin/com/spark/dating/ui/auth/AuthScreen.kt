package com.spark.dating.ui.auth

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.spark.dating.BuildConfig
import com.spark.dating.data.ApiResult
import com.spark.dating.data.SparkRepository
import com.spark.dating.ui.theme.SparkAmber
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkGreen
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkRose
import com.spark.dating.ui.theme.SparkSlate100
import com.spark.dating.ui.theme.SparkSlate200
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import com.spark.dating.ui.theme.SparkSurface
import kotlinx.coroutines.launch

@Composable
fun AuthScreen(
  repository: SparkRepository,
  initialEmail: String? = null,
  verificationNotice: Pair<Boolean, String>? = null,
  onClearVerificationNotice: () -> Unit = {},
  onAuthenticated: () -> Unit,
) {
  val scope = rememberCoroutineScope()
  val uriHandler = LocalUriHandler.current

  var isSignUp by remember { mutableStateOf(false) }
  var usePhoneLogin by remember { mutableStateOf(false) }
  var email by remember { mutableStateOf(initialEmail.orEmpty()) }
  var password by remember { mutableStateOf("") }
  var showPassword by remember { mutableStateOf(false) }
  var loading by remember { mutableStateOf(false) }
  var error by remember { mutableStateOf<String?>(null) }
  var needsVerification by remember { mutableStateOf(false) }
  var pendingVerificationEmail by remember { mutableStateOf<String?>(null) }
  var resending by remember { mutableStateOf(false) }
  var resendNote by remember { mutableStateOf<String?>(null) }

  androidx.compose.runtime.LaunchedEffect(initialEmail, verificationNotice) {
    if (!initialEmail.isNullOrBlank()) {
      email = initialEmail
      isSignUp = false
      pendingVerificationEmail = null
    }
    if (verificationNotice != null) {
      isSignUp = false
      pendingVerificationEmail = null
      needsVerification = false
      error = null
    }
  }

  // Forgot password dialog state
  var showForgotDialog by remember { mutableStateOf(false) }
  var forgotEmail by remember { mutableStateOf("") }
  var forgotBusy by remember { mutableStateOf(false) }
  var forgotFeedback by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

  fun submit() {
    if (loading) return
    val rawInput = email.trim()
    val identifier = if (!isSignUp && usePhoneLogin) rawInput else rawInput.lowercase()
    if (identifier.isBlank() || password.length < 8) {
      error = if (!isSignUp && usePhoneLogin) {
        "Enter your phone number and a password of at least 8 characters."
      } else {
        "Enter a valid email and a password of at least 8 characters."
      }
      needsVerification = false
      return
    }
    error = null
    needsVerification = false
    resendNote = null
    onClearVerificationNotice()
    loading = true
    scope.launch {
      val result = if (isSignUp) {
        repository.register(identifier, password)
      } else {
        repository.login(identifier, password)
      }
      loading = false
      when (result) {
        is ApiResult.Success -> onAuthenticated()
        is ApiResult.Error -> {
          if (result.errorCode == "EMAIL_NOT_VERIFIED") {
            if (isSignUp) {
              pendingVerificationEmail = identifier
            } else {
              needsVerification = true
              error = result.message
            }
          } else {
            error = result.message
          }
        }
      }
    }
  }

  fun resendConfirmation(targetEmail: String) {
    if (targetEmail.isBlank() || resending) return
    resending = true
    resendNote = null
    scope.launch {
      val res = repository.resendVerification(targetEmail)
      resending = false
      resendNote = when (res) {
        is ApiResult.Success -> "Fresh confirmation link sent! Check your inbox and spam folder."
        is ApiResult.Error -> res.message
      }
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(Brush.verticalGradient(listOf(SparkPinkSoft, SparkSurface, SparkBg)))
      .statusBarsPadding()
      .navigationBarsPadding()
      .imePadding()
      .verticalScroll(rememberScrollState())
      .padding(24.dp),
    contentAlignment = Alignment.Center,
  ) {
    Column(
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.spacedBy(16.dp),
      modifier = Modifier.fillMaxWidth(),
    ) {
      Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = SparkSurface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
      ) {
        if (pendingVerificationEmail != null) {
          val target = pendingVerificationEmail!!
          Column(
            modifier = Modifier
              .fillMaxWidth()
              .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
          ) {
            Box(
              modifier = Modifier
                .size(56.dp)
                .clip(CircleShape)
                .background(SparkGreen.copy(alpha = 0.12f)),
              contentAlignment = Alignment.Center,
            ) {
              Icon(
                imageVector = Icons.Filled.CheckCircle,
                contentDescription = null,
                tint = SparkGreen,
                modifier = Modifier.size(30.dp),
              )
            }
            Text(
              text = "Confirm your email",
              style = MaterialTheme.typography.headlineSmall.copy(
                fontWeight = FontWeight.Bold,
                color = SparkSlate900,
              ),
            )
            Text(
              text = "Welcome to SparkLovo! We sent a confirmation link to $target. Open that link within 24 hours to activate your account.",
              style = MaterialTheme.typography.bodyMedium.copy(color = SparkSlate500),
              textAlign = TextAlign.Center,
            )
            Text(
              text = "Don't see it? Check your Spam or Promotions folder.",
              fontSize = 12.sp,
              color = SparkSlate500,
              textAlign = TextAlign.Center,
            )

            if (resendNote != null) {
              Surface(
                modifier = Modifier.fillMaxWidth(),
                color = SparkGreen.copy(alpha = 0.1f),
                shape = RoundedCornerShape(12.dp),
              ) {
                Text(
                  text = resendNote!!,
                  color = SparkGreen,
                  fontSize = 12.sp,
                  fontWeight = FontWeight.Medium,
                  modifier = Modifier.padding(10.dp),
                )
              }
            }

            OutlinedButton(
              onClick = { resendConfirmation(target) },
              enabled = !resending,
              shape = RoundedCornerShape(14.dp),
              border = BorderStroke(1.dp, SparkSlate200),
              modifier = Modifier
                .fillMaxWidth()
                .height(48.dp),
            ) {
              Icon(Icons.Filled.Email, contentDescription = null, modifier = Modifier.size(18.dp))
              Spacer(Modifier.width(8.dp))
              Text(if (resending) "Resending…" else "Resend confirmation email")
            }

            Button(
              onClick = {
                pendingVerificationEmail = null
                isSignUp = false
                error = null
                resendNote = null
              },
              shape = RoundedCornerShape(14.dp),
              colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
              modifier = Modifier
                .fillMaxWidth()
                .height(50.dp),
            ) {
              Text("Go to Log in", fontWeight = FontWeight.SemiBold)
            }
          }
        } else {
          Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
          ) {
            Box(
              modifier = Modifier
                .size(56.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(Brush.linearGradient(listOf(SparkPink, SparkRose))),
              contentAlignment = Alignment.Center,
            ) {
              Icon(
                imageVector = Icons.Filled.Favorite,
                contentDescription = "SparkLovo",
                tint = Color.White,
                modifier = Modifier.size(28.dp),
              )
            }

            Text(
              text = if (isSignUp) "Create your account" else "Welcome back",
              style = MaterialTheme.typography.headlineSmall.copy(
                fontWeight = FontWeight.Bold,
                color = SparkSlate900,
              ),
            )
            Text(
              text = if (isSignUp) {
                "Meet someone worth talking to on SparkLovo"
              } else {
                "Sign in with your email or phone number"
              },
              style = MaterialTheme.typography.bodyMedium.copy(color = SparkSlate500),
              textAlign = TextAlign.Center,
            )

            if (!isSignUp) {
              Row(
                modifier = Modifier
                  .fillMaxWidth()
                  .clip(RoundedCornerShape(12.dp))
                  .background(SparkSlate100)
                  .padding(3.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
              ) {
                listOf(false to "Email", true to "Phone").forEach { (isPhone, label) ->
                  val selected = usePhoneLogin == isPhone
                  Surface(
                    shape = RoundedCornerShape(9.dp),
                    color = if (selected) SparkSurface else Color.Transparent,
                    shadowElevation = if (selected) 1.dp else 0.dp,
                    modifier = Modifier
                      .weight(1f)
                      .clickable {
                        if (usePhoneLogin != isPhone) {
                          usePhoneLogin = isPhone
                          email = ""
                          error = null
                          needsVerification = false
                        }
                      },
                  ) {
                    Row(
                      modifier = Modifier.padding(vertical = 8.dp),
                      horizontalArrangement = Arrangement.Center,
                      verticalAlignment = Alignment.CenterVertically,
                    ) {
                      Icon(
                        imageVector = if (isPhone) Icons.Filled.Phone else Icons.Filled.Email,
                        contentDescription = null,
                        tint = if (selected) SparkPink else SparkSlate500,
                        modifier = Modifier.size(15.dp),
                      )
                      Spacer(Modifier.width(5.dp))
                      Text(
                        text = label,
                        fontSize = 12.5.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        color = if (selected) SparkPink else SparkSlate500,
                      )
                    }
                  }
                }
              }
            }

            if (verificationNotice != null) {
              val (ok, noticeMsg) = verificationNotice
              Surface(
                modifier = Modifier.fillMaxWidth(),
                color = if (ok) SparkGreen.copy(alpha = 0.12f) else SparkRed.copy(alpha = 0.08f),
                shape = RoundedCornerShape(12.dp),
                border = BorderStroke(
                  1.dp,
                  if (ok) SparkGreen.copy(alpha = 0.35f) else SparkRed.copy(alpha = 0.3f),
                ),
              ) {
                Row(
                  modifier = Modifier.padding(12.dp),
                  verticalAlignment = Alignment.CenterVertically,
                  horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                  Icon(
                    imageVector = Icons.Filled.CheckCircle,
                    contentDescription = null,
                    tint = if (ok) SparkGreen else SparkRed,
                    modifier = Modifier.size(18.dp),
                  )
                  Text(
                    text = noticeMsg,
                    color = if (ok) SparkGreen else SparkRed,
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                    modifier = Modifier.weight(1f),
                  )
                }
              }
            }

            if (error != null) {
              Surface(
                modifier = Modifier.fillMaxWidth(),
                color = if (needsVerification) {
                  SparkAmber.copy(alpha = 0.14f)
                } else {
                  SparkRed.copy(alpha = 0.08f)
                },
                shape = RoundedCornerShape(12.dp),
                border = if (needsVerification) {
                  BorderStroke(1.dp, SparkAmber.copy(alpha = 0.4f))
                } else {
                  null
                },
              ) {
                Column(
                  modifier = Modifier.padding(12.dp),
                  verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                  Text(
                    text = error.orEmpty(),
                    color = if (needsVerification) SparkSlate900 else SparkRed,
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                  )
                  if (needsVerification) {
                    Button(
                      onClick = { resendConfirmation(email.trim().lowercase()) },
                      enabled = !resending,
                      colors = ButtonDefaults.buttonColors(containerColor = SparkAmber),
                      shape = RoundedCornerShape(10.dp),
                    ) {
                      Icon(
                        Icons.Filled.Email,
                        contentDescription = null,
                        modifier = Modifier.size(15.dp),
                      )
                      Spacer(Modifier.width(6.dp))
                      Text(
                        if (resending) "Sending…" else "Resend confirmation email",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                      )
                    }
                    if (resendNote != null) {
                      Text(
                        text = resendNote!!,
                        color = SparkGreen,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                      )
                    }
                  }
                }
              }
            }

            OutlinedTextField(
              value = email,
              onValueChange = { email = it },
              label = {
                Text(
                  if (!isSignUp && usePhoneLogin) "Phone number" else "Email"
                )
              },
              placeholder = if (!isSignUp && usePhoneLogin) {
                { Text("e.g. 0712345678 or +254712345678") }
              } else null,
              singleLine = true,
              keyboardOptions = KeyboardOptions(
                keyboardType = if (!isSignUp && usePhoneLogin) KeyboardType.Phone else KeyboardType.Email
              ),
              shape = RoundedCornerShape(14.dp),
              modifier = Modifier.fillMaxWidth(),
            )

            OutlinedTextField(
              value = password,
              onValueChange = { password = it },
              label = { Text(if (isSignUp) "Password (min 8 chars)" else "Password") },
              singleLine = true,
              visualTransformation = if (showPassword) {
                VisualTransformation.None
              } else {
                PasswordVisualTransformation()
              },
              trailingIcon = {
                IconButton(onClick = { showPassword = !showPassword }) {
                  Icon(
                    imageVector = if (showPassword) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                    contentDescription = if (showPassword) "Hide password" else "Show password",
                  )
                }
              },
              shape = RoundedCornerShape(14.dp),
              modifier = Modifier.fillMaxWidth(),
            )

            if (!isSignUp) {
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
              ) {
                Text(
                  text = "Forgot password?",
                  fontSize = 13.sp,
                  fontWeight = FontWeight.SemiBold,
                  color = SparkPink,
                  modifier = Modifier
                    .clickable {
                      forgotEmail = email.trim()
                      forgotFeedback = null
                      showForgotDialog = true
                    }
                    .padding(vertical = 2.dp),
                )
              }
            }

            Spacer(modifier = Modifier.height(2.dp))

            Button(
              onClick = ::submit,
              enabled = !loading,
              shape = RoundedCornerShape(14.dp),
              colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
              modifier = Modifier
                .fillMaxWidth()
                .height(50.dp),
            ) {
              if (loading) {
                CircularProgressIndicator(
                  modifier = Modifier.size(20.dp),
                  color = Color.White,
                  strokeWidth = 2.dp,
                )
              } else {
                Text(
                  text = if (isSignUp) "Create account" else "Log in",
                  fontWeight = FontWeight.SemiBold,
                )
              }
            }

            TextButton(
              onClick = {
                isSignUp = !isSignUp
                if (isSignUp) usePhoneLogin = false
                error = null
                needsVerification = false
                resendNote = null
              },
            ) {
              Text(
                text = if (isSignUp) {
                  "Already have an account? Log in"
                } else {
                  "New to SparkLovo? Create an account"
                },
                color = SparkPink,
                fontWeight = FontWeight.SemiBold,
              )
            }
          }
        }
      }

      // Public Privacy & Terms links (required for Google Play Store compliance)
      val baseUrl = BuildConfig.API_BASE_URL.trimEnd('/')
      Row(
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Text(
          text = "Privacy Policy",
          fontSize = 12.sp,
          color = SparkSlate500,
          modifier = Modifier.clickable {
            runCatching { uriHandler.openUri("$baseUrl/privacy") }
          },
        )
        Text("·", fontSize = 12.sp, color = SparkSlate500)
        Text(
          text = "Terms",
          fontSize = 12.sp,
          color = SparkSlate500,
          modifier = Modifier.clickable {
            runCatching { uriHandler.openUri("$baseUrl/terms") }
          },
        )
        Text("·", fontSize = 12.sp, color = SparkSlate500)
        Text(
          text = "Safety",
          fontSize = 12.sp,
          color = SparkSlate500,
          modifier = Modifier.clickable {
            runCatching { uriHandler.openUri("$baseUrl/safety") }
          },
        )
      }
    }
  }

  if (showForgotDialog) {
    AlertDialog(
      onDismissRequest = { if (!forgotBusy) showForgotDialog = false },
      title = { Text("Reset password", fontWeight = FontWeight.Bold) },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text(
            "Enter your account email and we'll send you a SparkLovo password reset link.",
            fontSize = 13.sp,
            color = SparkSlate500,
          )
          OutlinedTextField(
            value = forgotEmail,
            onValueChange = { forgotEmail = it },
            label = { Text("Email") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            modifier = Modifier.fillMaxWidth(),
          )
          forgotFeedback?.let { (ok, msg) ->
            Text(
              text = msg,
              fontSize = 12.sp,
              fontWeight = FontWeight.Medium,
              color = if (ok) SparkGreen else SparkRed,
            )
          }
        }
      },
      confirmButton = {
        Button(
          enabled = !forgotBusy && forgotEmail.trim().isNotBlank(),
          colors = ButtonDefaults.buttonColors(containerColor = SparkPink),
          onClick = {
            forgotBusy = true
            forgotFeedback = null
            scope.launch {
              val res = repository.forgotPassword(forgotEmail.trim())
              forgotBusy = false
              forgotFeedback = when (res) {
                is ApiResult.Success ->
                  true to "If that account exists, a reset link has been sent to your email."
                is ApiResult.Error -> false to res.message
              }
            }
          },
        ) {
          Text(if (forgotBusy) "Sending…" else "Send link")
        }
      },
      dismissButton = {
        TextButton(onClick = { showForgotDialog = false }) { Text("Close") }
      },
    )
  }
}
