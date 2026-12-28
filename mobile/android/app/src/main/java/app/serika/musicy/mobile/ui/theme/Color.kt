package app.serika.musicy.mobile.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import app.serika.musicy.mobile.ui.components.LocalArtPalette

/**
 * Ported from the web app's dark tokens in `src/app/globals.css` so the phone
 * and the browser read as the same product.
 */

// --background: 240 10% 4%
val Background = Color(0xFF09090B)
// --card: 240 8% 7.5%
val Surface = Color(0xFF121215)
// --popover: 240 9% 8%
val SurfaceElevated = Color(0xFF131316)
// --secondary / --muted: 240 5% 14%
val BaseSurfaceVariant = Color(0xFF222225)
val SurfaceHighlight = Color(0xFF2C2C31)
// --primary: 263 85% 64%. The brand itself; most code wants [Primary] below.
val BrandViolet = Color(0xFF9155F1)
val PrimaryDim = Color(0xFF7C3AED)
val SecondaryViolet = Color(0xFFA855F7)
// --accent: 263 60% 22%
val PrimaryContainer = Color(0xFF301659)
val OnPrimary = Color(0xFFFFFFFF)
// --foreground: 0 0% 98%
val OnBackground = Color(0xFFFAFAFA)
val OnSurface = Color(0xFFFAFAFA)
// --muted-foreground: 240 5% 65%
val BaseOnSurfaceVariant = Color(0xFFA1A1AA)
// --border: 240 5% 16%
val BaseOutline = Color(0xFF27272B)
// --success: 142 64% 45%
val Success = Color(0xFF29BC5F)
// --destructive: 0 72% 51%
val Error = Color(0xFFDC2828)
val LikeRed = Color(0xFFEF4444)

// The app dresses in the cover art of the page (or of the song that is playing),
// so these follow [LocalArtPalette] and fall back to the brand colours above.
val Primary: Color @Composable get() = LocalArtPalette.current.accent
val OnAccent: Color @Composable get() = LocalArtPalette.current.onAccent
val OnSurfaceVariant: Color @Composable get() = LocalArtPalette.current.soft
val SurfaceVariant: Color @Composable get() = LocalArtPalette.current.glass.copy(alpha = 0.55f)
val Outline: Color @Composable get() = LocalArtPalette.current.soft.copy(alpha = 0.22f)
