package app.serika.musicy.mobile.lyrics

/** A piece of a lyric line and how it is read. [reading] is null when it needs none. */
data class LyricWord(val text: String, val reading: String?)

/**
 * Puts each romanized word underneath the word it belongs to.
 *
 * The server returns a line and its romanization separately: "二人だけみたいだね"
 * and "futari dake mitai da ne". Kana can only be read a few ways, so they pin
 * the two strings together and whatever lies between them is the kanji. Spaces
 * in the romanization then say where the words divide.
 *
 * Returns null whenever the two don't line up for certain. Showing a reading
 * under the wrong word is worse than showing it on its own line.
 */
object RomajiAligner {

    fun align(original: String, romanized: String): List<LyricWord>? {
        val source = original.trim()
        val reading = romanized.trim().replace(Regex("\\s+"), " ")
        if (source.isEmpty() || reading.isEmpty()) return null
        if (!needsReading(source)) return null
        // Korean and Hindi already put spaces between words.
        if (source.none(::isKana) && ' ' in source) return zipWords(source, reading)

        val units = split(source)
        if (units.size > 80) return null
        val ends = match(units, reading) ?: return null
        return group(units, ends, reading)
    }

    private fun zipWords(source: String, reading: String): List<LyricWord>? {
        val words = source.split(Regex("\\s+"))
        val readings = reading.split(' ')
        if (words.size != readings.size) return null
        return words.zip(readings) { word, read -> LyricWord(word, read.takeIf { needsReading(word) }) }
    }

    // -- splitting ----------------------------------------------------------

    private sealed interface Piece { val text: String }
    private data class Kana(override val text: String, val readings: List<String>) : Piece
    private data class Kanji(override val text: String) : Piece
    private data class Latin(override val text: String) : Piece
    /** Spaces and punctuation: may or may not survive in the romanization. */
    private data class Mark(override val text: String) : Piece

    private fun split(source: String): List<Piece> = buildList {
        var i = 0
        while (i < source.length) {
            val c = source[i]
            when {
                isKana(c) -> {
                    val pair = if (i + 1 < source.length) source.substring(i, i + 2).toHiragana() else ""
                    val double = DIGRAPHS[pair]
                    if (double != null) {
                        add(Kana(source.substring(i, i + 2), double)); i += 2
                    } else {
                        add(Kana(c.toString(), MONOGRAPHS[c.toString().toHiragana()] ?: listOf(""))); i++
                    }
                }
                isKanji(c) -> {
                    val start = i
                    while (i < source.length && isKanji(source[i])) i++
                    add(Kanji(source.substring(start, i)))
                }
                c.isLetterOrDigit() -> {
                    val start = i
                    while (i < source.length && source[i].isLetterOrDigit() && !isKana(source[i]) && !isKanji(source[i])) i++
                    add(Latin(source.substring(start, i)))
                }
                else -> { add(Mark(c.toString())); i++ }
            }
        }
    }

    // -- matching -----------------------------------------------------------

    /** For each piece, where its reading ends in [reading]. */
    private fun match(pieces: List<Piece>, reading: String): IntArray? {
        val text = reading.lowercase()
        val ends = IntArray(pieces.size)
        val dead = HashSet<Int>()

        fun skipSpaces(at: Int): Int {
            var i = at
            while (i < text.length && text[i] == ' ') i++
            return i
        }

        fun walk(index: Int, from: Int): Boolean {
            if (index == pieces.size) {
                return (from until text.length).all { !text[it].isLetterOrDigit() }
            }
            val key = index * (text.length + 1) + from
            if (key in dead) return false
            val options: Sequence<Int> = when (val piece = pieces[index]) {
                is Mark -> sequence {
                    val at = skipSpaces(from)
                    if (at < text.length && !text[at].isLetterOrDigit()) yield(at + 1)
                    yield(from)
                }
                is Latin -> sequence {
                    val at = skipSpaces(from)
                    if (text.startsWith(piece.text.lowercase(), at)) yield(at + piece.text.length)
                }
                is Kana -> sequence {
                    val at = skipSpaces(from)
                    piece.readings.forEach { if (text.startsWith(it, at)) yield(if (it.isEmpty()) from else at + it.length) }
                }
                is Kanji -> sequence {
                    // One kanji is read with at most five or so letters per sound.
                    val at = skipSpaces(from)
                    val limit = minOf(text.length, at + piece.text.length * 9 + 2)
                    for (end in at + 1..limit) {
                        val c = text[end - 1]
                        // Long vowels may be written with a hyphen: "sho-jiki".
                        if (c != ' ' && !c.isLetter() && c != '\'' && c != '-') break
                        if (c != ' ' && c != '-') yield(end)
                    }
                }
            }
            for (end in options) {
                ends[index] = end
                if (walk(index + 1, end)) {
                    ends[index] = end
                    return true
                }
            }
            dead += key
            return false
        }
        return if (walk(0, 0)) ends else null
    }

    // -- grouping -----------------------------------------------------------

