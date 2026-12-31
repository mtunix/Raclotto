// Inline, so a phone that lost its connection still draws it.
import wordmark from "../../assets/logo/raclotto-wordmark.svg?inline";
import { melt } from "../../palette";
import { paint as paintPaper } from "../../shared/ingredientArt/paper";
import { FONTS, type Font, type ImageColors, type ImageLayout, type Measure, type Shape } from "./imageKit";
import { layOut, type RecapImageContent } from "./recapImageLayout";

const css = (font: Font) => `${font.weight} ${font.size}px ${font.family}`;

/** Other people's phones show the image, so it is light whatever scheme the sender's system prefers. */
function imageColors(): ImageColors {
    return { ...melt.light, gold: getComputedStyle(document.documentElement).getPropertyValue("--rc-color-gold").trim() };
}

// Short of the five seconds or so for which a browser lets a tap open the share sheet.
const WAIT_MS = 3000;

const giveUp = () => new Promise<void>((resolve) => setTimeout(resolve, WAIT_MS));

/**
 * The fonts are split by script and a canvas doesn't wait for a part it lacks, so they are loaded for the
 * very texts to draw. A part that fails or takes too long leaves its letters to the system's font;
 * resolves to whether all came.
 */
function loadFonts(content: object, used: Font[]): Promise<boolean> {
    const texts = `${JSON.stringify(content)}…`;
    const loading = Promise.allSettled(used.map((font) => document.fonts.load(css(font), texts))).then(
        (fonts) => fonts.every(({ status }) => status === "fulfilled"),
    );
    return Promise.race([loading, giveUp().then(() => false)]);
}

/** Null when it can't be loaded. */
function loadImage(address: string): Promise<HTMLImageElement | null> {
    const image = new Image();
    image.src = address;
    return image.decode().then(
        () => image,
        () => null,
    );
}

type Photos = ReadonlyMap<string, HTMLImageElement>;

/** The photos that came in time, by their address. */
function loadPhotos(addresses: string[]): Promise<Photos> {
    const photos = new Map<string, HTMLImageElement>();
    const loading = addresses.map((photo) => loadImage(photo).then((image) => { if (image) photos.set(photo, image); }));
    return Promise.race([Promise.all(loading), giveUp()]).then(() => photos);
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

function paint(context: CanvasRenderingContext2D, shape: Shape, logo: HTMLImageElement | null, photos: Photos) {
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
        case "photo": {
            const image = photos.get(shape.photo);
            if (!image) break;
            // The middle of it, filling the box.
            const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
            const [cutWidth, cutHeight] = [width / scale, height / scale];
            context.save();
            context.beginPath();
            context.roundRect(x, y, width, height, 20);
            context.clip();
            context.drawImage(
                image,
                (image.naturalWidth - cutWidth) / 2, (image.naturalHeight - cutHeight) / 2, cutWidth, cutHeight,
                x, y, width, height,
            );
            context.restore();
            break;
        }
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
        case "paper":
            context.save();
            paintPaper(context, shape.drawing, shape.scale, x, y);
            context.restore();
            break;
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

/** A PNG, but a JPEG once there are photos in it: as a PNG they would take megabytes. */
function toFile(canvas: HTMLCanvasElement, name: string, withPhotos: boolean): Promise<File> {
    const [type, ending] = withPhotos ? ["image/jpeg", "jpg"] : ["image/png", "png"];
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(new File([blob], `${name}.${ending}`, { type }));
            else reject(new Error("The canvas gave no picture"));
        }, type, 0.9);
    });
}

export interface RecapImage {
    file: File;
    /** Whether every font and photo was there. */
    complete: boolean;
}

export interface ImageOrder {
    /** Everything the image says. */
    content: { fileName: string };
    fonts: Record<string, Font>;
    photos?: string[];
    layOut: (measure: Measure, colors: ImageColors, photos: Photos) => ImageLayout;
}

/** Draws an image, once its fonts and photos are there or were waited for long enough. */
export function drawImage({ content, fonts, photos: wanted = [], layOut }: ImageOrder): Promise<RecapImage> {
    return Promise.all([loadImage(wordmark), loadFonts(content, Object.values(fonts)), loadPhotos(wanted)]).then(([logo, inOwnFonts, photos]) => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No canvas to draw on");
        const measure = (text: string, font: Font) => {
            context.font = css(font);
            return context.measureText(text).width;
        };
        const layout = layOut(measure, imageColors(), photos);
        canvas.width = layout.width;
        canvas.height = Math.ceil(layout.height);
        // Names bring their own direction (imageKit.ts).
        context.direction = "ltr";
        context.fillStyle = layout.background;
        context.fillRect(0, 0, canvas.width, canvas.height);
        for (const shape of layout.shapes) paint(context, shape, logo, photos);
        const complete = inOwnFonts && wanted.every((photo) => photos.has(photo));
        return toFile(canvas, content.fileName, photos.size > 0).then((file) => ({ file, complete }));
    });
}

/** The session's recap as an image. */
export const drawRecapImage = (content: RecapImageContent): Promise<RecapImage> =>
    drawImage({
        content,
        fonts: FONTS,
        photos: content.cards.flatMap(({ photo }) => photo ?? []),
        layOut: (measure, colors, photos) => {
            const cards = content.cards.map((card) => ({ ...card, photo: card.photo !== null && photos.has(card.photo) ? card.photo : null }));
            return layOut({ ...content, cards }, measure, colors);
        },
    });
