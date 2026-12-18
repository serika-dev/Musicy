import { describe, expect, test } from "bun:test";
import { creditDisplay } from "../src/lib/artist-credits";
import {
  applyCreditOps,
  type Credit,
  type CreditDraft,
  substituteCombined,
} from "../src/lib/credit-patch";
import { isStale } from "../src/lib/credits-pure";

// No join phrase: the defaults decide it.
const c = (artistId: string, role = "primary"): CreditDraft => ({
  artistId,
  name: artistId,
  role,
});
const ids = (l: Credit[]) => l.map((x) => x.artistId);
const show = (l: Credit[]) => creditDisplay(l);

describe("applyCreditOps", () => {
  test("replace keeps the exact order given (STRANGER THAN HEAVEN)", () => {
    const out = applyCreditOps(applyCreditOps([], { replace: [c("Ado"), c("Snoop Dogg")] }), {
      replace: ["Snoop Dogg", "Ado", "Tori Kelly", "Satoshi Fujihara"].map((n) => ({
        artistId: n,
        name: n,
        role: "primary",
      })),
    });
    expect(ids(out)).toEqual(["Snoop Dogg", "Ado", "Tori Kelly", "Satoshi Fujihara"]);
    expect(show(out)).toBe("Snoop Dogg, Ado, Tori Kelly & Satoshi Fujihara");
  });

  test("explicit join phrases in a replace are kept", () => {
    const out = applyCreditOps([], {
      replace: [
        { artistId: "A", name: "A", role: "primary", joinPhrase: " x " },
        { artistId: "B", name: "B", role: "primary" },
      ],
    });
    expect(show(out)).toBe("A x B");
  });

  test("add appends or inserts, recomputing default phrases", () => {
    const start = applyCreditOps([], { replace: [c("A"), c("B")] });
    expect(show(start)).toBe("A & B");
    const appended = applyCreditOps(start, { add: [{ artistId: "C", name: "C", role: "primary" }] });
    expect(show(appended)).toBe("A, B & C");
    const inserted = applyCreditOps(start, {
      add: [{ artistId: "Z", name: "Z", role: "primary", position: 0 }],
    });
    expect(ids(inserted)).toEqual(["Z", "A", "B"]);
    const feat = applyCreditOps(start, { add: [{ artistId: "F", name: "F", role: "featured" }] });
    expect(show(feat)).toBe("A & B feat. F");
  });

  test("custom phrases survive add/remove", () => {
    const start = applyCreditOps([], {
      replace: [
        { artistId: "A", name: "A", role: "primary", joinPhrase: " x " },
        { artistId: "B", name: "B", role: "primary" },
      ],
    });
    const out = applyCreditOps(start, { add: [{ artistId: "C", name: "C", role: "featured", joinPhrase: "" }] });
    expect(out.map((x) => x.joinPhrase)).toEqual([" x ", "", ""]);
  });

  test("remove drops matching credits; duplicates are ignored on add", () => {
    const start = applyCreditOps([], { replace: [c("A"), c("B"), c("C")] });
    expect(show(applyCreditOps(start, { remove: [{ artistId: "B" }] }))).toBe("A & C");
    expect(applyCreditOps(start, { add: [{ artistId: "A", name: "A", role: "primary" }] })).toBe(start);
  });

  test("lead replaces the first primary; featured replaces featured", () => {
    const start = applyCreditOps([], {
      replace: [c("A"), c("B"), { artistId: "F", name: "F", role: "featured" }],
    });
    const led = applyCreditOps(start, { lead: { artistId: "X", name: "X", role: "primary" } });
    expect(ids(led)).toEqual(["X", "B", "F"]);
    const feats = applyCreditOps(start, {
      featured: [
        { artistId: "G", name: "G", role: "featured" },
        { artistId: "H", name: "H", role: "featured" },
      ],
    });
    expect(show(feats)).toBe("A & B feat. G & H");
  });
});