    private fun group(pieces: List<Piece>, ends: IntArray, reading: String): List<LyricWord> {
        val words = mutableListOf<LyricWord>()
        val text = StringBuilder()
        var start = 0

        fun flush(end: Int) {
            if (text.isEmpty()) return
            val word = text.toString()
            val read = reading.substring(start, end).trim()
            if (word.isNotBlank()) words += LyricWord(word.trim(), read.takeIf { it.isNotEmpty() && needsReading(word) })
            text.clear()
            start = end
        }

        pieces.forEachIndexed { i, piece ->
            text.append(piece.text)
            val end = ends[i]
            // A word is finished when the romanization has a space right after it.
            // Punctuation that follows stays attached to the word before it.
            val breaks = reading.getOrNull(end) == ' '
            val nextIsMark = pieces.getOrNull(i + 1).let { it is Mark && it.text.isNotBlank() }
            if ((breaks && !nextIsMark) || (piece is Mark && piece.text.isBlank())) flush(end)
        }
        flush(reading.length)
        return words
    }

    // -- characters ---------------------------------------------------------

    private fun needsReading(text: String): Boolean = text.any { it.code > 0x2E7F || it in '\u0900'..'\u11FF' }
    private fun isKana(c: Char): Boolean = c in '\u3041'..'\u3096' || c in '\u30A1'..'\u30FC'
    private fun isKanji(c: Char): Boolean = c in '\u4E00'..'\u9FFF' || c in '\u3400'..'\u4DBF' || c == '々' || c == '〆'
    private fun String.toHiragana(): String =
        map { if (it in '\u30A1'..'\u30F6') it - 0x60 else it }.joinToString("")

    private val MONOGRAPHS: Map<String, List<String>> = buildMap {
        fun row(kana: String, vararg readings: String) =
            kana.forEachIndexed { i, c -> put(c.toString(), readings[i].split('/')) }
        // A held vowel may be written as a dash: もう is "mo-".
        row("あいうえお", "a", "i/-", "u/-", "e", "o/-")
        row("かきくけこ", "ka", "ki", "ku", "ke", "ko")
        row("さしすせそ", "sa", "shi/si", "su", "se", "so")
        row("たちつてと", "ta", "chi/ti", "tsu/tu", "te", "to")
        row("なにぬねの", "na", "ni", "nu", "ne", "no")
        // Particles are written one way and said another.
        row("はひふへほ", "ha/wa", "hi", "fu/hu", "he/e", "ho")
        row("まみむめも", "ma", "mi", "mu", "me", "mo")
        row("やゆよ", "ya", "yu", "yo")
        row("らりるれろ", "ra", "ri", "ru", "re", "ro")
        row("わゐゑをん", "wa", "i/wi", "e/we", "o/wo", "n'/n/m")
        row("がぎぐげご", "ga", "gi", "gu", "ge", "go")
        row("ざじずぜぞ", "za", "ji/zi", "zu", "ze", "zo")
        row("だぢづでど", "da", "ji/di", "zu/du", "de", "do")
        row("ばびぶべぼ", "ba", "bi", "bu", "be", "bo")
        row("ぱぴぷぺぽ", "pa", "pi", "pu", "pe", "po")
        row("ぁぃぅぇぉ", "a", "i", "u", "e", "o")
        row("ゃゅょゎゔ", "ya", "yu", "yo", "wa", "vu/bu")
        // A small tsu doubles the next consonant; a long bar repeats a vowel.
        put("っ", listOf("k", "s", "t", "p", "c", "g", "d", "b", "z", "j", "f", "h", "r", ""))
        put("ー", listOf("a", "i", "u", "e", "o", "-", ""))
        put("ゕ", listOf("ka")); put("ゖ", listOf("ke", "ka"))
    }

    private val DIGRAPHS: Map<String, List<String>> = buildMap {
        mapOf(
            "き" to "ky", "ぎ" to "gy", "に" to "ny", "ひ" to "hy", "び" to "by", "ぴ" to "py", "み" to "my", "り" to "ry"
        ).forEach { (kana, prefix) ->
            put("${kana}ゃ", listOf("${prefix}a")); put("${kana}ゅ", listOf("${prefix}u")); put("${kana}ょ", listOf("${prefix}o"))
        }
        mapOf("し" to listOf("sh", "sy"), "ち" to listOf("ch", "ty"), "じ" to listOf("j", "jy", "zy"), "ぢ" to listOf("j", "dy"))
            .forEach { (kana, prefixes) ->
                put("${kana}ゃ", prefixes.map { it + "a" }); put("${kana}ゅ", prefixes.map { it + "u" }); put("${kana}ょ", prefixes.map { it + "o" })
                put("${kana}ぇ", prefixes.map { it + "e" })
            }
        mapOf("ふ" to "f", "ゔ" to "v", "つ" to "ts", "う" to "w").forEach { (kana, p) ->
            put("${kana}ぁ", listOf("${p}a")); put("${kana}ぃ", listOf("${p}i")); put("${kana}ぇ", listOf("${p}e")); put("${kana}ぉ", listOf("${p}o"))
        }
        put("てぃ", listOf("ti", "thi")); put("でぃ", listOf("di", "dhi")); put("とぅ", listOf("tu")); put("どぅ", listOf("du"))
    }
}
