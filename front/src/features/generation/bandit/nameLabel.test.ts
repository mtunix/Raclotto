import { planBox } from "./boxPlan";
import { labelOf } from "./nameLabel";

/** The machine in a column of a phone 320 and 390 px wide. */
const [SMALL, USUAL] = [288, 358];
const COUNTS = [3, 8, 19];
const label = (name: string, width: number, count: number) => labelOf(name, planBox(width, count));
const lines = (name: string, width: number, count: number) => label(name, width, count).text.split(/\u00ad|\s|(?<=-)/);

it("breaks a word too wide for a line between its syllables", () => {
    expect(lines("Knoblauchsoße", USUAL, 3)).toEqual(["Knoblauch", "soße"]);
    expect(lines("Preiselbeeren", SMALL, 3)).toEqual(["Preisel", "beeren"]);
    expect(lines("Knoblauch-Kräuter-Frischkäse", SMALL, 3)).toEqual(["Knob", "lauch-", "Kräuter-", "Frisch", "käse"]);
});

it("leaves a word whole that fits", () => {
    expect(label("Preiselbeeren", USUAL, 3).text).toBe("Preiselbeeren");
    expect(label("Knoblauchsoße", 700, 3).text).toBe("Knoblauchsoße");
});

it.each(["Knoblauchsoße", "Knoblauch-Kräuter-Frischkäse", "Worcestershiresauce", "Kapuzinerkresseblüten", "Tzatzikidressing", "Чесночныйсоус", "Pfffffffffffffe", "x".repeat(100)])(
    "never leaves fewer than three letters of %s on a line",
    (name) => {
        for (const width of [SMALL, USUAL]) {
            for (const count of COUNTS) {
                const { text } = label(name, width, count);
                expect(text.replaceAll("\u00ad", "")).toBe(name);
                expect(Math.min(...lines(name, width, count).filter(Boolean).map((line) => line.length))).toBeGreaterThanOrEqual(3);
            }
        }
    },
);

it("breaks no emoji and no accent off its letter", () => {
    expect(label("👩‍🌾👩‍🌾👩‍🌾👩‍🌾👩‍🌾", SMALL, 3).text).not.toContain("\u00ad");
    expect(label("e\u0301".repeat(12), SMALL, 3).text).not.toContain("\u00ad\u0301");
});

it("knows which names a reel cuts short", () => {
    expect(label("Kräuterbutter", USUAL, 19).whole).toBe(true);
    expect(label("Preiselbeer-Meerrettich-Sahnesoße", USUAL, 8).whole).toBe(true);
    expect(label("Preiselbeer-Meerrettich-Sahnesoße", SMALL, 8).whole).toBe(false);
    expect(label("Knoblauch-Kräuter-Frischkäse", SMALL, 8).whole).toBe(false);
    expect(label("x".repeat(100), USUAL, 3).whole).toBe(false);
});

it("is as large as lets the widest word stay whole, and small where three lines have little room", () => {
    expect(label("Lauch", USUAL, 3).size).toBe(15);
    expect(label("Raclettekäse", USUAL, 3).size).toBeCloseTo(13, 0);
    expect(label("Knoblauch-Kräuter-Frischkäse", USUAL, 8).size).toBe(14);
    expect(label("Knoblauch-Kräuter-Frischkäse", USUAL, 19).size).toBe(12);
});