describe("substituteCombined (split_artist)", () => {
  test("pieces take the combined artist's place, role and trailing phrase", () => {
    const before: Credit[] = [
      { artistId: "combo", name: "Powfu & beabadoobee", role: "primary", joinPhrase: " feat. " },
      { artistId: "X", name: "X", role: "featured", joinPhrase: "" },
    ];
    const out = substituteCombined(before, "combo", [
      { artistId: "powfu", name: "Powfu", joinPhrase: " & " },
      { artistId: "bea", name: "beabadoobee", joinPhrase: "" },
    ]);
    expect(ids(out)).toEqual(["powfu", "bea", "X"]);
    expect(out.map((x) => x.role)).toEqual(["primary", "primary", "featured"]);
    expect(show(out)).toBe("Powfu & beabadoobee feat. X");
  });

  test("a piece already credited is not duplicated", () => {
    const out = substituteCombined(
      [
        { artistId: "ado", name: "Ado", role: "primary", joinPhrase: " & " },
        { artistId: "combo", name: "Ado & Miku", role: "primary", joinPhrase: "" },
      ],
      "combo",
      [
        { artistId: "ado", name: "Ado", joinPhrase: " & " },
        { artistId: "miku", name: "Miku", joinPhrase: "" },
      ],
    );
    expect(ids(out)).toEqual(["ado", "miku"]);
  });
});

test("STRANGER THAN HEAVEN: combined lead + the same four as featured", () => {
  const before: Credit[] = [
    { artistId: "combo", name: "Snoop Dogg, Ado, Tori Kelly & Satoshi Fujihara", role: "primary", joinPhrase: " feat. " },
    { artistId: "ado", name: "Ado", role: "featured", joinPhrase: ", " },
    { artistId: "sat", name: "Satoshi Fujihara", role: "featured", joinPhrase: ", " },
    { artistId: "snoop", name: "Snoop Dogg", role: "featured", joinPhrase: " & " },
    { artistId: "tori", name: "Tori Kelly", role: "featured", joinPhrase: "" },
  ];
  const out = substituteCombined(before, "combo", [
    { artistId: "snoop", name: "Snoop Dogg", joinPhrase: ", " },
    { artistId: "ado", name: "Ado", joinPhrase: ", " },
    { artistId: "tori", name: "Tori Kelly", joinPhrase: " & " },
    { artistId: "sat", name: "Satoshi Fujihara", joinPhrase: "" },
  ]);
  expect(ids(out)).toEqual(["snoop", "ado", "tori", "sat"]);
  expect(out.every((c) => c.role === "primary")).toBe(true);
  expect(show(out)).toBe("Snoop Dogg, Ado, Tori Kelly & Satoshi Fujihara");
});

test("split keeps feat. pieces featured; add promotes featured to primary", () => {
  const out = substituteCombined(
    [{ artistId: "combo", name: "MC Virgins feat. Wonder", role: "primary", joinPhrase: "" }],
    "combo",
    [
      { artistId: "mc", name: "MC Virgins", joinPhrase: " feat. ", role: "primary" },
      { artistId: "w", name: "Wonder", joinPhrase: "", role: "featured" },
    ],
  );
  expect(out.map((c) => c.role)).toEqual(["primary", "featured"]);
  expect(show(out)).toBe("MC Virgins feat. Wonder");
  const start = applyCreditOps([], {
    replace: [{ artistId: "ado", name: "Ado", role: "primary" }, { artistId: "tak", name: "Tak", role: "featured" }],
  });
  const promoted = applyCreditOps(start, { add: [{ artistId: "tak", name: "Tak", role: "primary" }] });
  expect(promoted.map((c) => `${c.artistId}:${c.role}`)).toEqual(["ado:primary", "tak:primary"]);
  expect(show(promoted)).toBe("Ado & Tak");
});

describe("isStale (409 on stale saves)", () => {
  const now = new Date("2026-12-18T10:00:00.123Z");
  test("no expected version: not stale (old clients)", () => {
    expect(isStale(now, undefined)).toBe(false);
    expect(isStale(now, null)).toBe(false);
  });
  test("same version is fresh, any other is stale", () => {
    expect(isStale(now, "2026-12-18T10:00:00.123Z")).toBe(false);
    expect(isStale(now, now.getTime())).toBe(false);
    expect(isStale(now, "2026-12-18T09:59:59.000Z")).toBe(true);
    expect(isStale(now, "not a date")).toBe(true);
  });
});
