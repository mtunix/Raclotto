import { rollOutcome } from "../../../lib/api/__fixtures__/backendResponses";
import type { Drawing } from "../../../shared/ingredientArt/drawing";
import type { Theatre } from "./theatre";
import { StrictCanvas, stubCanvas } from "../../../shared/ingredientArt/__fixtures__/strictCanvas";

const POOL: Drawing[] = Array.from({ length: 6 }, (_, i) => [{ d: `pool ${i}`, fill: "#ffffff" }]);
const OPENING = { pool: POOL, dark: false };

let nextFrame: FrameRequestCallback | null = null;
let now = 0;

beforeEach(() => {
  // What the theatre remembers lasts as long as the page: each test gets a new one.
  vi.resetModules();
  stubCanvas();
  nextFrame = null;
  now = 1000;
  vi.stubGlobal("window", { innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    nextFrame = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    nextFrame = null;
  });
});

afterEach(() => vi.unstubAllGlobals());

const load = () => import("./theatre").then(({ Theatre }) => Theatre);

function getReady(theatre: Theatre) {
  theatre.rehearse(OPENING);
  while (theatre.work());
}

/** Plays a scene to its end with frames that far apart, in milliseconds. */
function play(theatre: Theatre, gap: (frame: number) => number) {
  const onEnd = vi.fn();
  theatre.play(OPENING, { x: 0, y: 0 }, onEnd);
  theatre.answer(POOL.slice(0, 3), rollOutcome.pan);
  for (let frame = 0; onEnd.mock.calls.length === 0 && frame < 2000; frame++) {
    const callback = nextFrame;
    now += gap(frame);
    callback?.(now);
  }
  theatre.stop();
  expect(onEnd).toHaveBeenCalledTimes(1);
}

const kindOf = (theatre: Theatre) => (theatre.canvas as unknown as StrictCanvas).kind;

it("paints with WebGL where the browser has it", async () => {
  // Constants are numbers, everything else a function.
  StrictCanvas.webgl = new Proxy({}, { get: (_, name) => (/^[A-Z0-9_]+$/.test(String(name)) ? 1 : () => ({})) });
  const Theatre = await load();

  expect(kindOf((await Theatre.open(vi.fn()))!)).toBe("webgl");
  expect(kindOf((await Theatre.open(vi.fn(), false))!)).toBe("2d");
});

it("plays the scenes on a 2D canvas without WebGL", async () => {
  const theatre = (await (await load()).open(vi.fn()))!;
  expect(kindOf(theatre)).toBe("2d");
  getReady(theatre);
  expect(theatre.ready).toBe(true);

  play(theatre, () => 16);

  expect(theatre.ready).toBe(true);
});

it("opens nothing without a canvas to paint on", async () => {
  vi.stubGlobal("CanvasRenderingContext2D", undefined);

  expect(await (await load()).open(vi.fn())).toBeNull();
});

it.each([
  ["all frames are", () => 90],
  ["most frames are, with quick ones between them", (frame: number) => (frame % 4 === 0 ? 16 : 130)],
])("shows no more scenes, not even on the next visit, when even with the coarsest picture %s too slow", async (_, gap) => {
  const Theatre = await load();
  const theatre = (await Theatre.open(vi.fn()))!;
  getReady(theatre);

  // A short scene has too few pictures to tell.
  for (let scenes = 0; theatre.ready && scenes < 3; scenes++) {
    getReady(theatre);
    play(theatre, gap);
  }

  expect(theatre.canvas.width * theatre.canvas.height).toBeLessThan(210_000);
  expect(theatre.ready).toBe(false);
  expect(await Theatre.open(vi.fn())).toBeNull();
});

it.each([
  ["merely gets coarser when frames take a little long", () => 60],
  ["forgives a slow start", (frame: number) => (frame < 12 ? 90 : 16)],
  ["forgives a hiccup now and then", (frame: number) => (frame % 20 === 0 ? 300 : 16)],
])("%s", async (_, gap) => {
  const theatre = (await (await load()).open(vi.fn()))!;
  getReady(theatre);

  play(theatre, gap);
  play(theatre, gap);

  expect(theatre.ready).toBe(true);
});
