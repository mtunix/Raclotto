import type { Drawing } from "./drawing";

/** Reads the paths of drawings: absolute M, L, H, V, C, Q and Z. Of any other path it finds nothing. */

export type Point = readonly [x: number, y: number];

interface Part {
    command: string;
    points: Point[];
}

/** The path's commands with their points; H and V come as L. */
export function partsOf(d: string): Part[] {
    if (/[^MLHVCQZ\d\s.,-]/.test(d)) return [];
    let [x, y] = [0, 0];
    return (d.match(/[MLHVCQZ][^MLHVCQZ]*/g) ?? []).map((part) => {
        const command = part[0];
        const numbers = part.slice(1).match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
        const points: Point[] = [];
        if (command === "H") points.push(...numbers.map((to): Point => [to, y]));
        else if (command === "V") points.push(...numbers.map((to): Point => [x, to]));
        else for (let i = 0; i + 1 < numbers.length; i += 2) points.push([numbers[i], numbers[i + 1]]);
        const last = points.at(-1);
        if (last) [x, y] = last;
        return { command: command === "H" || command === "V" ? "L" : command, points };
    });
}

export const round = (value: number) => Math.round(value * 10) / 10;

export type Move = (x: number, y: number) => Point;

export const mapPath = (d: string, move: Move) =>
    partsOf(d).map(({ command, points }) => command + points.map(([x, y]) => move(x, y).map(round).join(" ")).join(" ")).join("");

/** How far apart the points along an outline are, about. */
const STRIDE = 7;
const NODES: Record<string, number> = { L: 1, Q: 2, C: 3 };

/** Points along each outline of the path. */
export function outlinesOf(d: string): Point[][] {
    const outlines: Point[][] = [];
    for (const { command, points } of partsOf(d)) {
        if (command === "M") outlines.push([points[0]]);
        const outline = outlines.at(-1);
        // Each segment draws on from where the last one ended.
        const size = NODES[command];
        if (!outline || !size) continue;
        for (let i = 0; i < points.length; i += size) {
            const nodes = [outline[outline.length - 1], ...points.slice(i, i + size)];
            const [from, to] = [nodes[0], nodes[size]];
            const steps = size === 1 ? 1 : 2 + Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / STRIDE);
            for (let step = 1; step <= steps; step++) outline.push(between(nodes, step / steps));
        }
    }
    return outlines;
}

/** De Casteljau: the point at `t` of the curve these nodes span. */
function between(nodes: readonly Point[], t: number): Point {
    const points = nodes.map(([x, y]) => [x, y]);
    for (let left = points.length - 1; left > 0; left--) {
        for (let i = 0; i < left; i++) {
            points[i][0] += (points[i + 1][0] - points[i][0]) * t;
            points[i][1] += (points[i + 1][1] - points[i][1]) * t;
        }
    }
    return [points[0][0], points[0][1]];
}

/** The path through these points. */
export const through = (points: readonly Point[], closed: boolean) =>
    `M${points.map(([x, y]) => `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join("L")}${closed ? "Z" : ""}`;

/** What a drawing covers of its grid, with room for the hand that cuts it. */
export function boundsOf(drawing: Drawing) {
    const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const { d, stroke, strokeWidth = 0, torn = 0, stray = 1 } of drawing) {
        const reach = (stroke ? strokeWidth / 2 : 0) + torn * 3 + stray + 0.5;
        for (const [x, y] of outlinesOf(d).flat()) {
            bounds.left = Math.min(bounds.left, x - reach);
            bounds.top = Math.min(bounds.top, y - reach);
            bounds.right = Math.max(bounds.right, x + reach);
            bounds.bottom = Math.max(bounds.bottom, y + reach);
        }
    }
    return bounds;
}
