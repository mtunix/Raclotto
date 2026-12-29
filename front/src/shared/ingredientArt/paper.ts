import { dense, grown, inked, scatter, snip, torn, turning, wander } from "./cut";
import type { Drawing, Shape } from "./drawing";
import { type Point, outlinesOf, through } from "./path";
import { type Tile, easel, printOf, toothOf } from "./prints";

/**
 * Paints drawings as cut paper with a 2D canvas, at any size: `scale` pixels a grid unit. Every piece lies in the light
 * from the top left and casts a shadow on what is glued below it, never beside the drawing: `castShadow` makes that one
 * a picture of its own, as it has to fall the same way however the drawing is turned. No canvas `filter` anywhere, for
 * Safari has none. The same drawing always comes out the same.
 */

type Brush = CanvasRenderingContext2D;

/** Where the light comes from, as a way to go. */
const [LIGHT_X, LIGHT_Y] = [-0.6, -0.8];
const DARK = "#26140857";
/** Where two papers touch. */
const SEAM = "#2614084d";
const LIT_EDGE = "#fff8e66b";
const DARK_EDGE = "#28120538";
const CORE = "#F3ECDF";
/** Below so many pixels a unit nobody sees the paper's tooth, or a soft shadow. */
const FINE = 0.6;

const LIFT = 1;

export interface Cut {
    points: Point[];
    d: string;
}
const cutAlong = (points: Point[]): Cut => ({ points, d: through(points, true) });

function cutOut({ d, stray = 1, torn: tatter = 0 }: Shape, seed: number): Cut[] {
    return outlinesOf(d)
        .filter((outline) => outline.length > 2)
        .map((outline) => cutAlong(tatter ? torn(outline, tatter, seed) : snip(wander(outline, 0.8 * stray, seed), 0.3 + 0.7 * stray)));
}

/** The sides of a cut that face the light, or face away from it, as wide as the paper is thick. */
function sides({ points }: Cut, width: number, towards: 1 | -1): string {
    const way = Math.sign(turning(points));
    let path = "";
    points.forEach(([ax, ay], i) => {
        const [bx, by] = points[(i + 1) % points.length];
        const long = Math.hypot(bx - ax, by - ay);
        if (long < 0.05) return;
        const [outX, outY] = [((by - ay) / long) * way, (-(bx - ax) / long) * way];
        const facing = (outX * LIGHT_X + outY * LIGHT_Y) * towards;
        if (facing < 0.12) return;
        const [inX, inY] = [-outX * width * facing, -outY * width * facing];
        path += through([[ax, ay], [bx, by], [bx + inX, by + inY], [ax + inX, ay + inY]], true);
    });
    return path;
}

class Table {
    private readonly brush: Brush;
    private readonly scale: number;
    private readonly x: number;
    private readonly y: number;

    constructor(brush: Brush, scale: number, x: number, y: number) {
        this.brush = brush;
        this.scale = scale;
        this.x = x;
        this.y = y;
    }

    /** Fills the path, moved by so many units. */
    fill(d: string, style: string | CanvasPattern, dx = 0, dy = 0) {
        const { brush, scale } = this;
        brush.setTransform(scale, 0, 0, scale, this.x + dx * scale, this.y + dy * scale);
        brush.fillStyle = style;
        brush.fill(new Path2D(d), "evenodd");
    }

    /** Lays a tile's pattern over the path. */
    print(d: string, tile: Tile | null, degrees = 0, across = 1, shift = 0) {
        const pattern = tile && this.brush.createPattern(tile.image, "repeat");
        if (!pattern) return;
        const angle = (degrees * Math.PI) / 180;
        const [cos, sin] = [Math.cos(angle) * across, Math.sin(angle) * across];
        pattern.setTransform({ a: cos * tile.acrossX, b: sin * tile.acrossX, c: -sin * tile.acrossY, d: cos * tile.acrossY, e: shift * 97, f: shift * 61 });
        this.fill(d, pattern);
    }

    /** The shadow on what is there already, never beside it. */
    shade(d: string, lift: number) {
        const { brush, scale } = this;
        brush.globalCompositeOperation = "source-atop";
        if (scale >= FINE && lift > 0.7) {
            brush.shadowColor = DARK;
            brush.shadowBlur = (lift * 2.5 + 1.5) * scale;
            brush.shadowOffsetX = lift * 0.85 * scale;
            brush.shadowOffsetY = lift * 1.2 * scale;
            this.fill(d, CORE);
            brush.shadowColor = "#00000000";
        }
        const seam = Math.min(1.4, lift);
        this.fill(d, SEAM, seam * 0.55, seam * 0.9);
        brush.globalCompositeOperation = "source-over";
    }
}

