package app.serika.musicy.mobile

import android.util.Log
import kotlinx.coroutines.CoroutineExceptionHandler

/**
 * For work nobody is waiting on: a refresh, a sync, a save. When it fails the
 * music should keep playing, so the failure is logged instead of ending the app.
 */
val backgroundGuard = CoroutineExceptionHandler { _, problem ->
    Log.e("MusicyGuard", "background work failed", problem)
}
