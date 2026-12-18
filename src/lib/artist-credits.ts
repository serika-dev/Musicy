/**
 * Artist credits: every artist on a track or album, in order, each with a
 * role and the text that follows it ("A, B & C", "A feat. B").
 *
 * Pure and client-safe: shared by the importer, the MCP server, the API and
 * the UI. The database side lives in src/lib/credits.ts.
 */

export const CREDIT_ROLES = [
  "primary",
  "featured",
  "remixer",
  "producer",
  "composer",
  "lyricist",
  "vocalist",
  "with",
] as const;
export type CreditRole = (typeof CREDIT_ROLES)[number];

export function isCreditRole(v: unknown): v is CreditRole {
  return typeof v === "string" && (CREDIT_ROLES as readonly string[]).includes(v);
}

/** A credit as the UI and API consumers see it. */
export interface ArtistCredit {
  artist: { id: string; name: string; imageUrl?: string | null; verified?: boolean };
  role: string;
  joinPhrase: string;
  position?: number;
}

/** Group used for default join phrases: primaries, featured, everyone else. */
function group(role: string | undefined): "primary" | "featured" | "other" {
  if (!role || role === "primary") return "primary";
  if (role === "featured") return "featured";
  return "other";
}

/**
 * The join phrase each credit gets when none was given: ", " inside a group,
 * " & " before its last member, " feat. " before the featured artists and
 * nothing after the last credit.
 */
export function defaultJoinPhrases(roles: (string | undefined)[]): string[] {
  return roles.map((role, i) => {
    if (i === roles.length - 1) return "";
    const g = group(role);
    const next = group(roles[i + 1]);
    if (next !== g) return next === "featured" ? " feat. " : " & ";
    const afterNext = roles[i + 2];
    const nextIsLastOfGroup = i + 2 >= roles.length || group(afterNext) !== g;
    return nextIsLastOfGroup ? " & " : ", ";
  });
}

/**
 * Fill in missing join phrases (explicit ones, even "", are kept exactly) and
 * force the last credit to end the string.
 */
export function withJoinPhrases<T extends { role?: string; joinPhrase?: string | null }>(
  credits: T[],
): (T & { role: string; joinPhrase: string })[] {
  const defaults = defaultJoinPhrases(credits.map((c) => c.role));
  return credits.map((c, i) => ({
    ...c,
    role: c.role || "primary",
    joinPhrase:
      i === credits.length - 1
        ? (c.joinPhrase ?? "").trim() === ""
          ? ""
          : // A closing ")" after "A (feat. B" is the only useful last phrase.
            /^\s*[)\]]\s*$/.test(c.joinPhrase ?? "")
            ? (c.joinPhrase ?? "").trim()
            : ""
        : c.joinPhrase == null
          ? defaults[i]
          : c.joinPhrase,
  }));
}

/** "Snoop Dogg, Ado, Tori Kelly & Satoshi Fujihara" */
export function creditDisplay(credits: { name: string; joinPhrase?: string | null }[]): string {
  return credits.map((c) => `${c.name}${c.joinPhrase ?? ""}`).join("").trim();
}

/** The artist a track or album sorts and files under: the first primary. */
export function leadCredit<T extends { role?: string }>(credits: T[]): T | undefined {
  return credits.find((c) => !c.role || c.role === "primary") ?? credits[0];
}

/**
 * Credits for consumers that only know the old shape: `artist` plus a
 * `featuredArtists` list. Used when a row has no credits stored yet.
 */
export function creditsFromLegacy(
  artist: { id: string; name: string; imageUrl?: string | null; verified?: boolean } | null | undefined,
  featured: { id: string; name: string; imageUrl?: string | null }[] | null | undefined,
): ArtistCredit[] {
  if (!artist) return [];
  const list = [
    { artist, role: "primary" },
    ...(featured ?? [])
      .filter((f) => f.id !== artist.id)
      .map((f) => ({ artist: f, role: "featured" })),
  ];
  return withJoinPhrases(list).map((c, i) => ({ ...c, position: i }));
}

// ---------------------------------------------------------------- splitting

export interface SplitCredit {
  name: string;
  role: "primary" | "featured";
  joinPhrase: string;
}

export interface SplitOptions {
  /**
   * True when a whole string is a single real artist: an existing artist's
   * name or alias ("Earth, Wind & Fire", "Tyler, the Creator"). Checked before
   * splitting, and again for every run of pieces, so known names survive.
   */
  isKnown?: (name: string) => boolean;
}

