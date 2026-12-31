import { cleanName, namesake, sameName } from "./names";

const [ZWSP, ZWNJ, ZWJ, COLOUR, KEYCAP] = ["\u200B", "\u200C", "\u200D", "\uFE0F", "\u20E3"];

/** Letters as the invisible tag characters that spell a flag's region, with the closing one. */
const tags = (text: string) => [...text].map((letter) => String.fromCodePoint(0xe0000 + letter.charCodeAt(0))).join("") + "\u{E007F}";

// The examples of the backend's own tests, in `test/unit/interactor/test_names.py`.
describe("cleanName", () => {
  it.each(["ben", "Anna-Lena O'Neil", "Käse", "王小明", "محمد", "नेहा", "Zoë 2", "<b>"])("keeps %j", (name) => {
    expect(cleanName(name)).toBe(name);
  });

  it.each([" ben  b ", "\tben\r\nb\n", "ben\u00A0\u2003b", "ben\u2028b", "ben\u001Cb", "ben\u0085b", ` ${ZWSP} ben ${ZWSP} b ${ZWSP}`])(
    "leaves one space between words in %j", (name) => {
      expect(cleanName(name)).toBe("ben b");
    });

  it.each(["Ka\u0308se", `Ka${ZWSP}\u0308se`])("writes an umlaut one way in %j", (name) => {
    expect(cleanName(name)).toBe("K\u00E4se");
  });

  it("drops what nobody sees", () => {
    const blanks = "\u2800\u3164\u115F\u1160\uFFA0\u034F\u17B4\u17B5\u180B\u180C\u180D\u180F\uFE00\uFE0E\uFE0F\u{E0100}\u{E01EF}";
    const separators = "\t\n\v\f\r\u001C\u001D\u001E\u001F\u0085";
    const invisible = [...blanks];
    for (let code = 0; code <= 0x10ffff; code++) {
      const character = String.fromCodePoint(code);
      if (/[\p{Cc}\p{Cf}\p{Cs}]/u.test(character) && !separators.includes(character)) invisible.push(character);
    }
    expect(invisible.length).toBeGreaterThan(2000);
    expect(invisible.filter((character) => cleanName(`b${character}en${character}`) !== "ben")).toEqual([]);
  });

  it.each(["   ", ZWSP, ` ${ZWSP}\u3164 `, "\u2800", ZWJ, COLOUR, "\u202E\u202C", tags("gbsct")])("leaves nothing of %j", (name) => {
    expect(cleanName(name)).toBe("");
  });

  it.each([
    "🧀", "🇩🇪", `❤${COLOUR}`, "❤\uFE0E", "👍🏽", `1${COLOUR}${KEYCAP}`, `👩${ZWJ}🚀`, `👩🏽${ZWJ}🚀`, `👨${ZWJ}👩${ZWJ}👧${ZWJ}👦`,
    `❤${COLOUR}${ZWJ}🔥`, `🕵🏽${ZWJ}♂${COLOUR}`, `🏳${COLOUR}${ZWJ}⚧${COLOUR}`, `🐈${ZWJ}⬛`, `🙂${ZWJ}↔${COLOUR}`,
    `🏃🏽${ZWJ}♀${COLOUR}${ZWJ}➡${COLOUR}`, `🏴${tags("gbsct")}`,
  ])("keeps the emoji %s whole", (emoji) => {
    for (const name of [emoji, `ben${emoji}`, `${emoji} ben`, emoji + emoji]) expect(cleanName(name)).toBe(name);
  });

  it.each([
    [`b${ZWJ}en`, "ben"],
    [`b${ZWNJ}en`, "ben"],
    [`ben${COLOUR}`, "ben"],
    [`b${tags("x")}en`, "ben"],
    [`1${COLOUR}`, "1"],
    [`👩${ZWJ}`, "👩"],
    [`${ZWJ}👩`, "👩"],
    [`👩${ZWJ}ben`, "👩ben"],
    [`👩${ZWJ}${ZWJ}🚀`, "👩🚀"],
    [`❤${COLOUR}${COLOUR}`, `❤${COLOUR}`],
    // A flag that never closes.
    [`🏴${tags("gbsct").slice(0, -2)}`, "🏴"],
  ])("drops what holds an emoji together anywhere else: %j", (name, cleaned) => {
    expect(cleanName(name)).toBe(cleaned);
  });
});

describe("sameName", () => {
  it.each([
    ["Käse", " KÄSE "],
    ["Käse", "Ka\u0308se"],
    ["Rote  Bete", "rote\u00A0bete"],
    ["Süße Soße", "SÜSSE SOSSE"],
    ["süße", "SÜẞE"],
    ["Raclette  Käse", "raclette käse"],
    ["Käse", "käse\u00A0"],
    ["Käse 🧀", "KÄSE\u200D 🧀\u200D"],
    ["Mais", "Ma\u200Bis"],
    ["Kidney Bohnen", "Kidney \u200B bohnen\t"],
  ])("takes %j and %j for the same", (one, other) => {
    expect(sameName(one)).toBe(sameName(other));
  });

  it.each([
    ["Käse", "Kase"],
    ["Rote Bete", "Rotebete"],
    ["Ei", "Eier"],
    ["Peynirli", "Peynırlı"],
    ["Käse 👩\u200D🚀", "Käse 👩🚀"],
  ])("keeps %j and %j apart", (one, other) => {
    expect(sameName(one)).not.toBe(sameName(other));
  });

  it.each([null, "", "  ", "\u200B", "\u2800"])("has no key for %j", (name) => {
    expect(sameName(name)).toBeNull();
  });
});

describe("namesake", () => {
  const gone = { id: 1, name: "Olives", available: false };
  const there = { id: 2, name: "olives ", available: true };
  const nameless = { id: 3, name: null, available: true };

  it("finds the one that has the name, unavailable or not", () => {
    expect(namesake("OLIVES", [nameless, gone])).toBe(gone);
    expect(namesake("Olive", [nameless, gone])).toBeNull();
  });

  it("prefers one in stock", () => {
    expect(namesake("Olives", [gone, there])).toBe(there);
  });

  it("finds nothing for an empty name, not even a nameless ingredient", () => {
    expect(namesake(" ", [nameless])).toBeNull();
  });

  it("knows names of things that never run out", () => {
    const grilled = { id: 1, name: "Grilled" };
    expect(namesake("grilled", [grilled])).toBe(grilled);
  });
});
