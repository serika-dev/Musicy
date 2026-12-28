package app.serika.musicy.mobile.ui.theme

import android.app.Activity
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import app.serika.musicy.mobile.ui.components.ArtPalette
import app.serika.musicy.mobile.ui.components.LocalArtPalette

private val DarkColorScheme = darkColorScheme(
    primary = BrandViolet,
    onPrimary = OnPrimary,
    primaryContainer = PrimaryContainer,
    onPrimaryContainer = OnBackground,
    secondary = SecondaryViolet,
    onSecondary = OnPrimary,
    secondaryContainer = BaseSurfaceVariant,
    onSecondaryContainer = OnSurface,
    tertiary = SecondaryViolet,
    background = Background,
    onBackground = OnBackground,
    surface = Surface,
    onSurface = OnSurface,
    surfaceVariant = BaseSurfaceVariant,
    onSurfaceVariant = BaseOnSurfaceVariant,
    surfaceContainer = Surface,
    surfaceContainerHigh = BaseSurfaceVariant,
    surfaceContainerHighest = SurfaceHighlight,
    surfaceContainerLow = SurfaceElevated,
    inverseSurface = OnBackground,
    inverseOnSurface = Background,
    outline = BaseOutline,
    outlineVariant = BaseOutline,
    error = Error,
    onError = OnPrimary,
    scrim = Background
)

/** `--radius: 0.75rem` in the web app. */
private val MusicyShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(24.dp)
)

/**
 * Musicy is dark-only on the web, so the phone follows suit rather than
 * shipping a half-finished light palette.
 */
@Composable
fun MusicyTheme(content: @Composable () -> Unit) {
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as Activity).window
            WindowCompat.getInsetsController(window, view).apply {
                isAppearanceLightStatusBars = false
                isAppearanceLightNavigationBars = false
            }
        }
    }

    MaterialTheme(
        colorScheme = DarkColorScheme,
        typography = Typography,
        shapes = MusicyShapes,
        content = content
    )
}

/**
 * Dresses everything inside in [palette], stock Material controls included, so
 * switches, sliders, dialogs and sheets match the cover without special cases.
 */
@Composable
fun ArtTheme(palette: ArtPalette, content: @Composable () -> Unit) {
    val raised = palette.glass.copy(alpha = 0.4f).compositeOver(palette.backgroundDeep)
    CompositionLocalProvider(LocalArtPalette provides palette) {
        MaterialTheme(
            colorScheme = MaterialTheme.colorScheme.copy(
                primary = palette.accent,
                onPrimary = palette.onAccent,
                primaryContainer = palette.glass,
                onPrimaryContainer = Color.White,
                secondaryContainer = palette.glass,
                onSecondaryContainer = palette.accent,
                surface = palette.backgroundDeep,
                surfaceContainer = raised,
                surfaceContainerLow = raised,
                surfaceContainerHigh = raised,
                surfaceContainerHighest = palette.glass,
                surfaceVariant = palette.glass,
                onSurface = Color.White,
                onSurfaceVariant = palette.soft,
                outline = palette.soft.copy(alpha = 0.5f),
                outlineVariant = palette.soft.copy(alpha = 0.22f)
            ),
            typography = MaterialTheme.typography,
            shapes = MaterialTheme.shapes,
            content = content
        )
    }
}
