/**
 * Reading "this is the instrumental" out of a track title, and pairing such a
 * title with the song it belongs to. Pure string work, no database.
 *
 * A marker only counts inside brackets, or set off by a dash at the end, so a
 * song that is simply called "Karaoke" is left alone.
 */

const MARKER =
  /instrumentals?|\binst\b\.?|off[\s-]?vocals?|vocal[\s-]?less|vocals?[\s-]?off|without vocals?|no vocals?|karaoke|backing track|minus one|カラオケ|オフ[・\s]?ボーカル|インスト(?:ゥルメンタル|ルメンタル)?|伴奏/i;

/** Words that only describe the marker: "Off Vocal Ver.", "オリジナル・カラオケ". */
const NOISE =
  /\b(?:ver(?:sion)?|mix|original|track|edition|only)\b\.?|オリジナル|バージョン|ヴァージョン/gi;

const GROUP =
  /[([（［【〔〈《]([^()[\]（）［］【】〔〕〈〉《》]*)[)\]）］】〕〉》]/g;
const TAIL = /\s[-–—~〜]\s*([^-–—~〜()[\]]+?)\s*[-–—~〜]?\s*$/;
/** "Flowers Instrumental": unbracketed, so only words no song is named after. */
const BARE_TAIL =
  /\s*[\sー–—~〜-][–—~〜-]?\s*((?:instrumental|vocal[\s-]?less|off[\s-]vocal)(?:\s+(?:ver(?:sion)?\.?|mix))?)\s*[-–—~〜ー]?\s*$/i;
/** "KARAOKE FLOW with KEIGO version" still has KEIGO singing. */
const STILL_SUNG = /\bwith\s+\p{L}/iu;

/** Letters and digits only: "FLOW " and " / " both reduce to what matters. */
const letters = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * What a bracket says besides "instrumental": "2025 ver. / Instrumental" →
 * "2025 ver.", "Off Vocal Ver." → "", "KARAOKE FLOW VOCALLESS version" by
 * FLOW → "".
 */
function qualifier(text: string, artistNames: string[]): string {
  return text
    .split(/\s*[/／|]\s*/)
    .map((part) => {
      if (!MARKER.test(part)) return part.trim();
      const rest = part.replace(new RegExp(MARKER.source, "gi"), " ");
      let bare = rest.replace(NOISE, " ");
      for (const n of artistNames)
        if (n.trim())
          bare = bare.replace(
            new RegExp(n.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
            " ",
          );
      return letters(bare) ? rest.replace(/\s+/g, " ").trim() : "";
    })
    .filter(Boolean)
    .join(" ");
}

export interface InstrumentalTitle {
  /** The song's own title with the marker removed, other qualifiers kept. */
  base: string;
}

/** Null when the title doesn't say it's an instrumental. */
export function parseInstrumentalTitle(
  title: string,
  artistNames: string[] = [],
): InstrumentalTitle | null {
  const t = title.normalize("NFKC");
  let found = false;
  let sung = false;
  let base = t.replace(GROUP, (whole, inner: string) => {
    if (!MARKER.test(inner)) return whole;
    if (STILL_SUNG.test(inner)) sung = true;
    found = true;
    const q = qualifier(inner, artistNames);
    return q ? ` (${q}) ` : " ";
  });
  if (!found) {
    const m = t.match(TAIL);
    if (m && MARKER.test(m[1])) {
      found = true;
      const q = qualifier(m[1], artistNames);
      base = `${t.slice(0, m.index)}${q ? ` (${q})` : ""}`;
    }
  }
  // Also catches titles that say it twice: "音色 -Instrumental- (Instrumental)".
  const bare = base.match(BARE_TAIL);
  if (bare) {
    found = true;
    base = base.slice(0, bare.index);
  }
  if (!found || sung) return null;
  base = base.replace(/\s+/g, " ").trim();
  // Nothing but the marker: there is no song to pair it with.
  return letters(base) ? { base } : null;
}

/** Comparison key: same song + same version → same key. */
export function songKey(title: string): string {
  return letters(
    title
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[([]\s*(?:feat|ft|with)\.?\s[^)\]]*[)\]]/g, " ")
      .replace(/\s(?:feat|ft)\.\s.*$/g, " ")
      .replace(/[([]\s*vocals?(?:\s*ver(?:sion)?\.?)?\s*[)\]]/g, " ")
      .replace(/\bversion\b/g, "ver"),
  );
}
