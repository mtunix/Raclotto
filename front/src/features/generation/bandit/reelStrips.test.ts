import { ingredientsForUser } from "../../../lib/api/__fixtures__/backendResponses";
import { cellsOf, dealReels, fitsReel, OVERRUN, reelLayout } from "./reelStrips";

const [potato, pork, aioli, leek] = ingredientsForUser;
const pantry = Array.from({ length: 40 }, (_, id) => ({ ...potato, id, name: `Ingredient ${id}` }));
const ids = (cells: { id: number }[]) => cells.map(({ id }) => id);

it("deals every ingredient to one of the reels, and nothing else", () => {
    for (const count of [1, 3, 5, 19]) {
        const reels = dealReels(pantry, count);
        expect(reels).toHaveLength(count);
        expect(new Set(reels.flatMap(({ strip }) => ids([...strip])))).toEqual(new Set(ids(pantry)));
    }
});

it("fills a strip from a single ingredient, and leaves it empty without any", () => {
    expect(new Set(ids([...dealReels([potato], 2)[0].strip]))).toEqual(new Set([potato.id]));
    expect(dealReels([], 2)).toEqual([{ strip: [] }, { strip: [] }]);
    expect(cellsOf({ strip: [] })).toEqual([]);
});

it("repeats the strip's start below its end, so it turns without a seam", () => {
    const strip = pantry.slice(0, 10);
    const cells = cellsOf({ strip });
    expect(cells).toHaveLength(10 + OVERRUN);
    expect(cells.slice(10)).toEqual(strip.slice(0, OVERRUN));
});

it("puts the drawn ingredient into its cell wherever that repeats", () => {
    const cells = cellsOf({ strip: pantry.slice(0, 10), stop: { at: 2, ingredient: leek } });
    expect(ids(cells).flatMap((id, cell) => (id === leek.id ? [cell] : []))).toEqual(expect.arrayContaining([2, 12]));
    expect(cells[2]).toBe(leek);
    expect(cells[12]).toBe(leek);

    // The last position shows the strip's first cell.
    expect(cellsOf({ strip: pantry.slice(0, 10), stop: { at: 10, ingredient: aioli } })[10]).toBe(aioli);
});

it("shows what was drawn once, not again right above or below", () => {
    const cells = cellsOf({ strip: [potato, pork, aioli, leek], stop: { at: 2, ingredient: pork } });
    expect(cells.slice(0, 4)).toEqual([potato, aioli, pork, leek]);
});

it("keeps names wide enough to read on a phone", () => {
    for (let count = 1; count <= 19; count++) {
        const { narrow, low } = reelLayout(count);
        expect(narrow).toBeLessThanOrEqual(low ? 2 : 3);
    }
});

it("knows which names a low reel cuts short", () => {
    expect(fitsReel("Kräuterbutter", 19)).toBe(true);
    expect(fitsReel("Preiselbeer-Meerrettich-Sahnesoße", 5)).toBe(true);
    expect(fitsReel("Preiselbeer-Meerrettich-Sahnesoße", 8)).toBe(false);
    expect(fitsReel("x".repeat(100), 3)).toBe(false);
});
