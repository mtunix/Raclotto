import { StrictCanvas, stubCanvas } from "../../../shared/ingredientArt/__fixtures__/strictCanvas";
import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { cut } from "../../../shared/ingredientArt/shapes";
import { CAT_LOOKS, DOG_LOOKS } from "./art/cast";
import { capsOf } from "./art/box";
import { planBox } from "./boxPlan";
import { type Job, type PaintShop, openPaintShop } from "./paintShop";
import { RANK, castOf, picturesFor } from "./pictures";

let frames: Map<number, () => void>;
let clock: number;
/** The pictures that take memory. */
let kept: Set<string>;
/** Each canvas the browser is to make an image of; it does once a test lets it, or fails. */
let photos: ((fails?: boolean) => void)[];
let shop: PaintShop;

beforeEach(() => {
    stubCanvas();
    frames = new Map();
    clock = 0;
    kept = new Set();
    photos = [];
    let [frame, picture] = [0, 0];
    vi.stubGlobal("window", { devicePixelRatio: 3 });
    // Each look at the clock is a millisecond later, so a slice is a few steps.
    vi.stubGlobal("performance", { now: () => clock++ });
    vi.stubGlobal("requestAnimationFrame", (work: () => void) => (frames.set(++frame, work), frame));
    vi.stubGlobal("cancelAnimationFrame", (which: number) => frames.delete(which));
    vi.stubGlobal("URL", {
        createObjectURL: ({ size }: { size: string }) => {
            const url = `blob:${++picture}:${size}`;
            kept.add(url);
            return url;
        },
        revokeObjectURL: (url: string) => {
            if (!kept.delete(url)) throw new Error(`${url} given back twice`);
        },
    });
    Object.assign(StrictCanvas.prototype, {
        toBlob(this: StrictCanvas, done: (blob: object | null) => void) {
            const size = `${this.width}x${this.height}`;
            photos.push((fails) => done(fails ? null : { size }));
        },
    });
    shop = openPaintShop();
});
afterEach(() => {
    Reflect.deleteProperty(StrictCanvas.prototype, "toBlob");
    vi.unstubAllGlobals();
});

const card = (key: string, more?: Partial<Job>): Job => ({ key, draw: (): Drawing => [cut("5,5! 60,8! 58,40! 6,38!", "#C93E2C"), cut("10,10! 30,12! 20,30!", "#F4E9D3")], ...more });

function nextFrame() {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((work) => work());
}
/** Lets the browser finish the pictures it was asked for. */
async function develop() {
    photos.splice(0).forEach((photo) => photo());
    await Promise.resolve();
    await Promise.resolve();
}
async function finish() {
    let count = 0;
    for (; frames.size > 0; count++) nextFrame();
    await develop();
    return count;
}

/** The keys in the order they came out. */
function watch(...keys: string[]) {
    const out: string[] = [];
    const stop = shop.subscribe(() => out.push(...keys.filter((key) => shop.painted(key) && !out.includes(key))));
    return { out, stop };
}

it("paints what the page asks for, over some frames, at no more than two pixels each way", async () => {
    shop.order(card("card", { box: { x: 0, y: 0, width: 70, height: 50 } }), 0);
    expect(frames.size).toBe(1);
    expect(shop.painted("card")).toBeUndefined();

    await finish();

    expect(shop.painted("card")).toMatchObject({ x: 0, y: 0, width: 70, height: 50 });
    expect(shop.painted("card")?.url).toContain(":140x100");
});

it("leaves room around a loose piece for its edges and its shadow", async () => {
    shop.order(card("card"), 0);
    await finish();

    const { x, y, width, height } = shop.painted("card")!;
    expect(x).toBeLessThan(0);
    expect(y).toBeLessThan(0);
    expect(x + width).toBeGreaterThan(60 + 10);
    expect(y + height).toBeGreaterThan(40 + 10);
});

