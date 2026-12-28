package app.serika.musicy.mobile.player.sing

import android.content.Context
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.DataReader
import androidx.media3.common.Format
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DefaultDataSource
import app.serika.musicy.mobile.player.StreamCache
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.DefaultAudioTrackBufferSizeProvider
import androidx.media3.exoplayer.audio.ForwardingAudioSink
import androidx.media3.exoplayer.source.BundledExtractorsAdapter
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.source.MediaSource
import androidx.media3.exoplayer.source.ProgressiveMediaExtractor
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.extractor.ExtractorOutput
import androidx.media3.extractor.TrackOutput
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** The player's normal parts, with [mixer] just before the speaker. */
@OptIn(UnstableApi::class)
class SingRenderersFactory(context: Context, private val mixer: SingMixer) : DefaultRenderersFactory(context) {
    override fun buildAudioSink(
        context: Context,
        enableFloatOutput: Boolean,
        enableAudioTrackPlaybackParams: Boolean
    ): AudioSink {
        // Whatever is queued here still plays after a change, so a long queue
        // makes Sing feel slow. This is as short as stays safe with the screen off.
        val queue = DefaultAudioTrackBufferSizeProvider.Builder()
            .setMinPcmBufferDurationUs(150_000)
            .setMaxPcmBufferDurationUs(300_000)
            .build()
        val sink = DefaultAudioSink.Builder(context)
            .setEnableFloatOutput(enableFloatOutput)
            .setEnableAudioTrackPlaybackParams(enableAudioTrackPlaybackParams)
            .setAudioTrackBufferSizeProvider(queue)
            .build()
        return SingAudioSink(sink, mixer)
    }
}

@OptIn(UnstableApi::class)
private class SingAudioSink(sink: AudioSink, private val mixer: SingMixer) : ForwardingAudioSink(sink) {
    private var streamOffsetUs = 0L
    private var pcm = false

    /** The buffer being played. The sink wants the same one until it has it all. */
    private var given: ByteBuffer? = null
    private var played: ByteBuffer? = null
    private var mixed: ByteBuffer = ByteBuffer.allocateDirect(0)

    override fun setOutputStreamOffsetUs(outputStreamOffsetUs: Long) {
        streamOffsetUs = outputStreamOffsetUs
        super.setOutputStreamOffsetUs(outputStreamOffsetUs)
    }

    override fun configure(inputFormat: Format, specifiedBufferSize: Int, outputChannels: IntArray?) {
        val encoding = inputFormat.pcmEncoding
        pcm = inputFormat.sampleMimeType == MimeTypes.AUDIO_RAW &&
            (encoding == C.ENCODING_PCM_16BIT || encoding == C.ENCODING_PCM_FLOAT)
        // The label says which song this is; see [SingMediaSourceFactory].
        mixer.configure(
            inputFormat.label,
            inputFormat.sampleRate,
            inputFormat.channelCount,
            float = encoding == C.ENCODING_PCM_FLOAT
        )
        super.configure(inputFormat, specifiedBufferSize, outputChannels)
    }

    override fun handleBuffer(buffer: ByteBuffer, presentationTimeUs: Long, encodedAccessUnitCount: Int): Boolean {
        val play = played.takeIf { buffer === given } ?: choose(buffer, presentationTimeUs)
        given = buffer
        played = play
        if (!super.handleBuffer(play, presentationTimeUs, encodedAccessUnitCount)) return false
        buffer.position(buffer.limit())
        given = null
        played = null
        return true
    }

    private fun choose(buffer: ByteBuffer, presentationTimeUs: Long): ByteBuffer {
        if (!pcm) return buffer
        if (mixed.capacity() < buffer.remaining()) mixed = ByteBuffer.allocateDirect(buffer.remaining())
        mixed.clear()
        mixed.order(ByteOrder.LITTLE_ENDIAN)
        if (!mixer.mix(buffer, presentationTimeUs - streamOffsetUs, mixed)) return buffer
        mixed.flip()
        return mixed
    }

    override fun flush() {
        forget()
        super.flush()
    }

    override fun reset() {
        forget()
        super.reset()
    }

    private fun forget() {
        given = null
        played = null
        mixer.jump()
    }
}

/**
 * Writes each song's id in its audio format, the only thing that travels from
 * the queue all the way to the sink. The next song is prepared while this one
 * still plays, so "the current song" isn't enough to go by there.
 */
@OptIn(UnstableApi::class)
class SingMediaSourceFactory private constructor(
    private val files: DefaultDataSource.Factory,
    private val streams: DataSource.Factory,
    private val default: DefaultMediaSourceFactory
) : MediaSource.Factory by default {

    constructor(context: Context) : this(
        DefaultDataSource.Factory(context),
        StreamCache.factory(context),
        DefaultMediaSourceFactory(context)
    )

    override fun createMediaSource(mediaItem: MediaItem): MediaSource =
        ProgressiveMediaSource.Factory(
            if (mediaItem.localConfiguration?.uri?.scheme?.startsWith("http") == true) streams else files
        ) { _ ->
            LabellingExtractor(BundledExtractorsAdapter(DefaultExtractorsFactory()), mediaItem.mediaId)
        }.createMediaSource(
            // Offline, a song that isn't downloaded has no address. That should
            // be a song that won't play, not a crash.
            if (mediaItem.localConfiguration == null) mediaItem.buildUpon().setUri(Uri.EMPTY).build() else mediaItem
        )
}

@OptIn(UnstableApi::class)
private class LabellingExtractor(
    private val extractor: ProgressiveMediaExtractor,
    private val label: String
) : ProgressiveMediaExtractor by extractor {
    override fun init(
        dataReader: DataReader,
        uri: Uri,
        responseHeaders: Map<String, List<String>>,
        position: Long,
        length: Long,
        output: ExtractorOutput
    ) = extractor.init(dataReader, uri, responseHeaders, position, length, object : ExtractorOutput by output {
        override fun track(id: Int, type: Int): TrackOutput {
            val track = output.track(id, type)
            return object : TrackOutput by track {
                override fun format(format: Format) = track.format(format.buildUpon().setLabel(label).build())
            }
        }
    })
}
