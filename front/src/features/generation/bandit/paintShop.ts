import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { SOFT, castShadow, pasteUp } from "../../../shared/ingredientArt/paper";
import { boundsOf } from "../../../shared/ingredientArt/path";
import { easel } from "../../../shared/ingredientArt/prints";

/**
 * Paints what the bandit is made of, once each, a slice per frame, so that neither the page nor a turning reel waits for
 * it. The pictures come as images rather than canvases: a page keeps every canvas on a layer of its own, which dozens of
 * them on the reels make slow. They take a few megabytes, so `close` gives them back when the machine leaves the page.
 */

/** Something to paint, one unit of its drawing for each pixel of the page. */
export interface Job {
    /** The same key, the same picture. */
    key: string;
    draw: () => Drawing;
    /** The part of the drawing to show, such as one that goes on in the next picture; left out, all of it. */
    box?: Box;
    /** Whether it lies on something, and throws a shadow there. */
    loose?: boolean;
    /** Pixels a pixel of the page, where the usual two would be wasted. */
    fineness?: number;
}

export interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Painted extends Box {
    url: string;
}

const SLICE_MS = 6;
/** While something moves, which needs most of each frame. */
const BUSY_SLICE_MS = 3;
const FINEST = 2;

/** Where shadows fall, as in the lists of ingredients. */
const [SHADOW_X, SHADOW_Y] = [2.4, 3.4];

const roomFor = (art: Drawing): Box => {
    const { left, top, right, bottom } = boundsOf(art);
    const [x, y] = [Math.floor(left) - 6, Math.floor(top) - 5];
    return { x, y, width: Math.ceil(right) + 12 - x, height: Math.ceil(bottom) + 14 - y };
};

function* painting({ draw, box, loose = !box, fineness }: Job): Generator<void, { canvas: HTMLCanvasElement; box: Box } | null> {
    const art = draw();
    yield;
    const place = box ?? roomFor(art);
    const scale = fineness ?? Math.min(FINEST, Math.max(1, window.devicePixelRatio));
    const [width, height] = [place.width * scale, place.height * scale];
    const piece = easel(width, height);
    if (!piece) return null;
    yield* pasteUp(piece.brush, art, scale, -place.x * scale, -place.y * scale);
    if (!loose) return { canvas: piece.canvas, box: place };
    const whole = easel(width, height);
    const shadow = castShadow(piece.canvas, scale);
    if (!whole || !shadow) return { canvas: piece.canvas, box: place };
    whole.brush.drawImage(shadow, (SHADOW_X - SOFT) * scale, (SHADOW_Y - SOFT) * scale, width + 2 * SOFT * scale, height + 2 * SOFT * scale);
    whole.brush.drawImage(piece.canvas, 0, 0);
    return { canvas: whole.canvas, box: place };
}

const urlOf = (canvas: HTMLCanvasElement) =>
    new Promise<string | null>((resolve) => canvas.toBlob((blob) => resolve(blob && URL.createObjectURL(blob))));

export interface PaintShop {
    /** Has the job painted, before those of a higher `rank`, unless that is done or on its way. */
    order: (job: Job, rank: number) => void;
    painted: (key: string) => Painted | undefined;
    subscribe: (onPainted: () => void) => () => void;
    /** Whether something on the page moves meanwhile. */
    hush: (busy: boolean) => void;
    /** Gives back every picture. Orders after that open it again. */
    close: () => void;
}

export function openPaintShop(): PaintShop {
    let waiting: { job: Job; rank: number }[] = [];
    let work: ReturnType<typeof painting> | undefined;
    let ordered = new Set<string>();
    let pictures = new Map<string, Painted>();
    const listeners = new Set<() => void>();
    let [frame, slice] = [0, SLICE_MS];

    async function deliver(key: string, canvas: HTMLCanvasElement, box: Box) {
        const shelf = pictures;
        const url = await urlOf(canvas);
        // Phones count the memory of a canvas until it is collected, which may take them a while.
        canvas.width = 0;
        if (!url) return;
        if (shelf !== pictures) {
            URL.revokeObjectURL(url);
            return;
        }
        pictures.set(key, { url, ...box });
        listeners.forEach((listener) => listener());
    }

    function paint() {
        frame = 0;
        const until = performance.now() + slice;
        do {
            const [next] = waiting;
            if (!next) break;
            work ??= painting(next.job);
            const step = work.next();
            if (!step.done) continue;
            waiting.shift();
            work = undefined;
            if (step.value) void deliver(next.job.key, step.value.canvas, step.value.box);
        } while (performance.now() < until);
        if (waiting.length > 0) frame = requestAnimationFrame(paint);
    }

    return {
        order(job, rank) {
            if (ordered.has(job.key)) return;
            ordered.add(job.key);
            // What is on the easel stays there.
            const begun = work ? 1 : 0;
            const before = waiting.findIndex((other, i) => i >= begun && other.rank > rank);
            waiting.splice(before < 0 ? waiting.length : before, 0, { job, rank });
            frame ||= requestAnimationFrame(paint);
        },
        painted: (key) => pictures.get(key),
        subscribe(onPainted) {
            listeners.add(onPainted);
            return () => listeners.delete(onPainted);
        },
        hush(busy) {
            slice = busy ? BUSY_SLICE_MS : SLICE_MS;
        },
        close() {
            cancelAnimationFrame(frame);
            frame = 0;
            waiting = [];
            work = undefined;
            pictures.forEach(({ url }) => URL.revokeObjectURL(url));
            pictures = new Map();
            ordered = new Set();
        },
    };
}
