/**
 * The hand every drawing shares: light from the top left, a flat fill with one shade, one highlight, and the logo's
 * outline on top. Paths use only absolute M, L, C, Q and Z, so that `at` can move and turn them and `body` can shade them.
 */
import { type Drawing, GRID, OUTLINE, type Shape } from "./drawing";

export const INK = OUTLINE.stroke;
const DETAIL_WIDTH = 3;
/** Lines thinner than this vanish at the size of a reel. */
const THINNEST = 2;

const round = (value: number) => Math.round(value * 10) / 10;

type Point = readonly [x: number, y: number];
type Move = (x: number, y: number) => Point;

const partsOf = (d: string) =>
    (d.match(/[MLCQZ][^MLCQZ]*/g) ?? []).map((part) => {
        const numbers = part.slice(1).match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
        const points: Point[] = [];
        for (let i = 0; i + 1 < numbers.length; i += 2) points.push([numbers[i], numbers[i + 1]]);
        return { command: part[0], points };
    });

const mapPath = (d: string, move: Move) =>
    partsOf(d).map(({ command, points }) => command + points.map(([x, y]) => move(x, y).map(round).join(" ")).join(" ")).join("");

function mover(x: number, y: number, scale: number, degrees: number): Move {
    const angle = (degrees * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle) * scale, Math.sin(angle) * scale];
    const middle = GRID / 2;
    return (px, py) => [x + (px - middle) * cos - (py - middle) * sin, y + (px - middle) * sin + (py - middle) * cos];
}

/** The drawing with its middle at x, y, smaller and turned; the outline keeps its width. */
export function at(drawing: Drawing, x: number, y: number, scale = 1, degrees = 0): Shape[] {
    const move = mover(x, y, scale, degrees);
    return drawing.map((shape) => {
        const { strokeWidth } = shape;
        const thinner = strokeWidth === undefined || strokeWidth === OUTLINE.strokeWidth ? {} : { strokeWidth: Math.max(THINNEST, round(strokeWidth * scale)) };
        return { ...shape, ...thinner, d: mapPath(shape.d, move) };
    });
}

/** A smooth curve through "x y x y …"; an exclamation mark after a point makes it a corner. */
export function curve(points: string, closed = false): string {
    const nodes = [...points.matchAll(/(-?[\d.]+)[ ,]+(-?[\d.]+)(!?)/g)].map(([, x, y, corner]) => ({ x: Number(x), y: Number(y), corner: corner === "!" }));
    const last = nodes.length - 1;
    const node = (index: number) => nodes[closed ? (index + nodes.length) % nodes.length : Math.min(last, Math.max(0, index))];
    const handle = (index: number, side: 1 | -1) => {
        const { x, y, corner } = node(index);
        if (corner) return [x, y];
        const [before, after] = [node(index - 1), node(index + 1)];
        return [x + (side * (after.x - before.x)) / 6, y + (side * (after.y - before.y)) / 6];
    };
    let d = `M${nodes[0].x} ${nodes[0].y}`;
    for (let i = 0; i < nodes.length - (closed ? 0 : 1); i++) {
        const to = node(i + 1);
        d += `C${[...handle(i, 1), ...handle(i + 1, -1), to.x, to.y].map(round).join(" ")}`;
    }
    return closed ? `${d}Z` : d;
}

export const blob = (points: string) => curve(points, true);

/** How far a curve's handles reach to draw a quarter of a circle. */
const QUARTER = 0.5523;

