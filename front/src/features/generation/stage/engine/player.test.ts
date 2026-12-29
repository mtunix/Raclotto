import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { StrictCanvas, stubCanvas } from "../../../../shared/ingredientArt/__fixtures__/strictCanvas";
import { type StrictWebgl, webglFor } from "../../../../shared/ingredientArt/__fixtures__/strictWebgl";
import { type Scene, endsAt } from "../scene";
import { SCENES } from "../scenes";
import { type Sprite, cutout } from "../sprite";
import { type Production, StagePlayer } from "./player";

const POOL: Drawing[] = Array.from({ length: 6 }, (_, i) => [{ d: `pool ${i}`, fill: "#ffffff" }]);
const ORIGIN = { x: 0, y: 0 };
const PRODUCTION: Production = { scene: SCENES[0], seed: 3, pool: POOL, dark: false };

let page: EventTarget & { innerWidth: number; innerHeight: number; devicePixelRatio: number };
let frame: FrameRequestCallback | null;
let now: number;

beforeEach(() => {
  stubCanvas();
  frame = null;
  now = 1000;
  page = Object.assign(new EventTarget(), { innerWidth: 390, innerHeight: 844, devicePixelRatio: 2 });
  vi.stubGlobal("window", page);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    frame = null;
  });
});

afterEach(() => vi.unstubAllGlobals());

async function opened(abilities?: Parameters<typeof webglFor>[1]) {
  const gl = webglFor(StrictCanvas, abilities);
  const onLost = vi.fn();
  const player = (await StagePlayer.open(onLost))!;
  return { gl, onLost, player };
}

function prepared(player: StagePlayer, production = PRODUCTION) {
  player.prepare(production);
  while (player.work());
}

function run(seconds: number) {
  for (const until = now + seconds * 1000; now < until; ) {
    now += 1000 / 60;
    frame?.(now);
  }
}

/** Plays it to the end and gives the outlines of what is up then. */
function played(player: StagePlayer, gl: StrictWebgl, production = PRODUCTION) {
  const onEnd = vi.fn();
  player.play({ ...production, origin: ORIGIN, onEnd });
  run(0.5);
  player.answer(POOL.slice(0, 3), "gold");
  expect(onEnd).not.toHaveBeenCalled();
  run(endsAt(production.scene, 0.5, "gold"));
  expect(onEnd).toHaveBeenCalledTimes(1);
  return gl.quads.map(({ corners }) => corners);
}

it("shows a scene that nobody prepared as completely as one that was, only later", async () => {
  const { gl, player } = await opened();
  prepared(player);
  expect(player.ready).toBe(true);
  const last = played(player, gl);
  player.stop();

  const other = await opened();
  // The shaders alone.
  other.player.work();
  expect(other.player.ready).toBe(true);
  expect(played(other.player, other.gl)).toEqual(last);
  expect(last.length).toBeGreaterThan(20);
});

it("waits for the server's answer as long as it takes, and goes on moving after the end until it is stopped", async () => {
  const { gl, player } = await opened();
  prepared(player);
  const onEnd = vi.fn();
  player.play({ ...PRODUCTION, origin: ORIGIN, onEnd });
  run(20);
  expect(onEnd).not.toHaveBeenCalled();
  player.answer(POOL.slice(0, 3), "none");
  run(8);
  expect(onEnd).toHaveBeenCalledTimes(1);

  const before = gl.quads;
  run(0.2);
  expect(gl.quads).not.toBe(before);
  player.stop();
  const after = gl.quads;
  run(0.2);
  expect(gl.quads).toBe(after);
});

it("fits the screen when that is turned in the middle of a scene, and leaves nothing out", async () => {
  const { gl, player } = await opened();
  prepared(player);
  const onEnd = vi.fn();
  player.play({ ...PRODUCTION, origin: ORIGIN, onEnd });
  run(0.5);

  Object.assign(page, { innerWidth: 1688, innerHeight: 780, devicePixelRatio: 1 });
  page.dispatchEvent(new Event("resize"));
  player.answer(POOL.slice(0, 3), "none");
  run(8);

  expect([player.canvas.width, player.canvas.height]).toEqual([1688, 780]);
  expect(onEnd).toHaveBeenCalledTimes(1);
  // The finished pan with its three ingredients is in the middle of the screen as it is now.
  const middle = gl.quads.filter(({ corners: [[left, top], , [right, bottom]] }) => Math.abs((left + right) / 2 - 844) < 250 && Math.abs((top + bottom) / 2 - 390) < 250);
  expect(middle.length).toBeGreaterThan(8);
});

