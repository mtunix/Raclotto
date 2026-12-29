import type { IngredientDto } from "../../../api/generated/model";
import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { drawingOf } from "../../../shared/ingredientArt/ingredientArt";
import { mapPath } from "../../../shared/ingredientArt/path";
import { cut, put } from "../../../shared/ingredientArt/shapes";
import type { BoxPlan, Place, Row } from "./boxPlan";
import { type Cap, backArt, bandArt, buttonArt, cap, capsArt, cardArt, footArt, frameArt, lampArt, mountArt, rowArt, signArt, spoonArt, starArt, tornArt } from "./art/box";
import { FOLD, armArt, catArt, chestArt, collarArt, dogArt, foldsArt, hatArt, hipsArt, onPage, pawArt, tailArt } from "./art/cast";
import { BLUE, BRICK, DUSK, KRAFT, LAMP, type Light, inLight } from "./art/papers";
import type { CatLook, DogLook } from "./acts";
import type { Job } from "./paintShop";

/** The jobs for the paint shop, each with a key that says all its picture depends on, and in which order they are wanted. */

export const RANK = { box: 0, reels: 1, cast: 2, lights: 3, later: 4 } as const;

const numbers = new WeakMap<Drawing, number>();
let counted = 0;
/** Foods with the same picture share their drawing, so that tells pictures apart. */
function numberOf(drawing: Drawing): number {
    let number = numbers.get(drawing);
    if (number === undefined) numbers.set(drawing, (number = ++counted));
    return number;
}

export const SMEARS = 4;
const SMEAR = { width: 100, step: 165, foods: 3 };
/** How high the smear is, of its width. */
export const SMEAR_SHAPE = (SMEAR.step * SMEAR.foods) / SMEAR.width;

/** How large a food is painted, of the size it is drawn at. */
export const foodScale = (wide: boolean) => (wide ? 1 : 0.78);
/** How wide the torn end of the slip is painted; it is stretched to the slip's width. */
const SLIP = 320;
const TORN = 13;

/** Where the cat and the dog are, and how large. */
export function castOf({ width, lid, wide, low, rows }: BoxPlan) {
    const [{ reels }] = rows;
    const last = reels[reels.length - 1];
    const scale = low ? 0.42 : wide ? 0.56 : 0.5;
    const middle = Math.min(last.x + last.width / 2, width - 16 - 98 * scale);
    const [from, dogScale] = wide ? [190, 0.62] : [86, 0.56];
    return {
        cat: { x: middle, y: lid - (low ? 6 : 12), scale, paws: [middle - 104 * scale, middle + 78 * scale] as const, away: width * 0.42 - middle, reach: last.y - lid + (wide ? 58 : 48) },
        dog: { x: from, scale: dogScale, folds: Math.round(Math.min(330, width - 31 - from) - (FOLD.from + FOLD.to) * dogScale) },
    };
}

