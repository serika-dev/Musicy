package app.serika.musicy.mobile.data.downloads

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import app.serika.musicy.mobile.data.preferences.safePreferencesDataStore
import app.serika.musicy.mobile.data.api.ApiClient
import app.serika.musicy.mobile.data.model.Track
import android.os.SystemClock
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import okhttp3.OkHttpClient
import okhttp3.Request

@Serializable
data class DownloadedTrack(
    val track: Track,
    val fileName: String,
    val sizeBytes: Long,
    val downloadedAt: Long,
    val quality: String? = null
)

/** A failure worth telling the listener about, and pointless to retry. */
class DownloadProblem(message: String) : IOException(message)

@Serializable
internal data class DownloadIndex(val items: List<DownloadedTrack> = emptyList())

private val Context.downloadsDataStore: DataStore<Preferences> by safePreferencesDataStore(name = "downloads")

/**
 * Offline library. Files live in app-private storage. The index is written
 * three ways on purpose — a JSON file next to the audio, a per-track sidecar,
 * and DataStore — so a wiped preference store (the usual "my downloads
 * vanished" report) can be rebuilt from disk on the next launch.
 */
class DownloadStore(context: Context) {

    private val appContext = context.applicationContext
    private val dataStore = appContext.downloadsDataStore
    private val json = ApiClient.json

    private val directory: File
        get() = File(appContext.filesDir, "downloads").apply { if (!exists()) mkdirs() }

    private val indexFile: File
        get() = File(appContext.filesDir, "downloads_index.json")

    private val localFiles = ConcurrentHashMap<String, String>()

    private val _items = MutableStateFlow<List<DownloadedTrack>>(emptyList())
    val downloads: StateFlow<List<DownloadedTrack>> = _items.asStateFlow()

    private val _progress = MutableStateFlow<Map<String, Float>>(emptyMap())
    val progress: StateFlow<Map<String, Float>> = _progress.asStateFlow()

    @Volatile
    private var scanned = false

    private val indexMutex = Mutex()

    /** Two at once: faster than one, without starving the song being streamed. */
    private val slots = Semaphore(2)

    /** Serialises [warmUp] runs so a background scan and an [ensureScanned] caller cannot interleave. */
    private val scanMutex = Mutex()

    suspend fun current(): List<DownloadedTrack> = withContext(Dispatchers.IO) {
        if (!scanned) warmUp()
        _items.value
    }

    /** Waits for the index scan; a no-op once [warmUp] has completed. */
    suspend fun ensureScanned() {
        if (!scanned) warmUp()
    }

    /** Rebuilds the in-memory index from disk. Safe to call repeatedly. */
    suspend fun warmUp() = scanMutex.withLock {
        withContext(Dispatchers.IO) {
            directory.mkdirs()
            // A killed download leaves a .part file behind. It is not playable,
            // so sweep it instead of letting the scan below surface a phantom
            // "Offline track" entry that then fails to play.
            directory.listFiles().orEmpty()
                .filter { it.isFile && it.name.endsWith(".part", ignoreCase = true) }
                .forEach { it.delete() }

            val audioFiles = directory.listFiles().orEmpty().filter {
                it.isFile && it.length() > 0L &&
                    !it.name.endsWith(".json", ignoreCase = true) &&
                    !it.name.endsWith(".part", ignoreCase = true)
            }

            val fromFile = readFileIndex()
            val fromStore = readDataStoreIndex()
            val merged = LinkedHashMap<String, DownloadedTrack>()
            fromStore.forEach { merged[it.track.id] = it }
            fromFile.forEach { merged[it.track.id] = it }

            localFiles.clear()
            audioFiles.forEach { file ->
                val id = file.nameWithoutExtension
                // Trust the merged index when it already describes this exact
                // file. Reading (and re-writing) a sidecar for every track made
                // warm-up crawl once users had a few hundred downloads — enough
                // to stall app startup. The sidecar is only consulted when the
                // index disagrees with what is on disk.
                val known = merged[id]
                    ?.takeIf { it.fileName == file.name && it.sizeBytes == file.length() }
                    ?: readSidecar(id)?.copy(fileName = file.name, sizeBytes = file.length())
                    ?: DownloadedTrack(
                        track = Track(id = id, title = "Offline track", format = file.extension.uppercase().ifBlank { null }),
                        fileName = file.name,
                        sizeBytes = file.length(),
                        downloadedAt = file.lastModified()
                    )
                merged[id] = known
                localFiles[id] = file.absolutePath
            }

            val kept = merged.values
                .filter { localFiles.containsKey(it.track.id) }
                .sortedBy { it.downloadedAt }
            _items.value = kept
            // Only rewrite the on-disk copies when something actually changed;
            // this is also what back-fills missing sidecars after a wiped store.
            if (fromFile != kept || fromStore != kept) {
                persistIndex(kept)
                persistIndexToStore(kept)
                kept.filterNot { File(directory, "${it.track.id}.json").exists() }.forEach(::writeSidecar)
            }
            scanned = true
        }
    }

