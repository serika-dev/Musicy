/** A piece of a lyric line and how it is read. `reading` is null when it needs none. */
export interface LyricWord {
  text: string;
  reading: string | null;
}

/**
 * Puts each romanized word underneath the word it belongs to. Same algorithm as
 * the phone app's RomajiAligner.kt.
 *
 * The server returns a line and its romanization separately: "二人だけみたいだね"
 * and "futari dake mitai da ne". Kana can only be read a few ways, so they pin
 * the two strings together and whatever lies between them is the kanji. Spaces
 * in the romanization then say where the words divide.
 *
 * Returns null whenever the two don't line up for certain. Showing a reading
 * under the wrong word is worse than showing it on its own line.
 */
export function alignRomaji(
  original: string,
  romanized: string,
): LyricWord[] | null {
  const source = original.trim();
  const reading = romanized.trim().replace(/\s+/g, " ");
  if (!source || !reading || !needsReading(source)) return null;
  // Korean and Hindi already put spaces between words.
  if (![...source].some(isKana) && source.includes(" "))
    return zipWords(source, reading);

  const pieces = split(source);
  if (pieces.length > 80) return null;
  const ends = match(pieces, reading);
  return ends && group(pieces, ends, reading);
}

function zipWords(source: string, reading: string): LyricWord[] | null {
  const words = source.split(/\s+/);
  const readings = reading.split(" ");
  if (words.length !== readings.length) return null;
  return words.map((text, i) => ({
    text,
    reading: needsReading(text) ? readings[i] : null,
  }));
}

type Piece =
  | { kind: "kana"; text: string; readings: string[] }
  | { kind: "kanji" | "latin"; text: string }
  /** Spaces and punctuation: may or may not survive in the romanization. */
  | { kind: "mark"; text: string };

const isKana = (c: string) => /[\u3041-\u3096\u30a1-\u30fc]/.test(c);
const isKanji = (c: string) => /[\u4e00-\u9fff\u3400-\u4dbf々〆]/.test(c);
const isLetter = (c: string) => /\p{L}/u.test(c);
const isWordChar = (c: string) => /[\p{L}\p{N}]/u.test(c);
const isLatin = (c: string) => isWordChar(c) && !isKana(c) && !isKanji(c);
const needsReading = (text: string) =>
  /[\u2e80-\uffff\u0900-\u11ff]/.test(text);
const toHiragana = (text: string) =>
  text.replace(/[\u30a1-\u30f6]/g, (c) =>
    String.fromCharCode(c.charCodeAt(0) - 0x60),
  );

function split(source: string): Piece[] {
  const out: Piece[] = [];
  let i = 0;
  const run = (test: (c: string) => boolean) => {
    const start = i;
    while (i < source.length && test(source[i])) i++;
    return source.slice(start, i);
  };
  while (i < source.length) {
    const c = source[i];
    if (isKana(c)) {
      const pair = source.slice(i, i + 2);
      const double = DIGRAPHS.get(toHiragana(pair));
      const text = double ? pair : c;
      out.push({
        kind: "kana",
        text,
        readings: double ?? MONOGRAPHS.get(toHiragana(c)) ?? [""],
      });
      i += text.length;
    } else if (isKanji(c)) out.push({ kind: "kanji", text: run(isKanji) });
    else if (isLatin(c)) out.push({ kind: "latin", text: run(isLatin) });
    else {
      out.push({ kind: "mark", text: c });
      i++;
    }
  }
  return out;
}

/** For each piece, where its reading ends in `reading`. */
function match(pieces: Piece[], reading: string): number[] | null {
  const text = reading.toLowerCase();
  const ends = new Array<number>(pieces.length).fill(0);
  const dead = new Set<number>();

  function* options(piece: Piece, from: number): Generator<number> {
    let at = from;
    while (text[at] === " ") at++;
    switch (piece.kind) {
      case "mark":
        if (at < text.length && !isWordChar(text[at])) yield at + 1;
        yield from;
        return;
      case "latin":
        if (text.startsWith(piece.text.toLowerCase(), at))
          yield at + piece.text.length;
        return;
      case "kana":
        for (const r of piece.readings)
          if (text.startsWith(r, at)) yield r === "" ? from : at + r.length;
        return;
      case "kanji": {
        const limit = Math.min(text.length, at + piece.text.length * 9 + 2);
        for (let end = at + 1; end <= limit; end++) {
          const c = text[end - 1];
          // Long vowels may be written with a hyphen: "sho-jiki".
          if (c === " ") continue;
          if (!isLetter(c) && c !== "'" && c !== "-") return;
          yield end;
        }
      }
    }
  }

  const walk = (index: number, from: number): boolean => {
    if (index === pieces.length) return ![...text.slice(from)].some(isWordChar);
    const key = index * (text.length + 1) + from;
    if (dead.has(key)) return false;
    for (const end of options(pieces[index], from)) {
      if (walk(index + 1, end)) {
        ends[index] = end;
        return true;
      }
    }
    dead.add(key);
    return false;
  };
  return walk(0, 0) ? ends : null;
}

