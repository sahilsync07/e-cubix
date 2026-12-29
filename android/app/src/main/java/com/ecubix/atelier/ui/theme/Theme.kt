package com.ecubix.atelier.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object AtelierColors {
    val StudioBg = Color(0xFFF7F8FA)
    val Surface = Color(0xFFFFFFFF)
    val SurfaceAlt = Color(0xFFF1F3F5)
    val Ink = Color(0xFF111111)
    val InkSecondary = Color(0xFF5C6168)
    val InkMuted = Color(0xFF98A0A8)
    val Border = Color(0xFFE9ECEF)

    val SuccessBg = Color(0xFFECFDF5)
    val SuccessInk = Color(0xFF065F46)
    val SuccessBorder = Color(0xFFA7F3D0)

    val WarnBg = Color(0xFFFFFBEB)
    val WarnInk = Color(0xFF92400E)
    val WarnBorder = Color(0xFFFDE68A)

    val DangerBg = Color(0xFFFEF2F2)
    val DangerInk = Color(0xFF991B1B)
    val DangerBorder = Color(0xFFFECACA)
}

private val LightColors = lightColorScheme(
    primary = AtelierColors.Ink,
    onPrimary = Color.White,
    secondary = AtelierColors.InkSecondary,
    onSecondary = Color.White,
    background = AtelierColors.StudioBg,
    onBackground = AtelierColors.Ink,
    surface = AtelierColors.Surface,
    onSurface = AtelierColors.Ink,
    surfaceVariant = AtelierColors.SurfaceAlt,
    onSurfaceVariant = AtelierColors.InkSecondary,
    outline = AtelierColors.Border,
    error = AtelierColors.DangerInk,
)

private val AtelierTypography = Typography(
    headlineLarge = TextStyle(
        fontFamily = FontFamily.Serif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 24.sp,
        letterSpacing = (-0.3).sp,
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.Serif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 13.5.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 12.sp,
    ),
)

@Composable
fun ECubixTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightColors,
        typography = AtelierTypography,
        content = content,
    )
}
