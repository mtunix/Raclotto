import { render } from "@testing-library/react";
import { Dusk } from "./Dusk";
import { planBox } from "./boxPlan";

type Point = [x: number, y: number];

/** Whether the point is within the outline. */
const covers = (outline: Point[], [x, y]: Point) => outline.reduce((inside, [ax, ay], i) => {
    const [bx, by] = outline.at(i - 1) as Point;
    return (ay > y) !== (by > y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay) ? !inside : inside;
}, false);

const boxes = [288, 358, 430, 660, 900].flatMap((width) => [1, 3, 5, 7, 12, 19].map((count) => [width, count] as const));

it.each(boxes)("lies in the corners the lamp doesn't reach, %i px wide with %i reels", (width, count) => {
    const plan = planBox(width, count);
    const lamp = { x: width * 0.155, y: plan.lid - 13 };
    const { container } = render(<Dusk plan={plan} lamp={lamp} />);

    const outlines = [...container.querySelectorAll<HTMLElement>(".bandit-dusk")].map(({ style }) =>
        [...style.clipPath.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)].map(([, x, y]): Point => [Number(x), Number(y)]));
    expect(outlines).toHaveLength(3);
    const dark = (x: number, y: number) => outlines.some((outline) => covers(outline, [x, y]));
    expect(dark(lamp.x, plan.lid + 10)).toBe(false);
    expect(dark(width / 2, plan.button.y)).toBe(false);
    for (const { reels: [first] } of plan.rows) expect(dark(first.x + first.width / 2, first.y + first.height / 2)).toBe(false);
    expect(dark(plan.left + 2, plan.lid + 8)).toBe(true);
    expect(dark(width - 40, plan.lid + 8)).toBe(true);
    for (const [x, y] of outlines.flat()) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width);
        expect(y).toBeLessThanOrEqual(plan.height);
    }
});
