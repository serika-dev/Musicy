import Foundation

/// A piece of a lyric line and how it is read. `reading` is nil when it needs none.
struct LyricWord: Equatable {
    let text: String
    let reading: String?
}

/// Puts each romanized word underneath the word it belongs to. A port of
/// `RomajiAligner.kt`; keep the two in step.
///
/// The server returns a line and its romanization separately: "二人だけみたいだね"
/// and "futari dake mitai da ne". Kana can only be read a few ways, so they pin
/// the two strings together and whatever lies between them is the kanji. Spaces
/// in the romanization then say where the words divide.
///
/// Returns nil whenever the two don't line up for certain. Showing a reading
/// under the wrong word is worse than showing it on its own line.
enum RomajiAligner {

    static func align(_ original: String, _ romanized: String) -> [LyricWord]? {
        let source = original.precomposedStringWithCanonicalMapping
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let reading = romanized
            .components(separatedBy: .whitespacesAndNewlines)
            .filter { !$0.isEmpty }
            .joined(separator: " ")
        guard !source.isEmpty, !reading.isEmpty, needsReading(source) else { return nil }
        // Korean and Hindi already put spaces between words.
        if !source.contains(where: isKana), source.contains(" ") { return zipWords(source, reading) }

        let pieces = split(source)
        guard pieces.count <= 80 else { return nil }
        let readingCharacters = Array(reading)
        guard let ends = match(pieces, readingCharacters) else { return nil }
        return group(pieces, ends, readingCharacters)
    }

    private static func zipWords(_ source: String, _ reading: String) -> [LyricWord]? {
        let words = source.components(separatedBy: .whitespaces).filter { !$0.isEmpty }
        let readings = reading.components(separatedBy: " ")
        guard words.count == readings.count else { return nil }
        return zip(words, readings).map { word, read in
            LyricWord(text: word, reading: needsReading(word) ? read : nil)
        }
    }

    // MARK: - Splitting

    private enum Kind {
        case kana([[Character]])
        case kanji
        case latin
        /// Spaces and punctuation: may or may not survive in the romanization.
        case mark
    }

    private struct Piece {
        let text: String
        let kind: Kind

        var isMark: Bool {
            if case .mark = kind { return true }
            return false
        }

        var isBlank: Bool { text.allSatisfy { $0.isWhitespace } }
    }

    private static func split(_ source: String) -> [Piece] {
        let characters = Array(source)
        var pieces: [Piece] = []
        var i = 0
        while i < characters.count {
            let c = characters[i]
            if isKana(c) {
                if i + 1 < characters.count,
                   let double = digraphs[hiragana(String(characters[i...(i + 1)]))] {
                    pieces.append(Piece(text: String(characters[i...(i + 1)]), kind: .kana(double.map { Array($0) })))
                    i += 2
                } else {
                    let readings = monographs[hiragana(String(c))] ?? [""]
                    pieces.append(Piece(text: String(c), kind: .kana(readings.map { Array($0) })))
                    i += 1
                }
            } else if isKanji(c) {
                let start = i
                while i < characters.count, isKanji(characters[i]) { i += 1 }
                pieces.append(Piece(text: String(characters[start..<i]), kind: .kanji))
            } else if isWordCharacter(c) {
                let start = i
                while i < characters.count, isWordCharacter(characters[i]),
                      !isKana(characters[i]), !isKanji(characters[i]) { i += 1 }
                pieces.append(Piece(text: String(characters[start..<i]), kind: .latin))
            } else {
                pieces.append(Piece(text: String(c), kind: .mark))
                i += 1
            }
        }
        return pieces
    }

    // MARK: - Matching

