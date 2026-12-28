package app.serika.musicy.mobile.player.sing

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.ShortBuffer
import java.util.Random
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private const val RATE = 44100
private const val SECONDS = 30

class SingTest {
    /** Something with structure, limited to what every sample rate can hold. */
    private fun tones(seed: Long): (Double) -> Double {
        val random = Random(seed)
        val parts = List(24) { Triple(80 + random.nextDouble() * 9000, random.nextDouble() * 6, 0.1 + random.nextDouble()) }
        return { t ->
            parts.sumOf { (f, wobble, a) -> a * sin(2 * PI * f * t + 9 * sin(wobble * t)) } * 0.012
        }
    }

    private val music = tones(1)
    private val voice = tones(2)

    private fun pcm(rate: Int = RATE, sound: (Double) -> Double): Pcm {
        val frames = rate * SECONDS
        val out = ShortArray(2 * frames)
        for (i in 0 until frames) {
            val v = (sound(i / rate.toDouble()) * 32768).roundToInt().toShort()
            out[2 * i] = v
            out[2 * i + 1] = (-v).toShort()
        }
        return Pcm(ShortBuffer.wrap(out), rate, 2)
    }

    private val song = pcm { music(it) + voice(it) }

    /** Plays [song] through the mixer from [from] seconds; returns the left channel. */
    private fun play(mixer: SingMixer, from: Double, frames: Int, chunk: Int = 1152): FloatArray {
        val left = FloatArray(frames)
        var done = 0
        while (done < frames) {
            val n = minOf(chunk, frames - done)
            val stereo = FloatArray(2 * n)
            val at = (from * RATE).roundToInt() + done
            song.read(at.toDouble(), 1.0, n, stereo)
            val input = ByteBuffer.allocate(4 * n).order(ByteOrder.LITTLE_ENDIAN)
            stereo.forEach { input.putShort((it * 32768).roundToInt().toShort()) }
            input.flip()
            val output = ByteBuffer.allocate(4 * n).order(ByteOrder.LITTLE_ENDIAN)
            val used = mixer.mix(input, at * 1_000_000L / RATE, output)
            val result = if (used) output.apply { flip() } else input
            for (i in 0 until n) left[done + i] = result.getShort(4 * i) / 32768f
            done += n
        }
        return left
    }

    /** How far [got] is from [wanted], relative to it. */
    private fun error(got: FloatArray, from: Double, skip: Int = 0, wanted: (Double) -> Double): Double {
        var off = 0.0
        var all = 0.0
        for (i in skip until got.size) {
            val w = wanted(from + i / RATE.toDouble())
            off += (got[i] - w) * (got[i] - w)
            all += w * w
        }
        return sqrt(off / all)
    }

    private fun mixer(loaded: SingSong) = SingMixer { loaded.takeIf { _ -> it == "a" } }.apply {
        configure("a", RATE, 2, float = false)
        on = true
    }

    @Test
    fun vocalsFollowTheSlider() {
        val loaded = SingSong.of(song, pcm { music(it - 0.040) * 0.5 }, offsetMs = 30.0)
        assertTrue(loaded.fit.blend)
        assertEquals(0.040 * RATE, loaded.fit.offset, 1.0)
        assertEquals(2.0, loaded.fit.gain.toDouble(), 0.05)
        for (v in listOf(0f, 0.3f, 1f)) {
            val mixer = mixer(loaded)
            mixer.vocals = v
            mixer.jump()
            // The voice throws the measured loudness off a little.
            val off = error(play(mixer, 10.0, RATE), 10.0) { music(it) + v * voice(it) }
            assertTrue("$off off at $v (${loaded.fit})", off < 0.03)
        }
    }

    @Test
    fun copesWithAnotherSampleRateAndSpeed() {
        val slow = 1.00002
        val loaded = SingSong.of(song, pcm(48000) { music((it - 0.02) / slow) }, offsetMs = 20.0)
        assertTrue(loaded.fit.blend)
        assertEquals(slow, loaded.fit.rate, 0.000005)
        val mixer = mixer(loaded)
        mixer.jump()
        // Half a sample of timing is the best the alignment promises.
        assertTrue(error(play(mixer, 25.0, RATE), 25.0) { music(it) } < 0.3)
    }

    @Test
    fun switchesWithoutClicks() {
        val mixer = mixer(SingSong.of(song, pcm(sound = music), offsetMs = 0.0))
        mixer.on = false
        mixer.jump()
        val before = play(mixer, 5.0, RATE / 10)
        assertEquals("off leaves the song alone", 0.0, error(before, 5.0) { music(it) + voice(it) }, 0.001)
        mixer.on = true
        val fade = play(mixer, 5.1, RATE / 10)
        val biggest = (1 until fade.size).maxOf { abs(fade[it] - fade[it - 1]) }
        val normal = (1 until before.size).maxOf { abs(before[it] - before[it - 1]) }
        assertTrue("jump of $biggest", biggest < 1.3 * normal)
        assertTrue(error(fade, 5.1, skip = RATE / 20) { music(it) } < 0.01)
    }

