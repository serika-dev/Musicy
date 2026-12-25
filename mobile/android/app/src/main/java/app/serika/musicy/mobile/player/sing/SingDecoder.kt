package app.serika.musicy.mobile.player.sing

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
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.runInterruptible
import okhttp3.OkHttpClient
import okhttp3.Request

/**
 * Turns a song and its instrumental into plain samples.
 *
 * A few minutes of music is about 40 MB per recording, too much to hold in
 * memory, so the samples live in a file that the system pages in as needed.
 */
class SingDecoder(private val directory: File) {

    init {
        // Whatever a killed app left behind.
        directory.deleteRecursively()
    }

    /** [song] and [instrumental] are either `file://` or web addresses. */
    suspend fun load(client: OkHttpClient, song: String, instrumental: String, offsetMs: Double): SingSong =
        coroutineScope {
            val parts = listOf(song, instrumental).map { source ->
                async { runInterruptible(Dispatchers.IO) { read(client, source) } }
            }
            val (a, b) = parts.map { it.await() }
            runInterruptible(Dispatchers.Default) { SingSong.of(a, b, offsetMs) }
        }

    private fun read(client: OkHttpClient, source: String): Pcm {
        if (source.startsWith("file://")) return decode(source.removePrefix("file://"))
        val file = temporary("audio")
        try {
            client.newCall(Request.Builder().url(source).build()).execute().use { response ->
                val body = response.body
                if (!response.isSuccessful || body == null) throw IOException("HTTP ${response.code}")
                file.outputStream().use { body.byteStream().copyTo(it) }
            }
            return decode(file.path)
        } finally {
            file.delete()
        }
    }

    private fun temporary(extension: String): File {
        directory.mkdirs()
        return File.createTempFile("sing", ".$extension", directory)
    }

    private fun decode(path: String): Pcm {
        val extractor = MediaExtractor()
        var codec: MediaCodec? = null
        val file = temporary("pcm")
        try {
            extractor.setDataSource(path)
            val index = (0 until extractor.trackCount).firstOrNull {
                extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: throw IOException("No audio in this file")
            val format = extractor.getTrackFormat(index)
            // The player's clock counts the silence an encoder adds at the
            // start, so it has to stay in here too.
            format.setInteger("encoder-delay", 0)
            format.setInteger("encoder-padding", 0)
            extractor.selectTrack(index)
            codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
            codec.configure(format, null, null, 0)
            codec.start()
            return RandomAccessFile(file, "rw").use { out -> run(extractor, codec, out.channel) }
        } finally {
            runCatching { codec?.stop() }
            codec?.release()
            extractor.release()
            // The samples stay readable until nobody uses them any more, and
            // this way they can't be left behind.
            file.delete()
        }
    }

    private fun run(extractor: MediaExtractor, codec: MediaCodec, out: FileChannel): Pcm {
        val info = MediaCodec.BufferInfo()
        var fed = false
        var rate = 0
        var channels = 0
        var float = false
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
                if (out.position() > 0 &&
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
                while (samples.hasRemaining()) out.write(samples)
                codec.releaseOutputBuffer(o, false)
                if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
            }
        }
        if (out.position() == 0L) throw IOException("Nothing to play in this file")
        val samples = out.map(FileChannel.MapMode.READ_ONLY, 0, out.position())
            .order(ByteOrder.nativeOrder())
            .asShortBuffer()
        return Pcm(samples, rate, channels)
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
    }
}