    /// For each piece, where its reading ends.
    private static func match(_ pieces: [Piece], _ reading: [Character]) -> [Int]? {
        let text: [Character] = reading.map { $0.lowercased().first ?? $0 }
        var ends = [Int](repeating: 0, count: pieces.count)
        var dead = Set<Int>()

        func skipSpaces(_ at: Int) -> Int {
            var i = at
            while i < text.count, text[i] == " " { i += 1 }
            return i
        }

        func starts(_ part: [Character], at index: Int) -> Bool {
            guard index + part.count <= text.count else { return false }
            for offset in 0..<part.count where text[index + offset] != part[offset] { return false }
            return true
        }

        func options(_ piece: Piece, from: Int) -> [Int] {
            let at = skipSpaces(from)
            switch piece.kind {
            case .mark:
                if at < text.count, !isWordCharacter(text[at]) { return [at + 1, from] }
                return [from]
            case .latin:
                let word: [Character] = Array(piece.text.lowercased())
                return starts(word, at: at) ? [at + word.count] : []
            case let .kana(readings):
                return readings.compactMap { read -> Int? in
                    if read.isEmpty { return from }
                    return starts(read, at: at) ? at + read.count : nil
                }
            case .kanji:
                let limit = min(text.count, at + piece.text.count * 9 + 2)
                var result: [Int] = []
                var end = at + 1
                while end <= limit {
                    let c = text[end - 1]
                    // Long vowels may be written with a hyphen: "sho-jiki".
                    if c != " ", !c.isLetter, c != "'", c != "-" { break }
                    if c != " ", c != "-" { result.append(end) }
                    end += 1
                }
                return result
            }
        }

        func walk(_ index: Int, _ from: Int) -> Bool {
            if index == pieces.count {
                return text[min(from, text.count)...].allSatisfy { !isWordCharacter($0) }
            }
            let key = index * (text.count + 1) + from
            if dead.contains(key) { return false }
            for end in options(pieces[index], from: from) {
                if walk(index + 1, end) {
                    ends[index] = end
                    return true
                }
            }
            dead.insert(key)
            return false
        }

        return walk(0, 0) ? ends : nil
    }

    // MARK: - Grouping

    private static func group(_ pieces: [Piece], _ ends: [Int], _ reading: [Character]) -> [LyricWord] {
        var words: [LyricWord] = []
        var text = ""
        var start = 0

        func flush(_ end: Int) {
            guard !text.isEmpty else { return }
            let word = text.trimmingCharacters(in: .whitespaces)
            let read = String(reading[start..<max(start, end)]).trimmingCharacters(in: .whitespaces)
            if !word.isEmpty {
                words.append(LyricWord(text: word, reading: !read.isEmpty && needsReading(word) ? read : nil))
            }
            text = ""
            start = end
        }

        for (i, piece) in pieces.enumerated() {
            text += piece.text
            let end = ends[i]
            // A word is finished when the romanization has a space right after
            // it. Punctuation that follows stays attached to the word before it.
            let breaks = end < reading.count && reading[end] == " "
            let nextIsMark = i + 1 < pieces.count && pieces[i + 1].isMark && !pieces[i + 1].isBlank
            if (breaks && !nextIsMark) || (piece.isMark && piece.isBlank) { flush(end) }
        }
        flush(reading.count)
        return words
    }

    // MARK: - Characters

    private static func code(_ c: Character) -> UInt32 { c.unicodeScalars.first?.value ?? 0 }

    private static func needsReading(_ text: String) -> Bool {
        text.unicodeScalars.contains { $0.value > 0x2E7F || (0x0900...0x11FF).contains($0.value) }
    }

    private static func isWordCharacter(_ c: Character) -> Bool { c.isLetter || c.isNumber }

    private static func isKana(_ c: Character) -> Bool {
        let value = code(c)
        return (0x3041...0x3096).contains(value) || (0x30A1...0x30FC).contains(value)
    }

    private static func isKanji(_ c: Character) -> Bool {
        let value = code(c)
        return (0x4E00...0x9FFF).contains(value) || (0x3400...0x4DBF).contains(value) || c == "々" || c == "〆"
    }

    private static func hiragana(_ text: String) -> String {
        var result = String.UnicodeScalarView()
        for scalar in text.unicodeScalars {
            if (0x30A1...0x30F6).contains(scalar.value), let shifted = Unicode.Scalar(scalar.value - 0x60) {
                result.append(shifted)
            } else {
                result.append(scalar)
            }
        }
        return String(result)
    }