/** Glues on one piece of paper. */
function glue(table: Table, brush: Brush, shape: Shape, seed: number, scale: number, first: boolean) {
    const { fill = "", paper = "plain", print = "", turn = 0, lift = LIFT, opacity = 1, holes } = shape;
    const pieces = cutOut(shape, seed);
    const punched = holes ? outlinesOf(holes).map((outline) => through(outline, true)).join("") : "";
    // A path with curves nobody here can follow stays as smooth as it is.
    const cut = pieces.length > 0 ? pieces.map(({ d }) => d).join("") + punched : shape.d;
    let under = cut;
    if (shape.torn) under = pieces.map(({ points }) => through(torn(grown(points, shape.torn! * 1.3), shape.torn! * 0.5, seed + 20), true)).join("") + punched;
    if (!first && lift > 0) table.shade(under, lift);
    brush.globalAlpha = opacity;
    if (shape.torn) table.fill(under, CORE);
    table.fill(cut, fill);
    if (paper !== "plain") table.print(cut, printOf(paper, print), turn);
    // Its tooth is as fine as the screen, whatever the size.
    if (scale >= FINE) table.print(under, toothOf(), turn + 180 * scatter(seed, 1, 1), Math.min(1.5, Math.max(1, scale * 0.6)) / scale, scatter(seed, 2, 1));
    if (lift > 0 && !shape.torn) {
        const width = Math.min(1, lift) * Math.max(1.2, 0.8 / scale);
        table.fill(pieces.map((piece) => sides(piece, width, 1)).join(""), LIT_EDGE);
        table.fill(pieces.map((piece) => sides(piece, width, -1)).join(""), DARK_EDGE);
    }
    brush.globalAlpha = 1;
}

/** Draws a mark, or lays a thread. */
function mark(table: Table, brush: Brush, { d, stroke = "", strokeWidth = 1, opacity = 1, lift = 0, stray = 1 }: Shape, seed: number, scale: number, x: number, y: number) {
    const closed = d.trimEnd().endsWith("Z");
    const width = Math.max(strokeWidth, 0.9 / scale);
    const lines = outlinesOf(d).map((outline) => {
        const line = outline.length > 1 ? wander(dense(closed ? [...outline, outline[0]] : outline, 8, false), 0.7 * stray, seed, 20) : [...outline, outline[0]];
        return through(inked(line, width, seed), true);
    });
    brush.globalAlpha = opacity;
    if (lines.length === 0) {
        brush.setTransform(scale, 0, 0, scale, x, y);
        brush.lineWidth = width;
        brush.strokeStyle = stroke;
        brush.stroke(new Path2D(d));
    }
    for (const line of lines) {
        if (lift > 0) table.shade(line, lift);
        table.fill(line, stroke);
    }
    brush.globalAlpha = 1;
}

/** Puts the drawing together, a piece at each step, with its grid's 0/0 at x, y. Leaves the brush as it was new. */
export function* pasteUp(brush: Brush, drawing: Drawing, scale: number, x = 0, y = 0): Generator<void, void> {
    const table = new Table(brush, scale, x, y);
    for (let i = 0; i < drawing.length; i++) {
        const shape = drawing[i];
        if (shape.fill) glue(table, brush, shape, i + 1, scale, i === 0);
        else mark(table, brush, shape, i + 1, scale, x, y);
        brush.setTransform(1, 0, 0, 1, 0, 0);
        yield;
    }
}

export function paint(brush: Brush, drawing: Drawing, scale: number, x = 0, y = 0) {
    for (const step = pasteUp(brush, drawing, scale, x, y); !step.next().done; );
}

/** How far a shadow reaches beyond what casts it, in grid units. */
export const SOFT = 12;
/** A shadow has nothing fine in it: so many units a pixel do. */
const SHADOW_SCALE = 0.4;

/**
 * The shadow of a picture painted at `scale`, soft and all black, `SOFT` units larger at each side; for whoever shows
 * the picture to lay below it.
 */
export function castShadow(picture: HTMLCanvasElement, scale: number): HTMLCanvasElement | null {
    const small = Math.min(1, SHADOW_SCALE / scale);
    const [width, height, edge] = [picture.width * small, picture.height * small, SOFT * SHADOW_SCALE];
    const made = easel(width + 2 * edge, height + 2 * edge);
    if (!made) return null;
    const { canvas, brush } = made;
    // Only the shadows, which are thrown back in from outside.
    const away = canvas.width + 8;
    brush.shadowOffsetX = away;
    for (const [blur, color] of [[6, "#1c0e068c"], [2, "#1c0e0673"]] as const) {
        brush.shadowBlur = blur * (scale * small);
        brush.shadowColor = color;
        brush.drawImage(picture, edge - away, edge, width, height);
    }
    return canvas;
}
