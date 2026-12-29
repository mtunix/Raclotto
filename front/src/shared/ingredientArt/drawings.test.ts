import { type Drawing, GRID } from "./drawing";
import * as animals from "./drawings/animals";
import * as fruit from "./drawings/fruit";
import { neutralFills, neutralSauces } from "./drawings/neutral";
import * as pantry from "./drawings/pantry";
import * as sauces from "./drawings/sauces";
import * as vegetables from "./drawings/vegetables";
import { fold } from "./foodNames";
import { FOODS, SAUCES } from "./foods";
import { outlinesOf } from "./path";

const DRAWINGS = Object.entries({ ...vegetables, ...fruit, ...animals, ...pantry, ...sauces }).concat(
    [...neutralFills, ...neutralSauces].map((draw, i) => [`neutral ${i}`, draw]),
);
const NUMBERS = { M: 2, L: 2, Q: 4, C: 6, Z: 0 };

describe.each(DRAWINGS)("the drawing %s", (_, draw) => {
    const drawing = draw();

    it("has few pieces, each of them painted", () => {
        expect(drawing.length).toBeGreaterThanOrEqual(3);
        // The stage paints them on phones.
        expect(drawing.length).toBeLessThanOrEqual(26);
        for (const { fill, stroke, strokeWidth } of drawing) expect(fill ?? (stroke && strokeWidth)).toBeTruthy();
    });

    it("consists of paths that a browser and a canvas can parse", () => {
        for (const { d } of drawing) {
            expect(d).toMatch(/^M/);
            for (const [part, command] of d.matchAll(/([A-Za-z])[^A-Za-z]*/g)) {
                expect(Object.keys(NUMBERS)).toContain(command);
                const numbers = part.slice(1).trim().split(/[\s,]+/).filter(Boolean);
                expect(numbers.every((number) => Number.isFinite(Number(number)))).toBe(true);
                const perCurve = NUMBERS[command as keyof typeof NUMBERS];
                expect(perCurve === 0 ? numbers.length : numbers.length % perCurve).toBe(0);
            }
        }
    });

    it("stays on its grid, with its strokes", () => {
        for (const { d, stroke, strokeWidth = 0 } of drawing) {
            const reach = stroke ? strokeWidth / 2 : 0;
            const along = outlinesOf(d).flat(2);
            expect(Math.min(...along) - reach).toBeGreaterThanOrEqual(0);
            expect(Math.max(...along) + reach).toBeLessThanOrEqual(GRID);
        }
    });
});

it("marks every picture of meat, fish, egg, milk and honey as one", () => {
    const ofAnimals = new Set<() => Drawing>(Object.values(animals));
    for (const { art, of, colours = {}, sauce, plantBased } of [...FOODS, ...SAUCES]) {
        expect([art, ...Object.values(colours)].some((drawing) => ofAnimals.has(drawing)) && !of).toBe(false);
        expect([sauce, plantBased].some((drawing) => drawing && ofAnimals.has(drawing))).toBe(false);
    }
});

it("gives every drawing a name to be found by", () => {
    const found = new Set([...FOODS, ...SAUCES].flatMap(({ art, colours = {}, sauce, plantBased }) => [art, ...Object.values(colours), sauce, plantBased]));
    const drawings = Object.entries({ ...vegetables, ...fruit, ...animals, ...pantry, ...sauces });
    expect(drawings.filter(([, drawing]) => !found.has(drawing)).map(([name]) => name)).toEqual([]);
});

it("lists no name of a food twice, except where a word means both", () => {
    const foods = new Map<string, number>();
    for (const { words } of [...FOODS, ...SAUCES]) {
        const names = words.split(", ").flatMap((entry) => {
            const [stem, ...endings] = entry.replace(/^[-=]/, "").split("/");
            return ["", ...endings].map((ending) => fold(stem + ending).replaceAll(" ", ""));
        });
        for (const name of new Set(names)) foods.set(name, (foods.get(name) ?? 0) + 1);
    }
    const twice = [...foods].filter(([, count]) => count > 1).map(([name]) => name);
    expect(twice.sort()).toEqual(["peperoni", "pepperoni"]);
});
