package app.serika.musicy.mobile.player.sing

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * How an instrumental lines up with its song. The same method as the web
 * player's `src/lib/sing-align.ts`; keep the two in step.
 *
 * The server's offset is in milliseconds, but blending two recordings needs
 * them to line up to the sample, or they cancel each other out in places and
 * sound hollow. Some official pairs also run at very slightly different speeds.
 */
data class Alignment(
    /** Position in the instrumental = position in the song * rate + offset, in samples. */
    val offset: Double,
    val rate: Double,
    /** Multiply the instrumental by this to match the song's loudness. */
    val gain: Float,
    /** Close enough to blend. Otherwise only switch between the two. */
    val blend: Boolean
)

/** One channel of a recording, read in pieces: a whole song won't fit in memory. */
class Wave(val length: Int, val read: (from: Int, count: Int) -> FloatArray)

object SingAlign {
    private const val WINDOW = 4096
    private const val WINDOWS = 15

    /** How far off the server's offset may be. */
    private const val REACH_SEC = 0.06

    /** The first, rough search averages this many samples into one. */
    private const val COARSE = 4

    /** Samples a window may be away from the others and still agree. */
    private const val SAME = 2.0

    /** Real speed differences are around 0.00002. */
    private const val MAX_SKEW = 0.0002

    private class Match(val at: Int, val lag: Int, val score: Double, val gain: Double)

    fun align(
        song: Wave,
        instrumental: Wave,
        sampleRate: Int,
        offsetMs: Double,
        sameSpeed: Boolean = false
    ): Alignment {
        val base = (offsetMs / 1000 * sampleRate).roundToInt()
        val reach = (REACH_SEC * sampleRate).roundToInt()
        val good = (1..WINDOWS).mapNotNull { w ->
            val at = (song.length.toLong() * w / (WINDOWS + 1)).toInt()
            val from = at + base - reach
            val fits = from >= 0 &&
                from + 2 * reach + WINDOW < instrumental.length &&
                at + WINDOW <= song.length
            if (fits) match(song, instrumental, at, from, reach) else null
        }.filter { it.score > 0.3 }

        // Repeated bars can match one bar off, so go by what most windows agree
        // on: either a fixed distance, or one that grows steadily.
        val slopes = good.flatMapIndexed { i, a ->
            good.drop(i + 1).map { b -> (b.lag - a.lag).toDouble() / (b.at - a.at) }
        }
        var agree = emptyList<Match>()
        var skew = 0.0
        for (slope in if (slopes.isEmpty()) emptyList() else if (sameSpeed) listOf(0.0) else listOf(0.0, median(slopes))) {
            if (abs(slope) > MAX_SKEW) continue
            for (c in good) {
                val near = good.filter { abs(it.lag - c.lag - slope * (it.at - c.at)) <= SAME }
                if (near.size > agree.size) {
                    agree = near
                    skew = slope
                }
            }
        }
        // Five windows landing within two samples of each other is no accident.
        if (agree.size < 5) return Alignment(base.toDouble(), 1.0, 1f, blend = false)
        return Alignment(
            offset = base + median(agree.map { it.lag - skew * it.at }),
            rate = 1 + skew,
            gain = median(agree.map { it.gain }).coerceIn(0.05, 4.0).toFloat(),
            blend = true
        )
    }

    /** Where a piece of the song fits best in the instrumental. */
    private fun match(song: Wave, instrumental: Wave, at: Int, from: Int, reach: Int): Match? {
        val piece = song.read(at, WINDOW)
        // Quieter than -60 dB on average says nothing about timing.
        if (power(piece) < WINDOW * 1e-6) return null
        val within = instrumental.read(from, 2 * reach + WINDOW)
        val rough = slide(shrink(piece), shrink(within)).shift * COARSE
        val near = max(0, rough - 2 * COARSE)
        val until = min(within.size, rough + 2 * COARSE + WINDOW)
        val exact = slide(piece, within.copyOfRange(near, until))
        return Match(at, near + exact.shift - reach, exact.score, exact.gain)
    }

    private class Slide(val shift: Int, val score: Double, val gain: Double)

    /** The shift at which [piece] looks most like [within], and how much. */
    private fun slide(piece: FloatArray, within: FloatArray): Slide {
        val n = piece.size
        val piecePower = power(piece)
        var power = 0.0
        for (i in 0 until min(n, within.size)) power += within[i].toDouble() * within[i]
        var best = Slide(0, 0.0, 1.0)
        for (k in 0..within.size - n) {
            if (power > 1e-9) {
                var dot = 0f
                for (i in 0 until n) dot += piece[i] * within[k + i]
                val score = dot / sqrt(power * piecePower)
                if (score > best.score) best = Slide(k, score, dot / power)
            }
            if (k + n < within.size) power += within[k + n].toDouble() * within[k + n]
            power -= within[k].toDouble() * within[k]
        }
        return best
    }

    private fun power(x: FloatArray): Double {
        var sum = 0.0
        for (v in x) sum += v.toDouble() * v
        return sum
    }

    private fun shrink(x: FloatArray) = FloatArray(x.size / COARSE) { i ->
        var sum = 0f
        for (j in 0 until COARSE) sum += x[i * COARSE + j]
        sum / COARSE
    }

    private fun median(xs: List<Double>) = xs.sorted()[xs.size / 2]
}
