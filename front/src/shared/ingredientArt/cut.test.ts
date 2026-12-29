import { grown, inked, snip, torn, turning } from "./cut";
import { type Point, outlinesOf } from "./path";
import { oval } from "./shapes";

const [disc] = outlinesOf(oval(50, 50, 40));

const distance = ([x, y]: Point, [ax, ay]: Point, [bx, by]: Point) => {
    const long = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long));
    return Math.hypot(x - ax - u * (bx - ax), y - ay - u * (by - ay));
};
const furthest = (points: readonly Point[], outline: readonly Point[]) =>
    Math.max(...points.map((point) => Math.min(...outline.map((from, i) => distance(point, from, outline[(i + 1) % outline.length])))));

it("cuts a curve in a few straight ones that stay close to it", () => {
    const cuts = snip(disc, 1);

    expect(cuts.length).toBeLessThan(disc.length / 2);
    expect(cuts.length).toBeGreaterThan(5);
    expect(furthest(disc, cuts)).toBeLessThanOrEqual(1);
});

it("leaves corners where they are", () => {
    const [corners] = outlinesOf("M0 0H40V30H0Z");

    expect(snip(corners, 1).slice(0, 4)).toEqual([[0, 0], [40, 0], [40, 30], [0, 30]]);
});

it("tears along the outline, the same way every time", () => {
    const frayed = torn(disc, 2, 1);

    expect(torn(disc, 2, 1)).toEqual(frayed);
    expect(torn(disc, 2, 2)).not.toEqual(frayed);
    expect(furthest(frayed, disc)).toBeLessThan(5);
});

it.each([disc, [...disc].reverse()])("grows outwards, whichever way the outline runs", (...outline: Point[]) => {
    expect(Math.abs(turning(grown(outline, 3)))).toBeGreaterThan(Math.abs(turning(outline)));
});

it("shows a mark without a length as a dot", () => {
    const dot = inked([[5, 5], [5, 5]], 3, 1);

    expect(Math.abs(turning(dot))).toBeGreaterThan(4);
});