function group(pieces: Piece[], ends: number[], reading: string): LyricWord[] {
  const words: LyricWord[] = [];
  let text = "";
  let start = 0;
  const flush = (end: number) => {
    if (!text) return;
    const read = reading.slice(start, end).trim();
    if (text.trim())
      words.push({
        text: text.trim(),
        reading: read && needsReading(text) ? read : null,
      });
    text = "";
    start = end;
  };
  pieces.forEach((piece, i) => {
    text += piece.text;
    const next = pieces[i + 1];
    // A word is finished when the romanization has a space right after it.
    // Punctuation that follows stays attached to the word before it.
    const nextIsMark = next?.kind === "mark" && next.text.trim() !== "";
    const isSpace = piece.kind === "mark" && !piece.text.trim();
    if ((reading[ends[i]] === " " && !nextIsMark) || isSpace) flush(ends[i]);
  });
  flush(reading.length);
  return words;
}

const MONOGRAPHS = new Map<string, string[]>();
const row = (kana: string, readings: string) =>
  readings.split(" ").forEach((r, i) => {
    MONOGRAPHS.set(kana[i], r.split("/"));
  });
// The romanizer writes a held vowel as a dash: もう is "mo-".
row("あいうえお", "a i/- u/- e o/-");
row("かきくけこ", "ka ki ku ke ko");
row("さしすせそ", "sa shi/si su se so");
row("たちつてと", "ta chi/ti tsu/tu te to");
row("なにぬねの", "na ni nu ne no");
// Particles are written one way and said another.
row("はひふへほ", "ha/wa hi fu/hu he/e ho");
row("まみむめも", "ma mi mu me mo");
row("やゆよ", "ya yu yo");
row("らりるれろ", "ra ri ru re ro");
row("わゐゑをん", "wa i/wi e/we o/wo n'/n/m");
row("がぎぐげご", "ga gi gu ge go");
row("ざじずぜぞ", "za ji/zi zu ze zo");
row("だぢづでど", "da ji/di zu/du de do");
row("ばびぶべぼ", "ba bi bu be bo");
row("ぱぴぷぺぽ", "pa pi pu pe po");
row("ぁぃぅぇぉ", "a i u e o");
row("ゃゅょゎゔ", "ya yu yo wa vu/bu");
row("ゕゖ", "ka ke/ka");
// A small tsu doubles the next consonant; a long bar repeats a vowel.
MONOGRAPHS.set("っ", [..."kstpcgdbzjfhr", ""]);
MONOGRAPHS.set("ー", [..."aiueo-", ""]);

const DIGRAPHS = new Map<string, string[]>();
const digraphs = (
  kana: string,
  prefixes: string[],
  small: Record<string, string>,
) => {
  for (const [s, vowel] of Object.entries(small))
    DIGRAPHS.set(
      kana + s,
      prefixes.map((p) => p + vowel),
    );
};
const Y_ROW = { ゃ: "a", ゅ: "u", ょ: "o" };
for (const [kana, prefix] of Object.entries({
  き: "ky",
  ぎ: "gy",
  に: "ny",
  ひ: "hy",
  び: "by",
  ぴ: "py",
  み: "my",
  り: "ry",
}))
  digraphs(kana, [prefix], Y_ROW);
for (const [kana, prefixes] of Object.entries({
  し: ["sh", "sy"],
  ち: ["ch", "ty"],
  じ: ["j", "jy", "zy"],
  ぢ: ["j", "dy"],
}))
  digraphs(kana, prefixes, { ...Y_ROW, ぇ: "e" });
for (const [kana, prefix] of Object.entries({
  ふ: "f",
  ゔ: "v",
  つ: "ts",
  う: "w",
}))
  digraphs(kana, [prefix], { ぁ: "a", ぃ: "i", ぇ: "e", ぉ: "o" });
DIGRAPHS.set("てぃ", ["ti", "thi"])
  .set("でぃ", ["di", "dhi"])
  .set("とぅ", ["tu"])
  .set("どぅ", ["du"]);
