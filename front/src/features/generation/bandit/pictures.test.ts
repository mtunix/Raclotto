import { ingredientsForUser } from "../../../lib/api/__fixtures__/backendResponses";
import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { boundsOf } from "../../../shared/ingredientArt/path";
import { CAT_LOOKS, DOG_LOOKS } from "./art/cast";
import { capsOf } from "./art/box";
import { BLUE, KRAFT } from "./art/papers";
import { planBox } from "./boxPlan";
import type { Job } from "./paintShop";
import { SMEARS, castOf, picturesFor } from "./pictures";

const COLUMNS = [288, 358, 398, 559, 660];
const COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 14, 15, 19];

/** All a machine of `count` reels may show in a column of this width. */
function jobsFor(width: number, count: number, night: boolean): Job[] {
    const plan = planBox(width, count);
    const pictures = picturesFor(plan, night);
    const caps = capsOf(plan, castOf(plan).cat.paws);
    const boxes = [false, true].flatMap((gold) => [pictures.back(gold), pictures.sign(caps, gold), pictures.foot(gold), ...plan.rows.map((row) => pictures.row(row, gold))]);
    return [
        ...boxes,
        pictures.lights(caps, 0), pictures.lights(caps, 1),
        pictures.mount, pictures.spoon, pictures.band, pictures.card, pictures.button("#F6BE34"),
        ...plan.rows.flatMap(({ reels }) => reels.map(pictures.frame)),
        ...ingredientsForUser.map((ingredient) => pictures.food(ingredient)),
        ...Array.from({ length: SMEARS }, (_, number) => pictures.smear(ingredientsForUser, number)),
        ...CAT_LOOKS.map(pictures.cat), pictures.paw, pictures.arm, pictures.hat, pictures.cap,
        ...DOG_LOOKS.map(pictures.dog), pictures.collar, pictures.chest, pictures.hips, pictures.folds, pictures.tail(0), pictures.tail(1),
        ...(night ? [pictures.lamp] : []),
        ...pictures.onSlip,
    ];
}

it.each(COLUMNS)("has another key for whatever looks different in a column of %i px", (width) => {
    const seen = new Map<string, string>();
    const mixedUp = new Set<string>();
    // One shop paints for all numbers of reels, so what it painted for one of them is shown for the others.
    for (const count of COUNTS) {
        for (const { key, draw, box } of jobsFor(width, count, true)) {
            const picture = JSON.stringify([draw(), box]);
            if ((seen.get(key) ?? picture) !== picture) mixedUp.add(key);
            seen.set(key, picture);
        }
    }

    expect([...mixedUp]).toEqual([]);
});

const colorsOf = (drawing: Drawing) => new Set(drawing.flatMap(({ fill, stroke }) => [fill, stroke]));

it("gives nothing the colours of the day by night, but for the lamp and what is alight", () => {
    const day = new Map(jobsFor(358, 5, false).map(({ key, draw }) => [key, draw()]));
    const unlit = jobsFor(358, 5, true).filter(({ key, draw }) => {
        const colors = colorsOf(draw());
        return [...colorsOf(day.get(key) ?? [])].some((color) => color && colors.has(color));
    });

    expect(unlit.map(({ key }) => key.split(":")[0])).toEqual(["lights", "lights"]);
});

it("keeps the reels' windows free of the board", () => {
    for (const width of COLUMNS) {
        for (const count of COUNTS) {
            const plan = planBox(width, count);
            for (const row of plan.rows) {
                const layers = picturesFor(plan, false).row(row, true).draw().filter(({ paper, holes }) => paper === "foil" && holes);
                expect(layers).toHaveLength(2);
                for (const { holes } of layers) {
                    const { left, top, right, bottom } = boundsOf([{ d: holes as string, stray: 0 }]);
                    expect(left).toBeLessThanOrEqual(row.window.x);
                    expect(right).toBeGreaterThanOrEqual(row.window.x + row.window.width);
                    expect(top).toBeLessThanOrEqual(row.window.y - row.y);
                    expect(bottom).toBeGreaterThanOrEqual(row.window.y - row.y + row.window.height);
                }
            }
        }
    }
});

it("puts bottle caps to both sides of the sign, none on another, beyond the box or, where there is room, under a paw", () => {
    for (const width of COLUMNS) {
        for (const count of COUNTS) {
            const plan = planBox(width, count);
            const caps = capsOf(plan, castOf(plan).cat.paws);
            expect(new Set(caps.map(({ set }) => set))).toEqual(new Set([0, 1]));
            caps.forEach(({ x, y, r }, i) => {
                expect(x - r).toBeGreaterThan(0);
                expect(x + r).toBeLessThan(plan.width);
                if (plan.wide) for (const paw of castOf(plan).cat.paws) expect(Math.hypot(paw - x, plan.lid - y)).toBeGreaterThan(r + 16);
                for (const other of caps.slice(i + 1)) expect(Math.hypot(other.x - x, other.y - y)).toBeGreaterThan(r + other.r);
            });
        }
    }
});

it("smears only what may be drawn", () => {
    const [potato, pork] = ingredientsForUser;
    const pictures = picturesFor(planBox(358, 3), false);
    const colors = colorsOf([potato, pork].flatMap((ingredient) => pictures.food(ingredient).draw()));
    const others = Array.from({ length: SMEARS }, (_, number) => [...colorsOf(pictures.smear([potato, pork], number).draw())]).flat().filter((color) => !colors.has(color));

    // Those of the streaks beside them.
    expect(new Set(others)).toEqual(new Set([BLUE, KRAFT]));
    expect(pictures.smear([], 0).draw()).toEqual([]);
});
