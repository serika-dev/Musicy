package app.serika.musicy.mobile.player.sing

import java.nio.ByteBuffer
import kotlin.math.abs
import kotlin.math.roundToInt

/** A song and its instrumental, ready to be blended. */
class SingSong(val song: Pcm, val instrumental: Pcm, val fit: Alignment) {

    companion object {
        fun of(song: Pcm, instrumental: Pcm, offsetMs: Double): SingSong {
            val rate = song.rate
            fun wave(pcm: Pcm): Wave {
                val step = pcm.rate.toDouble() / rate
                return Wave((pcm.frames / step).toInt()) { from, count ->
                    val stereo = FloatArray(2 * count)
                    pcm.read(from * step, step, count, stereo)
                    FloatArray(count) { stereo[2 * it] }
                }
            }
            return SingSong(song, instrumental, SingAlign.align(wave(song), wave(instrumental), rate, offsetMs))
        }
    }
}

/**
 * Replaces the sound on its way to the speaker with the same song at any vocal
 * volume.
 *
 * The song at `v` plus the instrumental at `1 - v` is exactly the music with
 * the vocals at `v`. Both come from the decoded recordings rather than from the
 * passing audio, because after a seek in an MP3 the player only knows roughly
 * where it is, and blending has to be exact to the sample.
 *
 * Runs on the playback thread; [on] and [vocals] may be set from any thread.
 */
class SingMixer(private val find: (trackId: String) -> SingSong?) {
    @Volatile
    var on = false

    /** 0 = no vocals, 1 = the song as it is. */
    @Volatile
    var vocals = 0f

    private var trackId: String? = null
    private var rate = 0
    private var channels = 0
    private var float = false

    /** Next frame of the decoded song; NaN when the player has to say where it is. */
    private var position = Double.NaN
    private var amount = 0f
    private var level = 0f
    private var songPart = FloatArray(0)
    private var instrumentalPart = FloatArray(0)

    fun configure(trackId: String?, rate: Int, channels: Int, float: Boolean) {
        if (trackId != this.trackId) position = Double.NaN
        this.trackId = trackId
        this.rate = rate
        this.channels = channels
        this.float = float
    }

    /** The next audio doesn't follow on from the last. */
    fun jump() {
        position = Double.NaN
        // After a break there's nothing to fade from.
        amount = if (on) 1f else 0f
        level = vocals
    }

    /**
     * Writes the audio to play instead of [input] to [output]. Returns false,
     * having done nothing, when [input] can be played as it is.
     *
     * @param timeUs where in the song [input] starts.
     */
    fun mix(input: ByteBuffer, timeUs: Long, output: ByteBuffer): Boolean {
        val loaded = trackId?.let(find)
        if (loaded == null) {
            amount = 0f
            return false
        }
        val target = if (on) 1f else 0f
        if (amount == 0f && target == 0f) return false

        val sample = if (float) 4 else 2
        val frames = input.remaining() / (sample * channels)
        if (songPart.size < 2 * frames) {
            songPart = FloatArray(2 * frames)
            instrumentalPart = FloatArray(2 * frames)
        }

        val told = timeUs * loaded.song.rate / 1e6
        if (position.isNaN() || abs(told - position) > MAX_DRIFT_SEC * loaded.song.rate) position = told.roundToInt().toDouble()
        val step = loaded.song.rate.toDouble() / rate
        val fit = loaded.fit
        val ratio = loaded.instrumental.rate.toDouble() / loaded.song.rate
        loaded.song.read(position, step, frames, songPart)
        loaded.instrumental.read(
            (position * fit.rate + fit.offset) * ratio,
            step * fit.rate * ratio,
            frames,
            instrumentalPart
        )
        position += step * frames

        // Recordings that don't line up would sound like an echo together.
        val wanted = if (fit.blend) vocals else if (vocals >= 0.5f) 1f else 0f
        val move = 1f / (FADE_SEC * rate)
        var at = input.position()
        for (i in 0 until frames) {
            amount += (target - amount).coerceIn(-move, move)
            level += (wanted - level).coerceIn(-move, move)
            val own = amount * level
            val other = amount * (1 - level) * fit.gain
            for (c in 0 until channels) {
                val side = 2 * i + (c and 1)
                val ours = own * songPart[side] + other * instrumentalPart[side]
                if (float) {
                    output.putFloat(input.getFloat(at) * (1 - amount) + ours)
                } else {
                    val mixed = input.getShort(at) * (1 - amount) + ours * 32768f
                    output.putShort(mixed.roundToInt().coerceIn(-32768, 32767).toShort())
                }
                at += sample
            }
        }
        return true
    }

    private companion object {
        const val FADE_SEC = 0.03f

        /** Further off than this and the player really did go somewhere else. */
        const val MAX_DRIFT_SEC = 0.02
    }
}
