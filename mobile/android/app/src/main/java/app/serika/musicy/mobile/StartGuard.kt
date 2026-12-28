package app.serika.musicy.mobile

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import java.io.File

/**
 * Breaks crash loops.
 *
 * If the app keeps dying moments after opening, something it saved is to blame.
 * After two such crashes in a row the next start drops everything that can be
 * fetched or rebuilt: cached pages, pictures and the remembered queue. Your
 * login, settings and downloaded music are never touched.
 */
object StartGuard {
    private const val PREFS = "start_guard"
    private const val EARLY = "early_crashes"
    private const val EARLY_MS = 20_000L
    private const val LIMIT = 2
    private const val LOW_SPACE = 150L * 1024 * 1024
    private val startedAt = SystemClock.elapsedRealtime()

    /** Call before anything reads saved data. */
    fun check(context: Context) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (prefs.getInt(EARLY, 0) >= LIMIT) {
            Log.w("MusicyStart", "crashed repeatedly at launch; clearing rebuildable data")
            runCatching { File(context.filesDir, "catalogue").deleteRecursively() }
            runCatching { File(context.filesDir, "datastore/playback_state.preferences_pb").delete() }
            runCatching { context.cacheDir.listFiles()?.forEach { it.deleteRecursively() } }
            prefs.edit().remove(EARLY).commit()
        } else if (context.filesDir.usableSpace < LOW_SPACE) {
            // Pictures and Sing audio can come back; room to save settings can't wait.
            runCatching { File(context.cacheDir, "image_cache").deleteRecursively() }
            runCatching { File(context.cacheDir, "sing").deleteRecursively() }
        }
        Handler(Looper.getMainLooper()).postDelayed({ prefs.edit().remove(EARLY).apply() }, EARLY_MS)
    }

    fun crashed(context: Context) {
        if (SystemClock.elapsedRealtime() - startedAt > EARLY_MS) return
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        // commit, not apply: the process is about to disappear.
        prefs.edit().putInt(EARLY, prefs.getInt(EARLY, 0) + 1).commit()
    }
}
