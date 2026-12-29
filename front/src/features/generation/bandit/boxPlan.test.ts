import { type Place, planBox } from "./boxPlan";

/** The page's column on phones of 320 to 430 px, and on a desktop. */
const COLUMNS = [288, 328, 358, 398, 660];
const boxes = COLUMNS.flatMap((width) => Array.from({ length: 24 }, (_, i) => [width, i + 1] as const));
const plan = (width: number, count: number) => planBox(width, count);
const reelsOf = (width: number, count: number) => plan(width, count).rows.flatMap(({ reels }) => reels);
const overlap = (a: Place, b: Place) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

it.each(boxes)("fits a column %i px wide with %i reels, and nothing lies on anything else", (width, count) => {
    const { rows, button, lever, slot, height, left, right } = plan(width, count);
    const places = [...rows.flatMap(({ reels, gaps }) => [...reels, ...gaps]), button];
    expect(reelsOf(width, count)).toHaveLength(count);
    places.forEach((place, i) => {
        expect(place.x).toBeGreaterThan(left);
        expect(place.x + place.width).toBeLessThan(right);
        expect(places.slice(i + 1).filter((other) => overlap(place, other))).toEqual([]);
    });
    expect(lever.x + lever.width).toBeLessThanOrEqual(right);
    expect(slot).toBeGreaterThan(button.y + button.height);
    expect(slot).toBeLessThan(height);
});

it("leaves room for a name in every reel, and for a finger on the lever and the button", () => {
    for (const [width, count] of boxes) {
        const { low, lever, button } = plan(width, count);
        for (const reel of reelsOf(width, count)) expect(reel.width).toBeGreaterThanOrEqual(low ? 105 : 68);
        expect(Math.min(lever.width, lever.height, button.height)).toBeGreaterThanOrEqual(44);
        expect(button.width).toBeGreaterThanOrEqual(190);
    }
});

it("stands four reels two by two, and fills the place a row leaves empty", () => {
    expect(plan(358, 4).rows.map(({ reels }) => reels.length)).toEqual([2, 2]);
    for (const [width, count] of boxes) {
        const { rows } = plan(width, count);
        const size = Math.max(...rows.map(({ reels }) => reels.length));
        for (const { reels, gaps } of rows) if (reels.length < size) expect(gaps).toHaveLength(size - reels.length);
    }
    expect(plan(358, 5).rows[1].gaps[0].filler).not.toBe(plan(358, 7).rows[3].gaps[0].filler);
});

// Between the app bar and the tab bar.
const BARS = 57 + 57;

it("keeps the sign, all reels and the button on a phone's screen", () => {
    const shown = (width: number, count: number) => {
        const { lid, button } = plan(width, count);
        return button.y + button.height - lid;
    };
    for (let count = 1; count <= 19; count++) expect(shown(358, count)).toBeLessThan(844 - BARS - 50);
    for (let count = 1; count <= 12; count++) expect(shown(328, count)).toBeLessThan(740 - BARS - 50);
});

it("gets lower rows the more there are", () => {
    const heights = [8, 10, 12, 16, 19].map((count) => plan(358, count).rows[0].height);
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
    expect(heights.at(-1)).toBe(46);
});
