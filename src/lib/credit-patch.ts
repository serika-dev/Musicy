/**
 * Pure credit-list edits used by the MCP tools and the admin API, kept apart
 * from the database so ordering rules are easy to test.
 */
import { defaultJoinPhrases, withJoinPhrases } from "@/lib/artist-credits";

export interface Credit {
  artistId: string;
  name: string;
  role: string;
  joinPhrase: string;
}

/** A credit whose join phrase may still be undecided (filled by defaults). */
export type CreditDraft = Omit<Credit, "joinPhrase"> & { joinPhrase?: string | null };

export interface CreditOps {
  /** Replace every credit, in exactly this order. */
  replace?: CreditDraft[];
  /** Make this the lead (first primary) artist, keeping everyone else. */
  lead?: CreditDraft;
  /** Replace all featured credits with these, appended after the rest. */
  featured?: CreditDraft[];
  /** Remove credits for these artists (only that role, if given). */
  remove?: { artistId: string; role?: string }[];
  /** Add credits; `position` is a 0-based index (default: the end). */
  add?: (CreditDraft & { position?: number })[];
}

/** True when every join phrase is what the defaults would give. */
function usesDefaultPhrases(list: Credit[]): boolean {
  const d = defaultJoinPhrases(list.map((c) => c.role));
  return list.every((c, i) => c.joinPhrase === d[i]);
}

const same = (a: { artistId: string; role: string }, b: { artistId: string; role?: string }) =>
  a.artistId === b.artistId && (!b.role || a.role === b.role);

/**
 * Apply edits to a credit list. Order is kept exactly as given. If the list
 * only used default join phrases, they're recomputed for the new shape
 * ("A & B" + C -> "A, B & C"); custom phrases (" x ") are kept as they are.
 */
export function applyCreditOps(current: Credit[], ops: CreditOps): Credit[] {
  if (ops.replace) return withJoinPhrases(dedupeCredits(ops.replace));

  const defaults = usesDefaultPhrases(current);
  let list: CreditDraft[] = current.map((c) => ({ ...c }));
  let changed = false;

  if (ops.lead) {
    const lead = ops.lead;
    list = list.filter((c) => !(c.artistId === lead.artistId && c.role === "primary"));
    const i = list.findIndex((c) => c.role === "primary");
    const entry = { ...lead, role: "primary" };
    if (i >= 0) list[i] = { ...entry, joinPhrase: list[i].joinPhrase };
    else list.unshift(entry);
    changed = true;
  }
  if (ops.featured) {
    list = list.filter((c) => c.role !== "featured");
    list.push(...ops.featured.map((f) => ({ ...f, role: "featured", joinPhrase: undefined })));
    changed = true;
  }
  if (ops.remove?.length) {
    const before = list.length;
    list = list.filter((c) => !ops.remove?.some((r) => same(c, r)));
    if (list.length !== before) changed = true;
  }
  for (const a of ops.add ?? []) {
    if (list.some((c) => same(c, { artistId: a.artistId, role: a.role || "primary" }))) continue;
    // Promoting featured -> primary (or back) moves the artist, not a copy.
    const swap = (a.role || "primary") === "primary" ? "featured" : a.role === "featured" ? "primary" : null;
    if (swap) list = list.filter((c) => !same(c, { artistId: a.artistId, role: swap }));
    const { position, ...credit } = a;
    const entry = { ...credit, role: credit.role || "primary" };
    if (position == null || position >= list.length) list.push(entry);
    else list.splice(Math.max(0, position), 0, entry);
    changed = true;
  }
  if (!changed) return current;

  list = dedupeCredits(list);
  if (defaults) list = list.map((c) => ({ ...c, joinPhrase: undefined }));
  return withJoinPhrases(list);
}

export function dedupeCredits<T extends { artistId: string; role?: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((c) => {
    const k = `${c.artistId}:${c.role || "primary"}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function sameCredits(a: Credit[], b: Credit[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (c, i) =>
        c.artistId === b[i].artistId && c.role === b[i].role && c.joinPhrase === b[i].joinPhrase,
    )
  );
}

/**
 * split_artist: put the pieces of a combined artist where it was credited.
 * The pieces take its role; their join phrases come from the split, and the
 * last piece keeps whatever followed the combined artist.
 */
export function substituteCombined(
  current: Credit[],
  combinedId: string,
  pieces: { artistId: string; name: string; joinPhrase: string; role?: string }[],
): Credit[] {
  const out: CreditDraft[] = [];
  for (const c of current) {
    if (c.artistId !== combinedId) {
      out.push(c);
      continue;
    }
    for (const [i, p] of pieces.entries()) {
      out.push({
        artistId: p.artistId,
        name: p.name,
        // "A feat. B": B stays featured; the rest take the combined role.
        role: p.role === "featured" ? "featured" : c.role,
        joinPhrase: i === pieces.length - 1 ? c.joinPhrase : p.joinPhrase,
      });
    }
  }
  // A piece already credited in the same role keeps its first position, and
  // other credits for a piece (e.g. listed again as featured) are dropped:
  // the split credits them in the combined artist's place.
  const pieceIds = new Set(pieces.map((p) => p.artistId));
  const role = current.find((c) => c.artistId === combinedId)?.role;
  const pieceRole = new Map(pieces.map((p) => [p.artistId, p.role === "featured" ? "featured" : role]));
  const cleaned = out.filter((c) => !pieceIds.has(c.artistId) || c.role === pieceRole.get(c.artistId));
  const list = dedupeCredits(cleaned);
  // The last credit ends the string; the rest keep their phrases.
  return withJoinPhrases(
    list.map((c, i) => (i === list.length - 1 ? { ...c, joinPhrase: "" } : c)),
  );
}
