package app.serika.musicy.mobile.player.sing

import kotlinx.coroutines.launch
import kotlinx.coroutines.job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.InternalCoroutinesApi
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CancellationException
import java.io.InputStream
import android.media.MediaDataSource
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.FileChannel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runInterruptible

/**
 * Fetches recordings and turns them into samples.
 *
 * The compressed files stay in a small cache, so singing a song again, or going
 * back to one, needs no network at all. The samples live in memory-mapped files
 * that disappear by themselves when nobody uses them any more.
 */
class SingDecoder(private val directory: File, private val scope: CoroutineScope) {
    private val coming = mutableMapOf<String, Recording>()
    private val files = File(directory, "files")

    init {
        // Whatever a killed app left behind, except the finished files.
        directory.listFiles()?.filter { it != files }?.forEach { it.deleteRecursively() }
        files.listFiles()?.filter { it.name.endsWith(".new") }?.forEach { it.delete() }
    }

    fun has(name: String) = File(files, name).length() > 0

    /**
     * The recording called [name], readable straight away. Asked for twice, it is
     * still only fetched once.
     */
    fun recording(name: String, source: () -> Pair<InputStream, Long>): Recording = synchronized(coming) {
        coming[name]?.let { return it }
        val file = File(files, name)
        if (file.length() > 0) {
            file.setLastModified(System.currentTimeMillis())
            return Recording(file).apply { complete() }
        }
        files.mkdirs()
        val fresh = File.createTempFile(name, ".new", files)
        val recording = Recording(fresh)
        coming[name] = recording
        scope.launch(Dispatchers.IO) {
            try {
                runInterruptible {
                    val (input, length) = source()
                    input.use { recording.fill(it, length) }
                }
                fresh.renameTo(file)
                trim(keep = file)
            } catch (problem: Throwable) {
                recording.fail(problem)
                fresh.delete()
                if (problem is CancellationException) throw problem
            } finally {
                synchronized(coming) { coming.remove(name) }
            }
        }
        recording
    }

    private fun trim(keep: File) {
        var total = 0L
        files.listFiles().orEmpty().sortedByDescending { it.lastModified() }.forEach {
            total += it.length()
            if (total > CACHE_BYTES && it != keep) it.delete()
        }
    }

    /**
     * Decodes [recording] from start to end, keeping pace with it if it is still
     * coming in. [onStart] gets the samples as soon as the
     * first ones are there; that recording keeps growing until this returns.
     */
    @OptIn(InternalCoroutinesApi::class)
    suspend fun decode(recording: Recording, onStart: (Pcm) -> Unit = {}): Pcm {
        val source = recording.open()
        // The system reads on a thread of its own, which interrupting ours doesn't
        // reach. Closing the source is what ends a wait there.
        val watch = currentCoroutineContext().job.invokeOnCompletion(onCancelling = true) { source.close() }
        return try {
            runInterruptible(Dispatchers.IO) { decodeNow(source, onStart) }
        } finally {
            watch.dispose()
            source.close()
        }
    }

    private fun decodeNow(source: MediaDataSource, onStart: (Pcm) -> Unit): Pcm {
        val extractor = MediaExtractor()
        var codec: MediaCodec? = null
        try {
            extractor.setDataSource(source)
            val index = (0 until extractor.trackCount).firstOrNull {
                extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: throw IOException("No audio in this file")
            val format = extractor.getTrackFormat(index)
            // The player's clock counts the silence an encoder adds at the
            // start, so it has to stay in here too.
            format.setInteger("encoder-delay", 0)
            format.setInteger("encoder-padding", 0)
            // Bigger pieces mean far fewer round trips to the codec.
            format.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, maxOf(64 * 1024, format.intOr(MediaFormat.KEY_MAX_INPUT_SIZE, 0)))
            extractor.selectTrack(index)
            codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
            codec.configure(format, null, null, 0)
            codec.start()
            val durationUs = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else 0L
            return run(extractor, codec, durationUs, onStart)
        } finally {
            runCatching { codec?.stop() }
            codec?.release()
            extractor.release()
        }
    }

    private fun MediaFormat.intOr(key: String, other: Int) = if (containsKey(key)) getInteger(key) else other

    /** Room for the samples, on disk but not in any folder: it can't be left behind. */
    private fun room(bytes: Long): ByteBuffer {
        directory.mkdirs()
        val file = File.createTempFile("sing", ".pcm", directory)
        try {
            return RandomAccessFile(file, "rw").use {
                it.channel.map(FileChannel.MapMode.READ_WRITE, 0, bytes).order(ByteOrder.nativeOrder())
            }
        } finally {
            file.delete()
        }
    }

    private fun run(extractor: MediaExtractor, codec: MediaCodec, durationUs: Long, onStart: (Pcm) -> Unit): Pcm {
        val info = MediaCodec.BufferInfo()
        var fed = false
        var rate = 0
        var channels = 0
        var float = false
        var room: ByteBuffer? = null
        val growth = Pcm.Growth()
        var growing: Pcm? = null
        while (true) {
            if (Thread.interrupted()) throw InterruptedException()
            // Give it all it will take: one piece at a time is many times slower.
            while (!fed) {
                val i = codec.dequeueInputBuffer(0)
                if (i < 0) break
                val size = extractor.readSampleData(codec.getInputBuffer(i)!!, 0)
                fed = size < 0
                if (fed) {
                    codec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                } else {
                    codec.queueInputBuffer(i, 0, size, extractor.sampleTime, 0)
                    extractor.advance()
                }
            }
            val o = codec.dequeueOutputBuffer(info, WAIT_US)
            if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                val format = codec.outputFormat
                if (growth.samples > 0 &&
                    (format.getInteger(MediaFormat.KEY_SAMPLE_RATE) != rate ||
                        format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) != channels)
                ) throw IOException("The format changes halfway")
                rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                float = format.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
                    format.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
                if (channels !in 1..2) throw IOException("$channels channels")
            } else if (o >= 0) {
                val data = codec.getOutputBuffer(o)!!
                data.position(info.offset).limit(info.offset + info.size)
                val samples = if (float) toShorts(data) else data
                val target = room ?: run {
                    // The stated length is an estimate for some files, so leave a margin.
                    val seconds = (if (durationUs > 0) durationUs / 1e6 else UNKNOWN_SEC) * 1.02 + 10
                    room((seconds * rate).toLong() * channels * 2).also { made ->
                        room = made
                        growing = Pcm(made.asShortBuffer(), rate, channels, growth)
                    }
                }
                if (samples.remaining() > target.remaining()) samples.limit(samples.position() + target.remaining())
                val first = growth.samples == 0 && samples.hasRemaining()
                target.put(samples)
                growth.samples = target.position() / 2
                if (first) onStart(growing!!)
                codec.releaseOutputBuffer(o, false)
                if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0 || !target.hasRemaining()) break
            }
        }
        if (growth.samples == 0) throw IOException("Nothing to play in this file")
        growth.done = true
        return growing!!.reader()
    }

    private fun toShorts(data: ByteBuffer): ByteBuffer {
        val floats = data.order(ByteOrder.nativeOrder()).asFloatBuffer()
        val out = ByteBuffer.allocate(floats.remaining() * 2).order(ByteOrder.nativeOrder())
        while (floats.hasRemaining()) {
            out.putShort((floats.get() * 32768f).coerceIn(-32768f, 32767f).toInt().toShort())
        }
        out.flip()
        return out
    }

    private companion object {
        const val WAIT_US = 2_000L
        const val UNKNOWN_SEC = 12 * 60.0

        /** About forty songs. */
        const val CACHE_BYTES = 300L * 1024 * 1024
    }
}