export function oval(x: number, y: number, rx: number, ry = rx, degrees = 0): string {
    const q = QUARTER;
    const unit = `M-1 0C-1 ${-q} ${-q} -1 0 -1C${q} -1 1 ${-q} 1 0C1 ${q} ${q} 1 0 1C${-q} 1 -1 ${q} -1 0Z`;
    const angle = (degrees * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return mapPath(unit, (px, py) => [x + px * rx * cos - py * ry * sin, y + px * rx * sin + py * ry * cos]);
}

/** Discs of one size in a single path, at "x y x y …". */
export const dots = (centres: string, r: number, ry = r, degrees = 0) =>
    [...centres.matchAll(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map(([, x, y]) => oval(Number(x), Number(y), r, ry, degrees)).join("");

export function box(x: number, y: number, width: number, height: number, r: number): string {
    const [right, bottom] = [x + width, y + height];
    return `M${x + r} ${y}L${right - r} ${y}Q${right} ${y} ${right} ${y + r}L${right} ${bottom - r}Q${right} ${bottom} ${right - r} ${bottom}L${x + r} ${bottom}Q${x} ${bottom} ${x} ${bottom - r}L${x} ${y + r}Q${x} ${y} ${x + r} ${y}Z`;
}

/** A star with `points` rounded tips, such as a tomato's calyx. */
export function star(x: number, y: number, outer: number, inner: number, points: number, degrees = 0): string {
    const nodes = Array.from({ length: points * 2 }, (_, i) => {
        const angle = ((degrees - 90 + (i * 180) / points) * Math.PI) / 180;
        const r = i % 2 ? inner : outer;
        return `${round(x + r * Math.cos(angle))} ${round(y + r * Math.sin(angle))}`;
    });
    return `M${nodes.join("L")}Z`;
}

/** Makes a drawing when it is first asked for: an evening needs twenty of the two hundred, and a phone feels them all. */
export function once(draw: () => Drawing): () => Drawing {
    let drawn: Drawing | undefined;
    return () => (drawn ??= draw());
}

export const flat = (d: string, fill: string, opacity?: number): Shape => (opacity === undefined ? { d, fill } : { d, fill, opacity });
export const inked = (d: string, fill: string): Shape => ({ d, fill, ...OUTLINE });
export const line = (d: string, strokeWidth = DETAIL_WIDTH, stroke: string = INK): Shape => ({ d, stroke, strokeWidth });
export const shine = (d: string, strokeWidth = 5): Shape => ({ d, stroke: "#FFFFFF", strokeWidth, opacity: 0.65 });

/** How far apart the points along an outline are, about: further, and a long shade shows its corners. */
const STRIDE = 7;

/** Points along each closed outline of the path. */
export function outlinesOf(d: string): Point[][] {
    const outlines: Point[][] = [];
    for (const { command, points } of partsOf(d)) {
        if (command === "M") outlines.push([points[0]]);
        const outline = outlines[outlines.length - 1];
        // Each segment draws on from where the last one ended.
        const size = { M: 0, L: 1, Q: 2, C: 3 }[command] ?? 0;
        for (let i = 0; size > 0 && i < points.length; i += size) {
            const nodes = [outline[outline.length - 1], ...points.slice(i, i + size)];
            const [from, to] = [nodes[0], nodes[size]];
            const steps = 2 + Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / STRIDE);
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

function contains(outline: readonly Point[], [x, y]: Point): boolean {
    let inside = false;
    let [ax, ay] = outline[outline.length - 1];
    for (const [bx, by] of outline) {
        if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
        [ax, ay] = [bx, by];
    }
    return inside;
}

/** What of the form the light from the top left reaches: its outline, drawn in by `depth` where it faces away. */
function litPart(d: string, depth: number): string {
    return outlinesOf(d).map((outline) => {
        const count = outline.length;
        const ahead = (i: number) => outline[(i + 1) % count];
        const area = outline.reduce((sum, [x, y], i) => sum + x * ahead(i)[1] - ahead(i)[0] * y, 0);
        const lit = outline.map(([x, y], i) => {
            const [before, after] = [outline[(i + count - 1) % count], ahead(i)];
            const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
            const away = (Math.sign(area) * (dy * 0.6 - dx * 0.8)) / (Math.hypot(dx, dy) || 1);
            const drawnIn = (by: number): Point => [x - by * 0.6, y - by * 0.8];
            let inwards = Math.max(0, away) * depth;
            // A thin tip is narrower than the shade: it would be pushed out at the other side.
            while (inwards > 1 && !contains(outline, drawnIn(inwards))) inwards /= 2;
            return drawnIn(inwards).map(round).join(" ");
        });
        return `M${lit.join("L")}Z`;
    }).join("");
}

/** A form with its shade at the lower right, `depth` wide, and what lies on it below its outline. */
export function body(d: string, fill: string, shade: string, details: Drawing = [], depth = 9): Shape[] {
    return [flat(d, shade), flat(litPart(d, depth), fill), ...details, line(d, OUTLINE.strokeWidth)];
}
