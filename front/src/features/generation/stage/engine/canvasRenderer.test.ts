import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { propsOf } from "../endings";
import { chance } from "../motion";
import { COMMON } from "../pan";
import { Picture } from "../picture";
import { type Accent, backdropAt, endsAt, momentAt } from "../scene";
import { SCENES } from "../scenes";
import { piece } from "../sprite";
import { type StrictBrush, StrictCanvas, stubCanvas } from "../../../../shared/ingredientArt/__fixtures__/strictCanvas";
import { CanvasRenderer } from "./canvasRenderer";

const drawing = (name: string): Drawing => [{ d: name, fill: "#ffffff" }];
const POOL = Array.from({ length: 9 }, (_, i) => piece(drawing(`pool ${i}`)));
const ACCENTS: readonly Accent[] = ["none", "gold", "fire", "cheese"];

beforeEach(stubCanvas);
afterEach(() => vi.unstubAllGlobals());

function renderer(width = 390, height = 844) {
  const canvas = new StrictCanvas();
  const brush = canvas.getContext("2d") as StrictBrush;
  const renderer = new CanvasRenderer(brush as unknown as CanvasRenderingContext2D, canvas as unknown as HTMLCanvasElement);
  renderer.resize(width, height, renderer.sharpest(width, height));
  renderer.sprites.setFineness(4);
  return { renderer, brush, canvas };
}

it.each(SCENES.map((scene) => [scene.id, scene] as const))("draws %s from the opening to every finish", (_, scene) => {
  const { renderer: stage, brush } = renderer();
  const picture = new Picture();

  ACCENTS.forEach((accent, seed) => {
    const rnd = chance(seed);
    const look = scene.look(rnd);
    for (const sprite of [...COMMON, ...propsOf(scene, rnd), ...POOL]) stage.sprites.paint(sprite);
    const draw = scene.stage(rnd, POOL);
    const answer = { at: 0, drawn: POOL.slice(0, 4), accent };
    const end = endsAt(scene, 0, accent);
    if (look.set) expect(stage.build(look.set, seed % 2 === 0, Infinity)).toBe(true);
    for (let t = 0; t <= end; t += 0.13) {
      const moment = momentAt(scene, t, answer, stage.view);
      picture.clear();
      draw(picture, moment);
      const before = brush.drawn;
      stage.draw({
        picture,
        backdrop: backdropAt(scene, look, moment, seed % 2 === 0),
        seconds: t,
        onSet: look.set !== undefined,
        detail: seed % 2 === 0 ? 1 : 0.4,
      });
      // Sprites a scene makes itself come a frame later, as when it plays.
      stage.sprites.missing.forEach((sprite) => stage.sprites.paint(sprite));
      stage.sprites.missing.clear();

      expect(brush.drawn, `at ${t.toFixed(2)}`).toBeGreaterThan(before);
      expect(brush.depth).toBe(0);
    }
  });
});

it("asks for what it has not painted yet, and draws the rest", () => {
  const { renderer: stage, brush } = renderer();
  const picture = new Picture();
  picture.sprite(POOL[0], 0, 0);
  const frame = { picture, backdrop: { colors: [0, 0, 0], pattern: "plain", strength: 1, heat: 0 }, seconds: 0, onSet: false, detail: 1 } as const;

  stage.draw(frame);
  expect([...stage.sprites.missing]).toEqual([POOL[0]]);
  const without = brush.drawn;
  stage.sprites.paint(POOL[0]);
  stage.draw(frame);

  // The sprite and its shadow.
  expect(brush.drawn - without).toBe(without + 2);
});

it.each([[390, 844], [1920, 1080], [3840, 2160]])("keeps to what a processor can paint on a screen of %i by %i", (width, height) => {
  const { renderer: stage, canvas } = renderer(width, height);
  expect(canvas.width * canvas.height).toBeLessThan(810_000);

  stage.resize(width, height, stage.coarsest(width, height));
  expect(canvas.width * canvas.height).toBeLessThan(210_000);
  expect(stage.view.halfHeight).toBeGreaterThanOrEqual(70);
});
