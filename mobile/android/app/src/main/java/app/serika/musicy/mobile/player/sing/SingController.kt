package app.serika.musicy.mobile.player.sing

import okhttp3.Request
import java.io.InputStream
import java.io.IOException
import app.serika.musicy.mobile.player.StreamCache
import androidx.media3.datasource.DataSpec
import androidx.media3.common.util.UnstableApi
import android.net.Uri
import android.content.Context
import android.os.SystemClock
import android.util.Log
import androidx.media3.common.Player
import app.serika.musicy.mobile.data.MusicyRepository
import app.serika.musicy.mobile.data.api.ApiClient
import app.serika.musicy.mobile.data.model.SingInfo
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.player.MediaItems
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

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
    /** False when this song's two recordings turn out to only allow vocals on or off. */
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
    private val context: Context,
    private val repo: MusicyRepository,
    private val player: () -> Player,
    private val scope: CoroutineScope
) : Player.Listener {
    private val songs = ConcurrentHashMap<String, SingSong>()
    val mixer = SingMixer { songs[it] }

    private val decoder = SingDecoder(File(context.cacheDir, "sing"), scope)
    private val loads = mutableMapOf<String, Deferred<SingSong>>()
    private val current = MutableStateFlow<Track?>(null)
    private val next = MutableStateFlow<Track?>(null)

    private var ahead: Job? = null
    private var fetchedFor: Pair<String?, String?>? = null
    private val known = ConcurrentHashMap<String, SingInfo>()

    /** Goes up when the server may have something new to say about a song. */
    private val changes = MutableStateFlow(0)

    fun start() {
        Sing.controller = this
        scope.launch {
            Sing.vocals.value = repo.settingsStore.settings.first().singVocals
            Sing.vocals.collect { mixer.vocals = loudness(it) }
        }
        scope.launch { Sing.on.collect { mixer.on = it } }
        scope.launch {
            // Open the player and its song is made ready, so the button is instant.
            val watched = Sing.state.subscriptionCount.map { it > 0 }.distinctUntilChanged()
            combine(current, Sing.on, watched, changes) { track, on, seen, _ -> Triple(track, on, seen) }
                .collectLatest { (track, on, seen) -> follow(track, on, seen) }
        }
    }

    /**
     * Quietly fetches the instrumental of the song that just started, and of the
     * one after it. A few megabytes each, so not on a connection that costs money.
     */
    private fun fetchAhead() {
        ahead?.cancel()
        if (!repo.mayFetchAhead()) return
        val wanted = listOfNotNull(current.value, next.value).filter(::fits).map { it.id }
        ahead = scope.launch {
            // Skipping through songs shouldn't start a download for each.
            delay(AHEAD_AFTER_MS)
            for (id in wanted) runCatching {
                if (info(id).state == "ready") instrumental(id)
            }.onFailure { if (it is CancellationException) throw it }
        }
    }

    private suspend fun info(id: String): SingInfo = known[id]
        ?: withContext(Dispatchers.IO) { repo.singInfo(id) }.also { if (it.state == "ready") known[id] = it }

    private fun instrumental(id: String): Recording = decoder.recording("$id-instrumental") {
        val source = repo.singSources(id).second
        val response = ApiClient.downloadOkHttp(repo.config.value)
            .newCall(Request.Builder().url(source).build()).execute()
        val body = response.body
        if (!response.isSuccessful || body == null) {
            response.close()
            throw IOException("HTTP ${response.code}")
        }
        body.byteStream() to body.contentLength()
    }

    /** The song itself: the download, or the very bytes that were just streamed. */
    @androidx.annotation.OptIn(UnstableApi::class)
    private fun song(id: String): Recording {
        val source = repo.singSources(id).first
        if (source.startsWith("file://")) return Recording(File(source.removePrefix("file://")), readOnly = true).apply { complete() }
        return decoder.recording("$id-song") {
            // Must be the address the player uses, or the cache won't know it.
            val address = repo.playbackUrl(Track(id = id, title = "")) ?: source
            val data = StreamCache.factory(context).createDataSource()
            val length = data.open(DataSpec(Uri.parse(address)))
            object : InputStream() {
                private val one = ByteArray(1)
                override fun read(): Int = if (read(one, 0, 1) < 0) -1 else one[0].toInt() and 0xff
                override fun read(b: ByteArray, off: Int, len: Int): Int = data.read(b, off, len)
                override fun close() = data.close()
            } to length
        }
    }

    fun stop() {
        ahead?.cancel()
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

        val pair = current.value?.id to next.value?.id
        if (pair != fetchedFor) {
            fetchedFor = pair
            fetchAhead()
        }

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
                if (repo.shouldPlayLocalOnly() && !decoder.has("$id-instrumental")) return set(id, SingStatus.OFFLINE)
                val info = runCatching { info(id) }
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
        if (!on) {
            set(id, SingStatus.READY)
            // The player is open, so the next tap may well be Sing.
            if (repo.mayFetchAhead() || decoder.has("$id-instrumental")) load(id)
            return
        }

        // On is on: the switch never waits. If the first samples aren't there yet
        // the vocals fade out by themselves as soon as they are.
        val asked = SystemClock.elapsedRealtime()
        scope.launch {
            withTimeoutOrNull(5_000) { while (!mixer.sounding) delay(10) } ?: return@launch
            Log.i(TAG, "vocals out ${SystemClock.elapsedRealtime() - asked} ms after the tap")
        }
        show(id) { it.copy(status = SingStatus.SINGING, blend = true) }
        val song = load(id) ?: return set(id, SingStatus.FAILED)
        show(id) { it.copy(status = SingStatus.SINGING, blend = song.fit.blend) }

        // So the vocals don't come back at the start of every song.
        next.collectLatest { if (it != null && it.id != id && fits(it)) load(it.id) }
    }

    private fun fits(track: Track) = (track.duration ?: 0) <= MAX_SEC

    /** Null when it didn't work. Loading goes on when the caller is cancelled. */
    private suspend fun load(id: String): SingSong? {
        songs[id]?.takeIf { it.song?.complete == true && it.instrumental.complete }?.let { return it }
        val job = loads.getOrPut(id) {
            scope.async {
                val began = SystemClock.elapsedRealtime()
                val info = info(id)
                check(info.state == "ready") { "not ready: ${info.state}" }
                coroutineScope {
                    val begun = CompletableDeferred<Pcm>()
                    val without = async {
                        decoder.decode(instrumental(id)) { growing ->
                            songs[id] = SingSong.early(growing, info.offsetMs)
                            Log.i(TAG, "can sing after ${SystemClock.elapsedRealtime() - began} ms")
                            begun.complete(growing)
                        }
                    }
                    // Right behind it: the song itself, mostly from what the player
                    // just streamed. It is what makes soft vocals possible.
                    val first = begun.await()
                    var soft: Job? = null
                    val own = decoder.decode(song(id)) { growing ->
                        soft = launch(Dispatchers.Default) { lineUp(id, growing, first, info.offsetMs, began) }
                    }
                    val other = without.await()
                    soft?.cancelAndJoin()
                    withContext(Dispatchers.Default) { SingSong.of(own, other, info.offsetMs) }
                }.also {
                    songs[id] = it
                    Log.i(TAG, "fully ready after ${SystemClock.elapsedRealtime() - began} ms, blend=${it.fit.blend}")
                }
            }
        }
        return try {
            job.await()
        } catch (e: CancellationException) {
            // Either the caller is gone, which this rethrows, or the load is.
            withContext(Dispatchers.Main.immediate) { null }
        } catch (e: Exception) {
            Log.w(TAG, "couldn't load $id", e)
            // The instrumental alone is still good for vocals on or off.
            songs[id]
        } finally {
            if (job.isCompleted) loads.remove(id, job)
        }
    }

    /**
     * Lines the recordings up while they are still coming in, trying again with
     * more of them if the start doesn't settle it: a quiet intro says little.
     */
    private suspend fun lineUp(id: String, song: Pcm, instrumental: Pcm, offsetMs: Double, began: Long) {
        var enough = FIRST_LOOK_SEC
        while (true) {
            while (minOf(song.frames / song.rate, instrumental.frames / instrumental.rate) < enough) {
                if (song.complete && instrumental.complete) return
                delay(40)
            }
            val lined = SingSong.of(song, instrumental, offsetMs)
            if (lined.fit.blend) {
                songs[id] = lined
                Log.i(TAG, "soft vocals after ${SystemClock.elapsedRealtime() - began} ms, from ${enough}s of music")
                return
            }
            enough *= 2
        }
    }

    private fun set(id: String?, status: SingStatus) = show(id) { it.copy(status = status) }

    private fun show(id: String?, change: (SingState) -> SingState) {
        val state = Sing.state.value
        if (state.trackId == id) Sing.state.value = change(state)
    }

    private companion object {
        const val TAG = "MusicySing"

        /** How much of both recordings a first attempt at lining them up takes. */
        const val FIRST_LOOK_SEC = 8

        /**
         * From slider to volume. Ears hear volume in proportions, so a plain scale
         * squeezes all the soft levels into its first few percent. With this,
         * 20 to 40% is a backing voice and 100% is still the song as it is.
         */
        fun loudness(slider: Float): Float = slider * slider

        /** Both recordings together take about 20 MB of storage a minute. */
        const val MAX_SEC = 12 * 60
        const val RECHECK_MS = 15_000L
        const val AHEAD_AFTER_MS = 1_200L
    }
}
