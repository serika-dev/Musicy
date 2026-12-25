package app.serika.musicy.mobile.player.sing

import android.content.Context
import android.util.Log
import androidx.media3.common.Player
import app.serika.musicy.mobile.data.MusicyRepository
import app.serika.musicy.mobile.data.api.ApiClient
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.player.MediaItems
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class SingStatus {
    CHECKING,
    READY,
    LOADING,

    /** The vocals are under your control right now. */
    SINGING,
    FAILED,
    OFFLINE,

    /** The vocals are still being removed on the server. */
    PREPARING,

    /** Nobody asked for this song yet. */
    MISSING,

    /** There are no vocals to begin with. */
    INSTRUMENTAL,
    UNAVAILABLE
}

data class SingState(
    val trackId: String? = null,
    val status: SingStatus = SingStatus.UNAVAILABLE,
    /** False when this song's two recordings only allow vocals on or off. */
    val blend: Boolean = true,
    /** For [SingStatus.MISSING]: "yes", "premium" or "signin". */
    val request: String? = null,
    val asking: Boolean = false,
    val askError: String? = null
)

/**
 * Sing mode, as the screens see it. Like the sleep timer it belongs to the
 * playback service, so it carries on with the app closed.
 */
object Sing {
    /** What the listener asked for; stays on from song to song. */
    val on = MutableStateFlow(false)

    /** 0 = no vocals, 1 = all of them. */
    val vocals = MutableStateFlow(0f)
    val state = MutableStateFlow(SingState())

    internal var controller: SingController? = null

    fun ask() {
        controller?.ask()
    }
}

/** Gets the playing song, and the one after it, ready to sing. Main thread only. */
class SingController(
    context: Context,
    private val repo: MusicyRepository,
    private val player: () -> Player,
    private val scope: CoroutineScope
) : Player.Listener {
    private val songs = ConcurrentHashMap<String, SingSong>()
    val mixer = SingMixer { songs[it] }

    private val decoder = SingDecoder(File(context.cacheDir, "sing"))
    private val loads = mutableMapOf<String, Deferred<SingSong>>()
    private val current = MutableStateFlow<Track?>(null)
    private val next = MutableStateFlow<Track?>(null)

    /** Goes up when the server may have something new to say about a song. */
    private val changes = MutableStateFlow(0)

    fun start() {
        Sing.controller = this
        scope.launch {
            Sing.vocals.value = repo.settingsStore.settings.first().singVocals
            Sing.vocals.collect { mixer.vocals = it }
        }
        scope.launch { Sing.on.collect { mixer.on = it } }
        scope.launch {
            // Songs nobody is singing or looking at don't need a request each.
            val watched = Sing.state.subscriptionCount.map { it > 0 }.distinctUntilChanged()
            combine(current, Sing.on, watched, changes) { track, on, seen, _ -> Triple(track, on, seen) }
                .collectLatest { (track, on, seen) -> follow(track, on, seen) }
        }
    }

    fun stop() {
        Sing.controller = null
        Sing.on.value = false
        Sing.state.value = SingState()
    }

    override fun onEvents(player: Player, events: Player.Events) {
        if (!events.containsAny(
                Player.EVENT_TIMELINE_CHANGED,
                Player.EVENT_MEDIA_ITEM_TRANSITION,
                Player.EVENT_SHUFFLE_MODE_ENABLED_CHANGED,
                Player.EVENT_REPEAT_MODE_CHANGED
            )
        ) return
        val after = player.nextMediaItemIndex
        next.value = if (after in 0 until player.mediaItemCount) MediaItems.toTrack(player.getMediaItemAt(after)) else null
        current.value = MediaItems.toTrack(player.currentMediaItem)

        val keep = setOf(current.value?.id, next.value?.id)
        loads.keys.filterNot { it in keep }.forEach { loads.remove(it)?.cancel() }
        songs.keys.retainAll { it in keep }
    }

    fun ask() {
        val id = Sing.state.value.trackId ?: return
        if (Sing.state.value.asking) return
        show(id) { it.copy(asking = true, askError = null) }
        scope.launch {
            val error = runCatching { withContext(Dispatchers.IO) { repo.askForSing(id) } }
                .getOrElse { "Couldn't ask for this song. Check your connection." }
            show(id) { it.copy(asking = false, askError = error) }
            if (error == null) changes.value++
        }
    }

    private suspend fun follow(track: Track?, on: Boolean, seen: Boolean) {
        val id = track?.id
        if (Sing.state.value.trackId != id) Sing.state.value = SingState(id, SingStatus.CHECKING)
        if (id == null || !fits(track)) return set(id, SingStatus.UNAVAILABLE)
        if (!on && !seen) return

        if (!songs.containsKey(id)) {
            while (true) {
                if (repo.shouldPlayLocalOnly()) return set(id, SingStatus.OFFLINE)
                val info = runCatching { withContext(Dispatchers.IO) { repo.singInfo(id) } }
                    .onFailure { if (it is CancellationException) throw it }
                    .getOrNull() ?: return set(id, SingStatus.FAILED)
                when (info.state) {
                    "ready" -> break
                    "preparing" -> set(id, SingStatus.PREPARING)
                    "missing" -> return show(id) { it.copy(status = SingStatus.MISSING, request = info.request) }
                    else -> return set(
                        id,
                        if (info.instrumental) SingStatus.INSTRUMENTAL else SingStatus.UNAVAILABLE
                    )
                }
                do delay(RECHECK_MS) while (!player().isPlaying)
            }
        }
        if (!on) return set(id, SingStatus.READY)

        if (!songs.containsKey(id)) set(id, SingStatus.LOADING)
        val song = load(id) ?: return set(id, SingStatus.FAILED)
        show(id) { it.copy(status = SingStatus.SINGING, blend = song.fit.blend) }

        // So the vocals don't come back at the start of every song.
        next.collectLatest { if (it != null && it.id != id && fits(it)) load(it.id) }
    }

    private fun fits(track: Track) = (track.duration ?: 0) <= MAX_SEC

    /** Null when it didn't work. Loading goes on when the caller is cancelled. */
    private suspend fun load(id: String): SingSong? {
        songs[id]?.let { return it }
        val job = loads.getOrPut(id) {
            scope.async {
                val info = withContext(Dispatchers.IO) { repo.singInfo(id) }
                check(info.state == "ready") { "not ready: ${info.state}" }
                val (song, instrumental) = repo.singSources(id)
                decoder.load(ApiClient.downloadOkHttp(repo.config.value), song, instrumental, info.offsetMs)
                    .also { songs[id] = it }
            }
        }
        return try {
            job.await()
        } catch (e: CancellationException) {
            // Either the caller is gone, which this rethrows, or the load is.
            withContext(Dispatchers.Main.immediate) { null }
        } catch (e: Exception) {
            Log.w(TAG, "couldn't load $id", e)
            null
        } finally {
            if (job.isCompleted) loads.remove(id, job)
        }
    }

    private fun set(id: String?, status: SingStatus) = show(id) { it.copy(status = status) }

    private fun show(id: String?, change: (SingState) -> SingState) {
        val state = Sing.state.value
        if (state.trackId == id) Sing.state.value = change(state)
    }

    private companion object {
        const val TAG = "MusicySing"

        /** Both recordings together take about 20 MB of storage a minute. */
        const val MAX_SEC = 12 * 60
        const val RECHECK_MS = 15_000L
    }
}
