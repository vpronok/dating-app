package com.spark.dating.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color

private val SparkLightColors = lightColorScheme(
  primary = SparkPink,
  onPrimary = Color.White,
  primaryContainer = SparkLightPalette.pinkSoft,
  onPrimaryContainer = SparkRose,
  secondary = SparkRose,
  onSecondary = Color.White,
  secondaryContainer = SparkLightPalette.slate100,
  onSecondaryContainer = SparkLightPalette.slate900,
  tertiary = SparkViolet,
  onTertiary = Color.White,
  background = SparkLightPalette.bg,
  onBackground = SparkLightPalette.slate900,
  surface = SparkLightPalette.surface,
  onSurface = SparkLightPalette.slate900,
  surfaceVariant = SparkLightPalette.slate100,
  onSurfaceVariant = SparkLightPalette.slate500,
  outline = SparkLightPalette.slate200,
  error = SparkRed,
  onError = Color.White,
)

private val SparkDarkColors = darkColorScheme(
  primary = SparkPink,
  onPrimary = Color.White,
  primaryContainer = SparkDarkPalette.pinkSoft,
  onPrimaryContainer = Color(0xFFC4B5FD),
  secondary = SparkRose,
  onSecondary = Color.White,
  secondaryContainer = SparkDarkPalette.slate100,
  onSecondaryContainer = SparkDarkPalette.slate900,
  tertiary = Color(0xFFA78BFA),
  onTertiary = Color(0xFF1E1B4B),
  background = SparkDarkPalette.bg,
  onBackground = SparkDarkPalette.slate900,
  surface = SparkDarkPalette.surface,
  onSurface = SparkDarkPalette.slate900,
  surfaceVariant = SparkDarkPalette.surfaceElevated,
  onSurfaceVariant = SparkDarkPalette.slate500,
  outline = SparkDarkPalette.slate200,
  error = Color(0xFFF87171),
  onError = Color(0xFF450A0A),
)

@Composable
fun SparkTheme(
  darkTheme: Boolean = isSystemInDarkTheme(),
  content: @Composable () -> Unit,
) {
  val palette = if (darkTheme) SparkDarkPalette else SparkLightPalette
  val colorScheme = if (darkTheme) SparkDarkColors else SparkLightColors

  CompositionLocalProvider(LocalSparkPalette provides palette) {
    MaterialTheme(
      colorScheme = colorScheme,
      typography = Typography,
      content = content,
    )
  }
}
