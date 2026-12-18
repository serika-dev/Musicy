import { describe, expect, test } from "bun:test";
import {
  creditDisplay,
  creditsFromLegacy,
  creditsFromTags,
  defaultJoinPhrases,
  leadCredit,
  looksCombined,
  splitArtistString,
  splitTitleFeaturing,
  withJoinPhrases,
} from "../src/lib/artist-credits";

const names = (c: { name: string }[]) => c.map((x) => x.name);
const display = (c: { name: string; joinPhrase: string }[]) => creditDisplay(c);

describe("splitArtistString", () => {
  test("feat. makes the rest featured", () => {
    const c = splitArtistString("A feat. B");
    expect(c).toEqual([
      { name: "A", role: "primary", joinPhrase: " feat. " },
      { name: "B", role: "featured", joinPhrase: "" },
    ]);
  });

  test("ft. / featuring / (feat. ...) keep their own wording", () => {
    expect(display(splitArtistString("A ft. B"))).toBe("A ft. B");
    expect(display(splitArtistString("A featuring B & C"))).toBe("A featuring B & C");
    const paren = splitArtistString("A (feat. B & C)");
    expect(names(paren)).toEqual(["A", "B", "C"]);
    expect(paren.map((c) => c.role)).toEqual(["primary", "featured", "featured"]);
    expect(display(paren)).toBe("A (feat. B & C)");
  });

  test("lists keep order and separators", () => {
    const c = splitArtistString("Snoop Dogg, Ado, Tori Kelly & Satoshi Fujihara");
    expect(names(c)).toEqual(["Snoop Dogg", "Ado", "Tori Kelly", "Satoshi Fujihara"]);
    expect(c.every((x) => x.role === "primary")).toBe(true);
    expect(c.map((x) => x.joinPhrase)).toEqual([", ", ", ", " & ", ""]);
  });

  test("x, slash and semicolon separators", () => {
    expect(names(splitArtistString("A x B"))).toEqual(["A", "B"]);
    expect(names(splitArtistString("A / B"))).toEqual(["A", "B"]);
    // Machine separators get readable default phrases.
    expect(display(splitArtistString("A;B;C"))).toBe("A, B & C");
  });

  test("built-in names with separators stay whole", () => {
    expect(names(splitArtistString("Earth, Wind & Fire"))).toEqual(["Earth, Wind & Fire"]);
    expect(names(splitArtistString("Simon & Garfunkel"))).toEqual(["Simon & Garfunkel"]);
    expect(names(splitArtistString("Tyler, the Creator"))).toEqual(["Tyler, the Creator"]);
  });

  test("library names (isKnown) stay whole, even inside a list", () => {
    const isKnown = (n: string) => ["aiobahn +81", "powfu & friends"].includes(n.toLowerCase());
    expect(names(splitArtistString("Aiobahn +81, DEMONDICE", { isKnown }))).toEqual([
      "Aiobahn +81",
      "DEMONDICE",
    ]);
    expect(names(splitArtistString("Powfu & Friends", { isKnown }))).toEqual(["Powfu & Friends"]);
    expect(names(splitArtistString("Earth, Wind & Fire & Someone"))).toEqual([
      "Earth, Wind & Fire",
      "Someone",
    ]);
    expect(names(splitArtistString("Tyler, the Creator feat. Kali Uchis"))).toEqual([
      "Tyler, the Creator",
      "Kali Uchis",
    ]);
  });

  test("unknown combined names split", () => {
    expect(names(splitArtistString("Powfu & beabadoobee"))).toEqual(["Powfu", "beabadoobee"]);
  });

  test("duplicates and blanks are dropped", () => {
    expect(names(splitArtistString("A & A, "))).toEqual(["A"]);
    expect(splitArtistString("   ")).toEqual([]);
  });
});