/** Everything the machine shows in this plan, by the light of day or of a lamp. */
export function picturesFor(plan: BoxPlan, night: boolean) {
    const [lamp, dusk] = night ? [LAMP, DUSK] : [undefined, undefined];
    const { width, lid, sign, rows, foot, wide, low } = plan;
    const { cat, dog } = castOf(plan);
    const job = (key: string, light: Light | undefined, draw: () => Drawing, more?: Partial<Job>): Job => ({ key, draw: () => inLight(draw(), light), ...more });
    /** What already has its colours for the night. */
    const plain = (key: string, draw: () => Drawing): Job => ({ key, draw });
    const strip = (y: number, height: number) => ({ box: { x: 0, y, width, height } });
    /** The caps make way for the cat, which is wherever the last reel is. */
    const placesOf = (caps: readonly Cap[]) => caps.map(({ x, y }) => `${Math.round(x)}/${Math.round(y)}`).join();
    const kind = (gold = false) => `${low ? "low" : "tall"}${gold ? ":gold" : ""}`;

    const torn = job("torn", lamp, () => tornArt(SLIP), { box: { x: 0, y: 0, width: SLIP, height: TORN } });
    const star = (given: boolean, seed: number) => job(`star:${given}:${seed}`, lamp, () => starArt(given, seed), { loose: given });

    return {
        back: (gold: boolean) => job(`back:${kind(gold)}`, lamp, () => backArt(plan, gold), strip(0, lid + 20)),
        sign: (caps: readonly Cap[], gold: boolean) => job(`sign:${kind(gold)}:${rows[0].y}:${placesOf(caps)}`, lamp, () => signArt(plan, caps, gold), strip(lid - 6, rows[0].y - lid + 6)),
        /** Rows alike share a picture, wherever they are: it is painted as if they were the first. */
        row(row: Row, gold: boolean) {
            const lift = <P extends Place>(place: P): P => ({ ...place, y: place.y - row.y });
            const first: Row = { y: 0, height: row.height, window: lift(row.window), reels: row.reels.map(lift), gaps: row.gaps.map(lift) };
            const key = [kind(gold), row.height, row.reels.length, row.window.x, row.window.width, ...row.gaps.map(({ x, filler }) => filler + x)].join(":");
            return job(`row:${key}`, lamp, () => rowArt(plan, first, gold), strip(0, row.height));
        },
        foot(gold: boolean) {
            const lift = (place: Place) => ({ ...place, y: place.y - foot.y });
            const lifted = { ...plan, foot: lift(foot), button: lift(plan.button), slot: plan.slot - foot.y, height: plan.height - foot.y };
            return job(`foot:${kind(gold)}:${lifted.height}:${rows.some(({ gaps }) => gaps.some(({ filler }) => filler === "glass"))}`, lamp, () => footArt(lifted, gold), strip(0, foot.height + 3));
        },
        mount: job("mount", lamp, mountArt),
        spoon: job("spoon", lamp, spoonArt),
        band: job("band", lamp, bandArt),
        lights: (caps: readonly Cap[], set: 0 | 1) => job(`lights:${kind()}:${set}:${placesOf(caps)}`, undefined, () => capsArt(caps.filter((one) => one.set === set), true), strip(lid, sign)),
        card: job("card", lamp, () => cardArt(plan.button)),
        button: (color: string) => job(`button:${color}`, lamp, () => buttonArt(plan.button, color)),
        frame: (reel: Place) => job(`frame:${reel.width}:${reel.height}`, lamp, () => frameArt(reel, low)),
        food(ingredient: IngredientDto) {
            const drawing = drawingOf(ingredient);
            const scale = foodScale(wide);
            return job(`food:${numberOf(drawing)}`, lamp, () => put(drawing, 0, 0, scale));
        },
        /**
         * What a fast reel leaves in the eye: foods cut long, as an animator does for one picture. Only of `items`, for the
         * reels promise what may be drawn.
         */
        smear(items: readonly IngredientDto[], number: number) {
            const drawings = [...new Set(items.map(drawingOf))];
            const chosen = drawings.length === 0 ? [] : Array.from({ length: SMEAR.foods }, (_, i) => drawings[(number * SMEAR.foods + i) % drawings.length]);
            const long = (drawing: Drawing, y: number): Drawing => drawing.map(({ d, holes, ...shape }) => {
                const move = (px: number, py: number) => [px * 0.82 + 9, y + py * 1.95 - 97] as const;
                return { ...shape, d: mapPath(d, move), ...(holes && { holes: mapPath(holes, move) }) };
            });
            // The last above the first and the first below the last, so the picture repeats without a seam.
            const around = [...chosen.slice(-1), ...chosen, ...chosen.slice(0, 1)];
            return job(`smear:${number}:${chosen.map(numberOf).join()}`, lamp, () => around.flatMap((drawing, i) => {
                const y = (i - 0.5) * SMEAR.step;
                return [
                    ...long(drawing, y),
                    cut(`4,${y - 60}! 7,${y - 70}! 6,${y + 34}! 4.4,${y + 26}!`, BLUE, { lift: 0.6 }),
                    cut(`94,${y - 20}! 96.6,${y - 30}! 96,${y + 70}! 94.4,${y + 60}!`, KRAFT, { lift: 0.6 }),
                ];
            }), { box: { x: 0, y: 0, width: SMEAR.width, height: SMEAR.step * SMEAR.foods }, fineness: 1.2 });
        },
        // The lamp doesn't reach the cat.
        cat: (look: CatLook) => job(`cat:${look}:${cat.scale}`, dusk, () => catArt(look, cat.scale)),
        paw: job(`paw:${cat.scale}`, dusk, () => pawArt(cat.scale * 1.9)),
        arm: job(`arm:${cat.reach}`, dusk, () => armArt(cat.reach)),
        hat: job(`hat:${cat.scale}`, dusk, () => hatArt(cat.scale)),
        cap: job("cap", lamp, () => cap(BRICK)),
        dog: (look: DogLook) => plain(`dog:${look}`, () => onPage(dogArt(look, dog.scale), lamp)),
        collar: job("collar", lamp, () => collarArt(dog.scale)),
        chest: plain("chest", () => onPage(chestArt(dog.scale), lamp)),
        hips: plain("hips", () => onPage(hipsArt(dog.scale), lamp)),
        folds: plain("folds", () => onPage(foldsArt(dog.folds, dog.scale), lamp)),
        tail: (wag: 0 | 1) => plain(`tail:${wag}`, () => onPage(tailArt(wag, dog.scale), lamp)),
        lamp: plain(`lamp:${lid}`, () => lampArt(lid - 14)),
        torn,
        star,
        /** What the slip shows once it comes out. */
        onSlip: [torn, ...[false, true].flatMap((given) => [0, 1, 2, 3, 4].map((seed) => star(given, seed)))],
    };
}
export type Pictures = ReturnType<typeof picturesFor>;
