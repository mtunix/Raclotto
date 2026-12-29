import type { BoxPlan } from "./boxPlan";

interface DuskProps {
    plan: BoxPlan;
    /** Where the lamp hangs. */
    lamp: { x: number; y: number };
}

/** By night: what of the board the lamp doesn't reach. Its cone has hard edges, as if cut from paper. */
export function Dusk({ plan, lamp }: DuskProps) {
    const { width, height, lid, sign, left, right, wide, low } = plan;
    const end = lid + sign;
    /** How far to each side the light reaches at a height. */
    const reach = (y: number, from: number, to: number, bottom: number) => from + ((to - from) * (y - lamp.y)) / (bottom - lamp.y);
    const rightAt = (y: number) => reach(y, lamp.x + 23, width * (wide ? 1.12 : 0.96), height + 30);
    const leftEnd = lid + (wide ? 190 : 78);
    const leftAt = (y: number) => reach(y, lamp.x - 25, -6, leftEnd);
    const last = Math.min(rightAt(height), right);
    const corner = last < right ? [[right, height - 2], [last, height - 2]] : [[right, lamp.y + ((height + 30 - lamp.y) * (right - lamp.x - 23)) / (rightAt(height + 30) - lamp.x - 23)]];
    const out = [
        [[rightAt(lid - 2), lid - 2], [width - 7, lid - 3], [width - 9, end - 7], [width - 19, end], [right, end + 1], ...corner],
        [[6, lid - 2], [leftAt(lid - 2), lid - 2], [left, lamp.y + ((leftEnd - lamp.y) * (lamp.x - 25 - left)) / (lamp.x - 19)], [left, end], [6, end - 4]],
    ];
    // Of the flap at the back, what is beside the lamp.
    const flap = lid - (low ? 25 : wide ? 40 : 34) - 1;
    const back = [[lamp.x + 12, flap], [width * 0.88 + 2, flap], [width * 0.88 + 3, lid + 4], [rightAt(lid + 4), lid + 4], [lamp.x + 23, lamp.y]];
    return [back, ...out].map((points) => (
        <span key={points[0].join()} className={points === back ? "bandit-dusk bandit-dusk-back" : "bandit-dusk"} style={{ clipPath: `polygon(${points.map(([x, y]) => `${x}px ${y}px`).join(", ")})` }} />
    ));
}