/** Real acts whose names contain separators, known before they're in the library. */
export const BUILTIN_COMBINED_NAMES = [
  "Earth, Wind & Fire",
  "Simon & Garfunkel",
  "Tyler, the Creator",
  "Crosby, Stills, Nash & Young",
  "Crosby, Stills & Nash",
  "Emerson, Lake & Palmer",
  "Blood, Sweat & Tears",
  "Peter, Paul and Mary",
  "Hall & Oates",
  "Daryl Hall & John Oates",
  "Mumford & Sons",
  "Florence + the Machine",
  "Above & Beyond",
  "Years & Years",
  "Chase & Status",
  "Brooks & Dunn",
  "Big & Rich",
  "Sam & Dave",
  "Kool & the Gang",
  "Katrina & the Waves",
  "Bob Marley & the Wailers",
  "Tom Petty and the Heartbreakers",
  "Huey Lewis & the News",
  "Echo & the Bunnymen",
  "Siouxsie and the Banshees",
  "Marina and the Diamonds",
  "MYTH & ROID",
  "Coheed and Cambria",
  "Of Monsters and Men",
  "Belle & Sebastian",
  "She & Him",
  "Matt and Kim",
  "Iron & Wine",
  "Love & Rockets",
  "Earth, Wind and Fire",
];
const BUILTIN = new Set(BUILTIN_COMBINED_NAMES.map((n) => n.toLowerCase()));

const FEAT_RE = /(\s*[([]\s*|\s+)(feat\.?|ft\.?|featuring)\s+/i;
// Separators between names. Captured so the original text can be kept as the
// join phrase. ";" and " / " are machine separators: they get default phrases.
const SEP_RE = /(\s*;\s*|\s+\/\s+|\s+x\s+|\s+&\s+|\s*,\s+)/i;

function known(name: string, opts: SplitOptions): boolean {
  const n = name.trim();
  if (!n) return false;
  return BUILTIN.has(n.toLowerCase()) || !!opts.isKnown?.(n);
}

/** Split one run ("A, B & C") into names, merging runs that are known names. */
function splitRun(
  run: string,
  opts: SplitOptions,
): { name: string; sep: string | null }[] {
  const parts = run.split(SEP_RE);
  const names: string[] = [];
  const seps: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) names.push(parts[i]);
    else seps.push(parts[i]);
  }
  const out: { name: string; sep: string | null }[] = [];
  let i = 0;
  while (i < names.length) {
    let j = names.length - 1;
    // Longest run of pieces that is a known name wins; otherwise one piece.
    for (; j > i; j--) {
      let candidate = names[i];
      for (let k = i; k < j; k++) candidate += seps[k] + names[k + 1];
      if (known(candidate, opts)) break;
    }
    let name = names[i];
    for (let k = i; k < j; k++) name += seps[k] + names[k + 1];
    const sep = j < seps.length ? seps[j] : null;
    out.push({ name: name.replace(/^[\s,;]+|[\s,;]+$/g, ""), sep });
    i = j + 1;
  }
  return out.filter((p) => p.name);
}