it("paints the lower rank first, but finishes what is on the easel", async () => {
    const { out } = watch("begun", "late", "early", "last");
    const long = { draw: () => Array.from({ length: 40 }, () => cut("5,5! 60,8! 58,40!", "#C93E2C")) };
    shop.order(card("begun", long), 3);
    nextFrame();
    shop.order(card("late"), 2);
    shop.order(card("last"), 2);
    shop.order(card("early"), 1);

    await finish();

    expect(out).toEqual(["begun", "early", "late", "last"]);
});

it("paints the same key once, whoever asks, now or later", async () => {
    const draw = vi.fn(card("").draw);
    shop.order(card("card", { draw }), 0);
    shop.order(card("card", { draw }), 2);
    await finish();
    shop.order(card("card", { draw }), 0);

    expect(await finish()).toBe(0);
    expect(draw).toHaveBeenCalledTimes(1);
});

it("takes less of each frame while the reels turn", async () => {
    const framesFor = async (key: string) => {
        for (let i = 0; i < 6; i++) shop.order(card(`${key}${i}`), 0);
        return finish();
    };
    const calm = await framesFor("calm");
    shop.hush(true);
    const busy = await framesFor("busy");
    shop.hush(false);

    expect(busy).toBeGreaterThan(calm);
    expect(await framesFor("again")).toBe(calm);
});

it("gives back every picture when it closes, also the one the browser is still making", async () => {
    const { out } = watch("done", "coming", "waiting");
    shop.order(card("done"), 0);
    await finish();
    shop.order(card("coming"), 0);
    while (frames.size > 0) nextFrame();
    shop.order(card("waiting"), 0);
    shop.close();

    expect(frames.size).toBe(0);
    expect(shop.painted("done")).toBeUndefined();
    await develop();
    expect(kept).toEqual(new Set());
    expect(out).toEqual(["done"]);

    // React opens it again when it only tries whether that works.
    shop.order(card("done"), 0);
    await finish();
    expect(shop.painted("done")).toBeDefined();
});

it("tells nobody who has left", async () => {
    const { out, stop } = watch("card");
    stop();
    shop.order(card("card"), 0);
    await finish();
    expect(out).toEqual([]);
});

it("does without a picture the browser can't make, and goes on with the next", async () => {
    vi.spyOn(StrictCanvas.prototype, "getContext").mockReturnValueOnce(null);
    shop.order(card("no canvas"), 0);
    shop.order(card("no image"), 1);
    shop.order(card("fine"), 2);
    while (frames.size > 0) nextFrame();
    photos.shift()?.(true);
    await develop();

    expect(["no canvas", "no image"].filter(shop.painted)).toEqual([]);
    expect(shop.painted("fine")).toBeDefined();
    vi.restoreAllMocks();
});

it.each([[358, 2], [358, 5], [358, 7], [660, 1], [660, 7]])("paints every piece of the machine in a column of %i px with %i reels", async (width, count) => {
    const plan = planBox(width, count);
    const pictures = picturesFor(plan, true);
    const caps = capsOf(plan, castOf(plan).cat.paws);
    const jobs = [
        ...[false, true].flatMap((gold) => [pictures.back(gold), pictures.sign(caps, gold), pictures.foot(gold), ...plan.rows.map((row) => pictures.row(row, gold))]),
        pictures.lights(caps, 0), pictures.mount, pictures.spoon, pictures.band, pictures.card, pictures.button("#F6BE34"), pictures.frame(plan.rows[0].reels[0]),
        ...CAT_LOOKS.map(pictures.cat), pictures.paw, pictures.arm, pictures.hat,
        ...DOG_LOOKS.map(pictures.dog), pictures.collar, pictures.chest, pictures.hips, pictures.folds, pictures.tail(1), pictures.lamp, ...pictures.onSlip,
    ];
    jobs.forEach((job) => shop.order(job, RANK.box));
    await finish();

    expect(jobs.filter(({ key }) => !shop.painted(key)).map(({ key }) => key)).toEqual([]);
});