    fun fileFor(trackId: String): File? = localFiles[trackId]?.let(::File)?.takeIf { it.length() > 0 }

    fun localUri(trackId: String): String? = localFiles[trackId]?.let { "file://$it" }

    fun isDownloaded(trackId: String): Boolean = localFiles.containsKey(trackId)

    fun qualityOf(trackId: String): String? = _items.value.firstOrNull { it.track.id == trackId }?.quality

    /**
     * Saves one track. A track only appears as downloaded once the whole file is
     * here and checked, so a dropped connection never leaves half a song behind.
     */
    suspend fun download(
        track: Track,
        client: OkHttpClient,
        remoteUrl: String,
        quality: String? = null
    ): Result<DownloadedTrack> = slots.withPermit {
        withContext(Dispatchers.IO) {
            var result = runCatching { fetch(track, client, remoteUrl, quality) }
            // One more try for the connection, never for a full disk or a refusal.
            if (result.exceptionOrNull().let { it is IOException && it !is DownloadProblem }) {
                delay(1_500)
                result = runCatching { fetch(track, client, remoteUrl, quality) }
            }
            result.onFailure { if (it is CancellationException) throw it }
        }
    }

    private suspend fun fetch(track: Track, client: OkHttpClient, remoteUrl: String, quality: String?): DownloadedTrack {
        val tmp = File(directory, "${track.id}.part")
        try {
            val extension = client.newCall(Request.Builder().url(remoteUrl).build()).execute().use { response ->
                if (!response.isSuccessful) {
                    throw DownloadProblem(
                        when (response.code) {
                            401, 403 -> "Sign in again to download"
                            404 -> "This song can't be downloaded"
                            else -> "The server couldn't send this song (${response.code})"
                        }
                    )
                }
                val body = response.body ?: throw IOException("Nothing was sent")
                val type = body.contentType()
                // A sign-in page or an error message is not a song.
                if (type != null && (type.type == "text" || type.subtype.contains("json"))) {
                    throw DownloadProblem("The server didn't send any audio")
                }
                val total = body.contentLength()
                val room = directory.usableSpace
                if (room < total.coerceAtLeast(0L) + KEEP_FREE) {
                    throw DownloadProblem("Not enough storage left on this phone")
                }
                copy(track.id, body.byteStream(), tmp, total)
                extensionFor(type?.subtype)
            }

            val target = File(directory, "${track.id}.$extension")
            // Renaming replaces the old copy in one step. If it is playing right
            // now it plays on to the end from the old one.
            if (!tmp.renameTo(target)) throw IOException("Couldn't save the file")
            otherCopies(track.id, except = target.name).forEach { it.delete() }

            val entry = DownloadedTrack(
                track = track,
                fileName = target.name,
                sizeBytes = target.length(),
                downloadedAt = System.currentTimeMillis(),
                quality = quality
            )
            localFiles[track.id] = target.absolutePath
            writeSidecar(entry)
            updateItems { items -> items.filterNot { it.track.id == track.id } + entry }
            return entry
        } finally {
            tmp.delete()
            _progress.update { it - track.id }
        }
    }

