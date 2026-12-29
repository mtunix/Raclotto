import { Picture } from "../picture";
import type { View } from "../scene";
import { Goo, type Outline } from "./goo";

const VIEW: View = { halfWidth: 50, halfHeight: 100 };

function poured(draw: (p: Picture) => void) {
  const picture = new Picture();
  draw(picture);
  picture.pour("cheese");
  const goo = new Goo();
  goo.fill(picture, picture.goo[0], VIEW);
  return goo;
}

function reach(line: Outline) {
  const xs = line.filter((_, i) => i % 2 === 0);
  const ys = line.filter((_, i) => i % 2 === 1);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

it("draws a line around a ball where it is seen", () => {
  const goo = poured((p) => p.blob(10, -20, 12, 6));
  const lines = goo.outlines(0);

  expect(lines).toHaveLength(1);
  const { left, right, top, bottom } = reach(lines[0]);
  expect(left).toBeCloseTo(-2, 0);
  expect(right).toBeCloseTo(22, 0);
  expect(top).toBeCloseTo(-26, 0);
  expect(bottom).toBeCloseTo(-14, 0);
  expect(goo.depthAt(10, -20)).toBeGreaterThan(5);
  expect(goo.depthAt(30, -20)).toBeLessThan(0);
});

it("melts balls together that are near each other, and only those", () => {
  const near = poured((p) => {
    p.blob(-9, 0, 10);
    p.blob(9, 0, 10);
  });
  const apart = poured((p) => {
    p.blob(-25, 0, 10);
    p.blob(25, 0, 10);
  });

  expect(near.outlines(0)).toHaveLength(1);
  expect(apart.outlines(0)).toHaveLength(2);
});

it("closes the line of goo that covers the screen out of sight", () => {
  const [line, ...others] = poured((p) => p.slab(0, 0, 400, 600)).outlines(0);

  expect(others).toEqual([]);
  const { left, right, top, bottom } = reach(line);
  expect(left).toBeLessThan(-VIEW.halfWidth);
  expect(right).toBeGreaterThan(VIEW.halfWidth);
  expect(top).toBeLessThan(-VIEW.halfHeight);
  expect(bottom).toBeGreaterThan(VIEW.halfHeight);
});

it("has no line without goo in sight", () => {
  expect(poured((p) => p.blob(300, 0, 10)).outlines(0)).toEqual([]);
});
