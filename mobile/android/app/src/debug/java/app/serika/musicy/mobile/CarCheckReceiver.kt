package app.serika.musicy.mobile

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.media3.session.MediaBrowser
import androidx.media3.session.SessionToken
import app.serika.musicy.mobile.player.MediaItems
import app.serika.musicy.mobile.player.MusicyPlaybackService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.guava.await
import kotlinx.coroutines.launch

/** Logs, under MusicyCarCheck, the menus a car would show. Debug builds only. */
class CarCheckReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext
        CoroutineScope(Dispatchers.Main).launch {
            val token = SessionToken(app, ComponentName(app, MusicyPlaybackService::class.java))
            val browser = MediaBrowser.Builder(app, token).buildAsync().await()
            try {
                val root = browser.getLibraryRoot(null).await().value!!.mediaId
                show(browser, root, depth = 0)
                Log.i(TAG, "done")
            } catch (problem: Exception) {
                Log.e(TAG, "failed", problem)
            } finally {
                browser.release()
            }
        }
    }

    private suspend fun show(browser: MediaBrowser, parent: String, depth: Int) {
        val began = System.currentTimeMillis()
        val items = browser.getChildren(parent, 0, 200, null).await().value.orEmpty()
        val indent = "  ".repeat(depth)
        Log.i(TAG, "$indent[$parent] ${items.size} items in ${System.currentTimeMillis() - began} ms")
        items.take(if (depth == 0) 9 else 14).forEach {
            val data = it.mediaMetadata
            val group = data.extras?.getString(MediaItems.CONTENT_STYLE_GROUP_TITLE_HINT)?.let { name -> " <$name>" }.orEmpty()
            Log.i(TAG, "$indent- ${data.title} | ${data.subtitle ?: ""} | ${data.artworkUri?.scheme ?: "NO ART"}$group")
        }
        if (depth == 0) items.forEach { show(browser, it.mediaId, 1) }
        if (parent == "tab_home") items.firstOrNull { it.mediaId.startsWith("mix:") }?.let { show(browser, it.mediaId, 2) }
    }

    private companion object { const val TAG = "MusicyCarCheck" }
}
