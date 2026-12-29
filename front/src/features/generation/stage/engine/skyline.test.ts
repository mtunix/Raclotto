import { chance } from "../motion";
import { Skyline } from "./skyline";

it("fits what comes in any order without overlaps, and wastes little", () => {
  const rnd = chance(4);
  const skyline = new Skyline(1000, 2);
  const placed: { x: number; y: number; width: number; height: number }[] = [];
  for (let i = 0; i < 400; i++) {
    const [width, height] = [20 + Math.floor(rnd(i) * 130), 20 + Math.floor(rnd(i + 1000) * 130)];
    const place = skyline.place(width, height);
    if (place) placed.push({ ...place, width, height });
  }

  for (const a of placed) {
    expect(a.x >= 2 && a.y >= 2 && a.x + a.width <= 998 && a.y + a.height <= 998).toBe(true);
    const over = placed.filter((b) => b !== a && a.x < b.x + b.width + 2 && b.x < a.x + a.width + 2 && a.y < b.y + b.height + 2 && b.y < a.y + a.height + 2);
    expect(over).toEqual([]);
  }
  expect(placed.reduce((sum, { width, height }) => sum + width * height, 0)).toBeGreaterThan(700_000);
});

it("has no room for what is too large, and all of it again once cleared", () => {
  const skyline = new Skyline(100, 2);
  expect(skyline.place(97, 10)).toBeNull();
  expect(skyline.place(96, 96)).toEqual({ x: 2, y: 2 });
  expect(skyline.place(1, 1)).toBeNull();
  skyline.clear();
  expect(skyline.place(50, 50)).not.toBeNull();
});