    private static let monographs: [String: [String]] = {
        var map: [String: [String]] = [:]
        func row(_ kana: String, _ readings: [String]) {
            for (character, reading) in zip(kana, readings) {
                map[String(character)] = reading.components(separatedBy: "/")
            }
        }
        // A held vowel may be written as a dash: もう is "mo-".
        row("あいうえお", ["a", "i/-", "u/-", "e", "o/-"])
        row("かきくけこ", ["ka", "ki", "ku", "ke", "ko"])
        row("さしすせそ", ["sa", "shi/si", "su", "se", "so"])
        row("たちつてと", ["ta", "chi/ti", "tsu/tu", "te", "to"])
        row("なにぬねの", ["na", "ni", "nu", "ne", "no"])
        // Particles are written one way and said another.
        row("はひふへほ", ["ha/wa", "hi", "fu/hu", "he/e", "ho"])
        row("まみむめも", ["ma", "mi", "mu", "me", "mo"])
        row("やゆよ", ["ya", "yu", "yo"])
        row("らりるれろ", ["ra", "ri", "ru", "re", "ro"])
        row("わゐゑをん", ["wa", "i/wi", "e/we", "o/wo", "n'/n/m"])
        row("がぎぐげご", ["ga", "gi", "gu", "ge", "go"])
        row("ざじずぜぞ", ["za", "ji/zi", "zu", "ze", "zo"])
        row("だぢづでど", ["da", "ji/di", "zu/du", "de", "do"])
        row("ばびぶべぼ", ["ba", "bi", "bu", "be", "bo"])
        row("ぱぴぷぺぽ", ["pa", "pi", "pu", "pe", "po"])
        row("ぁぃぅぇぉ", ["a", "i", "u", "e", "o"])
        row("ゃゅょゎゔ", ["ya", "yu", "yo", "wa", "vu/bu"])
        // A small tsu doubles the next consonant; a long bar repeats a vowel.
        map["っ"] = ["k", "s", "t", "p", "c", "g", "d", "b", "z", "j", "f", "h", "r", ""]
        map["ー"] = ["a", "i", "u", "e", "o", "-", ""]
        map["ゕ"] = ["ka"]
        map["ゖ"] = ["ke", "ka"]
        return map
    }()

    private static let digraphs: [String: [String]] = {
        var map: [String: [String]] = [:]
        let simple: [(String, String)] = [
            ("き", "ky"), ("ぎ", "gy"), ("に", "ny"), ("ひ", "hy"),
            ("び", "by"), ("ぴ", "py"), ("み", "my"), ("り", "ry")
        ]
        for (kana, prefix) in simple {
            map[kana + "ゃ"] = [prefix + "a"]
            map[kana + "ゅ"] = [prefix + "u"]
            map[kana + "ょ"] = [prefix + "o"]
        }
        let several: [(String, [String])] = [
            ("し", ["sh", "sy"]), ("ち", ["ch", "ty"]), ("じ", ["j", "jy", "zy"]), ("ぢ", ["j", "dy"])
        ]
        for (kana, prefixes) in several {
            map[kana + "ゃ"] = prefixes.map { $0 + "a" }
            map[kana + "ゅ"] = prefixes.map { $0 + "u" }
            map[kana + "ょ"] = prefixes.map { $0 + "o" }
            map[kana + "ぇ"] = prefixes.map { $0 + "e" }
        }
        let foreign: [(String, String)] = [("ふ", "f"), ("ゔ", "v"), ("つ", "ts"), ("う", "w")]
        for (kana, prefix) in foreign {
            map[kana + "ぁ"] = [prefix + "a"]
            map[kana + "ぃ"] = [prefix + "i"]
            map[kana + "ぇ"] = [prefix + "e"]
            map[kana + "ぉ"] = [prefix + "o"]
        }
        map["てぃ"] = ["ti", "thi"]
        map["でぃ"] = ["di", "dhi"]
        map["とぅ"] = ["tu"]
        map["どぅ"] = ["du"]
        return map
    }()
}
