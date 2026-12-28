package app.serika.musicy.mobile.ui

import android.os.Build
import android.view.Window
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.core.view.WindowCompat

/**
 * Lets pages run behind the clock row and the system's own buttons, which stay
 * visible and see-through. Whether there are buttons or a gesture line is up to
 * the phone's settings.
 */
fun Window.showThroughSystemBars() {
    WindowCompat.setDecorFitsSystemWindows(this, false)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        // No grey band behind them: our pages are dark enough at both edges.
        isNavigationBarContrastEnforced = false
        isStatusBarContrastEnforced = false
    }
    WindowCompat.getInsetsController(this, decorView).apply {
        isAppearanceLightStatusBars = false
        isAppearanceLightNavigationBars = false
    }
}

/** The top edge content must stay clear of: the status bar or the camera, whichever is deeper. */
val topSafeInsets: WindowInsets
    @Composable get() = WindowInsets.statusBars.union(WindowInsets.displayCutout).only(WindowInsetsSides.Top)

@Composable
fun Modifier.topSafePadding(): Modifier = windowInsetsPadding(topSafeInsets)