    @Test
    fun followsASeek() {
        val mixer = mixer(SingSong.of(song, pcm(sound = music), offsetMs = 0.0))
        mixer.jump()
        play(mixer, 3.0, 5000)
        assertTrue(error(play(mixer, 20.0, 5000), 20.0) { music(it) } < 0.01)
    }

    @Test
    fun onlySwitchesBetweenDifferentRecordings() {
        val other = tones(3)
        val loaded = SingSong.of(song, pcm(sound = other), offsetMs = 0.0)
        assertFalse(loaded.fit.blend)
        val mixer = mixer(loaded)
        mixer.vocals = 0.4f
        mixer.jump()
        assertTrue(error(play(mixer, 8.0, RATE), 8.0, skip = 2000) { other(it) } < 0.01)
        mixer.vocals = 0.6f
        assertTrue(error(play(mixer, 9.0, RATE), 9.0, skip = 2000) { music(it) + voice(it) } < 0.01)
    }

    @Test
    fun startsBeforeTheWholeSongIsDecoded() {
        val frames = RATE * SECONDS
        val whole = ShortArray(2 * frames) { i ->
            val v = (music(i / 2 / RATE.toDouble()) * 32768).roundToInt().toShort()
            if (i % 2 == 0) v else (-v).toShort()
        }
        val there = Pcm.Growth()
        val mixer = mixer(SingSong.early(Pcm(ShortBuffer.wrap(whole), RATE, 2, there), offsetMs = 0.0))
        mixer.jump()
        val both: (Double) -> Double = { music(it) + voice(it) }
        assertEquals("nothing decoded: the song plays on", 0.0, error(play(mixer, 5.0, RATE / 10), 5.0, wanted = both), 0.001)
        there.samples = 2 * RATE * 10
        val sung = play(mixer, 5.1, RATE / 5)
        assertTrue("the vocals fade out", error(sung, 5.1, skip = RATE / 20) { music(it) } < 0.01)
        assertEquals("not decoded this far", 0.0, error(play(mixer, 12.0, RATE / 10), 12.0, wanted = both), 0.001)
    }

    private fun growing(seconds: Int, sound: (Double) -> Double): Pair<Pcm, Pcm.Growth> {
        val whole = ShortArray(2 * RATE * SECONDS) { i ->
            val v = (sound(i / 2 / RATE.toDouble()) * 32768).roundToInt().toShort()
            if (i % 2 == 0) v else (-v).toShort()
        }
        val growth = Pcm.Growth().apply { samples = 2 * RATE * seconds }
        return Pcm(ShortBuffer.wrap(whole), RATE, 2, growth) to growth
    }

    @Test
    fun softVocalsFromTheFirstSeconds() {
        val (own, ownGrowth) = growing(8) { music(it) + voice(it) }
        val (other, otherGrowth) = growing(8) { music(it - 0.040) }
        val loaded = SingSong.of(own, other, offsetMs = 25.0)
        assertTrue("lined up from eight seconds", loaded.fit.blend)
        assertEquals(0.040 * RATE, loaded.fit.offset, 1.0)
        val mixer = mixer(loaded)
        mixer.vocals = 0.1f
        mixer.jump()
        assertTrue(error(play(mixer, 4.0, RATE), 4.0) { music(it) + 0.1 * voice(it) } < 0.03)

        // The song's own part runs out first: quiet vocals become none, not loud ones.
        otherGrowth.samples = 2 * RATE * 20
        mixer.jump()
        assertTrue(error(play(mixer, 12.0, RATE / 2), 12.0, skip = RATE / 10) { music(it) } < 0.03)
        ownGrowth.samples = 2 * RATE * 20
        assertTrue(error(play(mixer, 12.5, RATE / 2), 12.5, skip = RATE / 10) { music(it) + 0.1 * voice(it) } < 0.03)
    }

    @Test
    fun goesFromEarlyToFullWithoutClicks() {
        val instrumental = pcm(sound = music)
        var loaded = SingSong.early(instrumental, offsetMs = 0.0)
        val mixer = SingMixer { loaded }.apply { configure("a", RATE, 2, float = false); on = true; jump() }
        play(mixer, 4.0, RATE / 10)
        loaded = SingSong.of(song, instrumental.reader(), offsetMs = 0.0)
        val after = play(mixer, 4.1, RATE / 10)
        assertTrue(error(after, 4.1) { music(it) } < 0.03)
    }

    @Test
    fun leavesOtherSongsAlone() {
        val mixer = mixer(SingSong.of(song, pcm(sound = music), offsetMs = 0.0))
        mixer.configure("b", RATE, 2, float = false)
        mixer.jump()
        val input = ByteBuffer.allocate(400).order(ByteOrder.LITTLE_ENDIAN)
        assertFalse(mixer.mix(input, 0, ByteBuffer.allocate(400)))
    }

    @Test
    fun silentPastTheEnd() {
        val out = FloatArray(200)
        song.read(song.frames + 50.0, 1.0, 100, out)
        song.read(-300.0, 1.0, 100, out)
        assertTrue(out.all { it == 0f })
        song.read(song.frames - 50.0, 1.0, 100, out)
        assertTrue(out.take(100).any { it != 0f } && out.drop(100).all { it == 0f })
    }
}
