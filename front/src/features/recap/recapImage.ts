// Inline, so a phone that lost its connection still draws it.
import wordmark from "../../assets/logo/raclotto-wordmark.svg?inline";
import { melt } from "../../palette";
import { FONTS, layOut, type Font, type RecapImageContent, type RecapImageLayout, type Shape } from "./recapImageLayout";

const css = (font: Font) => `${font.weight} ${font.size}px ${font.family}`;

/** Other people's phones show the image, so it is light whatever scheme the sender's system prefers. */
function imageColors() {
    return { ...melt.light, gold: getComputedStyle(document.documentElement).getPropertyValue("--rc-color-gold").trim() };
}

// Short of the five seconds or so for which a browser lets a tap open the share sheet.
const FONT_WAIT_MS = 3000;

/**
 * The fonts are split by script and a canvas doesn't wait for a part it lacks, so they are loaded for the
 * very texts to draw. A part that fails or takes too long leaves its letters to the system's font;
 * resolves to whether all came.
 */
function loadFonts(content: RecapImageContent): Promise<boolean> {
    const texts = `${JSON.stringify(content)}…`;
    const loading = Promise.allSettled(Object.values(FONTS).map((font) => document.fonts.load(css(font), texts))).then(
        (fonts) => fonts.every(({ status }) => status === "fulfilled"),
    );
    const giveUp = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), FONT_WAIT_MS));
    return Promise.race([loading, giveUp]);
}

function loadWordmark(): Promise<HTMLImageElement | null> {
    const image = new Image();
    image.src = wordmark;
    return image.decode().then(
        () => image,
        () => null,
    );
}

function starPath(x: number, y: number, size: number): Path2D {
    const path = new Path2D();
    for (let point = 0; point < 10; point++) {
        const radius = (size / 2) * (point % 2 === 0 ? 1 : 0.48);
        const angle = (Math.PI / 5) * point - Math.PI / 2;
        path.lineTo(x + size / 2 + radius * Math.cos(angle), y + size / 2 + radius * Math.sin(angle));
    }
    path.closePath();
    return path;
}

function paint(context: CanvasRenderingContext2D, shape: Shape, logo: HTMLImageElement | null) {
    const { x, y, width, height } = shape;
    switch (shape.kind) {
        case "logo":
            if (logo) {
                context.drawImage(logo, x, y, width, height);
            } else {
                context.font = css(FONTS.name);
                context.fillStyle = melt.light.text;
                context.fillText("Raclotto", x, y + height * 0.7);
            }
            break;
        case "card":
            context.save();
            context.beginPath();
            context.roundRect(x, y, width, height, 32);
            context.clip();
            context.fillStyle = shape.fill;
            context.fillRect(x, y, width, height);
            context.fillStyle = shape.accent;
            context.fillRect(x, y, 14, height);
            context.restore();
            break;
        case "star": {
            const path = starPath(x, y, width);
            context.fillStyle = shape.emptyColor;
            context.fill(path);
            context.save();
            context.beginPath();
            context.rect(x, y, width * shape.filled, height);
            context.clip();
            context.fillStyle = shape.color;
            context.fill(path);
            context.restore();
            break;
        }
        case "text": {
            // Stacked accents stay off the other lines' letters; the deep tails of Arabic ones get their room.
            const spill = shape.font.size * 0.2;
            context.save();
            context.beginPath();
            context.rect(x - spill, y - spill, width + 2 * spill, height + 2 * spill);
            context.clip();
            context.font = css(shape.font);
            context.fillStyle = shape.color;
            // Capitals sit in the middle of their line.
            context.fillText(shape.text, x, y + height / 2 + shape.font.size * 0.36);
            context.restore();
        }
    }
}

function toFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(new File([blob], name, { type: "image/png" }));
            else reject(new Error("The canvas gave no picture"));
        }, "image/png");
    });
}

export interface RecapImage {
    file: File;
    /** Whether it is drawn in the app's own fonts throughout. */
    inOwnFonts: boolean;
}

/** Draws the recap's image as a PNG file, once its fonts are there or were waited for long enough. */
export function drawRecapImage(content: RecapImageContent): Promise<RecapImage> {
    return Promise.all([loadWordmark(), loadFonts(content)]).then(([logo, inOwnFonts]) => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No canvas to draw on");
        const measure = (text: string, font: Font) => {
            context.font = css(font);
            return context.measureText(text).width;
        };
        const layout: RecapImageLayout = layOut(content, measure, imageColors());
        canvas.width = layout.width;
        canvas.height = Math.ceil(layout.height);
        // Names bring their own direction (recapImageLayout.ts).
        context.direction = "ltr";
        context.fillStyle = layout.background;
        context.fillRect(0, 0, canvas.width, canvas.height);
        for (const shape of layout.shapes) paint(context, shape, logo);
        return toFile(canvas, content.fileName).then((file) => ({ file, inOwnFonts }));
    });
}
