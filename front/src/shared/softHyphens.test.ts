import { softHyphenated } from "./softHyphens";

const pieces = (name: string) => softHyphenated(name).split("\u00ad");

it("lets a word break between its syllables, each word of a name for itself", () => {
    expect(pieces("Knoblauchsoße")).toEqual(["Knob", "lauch", "soße"]);
    expect(pieces("Preiselbeeren")).toEqual(["Prei", "sel", "bee", "ren"]);
    expect(pieces("Rote Zwiebel-Marmelade")).toEqual(["Rote Zwie", "bel-Mar", "me", "lade"]);
});

it("leaves short words and everything but letters alone", () => {
    for (const name of ["Ei", "Käse", "Brie", "7-Up", "👩‍🌾👩‍🌾👩‍🌾", "е\u0301".repeat(12), ""]) expect(softHyphenated(name)).toBe(name);
});

it("never changes what is read", () => {
    for (const name of ["Worcestershiresauce", "Чесночныйсоус", "Knoblauch-Kräuter-Frischkäse"]) {
        expect(softHyphenated(name).replaceAll("\u00ad", "")).toBe(name);
    }
});
