package app.serika.musicy.mobile.player.sing

import java.nio.ByteBuffer
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * A song and its instrumental, ready to be blended.
 *
 * [song] is null in the first moments, when only the start of the instrumental
 * has been decoded. The vocals can then be on or off, which is what Sing starts
 * with; anything in between follows once both recordings are lined up exactly.
 */
class SingSong(val song: Pcm?, val instrumental: Pcm, val fit: Alignment) {

    /** What positions in [fit] are counted in. */
    val rate: Int get() = song?.rate ?: instrumental.rate

    /** Whether the instrumental is there for this stretch of the song. */
    fun covers(position: Double, count: Double): Boolean =
        instrumental.reaches(((position + count) * fit.rate + fit.offset) * instrumental.rate / rate + SPARE)

    /** Whether the song itself is, too: needed for anything between on and off. */
    fun blends(position: Double, count: Double): Boolean =
        fit.blend && song != null && song.reaches(position + count + SPARE)

    companion object {
        private const val SPARE = 4096

        /** The server's own offset is within a few hundredths of a second: plenty for on or off. */
        fun early(instrumental: Pcm, offsetMs: Double) = SingSong(
            song = null,
            instrumental = instrumental,
            fit = Alignment(offsetMs / 1000 * instrumental.rate, 1.0, 1f, blend = false)
        )

        /**
         * Lines the two up. Also works on the first part of recordings that are
         * still coming in, so soft vocals don't have to wait for the last second.
         */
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
            // Its own readers: the mixer may be playing from these already.
            return SingSong(
                song,
                instrumental,
                SingAlign.align(
                    wave(song.reader()),
                    wave(instrumental.reader()),
                    rate,
                    offsetMs,
                    // Too short a stretch to tell a real difference in speed from noise.
                    sameSpeed = !song.complete || !instrumental.complete
                )
            )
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

    /** Whether the vocals are being changed right now. */
    @Volatile
    var sounding = false
        private set

    private var trackId: String? = null
    private var rate = 0
    private var channels = 0
    private var float = false

    /** Next frame of the decoded song; NaN when the player has to say where it is. */
    private var position = Double.NaN
    private var counted = 0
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
    fun mix(input: ByteBuffer, timeUs: Long, output: ByteBuffer): Boolean =
        blend(input, timeUs, output).also { sounding = it }

    private fun blend(input: ByteBuffer, timeUs: Long, output: ByteBuffer): Boolean {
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

        // Going from the early version to the full one can change what positions count in.
        if (loaded.rate != counted) {
            position = Double.NaN
            counted = loaded.rate
        }
        val told = timeUs * loaded.rate / 1e6
        if (position.isNaN() || abs(told - position) > MAX_DRIFT_SEC * loaded.rate) position = told.roundToInt().toDouble()
        val step = loaded.rate.toDouble() / rate
        if (!loaded.covers(position, step * frames)) {
            // Not decoded this far yet. The song plays on as it is and Sing fades
            // in by itself a moment later.
            position = Double.NaN
            amount = 0f
            return false
        }
        val fit = loaded.fit
        val ratio = loaded.instrumental.rate.toDouble() / loaded.rate
        // If the song's own part isn't there (yet), the passing audio stands in for
        // it, which is exact enough for on or off but not for a mix of the two.
        val own = loaded.song?.takeIf { !fit.blend || loaded.blends(position, step * frames) }
        own?.read(position, step, frames, songPart)
        loaded.instrumental.read(
            (position * fit.rate + fit.offset) * ratio,
            step * fit.rate * ratio,
            frames,
            instrumentalPart
        )
        position += step * frames

        // Recordings that don't line up would sound like an echo together.
        val wanted = if (fit.blend && own != null) vocals else if (vocals >= 0.5f) 1f else 0f
        val move = 1f / (FADE_SEC * rate)
        var at = input.position()
        for (i in 0 until frames) {
            amount += (target - amount).coerceIn(-move, move)
            level += (wanted - level).coerceIn(-move, move)
            val other = amount * (1 - level) * fit.gain
            // Without the decoded song, its share comes from the passing audio.
            val pass = if (own == null) 1 - amount * (1 - level) else 1 - amount
            val sung = if (own == null) 0f else amount * level
            for (c in 0 until channels) {
                val side = 2 * i + (c and 1)
                val ours = sung * songPart[side] + other * instrumentalPart[side]
                if (float) {
                    output.putFloat(input.getFloat(at) * pass + ours)
                } else {
                    val mixed = input.getShort(at) * pass + ours * 32768f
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
