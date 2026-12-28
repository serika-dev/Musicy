import { describe, expect, test } from "bun:test";
import { alignRomaji } from "../src/lib/romaji-align";

const show = (original: string, romanized: string) =>
  alignRomaji(original, romanized)
    ?.map((w) => `${w.text}=${w.reading ?? ""}`)
    .join(" | ") ?? null;

describe("alignRomaji", () => {
  test.each([
    [
      "words over their own readings",
      "二人だけみたいだね",
      "futari dake mitai da ne",
      "二人=futari | だけ=dake | みたい=mitai | だ=da | ね=ne",
    ],
    [
      "particles as they are said",
      "私は海へ行く",
      "watashi wa umi e iku",
      "私=watashi | は=wa | 海=umi | へ=e | 行く=iku",
    ],
    [
      "small tsu and digraphs",
      "ちょっと待って",
      "chotto matte",
      "ちょっと=chotto | 待って=matte",
    ],
    [
      "long vowels with a hyphen",
      "正直に",
      "sho-jiki ni",
      "正直=sho-jiki | に=ni",
    ],
    [
      "held vowels written as a dash",
      "さよなら もう行かなきゃ",
      "sayonara mo- ikanakya",
      "さよなら=sayonara | もう=mo- | 行かなきゃ=ikanakya",
    ],
    [
      "a held vowel right before kana",
      "脳みその中から",
      "no-miso no naka kara",
      "脳みそ=no-miso | の=no | 中=naka | から=kara",
    ],
    [
      "punctuation stays with the word before",
      "ねえ、君",
      "nee, kimi",
      "ねえ、=nee, | 君=kimi",
    ],
    [
      "English inside a line",
      "Hello 世界",
      "Hello sekai",
      "Hello= | 世界=sekai",
    ],
    [
      "Korean word by word",
      "안녕 나의 사랑",
      "annyeong naui sarang",
      "안녕=annyeong | 나의=naui | 사랑=sarang",
    ],
  ])("%s", (_name, original, romanized, expected) => {
    expect(show(original, romanized)).toBe(expected);
  });

  test("long bars in katakana", () => {
    expect(show("コーヒー", "koohii")).not.toBeNull();
  });

  test("refuses rather than guesses", () => {
    expect(show("二人だけ", "kimi no koto")).toBeNull();
    expect(show("안녕 나의 사랑", "annyeong sarang")).toBeNull();
    expect(show("Just English", "Just English")).toBeNull();
  });

  test("a long awkward line still finishes", () => {
    const line = "あの日の悲しみさえあの日の苦しみさえその全てを愛してた";
    expect(
      show(
        line,
        "ano hi no kanashimi sae ano hi no kurushimi sae sono subete wo aishiteta",
      ),
    ).not.toBeNull();
    expect(show(line, `zzz ${"a".repeat(120)}`)).toBeNull();
  });
});
