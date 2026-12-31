import { namesake, sameName } from "./names";

describe("sameName", () => {
  it.each([
    ["Käse", " KÄSE "],
    ["Käse", "Ka\u0308se"],
    ["Rote  Bete", "rote\u00A0bete"],
    ["Süße Soße", "SÜSSE SOSSE"],
    ["Mais", "Ma\u200Bis"],
    ["Kidney Bohnen", "Kidney \u200B bohnen\t"],
  ])("takes %j and %j for the same", (one, other) => {
    expect(sameName(one)).toBe(sameName(other));
  });

  it.each([
    ["Käse", "Kase"],
    ["Rote Bete", "Rotebete"],
    ["Ei", "Eier"],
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
