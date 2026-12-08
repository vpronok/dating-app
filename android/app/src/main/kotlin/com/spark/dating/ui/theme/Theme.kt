package com.spark.dating.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val SparkLightColors = lightColorScheme(
  primary = SparkPink,
  onPrimary = Color.White,
  primaryContainer = SparkPinkSoft,
  onPrimaryContainer = SparkRose,
  secondary = SparkRose,
  onSecondary = Color.White,
  secondaryContainer = SparkSlate100,
  onSecondaryContainer = SparkSlate900,
  tertiary = SparkViolet,
  onTertiary = Color.White,
  background = SparkBg,
  onBackground = SparkSlate900,
  surface = Color.White,
  onSurface = SparkSlate900,
  surfaceVariant = SparkSlate100,
  onSurfaceVariant = SparkSlate500,
  outline = SparkSlate200,
  error = SparkRed,
  onError = Color.White,
)

@Composable
fun SparkTheme(content: @Composable () -> Unit) {
  MaterialTheme(
    colorScheme = SparkLightColors,
    typography = Typography,
    content = content,
  )
}