it("soon shows what a scene didn't say that it needs", async () => {
  const { gl, player } = await opened();
  const forgotten = cutout(() => [{ d: "M-40 -40H40V40H-40Z", fill: "#ffffff" }], { lift: 0 });
  const scene: Scene = { ...SCENES[0], endings: undefined, props: [], stage: () => (p) => p.sprite(forgotten, 0, 0) };
  player.work();
  player.play({ ...PRODUCTION, scene, origin: ORIGIN, onEnd: vi.fn() });
  run(0.5);

  expect(gl.quads).toHaveLength(1);
});

it("ends the scene when the browser takes WebGL back, and says that it can't go on", async () => {
  const { gl, onLost, player } = await opened();
  prepared(player);
  const onEnd = vi.fn();
  player.play({ ...PRODUCTION, origin: ORIGIN, onEnd });
  run(0.5);

  gl.lose();
  run(0.5);

  expect(onEnd).toHaveBeenCalledTimes(1);
  expect(onLost).toHaveBeenCalledTimes(1);
  expect(player.ready).toBe(false);
  expect(player.work()).toBe(false);
});

it("leaves nothing behind", async () => {
  const { gl, onLost, player } = await opened();
  prepared(player);
  played(player, gl);
  expect(gl.alive.size).toBeGreaterThan(5);

  player.dispose();
  expect(gl.alive.size).toBe(0);
  expect(gl.lost).toBe(true);
  // The browser reports the loss, but nobody asked for a new stage.
  gl.lose();
  page.dispatchEvent(new Event("resize"));
  expect(onLost).not.toHaveBeenCalled();
  expect(player.canvas.width).toBe(1);
});

it("gives its canvas back where it paints without WebGL", async () => {
  const player = (await StagePlayer.open(vi.fn(), false))!;
  prepared(player);
  expect(player.canvas.width).toBeGreaterThan(390);

  player.dispose();
  page.dispatchEvent(new Event("resize"));
  expect(player.canvas.width).toBe(1);
});

it("is ready only once the shaders are compiled", async () => {
  const { player } = await opened({ compiling: 5 });
  player.prepare(PRODUCTION);
  expect(player.work()).toBe(true);
  expect(player.ready).toBe(false);

  while (player.work());
  expect(player.ready).toBe(true);
});

it("is never ready where the shaders don't work", async () => {
  const { player } = await opened({ links: false });
  prepared(player);
  expect(player.ready).toBe(false);
});

describe("with more to paint than its texture has room for", () => {
  /** So many large sheets, side by side for the test to count. */
  function crowded(count: number): { scene: Scene; sheets: Sprite[] } {
    const sheets = Array.from({ length: count }, () => cutout(() => [{ d: "M-250 -250H250V250H-250Z", fill: "#ffffff" }], { lift: 0 }));
    const set = cutout(() => [{ d: "M-9 -9H9V9H-9Z", fill: "#ffffff" }]);
    const scene: Scene = { id: "crowded", cue: 0.5, beat: 0, reveal: 1, props: sheets, set: () => set, stage: () => (p) => sheets.forEach((sheet, i) => p.sprite(sheet, i % 10, 0)) };
    return { scene, sheets };
  }
  /** 500 of the drawing's units at 1.56 pixels each. */
  const FULL = 780;
  const widths = (gl: StrictWebgl) => gl.quads.map(({ from }) => Math.round(from.width));

  it.each([4096, 2048])("forgets the scene before, with textures of up to %i", async (most) => {
    const { gl, player } = await opened({ most });
    const count = most / 1024;
    for (let i = 0; i < 4; i++) {
      const production = { ...PRODUCTION, scene: crowded(count).scene };
      prepared(player, production);
      played(player, gl, production);

      expect(widths(gl)).toHaveLength(count);
      expect(Math.min(...widths(gl))).toBeGreaterThanOrEqual(FULL);
      player.stop();
    }
  });

  it("paints what is too much for one scene coarser rather than leaving it out", async () => {
    const { gl, player } = await opened();
    const production = { ...PRODUCTION, scene: crowded(16).scene };
    prepared(player, production);
    played(player, gl, production);

    expect(widths(gl)).toHaveLength(16);
    expect(Math.min(...widths(gl))).toBeLessThan(FULL);
  });

  it("plays on without what doesn't fit at all", async () => {
    const { gl, player } = await opened();
    const production = { ...PRODUCTION, scene: crowded(400).scene };
    prepared(player, production);
    played(player, gl, production);

    expect(gl.quads.length).toBeGreaterThan(10);
    expect(gl.quads.length).toBeLessThan(400);
  });
});
