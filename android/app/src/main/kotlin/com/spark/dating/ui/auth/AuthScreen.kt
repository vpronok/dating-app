package com.spark.dating.ui.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.spark.dating.data.ApiResult
import com.spark.dating.data.SparkRepository
import com.spark.dating.ui.theme.SparkBg
import com.spark.dating.ui.theme.SparkPink
import com.spark.dating.ui.theme.SparkPinkSoft
import com.spark.dating.ui.theme.SparkRed
import com.spark.dating.ui.theme.SparkRose
import com.spark.dating.ui.theme.SparkSlate500
import com.spark.dating.ui.theme.SparkSlate900
import kotlinx.coroutines.launch

@Composable
fun AuthScreen(
  repository: SparkRepository,
  onAuthenticated: () -> Unit,
) {
  val scope = rememberCoroutineScope()
  var isSignUp by remember { mutableStateOf(false) }
  var email by remember { mutableStateOf("") }
  var password by remember { mutableStateOf("") }
  var showPassword by remember { mutableStateOf(false) }
  var loading by remember { mutableStateOf(false) }
  var error by remember { mutableStateOf<String?>(null) }

  fun submit() {
    if (loading) return
    val e = email.trim()
    if (e.isBlank() || password.length < 8) {
      error = "Enter a valid email and a password of at least 8 characters."
      return
    }
    error = null
    loading = true
    scope.launch {
      val result = if (isSignUp) {
        repository.register(e, password)
      } else {
        repository.login(e, password)
      }
      loading = false
      when (result) {
        is ApiResult.Success -> onAuthenticated()
        is ApiResult.Error -> error = result.message
      }
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(Brush.verticalGradient(listOf(SparkPinkSoft, Color.White, SparkBg)))
      .imePadding()
      .verticalScroll(rememberScrollState())
      .padding(24.dp),
    contentAlignment = Alignment.Center,
  ) {
    Card(
      modifier = Modifier.fillMaxWidth(),
      shape = RoundedCornerShape(24.dp),
      colors = CardDefaults.cardColors(containerColor = Color.White),
      elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
    ) {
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
            "Sign in to continue to SparkLovo"
          },
          style = MaterialTheme.typography.bodyMedium.copy(color = SparkSlate500),
        )

        if (error != null) {
          Surface(
            modifier = Modifier.fillMaxWidth(),
            color = SparkRed.copy(alpha = 0.08f),
            shape = RoundedCornerShape(12.dp),
          ) {
            Text(
              text = error.orEmpty(),
              color = SparkRed,
              style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
              modifier = Modifier.padding(12.dp),
            )
          }
        }

        OutlinedTextField(
          value = email,
          onValueChange = { email = it },
          label = { Text("Email") },
          singleLine = true,
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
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

        Spacer(modifier = Modifier.height(4.dp))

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
            error = null
          }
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
}