    private suspend fun copy(id: String, input: InputStream, to: File, total: Long) {
        var copied = 0L
        var reported = 0L
        to.outputStream().use { out ->
            val buffer = ByteArray(128 * 1024)
            while (true) {
                currentCoroutineContext().ensureActive()
                val n = input.read(buffer)
                if (n < 0) break
                out.write(buffer, 0, n)
                copied += n
                // A few times a second is all anyone can see. Reporting every
                // block meant hundreds of screen and notification updates a
                // second, which froze the app during a big download.
                val now = SystemClock.elapsedRealtime()
                if (total > 0 && now - reported >= REPORT_MS) {
                    reported = now
                    _progress.update { it + (id to (copied.toFloat() / total).coerceIn(0f, 1f)) }
                }
            }
        }
        if (copied == 0L) throw IOException("Nothing was sent")
        if (total > 0 && copied != total) throw IOException("The connection dropped")
    }

    /**
     * Named after what was actually sent. The catalogue's own format field holds
     * things like "MPEG 1 Layer 3" or "audio/mpeg", and a slash in there made the
     * download fail every time.
     */
    private fun extensionFor(subtype: String?): String = when (subtype?.lowercase()?.removePrefix("x-")) {
        "mpeg", "mp3" -> "mp3"
        "flac" -> "flac"
        "mp4", "m4a", "aac" -> "m4a"
        "ogg", "opus", "vorbis" -> "ogg"
        "wav", "wave" -> "wav"
        else -> "audio"
    }

    private fun otherCopies(trackId: String, except: String? = null): List<File> =
        directory.listFiles().orEmpty().filter {
            it.nameWithoutExtension == trackId && it.name != except &&
                !it.name.endsWith(".json", ignoreCase = true) &&
                !it.name.endsWith(".part", ignoreCase = true)
        }

    suspend fun remove(trackId: String) = withContext(Dispatchers.IO) {
        // The audio extension depends on the quality it was saved at, so sweep
        // every rendition of this track, not just the one the index knows.
        otherCopies(trackId).forEach { it.delete() }
        File(directory, "$trackId.json").delete()
        localFiles.remove(trackId)
        updateItems { items -> items.filterNot { it.track.id == trackId } }
    }

    suspend fun clear() = withContext(Dispatchers.IO) {
        directory.listFiles()?.forEach { it.delete() }
        indexFile.delete()
        localFiles.clear()
        updateItems { emptyList() }
    }

    fun totalBytes(items: List<DownloadedTrack> = _items.value): Long = items.sumOf { it.sizeBytes }

    /** One at a time: two finishing together must not lose each other's entry. */
    private suspend fun updateItems(transform: (List<DownloadedTrack>) -> List<DownloadedTrack>) = indexMutex.withLock {
        val next = transform(_items.value)
        _items.value = next
        persistIndex(next)
        persistIndexToStore(next)
    }

    /** Written beside the old one and swapped in, so it is never half a file. */
    private fun persistIndex(items: List<DownloadedTrack>) {
        runCatching {
            val fresh = File(indexFile.path + ".new")
            fresh.writeText(json.encodeToString(DownloadIndex(items)))
            fresh.renameTo(indexFile)
        }
    }

    private suspend fun persistIndexToStore(items: List<DownloadedTrack>) {
        runCatching {
            dataStore.edit { prefs ->
                prefs[INDEX_KEY] = json.encodeToString(DownloadIndex(items))
            }
        }
    }

    private suspend fun readDataStoreIndex(): List<DownloadedTrack> {
        val raw = runCatching { dataStore.data.first()[INDEX_KEY] }.getOrNull() ?: return emptyList()
        return runCatching { json.decodeFromString<DownloadIndex>(raw).items }.getOrDefault(emptyList())
    }

    private fun readFileIndex(): List<DownloadedTrack> {
        if (!indexFile.exists()) return emptyList()
        return runCatching {
            json.decodeFromString<DownloadIndex>(indexFile.readText()).items
        }.getOrDefault(emptyList())
    }

    private fun readSidecar(trackId: String): DownloadedTrack? {
        val file = File(directory, "$trackId.json")
        if (!file.exists()) return null
        return runCatching { json.decodeFromString<DownloadedTrack>(file.readText()) }.getOrNull()
    }

    private fun writeSidecar(entry: DownloadedTrack) {
        runCatching {
            File(directory, "${entry.track.id}.json").writeText(json.encodeToString(entry))
        }
    }

    private companion object {
        val INDEX_KEY = stringPreferencesKey("download_index")

        const val REPORT_MS = 300L

        /** Never fill the phone to the brim: Android itself misbehaves then. */
        const val KEEP_FREE = 300L * 1024 * 1024
    }
}