describe("join phrases and display", () => {
  test("defaults", () => {
    expect(defaultJoinPhrases(["primary"])).toEqual([""]);
    expect(defaultJoinPhrases(["primary", "primary"])).toEqual([" & ", ""]);
    expect(defaultJoinPhrases(["primary", "primary", "primary"])).toEqual([", ", " & ", ""]);
    expect(defaultJoinPhrases(["primary", "featured"])).toEqual([" feat. ", ""]);
    expect(defaultJoinPhrases(["primary", "primary", "featured", "featured"])).toEqual([
      " & ",
      " feat. ",
      " & ",
      "",
    ]);
  });

  test("explicit phrases are kept exactly, the last one is cleared", () => {
    const c = withJoinPhrases([
      { name: "A", role: "primary", joinPhrase: " x " },
      { name: "B", role: "primary", joinPhrase: " & " },
    ]);
    expect(c.map((x) => x.joinPhrase)).toEqual([" x ", ""]);
  });

  test("lead credit is the first primary", () => {
    expect(leadCredit([{ role: "featured" }, { role: "primary", id: 2 }])).toEqual({
      role: "primary",
      id: 2,
    });
    expect(leadCredit([{ role: "remixer", id: 1 }])).toEqual({ role: "remixer", id: 1 });
  });

  test("legacy artist + featured list becomes ordered credits", () => {
    const c = creditsFromLegacy({ id: "1", name: "A" }, [
      { id: "2", name: "B" },
      { id: "1", name: "A" },
    ]);
    expect(c.map((x) => [x.artist.name, x.role, x.joinPhrase])).toEqual([
      ["A", "primary", " feat. "],
      ["B", "featured", ""],
    ]);
  });
});

describe("tags to credits", () => {
  test("two ARTIST fields: two primaries in order", () => {
    const c = creditsFromTags({ artists: ["A", "B"], artist: "A" });
    expect(c).toEqual([
      { name: "A", role: "primary", joinPhrase: " & " },
      { name: "B", role: "primary", joinPhrase: "" },
    ]);
  });

  test("ARTISTS plus a display string keeps the string's roles", () => {
    const c = creditsFromTags({ artists: ["A", "B"], artist: "A feat. B" });
    expect(c.map((x) => x.role)).toEqual(["primary", "featured"]);
  });

  test("single feat. string", () => {
    expect(creditsFromTags({ artists: ["A feat. B"], artist: "A feat. B" })).toEqual([
      { name: "A", role: "primary", joinPhrase: " feat. " },
      { name: "B", role: "featured", joinPhrase: "" },
    ]);
  });

  test("band name stays one artist", () => {
    expect(names(creditsFromTags({ artist: "Earth, Wind & Fire" }))).toEqual(["Earth, Wind & Fire"]);
  });

  test("featured artists in the title are added", () => {
    const c = creditsFromTags({ artist: "A", title: "Song (feat. B & C)" });
    expect(names(c)).toEqual(["A", "B", "C"]);
    expect(display(c)).toBe("A feat. B & C");
    // Already credited: not added twice.
    expect(names(creditsFromTags({ artist: "A feat. B", title: "Song (feat. B)" }))).toEqual([
      "A",
      "B",
    ]);
    // Can be turned off.
    expect(names(creditsFromTags({ artist: "A", title: "Song (feat. B)" }, { titleFeaturing: false }))).toEqual([
      "A",
    ]);
  });

  test("title featuring parse", () => {
    expect(splitTitleFeaturing("Song (feat. X)")).toEqual({ title: "Song", featured: ["X"] });
    expect(splitTitleFeaturing("Song [ft. X, Y]")).toEqual({ title: "Song", featured: ["X", "Y"] });
    expect(splitTitleFeaturing("Song feat. X")).toEqual({ title: "Song", featured: ["X"] });
    expect(splitTitleFeaturing("Feather")).toEqual({ title: "Feather", featured: [] });
  });
});

describe("looksCombined", () => {
  test("flags collab-looking names, not known bands", () => {
    expect(looksCombined("Powfu & beabadoobee")).toBe(true);
    expect(looksCombined("Aiobahn +81, DEMONDICE")).toBe(true);
    expect(looksCombined("A feat. B")).toBe(true);
    expect(looksCombined("A x B")).toBe(true);
    expect(looksCombined("Earth, Wind & Fire")).toBe(false);
    expect(looksCombined("Ado")).toBe(false);
  });
});
