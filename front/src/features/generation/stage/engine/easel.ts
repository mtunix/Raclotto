import type { Sprite } from "../sprite";

/** Paints sprites from their drawings with a 2D canvas, whichever renderer shows them. */

/** Finer than this nobody sees on a phone, and it would fill the atlas. */
export const FINEST = 9;

/** Fits the canvas to the sprite at `fineness` pixels a stage unit and paints it; nothing is wider than `most` pixels. */
export function paintSprite(canvas: HTMLCanvasElement, brush: CanvasRenderingContext2D, sprite: Sprite, fineness: number, most = Infinity) {
  const scale = sprite.unit * fineness;
  canvas.width = Math.min(most, Math.ceil(sprite.width * scale));
  canvas.height = Math.min(most, Math.ceil(sprite.height * scale));
  if (sprite.dots) paintDots(brush, sprite, sprite.dots, canvas.width, canvas.height);
  else paintArt(brush, sprite, canvas.width, canvas.height);
}

/** Paints it tiny, makes each dot either there or not, and enlarges that. */
function paintDots(brush: CanvasRenderingContext2D, sprite: Sprite, dots: number, width: number, height: number) {
  const tiny = document.createElement("canvas");
  const small = tiny.getContext("2d", { willReadFrequently: true });
  if (!small) return;
  tiny.width = dots;
  tiny.height = Math.max(1, Math.round((dots * sprite.height) / sprite.width));
  paintArt(small, sprite, tiny.width, tiny.height);
  const image = small.getImageData(0, 0, tiny.width, tiny.height);
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = image.data[i] > 110 ? 255 : 0;
  small.putImageData(image, 0, 0);
  brush.imageSmoothingEnabled = false;
  brush.drawImage(tiny, 0, 0, width, height);
}

function paintArt(brush: CanvasRenderingContext2D, sprite: Sprite, width: number, height: number) {
  brush.scale(width / sprite.width, height / sprite.height);
  brush.lineCap = brush.lineJoin = "round";
  for (const { d, fill, stroke, strokeWidth = 1, opacity = 1 } of sprite.art) {
    const path = new Path2D(d);
    brush.globalAlpha = opacity;
    if (fill && fill !== "none") {
      brush.fillStyle = fill;
      brush.fill(path);
    }
    if (stroke && stroke !== "none") {
      brush.strokeStyle = stroke;
      brush.lineWidth = strokeWidth;
      brush.stroke(path);
    }
  }
  brush.setTransform(1, 0, 0, 1, 0, 0);
  brush.globalAlpha = 1;
}
