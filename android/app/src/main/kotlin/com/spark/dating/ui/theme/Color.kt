package com.spark.dating.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

// Brand & accent colors (bright violet primary, consistent across Light & Dark modes)
val SparkPink = Color(0xFF8B5CF6)
val SparkRose = Color(0xFF7C3AED)
val SparkGreen = Color(0xFF10B981)
val SparkEmerald = Color(0xFF22C55E)
val SparkSky = Color(0xFF0EA5E9)
val SparkAmber = Color(0xFFF59E0B)
val SparkViolet = Color(0xFF9333EA)
val SparkRed = Color(0xFFDC2626)

@Immutable
data class SparkPalette(
  val isDark: Boolean,
  val bg: Color,
  val surface: Color,
  val surfaceElevated: Color,
  val slate900: Color,
  val slate700: Color,
  val slate500: Color,
  val slate200: Color,
  val slate100: Color,
  val pinkSoft: Color,
  val pinkBorder: Color,
)

val SparkLightPalette = SparkPalette(
  isDark = false,
  bg = Color(0xFFF8FAFC),
  surface = Color(0xFFFFFFFF),
  surfaceElevated = Color(0xFFF1F5F9),
  slate900 = Color(0xFF0F172A),
  slate700 = Color(0xFF334155),
  slate500 = Color(0xFF64748B),
  slate200 = Color(0xFFE2E8F0),
  slate100 = Color(0xFFF1F5F9),
  pinkSoft = Color(0xFFF5F3FF),
  pinkBorder = Color(0xFFDDD6FE),
)

val SparkDarkPalette = SparkPalette(
  isDark = true,
  bg = Color(0xFF121417),
  surface = Color(0xFF1C1F24),
  surfaceElevated = Color(0xFF252A32),
  slate900 = Color(0xFFF3F4F6),
  slate700 = Color(0xFFD1D5DB),
  slate500 = Color(0xFF9CA3AF),
  slate200 = Color(0xFF2E343E),
  slate100 = Color(0xFF232830),
  pinkSoft = Color(0xFF24173D),
  pinkBorder = Color(0xFF5B21B6),
)

val LocalSparkPalette = staticCompositionLocalOf { SparkLightPalette }

val SparkBg: Color
  @Composable get() = LocalSparkPalette.current.bg

val SparkSurface: Color
  @Composable get() = LocalSparkPalette.current.surface

val SparkSurfaceElevated: Color
  @Composable get() = LocalSparkPalette.current.surfaceElevated

val SparkSlate900: Color
  @Composable get() = LocalSparkPalette.current.slate900

val SparkSlate700: Color
  @Composable get() = LocalSparkPalette.current.slate700

val SparkSlate500: Color
  @Composable get() = LocalSparkPalette.current.slate500

val SparkSlate200: Color
  @Composable get() = LocalSparkPalette.current.slate200

val SparkSlate100: Color
  @Composable get() = LocalSparkPalette.current.slate100

val SparkPinkSoft: Color
  @Composable get() = LocalSparkPalette.current.pinkSoft

val SparkPinkBorder: Color
  @Composable get() = LocalSparkPalette.current.pinkBorder
