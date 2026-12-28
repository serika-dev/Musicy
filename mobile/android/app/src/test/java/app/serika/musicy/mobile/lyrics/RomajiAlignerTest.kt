package app.serika.musicy.mobile.lyrics

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class RomajiAlignerTest {
    private fun show(original: String, romanized: String): String? =
        RomajiAligner.align(original, romanized)?.joinToString(" | ") { "${it.text}=${it.reading ?: ""}" }

    @Test
    fun `words sit over their own readings`() {
        assertEquals("二人=futari | だけ=dake | みたい=mitai | だ=da | ね=ne", show("二人だけみたいだね", "futari dake mitai da ne"))
    }

    @Test
    fun `particles are matched by how they are said`() {
        assertEquals("私=watashi | は=wa | 海=umi | へ=e | 行く=iku", show("私は海へ行く", "watashi wa umi e iku"))
    }

    @Test
    fun `small tsu long vowels and digraphs`() {
        assertEquals("ちょっと=chotto | 待って=matte", show("ちょっと待って", "chotto matte"))
        assertNotNull(show("コーヒー", "koohii"))
    }

    @Test
    fun `long vowels written with a hyphen`() {
        assertEquals("正直=sho-jiki | に=ni", show("正直に", "sho-jiki ni"))
        assertEquals("もう=mo- | 君=kimi | は=wa", show("もう君は", "mo- kimi wa"))
        assertEquals("脳みそ=no-miso | に=ni", show("脳みそに", "no-miso ni"))
    }

    @Test
    fun `punctuation stays with the word before it`() {
        assertEquals("ねえ、=nee, | 君=kimi", show("ねえ、君", "nee, kimi"))
    }

    @Test
    fun `english inside a line needs no reading`() {
        assertEquals("Hello= | 世界=sekai", show("Hello 世界", "Hello sekai"))
    }

    @Test
    fun `korean pairs word by word`() {
        assertEquals("안녕=annyeong | 나의=naui | 사랑=sarang", show("안녕 나의 사랑", "annyeong naui sarang"))
    }

    @Test
    fun `a romanization that does not fit is refused rather than guessed`() {
        assertNull(show("二人だけ", "kimi no koto"))
        assertNull(show("안녕 나의 사랑", "annyeong sarang"))
        assertNull(show("Just English", "Just English"))
    }

    @Test
    fun `a long awkward line still finishes`() {
        val line = "あの日の悲しみさえあの日の苦しみさえその全てを愛してた"
        assertNotNull(show(line, "ano hi no kanashimi sae ano hi no kurushimi sae sono subete wo aishiteta"))
        assertNull(show(line, "zzz " + "a".repeat(120)))
    }
}
