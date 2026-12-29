import type { Point } from "./path";

/** What scissors, fingers and a pen in somebody's hand make of an ideal outline. The same outline always comes out the same. */

const mix = (from: number, to: number, u: number) => from + (to - from) * u;
const smooth = (u: number) => u * u * (3 - 2 * u);

/** A number between -1 and 1 for each place on a lattice. */
export function scatter(x: number, y: number, seed: number): number {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return (((n ^ (n >>> 16)) >>> 0) / 4294967296) * 2 - 1;
}

/** The same, smooth between the places; it starts over after `acrossX` and `acrossY` of them. */
export function noise(x: number, y: number, seed: number, acrossX = 1e6, acrossY = 1e6): number {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [smooth(x - i), smooth(y - j)];
    const at = (a: number, b: number) => scatter(((a % acrossX) + acrossX) % acrossX, ((b % acrossY) + acrossY) % acrossY, seed);
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
}

/** Twice the area, negative if the outline runs the other way round. */
export function turning(outline: readonly Point[]): number {
    let sum = 0;
    outline.forEach(([x, y], i) => {
        const [nextX, nextY] = outline[(i + 1) % outline.length];
        sum += x * nextY - nextX * y;
    });
    return sum;
}

const WANDER = 34;

/** Off the line by up to `amount`, in long waves. */
export const wander = (points: readonly Point[], amount: number, seed: number, wave = WANDER): Point[] =>
    points.map(([x, y]) => [x + amount * noise(x / wave, y / wave, seed), y + amount * noise(x / wave + 31, y / wave + 17, seed + 5)]);

/** Scissors go straight and turn: of a curve only the points stay that are further than `most` from a straight cut. */
export function snip(outline: readonly Point[], most: number): Point[] {
    if (outline.length < 5) return [...outline];
    const points = [...outline, outline[0]];
    const kept = new Set([0]);
    let [far, furthest] = [0, 0];
    points.forEach(([x, y], i) => {
        const distance = Math.hypot(x - points[0][0], y - points[0][1]);
        if (distance > furthest) [far, furthest] = [i, distance];
    });
    kept.add(far);
    const spans = [[0, far], [far, points.length - 1]];
    for (let span = spans.pop(); span; span = spans.pop()) {
        const [from, to] = span;
        const [[ax, ay], [bx, by]] = [points[from], points[to]];
        const long = Math.hypot(bx - ax, by - ay) || 1;
        let [corner, off] = [-1, most];
        for (let i = from + 1; i < to; i++) {
            const distance = Math.abs((points[i][0] - ax) * (by - ay) - (points[i][1] - ay) * (bx - ax)) / long;
            if (distance > off) [corner, off] = [i, distance];
        }
        if (corner < 0) continue;
        kept.add(corner);
        spans.push([from, corner], [corner, to]);
    }
    return [...kept].sort((a, b) => a - b).map((i) => points[i]);
}

/** Pushed outwards by `by`. */
export function grown(outline: readonly Point[], by: number): Point[] {
    const way = Math.sign(turning(outline)) * by;
    const count = outline.length;
    return outline.map(([x, y], i) => {
        const [before, after] = [outline[(i + count - 1) % count], outline[(i + 1) % count]];
        const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
        const long = Math.hypot(dx, dy) || 1;
        return [x + (dy / long) * way, y - (dx / long) * way];
    });
}

/** The same line with a point at least every `step`. */
export function dense(line: readonly Point[], step: number, closed: boolean): Point[] {
    const points: Point[] = [];
    line.forEach(([x, y], i) => {
        if (i === line.length - 1 && !closed) return points.push([x, y]);
        const [toX, toY] = line[(i + 1) % line.length];
        const steps = Math.max(1, Math.round(Math.hypot(toX - x, toY - y) / step));
        for (let at = 0; at < steps; at++) points.push([mix(x, toX, at / steps), mix(y, toY, at / steps)]);
    });
    return points;
}

const TATTER = 2.5;

/** Torn along the outline: frayed by about `amount`. */
export const torn = (outline: readonly Point[], amount: number, seed: number): Point[] =>
    dense(outline, TATTER, true).map(([x, y]) => {
        const off = (key: number) => amount * (noise(x / 7, y / 7, seed + key) + 0.7 * noise(x / 2.6, y / 2.6, seed + key + 1));
        return [x + off(0), y + off(2)];
    });

/** What a pen leaves along the line: an outline of living width, thin where it was put down and lifted. */
export function inked(line: readonly Point[], width: number, seed: number): Point[] {
    const [left, right]: [Point[], Point[]] = [[], []];
    const last = line.length - 1;
    line.forEach(([x, y], i) => {
        const [before, after] = [line[Math.max(0, i - 1)], line[Math.min(last, i + 1)]];
        const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
        const long = Math.hypot(dx, dy);
        // Where the pen only touched the paper it has no way to go.
        const [wayX, wayY] = long > 0 ? [dx / long, dy / long] : [1, 0];
        const half = (width / 2) * (i === 0 || i === last ? 0.62 : 1 + 0.22 * noise(i / 1.7, seed, seed));
        // It overshoots a little at both ends, so a dot shows too.
        const ahead = i === 0 ? -half : i === last ? half : 0;
        const [px, py] = [x + wayX * ahead, y + wayY * ahead];
        left.push([px - wayY * half, py + wayX * half]);
        right.push([px + wayY * half, py - wayX * half]);
    });
    return [...left, ...right.reverse()];
}
