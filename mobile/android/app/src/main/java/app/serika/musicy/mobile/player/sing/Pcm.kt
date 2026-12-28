package app.serika.musicy.mobile.player.sing

import java.nio.ShortBuffer
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * A whole recording as uncompressed 16-bit samples, readable at any position
 * and speed.
 *
 * Not thread-safe: one reader at a time.
 */
class Pcm(
    private val data: ShortBuffer,
    val rate: Int,
    private val channels: Int,
    private val growth: Growth? = null
) {
    /** How long the recording is, as far as is known now. */
    val frames: Int get() = (growth?.samples ?: data.limit()) / channels

    /** Whether nothing more is coming. */
    val complete: Boolean get() = growth?.done ?: true

    /** Whether everything up to [frame] can be read now. */
    fun reaches(frame: Double): Boolean = complete || frame < frames

    /** The same recording for another reader, who may then read at the same time. */
    fun reader(): Pcm = Pcm(data.duplicate(), rate, channels, growth)

    /** How far a recording that is still being decoded has come. */
    class Growth {
        /** Set after the samples themselves, so a reader never looks ahead. */
        @Volatile
        var samples = 0

        @Volatile
        var done = false
    }

    private var shorts = ShortArray(0)

    /**
     * Fills [out] with [count] stereo frames, starting at frame [from] and
     * moving [step] frames at a time. Silence outside the recording.
     */
    fun read(from: Double, step: Double, count: Int, out: FloatArray) {
        val first = floor(from).toInt() - HALF + 1
        val last = floor(from + step * (count - 1)).toInt() + HALF + 1
        load(first, last - first + 1)

        val right = if (channels > 1) 1 else 0
        if (step == 1.0 && from == floor(from)) {
            var at = (HALF - 1) * channels
            for (i in 0 until count) {
                out[2 * i] = shorts[at] / FULL
                out[2 * i + 1] = shorts[at + right] / FULL
                at += channels
            }
            return
        }

        val kernel = Kernel.forStep(step)
        for (i in 0 until count) {
            val position = from + step * i - first
            var whole = position.toInt()
            var phase = ((position - whole) * PHASES).roundToInt()
            if (phase == PHASES) {
                whole++
                phase = 0
            }
            var at = (whole - HALF + 1) * channels
            var k = phase * TAPS
            var l = 0f
            var r = 0f
            for (tap in 0 until TAPS) {
                l += shorts[at] * kernel[k]
                r += shorts[at + right] * kernel[k]
                at += channels
                k++
            }
            out[2 * i] = l / FULL
            out[2 * i + 1] = r / FULL
        }
    }

    private fun load(first: Int, count: Int) {
        val size = count * channels
        if (shorts.size < size) shorts = ShortArray(size)
        val from = first.coerceIn(0, frames)
        val until = (first + count).coerceIn(from, frames)
        val head = if (until > from) (from - first) * channels else size
        val filled = (until - from) * channels
        shorts.fill(0, 0, head)
        if (filled == 0) return
        data.position(from * channels)
        data.get(shorts, head, filled)
        shorts.fill(0, head + filled, size)
    }

    private companion object {
        const val FULL = 32768f
        const val HALF = 8
        const val TAPS = 2 * HALF
        const val PHASES = 1024
    }

    /** Weights for reading between samples: a windowed sinc per phase. */
    private object Kernel {
        private var cutoff = 0.0
        private var table = FloatArray(0)

        @Synchronized
        fun forStep(step: Double): FloatArray {
            // Reading faster than the recording's own rate folds the highest
            // tones back down, so those have to go.
            val wanted = if (step > 1.001) 0.95 / step else 1.0
            if (abs(wanted - cutoff) > 1e-9) {
                table = build(wanted)
                cutoff = wanted
            }
            return table
        }

        private fun build(cutoff: Double) = FloatArray(PHASES * TAPS).also { out ->
            val row = DoubleArray(TAPS)
            for (phase in 0 until PHASES) {
                for (tap in 0 until TAPS) {
                    val x = tap - (HALF - 1) - phase / PHASES.toDouble()
                    val angle = PI * x * cutoff
                    val sinc = if (abs(angle) < 1e-9) 1.0 else sin(angle) / angle
                    row[tap] = sinc * window(x / HALF)
                }
                val sum = row.sum()
                for (tap in 0 until TAPS) out[phase * TAPS + tap] = (row[tap] / sum).toFloat()
            }
        }

        private fun window(x: Double) = bessel(7.0 * sqrt((1 - min(1.0, x * x)))) / bessel(7.0)

        private fun bessel(x: Double): Double {
            var sum = 1.0
            var term = 1.0
            for (k in 1..25) {
                term *= (x / (2 * k)) * (x / (2 * k))
                sum += term
            }
            return sum
        }
    }
}