/** A separator as a join phrase: keep ", ", " & ", " x " as written. */
function sepPhrase(sep: string | null): string | undefined {
  if (sep == null) return undefined;
  if (/;|\//.test(sep)) return undefined; // machine separator: use the default
  const t = sep.trim();
  return t === "," ? ", " : ` ${t} `;
}

/**
 * Split an artist tag into ordered credits. The whole string is checked
 * against known names first, so real names containing separators survive.
 *
 *   "A feat. B"            -> A (primary, " feat. "), B (featured)
 *   "A, B & C"             -> A, B, C (primary)
 *   "A (feat. B & C)"      -> A " (feat. ", B " & ", C ")"
 *   "Earth, Wind & Fire"   -> one artist
 */
export function splitArtistString(raw: string, opts: SplitOptions = {}): SplitCredit[] {
  // Stray separators at either end ("A & B, ") are tag noise.
  const text = raw
    .replace(/\s+/g, " ")
    .replace(/^[\s,;&/]+|[\s,;&/]+$/g, "")
    .trim();
  if (!text) return [];
  if (known(text, opts)) return [{ name: text, role: "primary", joinPhrase: "" }];

  let primaryPart = text;
  let featuredPart = "";
  let featPhrase = "";
  let closing = "";
  const m = FEAT_RE.exec(text);
  if (m && m.index > 0) {
    primaryPart = text.slice(0, m.index);
    featuredPart = text.slice(m.index + m[0].length);
    const opened = /[([]/.test(m[1]);
    featPhrase = `${opened ? ` ${m[1].trim()}` : " "}${m[2]} `;
    if (opened) {
      const close = featuredPart.match(/\s*([)\]])\s*$/);
      if (close) {
        closing = close[1];
        featuredPart = featuredPart.slice(0, close.index);
      }
    }
  }

  const credits: (Omit<SplitCredit, "joinPhrase"> & { joinPhrase?: string })[] = [];
  for (const p of splitRun(primaryPart, opts))
    credits.push({ name: p.name, role: "primary", joinPhrase: sepPhrase(p.sep) });
  if (featuredPart) {
    if (credits.length > 0) credits[credits.length - 1].joinPhrase = featPhrase;
    for (const p of splitRun(featuredPart, opts))
      credits.push({ name: p.name, role: "featured", joinPhrase: sepPhrase(p.sep) });
    if (closing && credits.length > 0) credits[credits.length - 1].joinPhrase = closing;
  }
  return withJoinPhrases(dedupe(credits)) as SplitCredit[];
}

function dedupe<T extends { name: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((c) => {
    const k = c.name.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Featured artists written into a title: "Song (feat. X & Y)", "Song [ft. X]",
 * "Song feat. X". Returns them and the title without that part.
 */
export function splitTitleFeaturing(
  title: string,
  opts: SplitOptions = {},
): { title: string; featured: string[] } {
  const m = /\s*[([]\s*(?:feat\.?|ft\.?|featuring)\s+([^)\]]+)[)\]]|\s+(?:feat\.?|ft\.?|featuring)\s+(.+)$/i.exec(
    title,
  );
  if (!m) return { title, featured: [] };
  const list = (m[1] ?? m[2] ?? "").trim();
  const featured = splitRun(list, opts).map((p) => p.name);
  const stripped = (title.slice(0, m.index) + title.slice(m.index + m[0].length))
    .replace(/\s+/g, " ")
    .trim();
  return { title: stripped || title, featured };
}

export interface TagCreditInput {
  /** Multi-valued ARTIST / ARTISTS fields (music-metadata `common.artists`). */
  artists?: string[];
  /** The display ARTIST string (`common.artist`). */
  artist?: string;
  title?: string;
}

/**
 * Credits from a file's tags:
 * 1. Several ARTIST/ARTISTS values: each is one artist, in order. If the
 *    display ARTIST string splits into the same names, its roles and join
 *    phrases are used ("A feat. B" with ARTISTS=A,B).
 * 2. Otherwise the single string is split (known names kept whole).
 * 3. Featured artists named only in the title are added after.
 */
export function creditsFromTags(
  input: TagCreditInput,
  opts: SplitOptions & { titleFeaturing?: boolean } = {},
): SplitCredit[] {
  const multi = (input.artists ?? []).map((a) => a.trim()).filter(Boolean);
  let credits: SplitCredit[];
  if (multi.length > 1) {
    const fromString = input.artist ? splitArtistString(input.artist, opts) : [];
    const same =
      fromString.length === multi.length &&
      fromString.every((c, i) => c.name.toLowerCase() === multi[i].toLowerCase());
    credits = same
      ? fromString
      : (withJoinPhrases(
          dedupe(multi.map((name) => ({ name, role: "primary" as const }))),
        ) as SplitCredit[]);
  } else {
    credits = splitArtistString(multi[0] ?? input.artist ?? "", opts);
  }

  if (opts.titleFeaturing !== false && input.title) {
    const { featured } = splitTitleFeaturing(input.title, opts);
    const have = new Set(credits.map((c) => c.name.toLowerCase()));
    const extra = featured.filter((f) => !have.has(f.toLowerCase()));
    if (extra.length > 0) {
      const base = credits.map((c) => ({ ...c, joinPhrase: undefined as string | undefined }));
      // Keep explicit phrases inside the existing credits; recompute the tail.
      credits.forEach((c, i) => {
        if (i < credits.length - 1) base[i].joinPhrase = c.joinPhrase;
      });
      credits = withJoinPhrases([
        ...base,
        ...extra.map((name) => ({ name, role: "featured" as const, joinPhrase: undefined })),
      ]) as SplitCredit[];
    }
  }
  return credits;
}

/** Looks like several artists in one name: for review, never auto-fixed. */
export function looksCombined(name: string): boolean {
  if (BUILTIN.has(name.trim().toLowerCase())) return false;
  return /\s&\s|,\s|\sx\s|\s(?:feat\.?|ft\.?|featuring)\s|;|\s\/\s/i.test(name);
}
