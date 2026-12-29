import { type StrictBrush, StrictCanvas, stubCanvas } from "./__fixtures__/strictCanvas";
import type { Drawing } from "./drawing";
import { hang } from "./pictures";
import { cut } from "./shapes";

type Resize = (entries: { contentRect: { width: number; height: number } }[]) => void;
let resizes: Map<unknown, Resize>;
let frames: (() => void)[];
let clock: number;

beforeEach(() => {
    stubCanvas();
    resizes = new Map();
    frames = [];
    clock = 0;
    vi.stubGlobal("window", { devicePixelRatio: 2 });
    vi.stubGlobal("performance", { now: () => clock++ });
    vi.stubGlobal("requestAnimationFrame", (work: () => void) => frames.push(work));
    vi.stubGlobal("ResizeObserver", class {
        private place: unknown;
        private readonly resize: Resize;
        constructor(resize: Resize) {
            this.resize = resize;
        }
        observe(place: unknown) {
            this.place = place;
            resizes.set(place, this.resize);
        }
        disconnect() {
            resizes.delete(this.place);
        }
    });
});
afterEach(() => vi.unstubAllGlobals());

const drawing = (): Drawing => [cut("5,5! 90,8! 92,90! 6,88!", "#C93E2C"), cut("20,20! 60,24! 50,70!", "#F4E9D3")];

function hung(of: Drawing, size = 40) {
    const canvas = new StrictCanvas();
    const place = canvas as unknown as HTMLCanvasElement;
    const takeDown = hang(place, of);
    const resize = (to: number) => resizes.get(place)?.([{ contentRect: { width: to, height: to } }]);
    resize(size);
    return { canvas, takeDown, resize, shown: () => (canvas.getContext("2d") as StrictBrush).drawn };
}
/** Lets the page paint its frames until no work is left, and counts them. */
function pass() {
    let count = 0;
    for (let work = frames.shift(); work; work = frames.shift(), count++) work();
    return count;
}

it("paints a picture at the size of the screen's pixels, once for all places", () => {
    const made = vi.spyOn(StrictCanvas.prototype, "getContext");
    const art = drawing();
    const [one, other] = [hung(art), hung(art)];
    expect(one.shown()).toBe(0);
    pass();

    expect([one.shown(), other.shown()]).toEqual([1, 1]);
    expect(one.canvas.width).toBe(80);

    made.mockClear();
    expect(hung(art).shown()).toBe(1);
    expect(made.mock.contexts).toHaveLength(2);
    made.mockRestore();
});

it("spreads the work over frames", () => {
    for (let i = 0; i < 6; i++) hung(drawing());

    expect(pass()).toBeGreaterThan(3);
});

it("paints nothing for a place that is gone, nor for one without a size", () => {
    const gone = hung(drawing());
    const hidden = hung(drawing(), 0);
    gone.takeDown();
    pass();

    expect([gone.shown(), hidden.shown()]).toEqual([0, 0]);
});

it("paints it anew when its place grows", () => {
    const picture = hung(drawing());
    pass();
    picture.resize(120);
    pass();

    expect(picture.canvas.width).toBe(240);
});
