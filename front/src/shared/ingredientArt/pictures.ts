import type { Drawing } from "./drawing";
import { SOFT, castShadow, pasteUp } from "./paper";
import { easel, prepareTiles } from "./prints";

/**
 * Drawings as finished pictures for the page: painted once per size, however many places show them, a slice each frame,
 * so that a list of them never holds the page up. What is painted already shows at once.
 */

const SLICE_MS = 5;
/** Canvases are the first thing a phone runs out of. */
const MOST_KEPT = 160;
/** Sizes in pixels go up in steps, so that a page being resized doesn't paint everything anew. */
const STEP = 8;
/** What the picture shows of the grid, with room for the shadow at the lower right. */
const SHOWN = 109;
const EDGE = 3;
/** Where the shadow falls, in grid units. */
const SHADOW_X = 2.4;
const SHADOW_Y = 3.4;

const pictures = new Map<Drawing, Map<number, HTMLCanvasElement>>();
let kept = 0;

interface Order {
    drawing: Drawing;
    size: number;
    work: Iterator<void>;
    places: Set<HTMLCanvasElement>;
}
const orders: Order[] = [];
let frame = 0;

function* painting(drawing: Drawing, size: number): Generator<void, void> {
    const [piece, picture] = [easel(size, size), easel(size, size)];
    if (!piece || !picture) return;
    yield* prepareTiles("tooth");
    const scale = size / SHOWN;
    yield* pasteUp(piece.brush, drawing, scale, EDGE * scale, EDGE * scale);
    const shadow = castShadow(piece.canvas, scale);
    if (shadow) picture.brush.drawImage(shadow, (SHADOW_X - SOFT) * scale, (SHADOW_Y - SOFT) * scale, size + 2 * SOFT * scale, size + 2 * SOFT * scale);
    picture.brush.drawImage(piece.canvas, 0, 0);
    if (kept >= MOST_KEPT) {
        pictures.clear();
        kept = 0;
    }
    const sizes = pictures.get(drawing) ?? new Map<number, HTMLCanvasElement>();
    pictures.set(drawing, sizes.set(size, picture.canvas));
    kept++;
}

function show(place: HTMLCanvasElement, picture: HTMLCanvasElement) {
    place.width = picture.width;
    place.height = picture.height;
    place.getContext("2d")?.drawImage(picture, 0, 0);
}

function work() {
    frame = 0;
    const until = performance.now() + SLICE_MS;
    while (orders.length > 0 && performance.now() < until) {
        const [{ drawing, size, work, places }] = orders;
        if (places.size > 0 && !work.next().done) continue;
        orders.shift();
        const picture = pictures.get(drawing)?.get(size);
        if (picture) places.forEach((place) => show(place, picture));
    }
    if (orders.length > 0) frame = requestAnimationFrame(work);
}

function withdraw(place: HTMLCanvasElement) {
    for (const { places } of orders) places.delete(place);
}

function order(place: HTMLCanvasElement, drawing: Drawing, size: number) {
    const picture = pictures.get(drawing)?.get(size);
    if (picture) {
        show(place, picture);
        return;
    }
    let open = orders.find((order) => order.drawing === drawing && order.size === size);
    if (!open) orders.push((open = { drawing, size, work: painting(drawing, size), places: new Set() }));
    open.places.add(place);
    frame ||= requestAnimationFrame(work);
}

/** Keeps the drawing's picture in the canvas, as sharp as its size on the page asks for; returns what ends that. */
export function hang(place: HTMLCanvasElement, drawing: Drawing): () => void {
    let shown = 0;
    // It tells the first size before the page is painted, without a layout of our own.
    const observer = new ResizeObserver(([{ contentRect }]) => {
        const pixels = Math.min(contentRect.width, contentRect.height) * window.devicePixelRatio;
        const size = Math.ceil(pixels / STEP) * STEP;
        if (size === shown || size === 0) return;
        shown = size;
        withdraw(place);
        order(place, drawing, size);
    });
    observer.observe(place);
    return () => {
        observer.disconnect();
        withdraw(place);
    };
}
