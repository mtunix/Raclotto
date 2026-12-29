import { castShadow, paint } from "../../../../shared/ingredientArt/paper";
import { PAPER, type Sprite } from "../sprite";

/** Paints sprites from their drawings with a 2D canvas, whichever renderer shows them. */

/** Finer than this nobody sees on a phone, and it would fill the atlas. */
export const FINEST = 9;

/** How large a sprite is painted at `fineness` pixels a stage unit. */
export function sizeOf({ unit, width, height, coarse = 1 }: Sprite, fineness: number) {
  const scale = unit * fineness * coarse;
  return { width: Math.ceil(width * scale), height: Math.ceil(height * scale) };
}

/** Fits the canvas to the sprite at `fineness` pixels a stage unit and paints it; nothing is wider than `most` pixels. */
export function paintSprite(canvas: HTMLCanvasElement, brush: CanvasRenderingContext2D, sprite: Sprite, fineness: number, most = Infinity) {
  const { width, height } = sizeOf(sprite, fineness);
  canvas.width = Math.min(most, width);
  canvas.height = Math.min(most, height);
  if (sprite.dots) paintDots(brush, sprite, sprite.dots, canvas.width, canvas.height);
  else paintArt(brush, sprite, canvas.width);
}

/** The shadow of the sprite just painted on the canvas; none for what lies flat. */
export const shadowOf = (canvas: HTMLCanvasElement, sprite: Sprite) =>
  sprite.lift > 0 ? castShadow(canvas, (canvas.width / (sprite.width * sprite.unit)) * PAPER) : null;

/** Paints it tiny, makes each dot either there or not, and enlarges that. */
function paintDots(brush: CanvasRenderingContext2D, sprite: Sprite, dots: number, width: number, height: number) {
  const tiny = document.createElement("canvas");
  const small = tiny.getContext("2d", { willReadFrequently: true });
  if (!small) return;
  tiny.width = dots;
  tiny.height = Math.max(1, Math.round((dots * sprite.height) / sprite.width));
  paintArt(small, sprite, tiny.width);
  const image = small.getImageData(0, 0, tiny.width, tiny.height);
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = image.data[i] > 110 ? 255 : 0;
  small.putImageData(image, 0, 0);
  brush.imageSmoothingEnabled = false;
  brush.drawImage(tiny, 0, 0, width, height);
}

function paintArt(brush: CanvasRenderingContext2D, sprite: Sprite, width: number) {
  const scale = width / sprite.width;
  paint(brush, sprite.art, scale, -sprite.left * scale, -sprite.top * scale);
}

let trial: CanvasRenderingContext2D | null | undefined;

/** Browsers only note what is painted on a canvas until it is first shown. This has them do it at once, so that the slices of work are honest and the first picture isn't late. */
export function paintNow(canvas: HTMLCanvasElement) {
  if (trial === undefined) trial = document.createElement("canvas").getContext("2d");
  trial?.drawImage(canvas, 0, 0, 1, 1, 0, 0, 1, 1);
}
