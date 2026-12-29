/** The hand every drawing shares: how its pieces are cut, put in place and marked. */
import { type Drawing, GRID, OUTLINE, type Shape } from "./drawing";
import { dense } from "./cut";
import { type Move, type Point, mapPath, outlinesOf, round, through } from "./path";

export const INK = OUTLINE.stroke;
/** What marks are drawn with, unless they have a colour of their own. */
export const PEN = "#33221A";
const DETAIL_WIDTH = 3;
/** Lines thinner than this vanish at the size of a reel. */
const THINNEST = 2;

function mover(x: number, y: number, scale: number, degrees: number, middle: number): Move {
    const angle = (degrees * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle) * scale, Math.sin(angle) * scale];
    return (px, py) => [x + (px - middle) * cos - (py - middle) * sin, y + (px - middle) * sin + (py - middle) * cos];
}

function moved(drawing: Drawing, move: Move, scale: number, degrees: number, thinnest: number): Shape[] {
    return drawing.map((shape) => {
        const { d, holes, strokeWidth, lift, torn, turn = 0 } = shape;
        return {
            ...shape,
            d: mapPath(d, move),
            ...(holes && { holes: mapPath(holes, move) }),
            ...(strokeWidth && { strokeWidth: Math.max(Math.min(thinnest, strokeWidth), strokeWidth * scale) }),
            ...(lift && { lift: lift * scale }),
            ...(torn && { torn: torn * scale }),
            ...(degrees && { turn: turn + degrees }),
        };
    });
}

/** A food's drawing with its middle at x, y, smaller and turned, as one of several in a food; its marks stay wide enough to be seen in a list. */
export const at = (drawing: Drawing, x: number, y: number, scale = 1, degrees = 0) => moved(drawing, mover(x, y, scale, degrees, GRID / 2), scale, degrees, THINNEST);

/** Any other drawing, which lies around its 0/0, with that at x, y. */
export const put = (drawing: Drawing, x: number, y: number, scale = 1, degrees = 0) => moved(drawing, mover(x, y, scale, degrees, 0), scale, degrees, 0);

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

/** A band along a curve, as wide as `from` at its beginning and `to` at its rounded end: a tentacle, hose, noodle or rope. */
export function ribbon(points: string, from: number, to: number) {
    const line = dense(outlinesOf(curve(points))[0], 6, false);
    const last = line.length - 1;
    /** The place at that share of the length, `aside` from the middle by a share of half the width. */
    const on = (share: number, aside = 0): Point => {
        const i = Math.round(share * last);
        const [[ax, ay], [bx, by]] = [line[Math.max(0, i - 2)], line[Math.min(last, i + 2)]];
        const long = Math.hypot(bx - ax, by - ay) || 1;
        const half = (widthAt(share) / 2) * aside;
        return [line[i][0] - ((by - ay) / long) * half, line[i][1] + ((bx - ax) / long) * half];
    };
    const widthAt = (share: number) => from + (to - from) * share ** 0.85;
    const [tip, near] = [line[last], line[Math.max(0, last - 2)]];
    const ahead = Math.atan2(tip[1] - near[1], tip[0] - near[0]);
    const end = Array.from({ length: 5 }, (_, i): Point => {
        const angle = ahead + Math.PI / 2 - ((i + 1) / 6) * Math.PI;
        return [tip[0] + (Math.cos(angle) * to) / 2, tip[1] + (Math.sin(angle) * to) / 2];
    });
    const edge = (aside: number) => line.map((_, i) => on(i / last, aside));
    return { form: through([...edge(1), ...end, ...edge(-1).reverse()], true), on, widthAt };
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
export function once<Made extends object = Drawing>(draw: () => Made): () => Made {
    let drawn: Made | undefined;
    return () => (drawn ??= draw());
}

type Way = Omit<Shape, "d" | "fill" | "stroke" | "strokeWidth">;
const isPath = (form: string) => form.startsWith("M");

/** A piece of paper, cut along a path or through the points `curve` takes. */
export const cut = (form: string, fill: string, way?: Way): Shape => ({ d: isPath(form) ? form : blob(form), fill, ...way });
/** The same, torn. */
export const tear = (form: string, fill: string, torn = 2.2, way?: Way): Shape => cut(form, fill, { torn, ...way });
/** Painted or printed on the piece below: no paper of its own. */
export const flat = (form: string, fill: string, opacity?: number): Shape => cut(form, fill, opacity === undefined ? { lift: 0 } : { lift: 0, opacity });
/** A mark by pen along a path or through points. */
export const pen = (form: string, strokeWidth = 2.6, stroke: string = PEN): Shape => ({ d: isPath(form) ? form : curve(form), stroke, strokeWidth });
/** A thread, whisker or wire: a line with a shadow. */
export const thread = (form: string, strokeWidth = 1.4, stroke = "#F4E9D3", lift = 2): Shape => ({ ...pen(form, strokeWidth, stroke), lift });

/** A brass split pin, which holds a joint. */
export const pin = (x: number, y: number, r = 6): Shape[] => [
    cut(oval(x, y, r), "#C9962F", { lift: 1.4, stray: 0 }),
    flat(oval(x - r * 0.28, y - r * 0.34, r * 0.34, r * 0.24, -35), "#FFEDB4"),
];

/** A strip of sticky tape with its middle at x, y. */
export function tape(x: number, y: number, degrees = 0, width = 74, color = "#F0DEAA"): Shape[] {
    const teeth = (side: 1 | -1) => Array.from({ length: 9 }, (_, i) => `L${side * (width / 2 - (i % 2) * 3)} ${side * (-13 + i * 3.25)}`).join("");
    return put(
        [cut(`M${width / 2} -13${teeth(1)}${teeth(-1)}Z`, color, { lift: 0.6, stray: 0, opacity: 0.8 }), pen(`${6 - width / 2},-8 0,-5 ${width / 2 - 12},-8`, 2.4, "#FFF6DC")],
        x, y, 1, degrees,
    );
}

// Drawings from before there was paper: a piece loses its outline, a highlight fades.
export const inked = (d: string, fill: string): Shape => ({ d, fill });
export const line = (d: string, strokeWidth = DETAIL_WIDTH, stroke: string = PEN): Shape => ({ d, stroke, strokeWidth });
export const shine = (d: string, strokeWidth = 5): Shape => ({ d, stroke: "#FFF8E6", strokeWidth, opacity: 0.35 });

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
    return outlinesOf(d).map((sparse) => {
        const outline = dense(sparse, 7, true);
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

/** A form in two papers: the darker one shows at the lower right, `depth` wide. */
export function body(d: string, fill: string, shade: string, details: Drawing = [], depth = 9): Shape[] {
    return [cut(d, shade), cut(litPart(d, depth), fill, { lift: 1.2 }), ...details];
}
