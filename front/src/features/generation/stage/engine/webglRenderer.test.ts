import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { type StrictBrush, StrictCanvas, stubCanvas } from "../../../../shared/ingredientArt/__fixtures__/strictCanvas";
import { webglFor } from "../../../../shared/ingredientArt/__fixtures__/strictWebgl";
import { propsOf } from "../endings";
import { chance } from "../motion";
import { COMMON, SPECIAL } from "../pan";
import { Picture } from "../picture";
import { type Accent, endsAt, momentAt } from "../scene";
import { SCENES } from "../scenes";
import { piece } from "../sprite";
import { CanvasRenderer } from "./canvasRenderer";
import { WebglRenderer } from "./webglRenderer";

const POOL = Array.from({ length: 9 }, (_, i) => piece([{ d: `pool ${i}`, fill: "#ffffff" }] satisfies Drawing));
const ACCENTS: readonly Accent[] = ["none", "gold", "fire", "cheese"];
const [WIDTH, HEIGHT] = [390, 844];

beforeEach(stubCanvas);
afterEach(() => vi.unstubAllGlobals());

function both(picture: Picture) {
  const gl = webglFor(StrictCanvas);
  const [forWebgl, forCanvas] = [new StrictCanvas(), new StrictCanvas()];
  forWebgl.getContext("webgl");
  const brush = forCanvas.getContext("2d") as StrictBrush;
  const webgl = new WebglRenderer(gl as unknown as WebGLRenderingContext, forWebgl as unknown as HTMLCanvasElement, picture);
  const canvas = new CanvasRenderer(brush as unknown as CanvasRenderingContext2D, forCanvas as unknown as HTMLCanvasElement);
  for (const renderer of [webgl, canvas]) {
    renderer.resize(WIDTH, HEIGHT, 1);
    renderer.sprites.setFineness(4);
  }
  return { gl, brush, webgl, canvas };
}

const rounded = (numbers: number[]) => numbers.map((number) => Math.round(number * 10) / 10);

it.each(ACCENTS.map((accent, i) => [SCENES[i * 7].id, accent, SCENES[i * 7]] as const))("paints %s with a pan of the kind %s as the 2D canvas does", (_, accent, scene) => {
  const picture = new Picture();
  const { gl, brush, webgl, canvas } = both(picture);
  const rnd = chance(5);
  for (const { sprites } of [webgl, canvas]) for (const sprite of [...COMMON, ...SPECIAL[accent], ...propsOf(scene, rnd), ...POOL]) expect(sprites.paint(sprite)).toBe(true);
  for (const renderer of [webgl, canvas]) expect(renderer.build(scene.set(rnd), false, Infinity)).toBe(true);
  const draw = scene.stage(rnd, POOL);
  const answer = { at: 0, drawn: POOL.slice(0, 4), accent };

  for (const share of [0.15, 0.4, 0.6, 0.8, 1]) {
    picture.clear(7);
    draw(picture, momentAt(scene, share * endsAt(scene, 0, accent), answer, webgl.view));
    brush.images.length = 0;
    webgl.draw(picture);
    canvas.draw(picture);
    const [set, ...sprites] = brush.images;

    expect(gl.background).toBe(true);
    expect(set.transform).toEqual([1, 0, 0, 1, 0, 0]);
    expect(gl.quads.length).toBeGreaterThan(5);
    // Where each is, how far it is turned and stretched, how clear it is, and how large the picture on it.
    const shown = gl.quads.map(({ corners: [a, b, c, d], from, tint }) => [
      (b[0] - a[0]) / 2, (b[1] - a[1]) / 2, (d[0] - a[0]) / 2, (d[1] - a[1]) / 2, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, Math.floor(tint / 2 ** 24), from.width, from.height,
    ]);
    const wanted = sprites.map(({ image, transform, alpha }) => [...transform, alpha * 255, image.width, image.height]);
    expect(shown).toHaveLength(wanted.length);
    expect(Math.max(...shown.flatMap((numbers, i) => numbers.map((number, k) => Math.abs(number - wanted[i][k]))))).toBeLessThan(0.05);
  }
});

it("shows of its texture only what was painted there, each in a place of its own", () => {
  const picture = new Picture();
  const { gl, webgl } = both(picture);
  POOL.forEach((sprite, i) => {
    webgl.sprites.paint(sprite);
    picture.sprite(sprite, i * 4 - 16, 0);
  });

  webgl.build(SCENES[0].set(chance(1)), false, Infinity);
  webgl.draw(picture);

  const places = gl.quads.map(({ from }) => rounded([from.x, from.y, from.width, from.height]));
  expect(new Set(places.map(String)).size).toBe(POOL.length * 2);
  const written = gl.written.map(({ x, y, width, height }) => [x, y, width, height]);
  for (const place of places) expect(written).toContainEqual(place);
  for (const [x, y, width, height] of written) {
    expect(written.filter(([left, top, wide, tall]) => left < x + width && x < left + wide && top < y + height && y < top + tall)).toHaveLength(1);
  }
});
