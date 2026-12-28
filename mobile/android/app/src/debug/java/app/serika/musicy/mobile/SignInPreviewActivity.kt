package app.serika.musicy.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import app.serika.musicy.mobile.ui.showThroughSystemBars
import app.serika.musicy.mobile.ui.screens.SetupScreen
import app.serika.musicy.mobile.ui.theme.MusicyTheme

/** Shows the sign-in screen on its own. Signing in here just closes it. */
class SignInPreviewActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        window.showThroughSystemBars()
        setContent { MusicyTheme { SetupScreen(onSave = { _, _, _ -> finish() }) } }
    }
}
