import type { SessionDto } from "../../api/generated/model";
import type { Palette } from "../../palette";
import { displayName } from "../../shared/displayName";
import type { Drawing } from "../../shared/ingredientArt/drawing";

/**
 * What both images of a recap are laid out with, the session's (`recapImageLayout.ts`) and somebody's own
 * (`personalImageLayout.ts`): the shapes `recapImage.ts` can paint, names made fit to be drawn, and text in lines.
 */

export type Translate = (key: string, options?: Record<string, unknown>) => string;
export type Measure = (text: string, font: Font) => number;

export interface Font {
    family: string;
    weight: number;
    size: number;
}

export interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

export type Shape =
    | (Box & { kind: "logo" })
    | (Box & { kind: "card"; fill: string; accent: string })
    | (Box & { kind: "photo"; photo: string })
    | (Box & { kind: "star"; filled: 0 | 0.5 | 1; color: string; emptyColor: string })
    /** Cut paper, `scale` pixels a unit of the drawing's grid, with the grid's 0/0 at x, y. */
    | (Box & { kind: "paper"; drawing: Drawing; scale: number })
    | (Box & { kind: "text"; text: string; font: Font; color: string });

export interface ImageLayout {
    width: number;
    height: number;
    background: string;
    shapes: Shape[];
}

export type ImageColors = Palette & { gold: string };

const INTER = "'Inter Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

// A phone shows the image at about a third of its width, so nothing is smaller than 36px.
export const FONTS = {
    title: { family: `'Bricolage Grotesque Variable', ${INTER}`, weight: 800, size: 84 },
    label: { family: INTER, weight: 700, size: 38 },
    name: { family: INTER, weight: 700, size: 56 },
    strong: { family: INTER, weight: 600, size: 40 },
    body: { family: INTER, weight: 400, size: 40 },
} satisfies Record<string, Font>;

export const WIDTH = 1080;
export const MARGIN = 56;
// The wordmark's own proportions, 358 by 112.
export const LOGO = { width: 300, height: 94 };

// Signs that turn the direction of the text after them, also beyond the name they came in.
const DIRECTION_SIGNS = /[\u202a-\u202e\u2066-\u2069]/g;
const VISIBLE = /[^\s\p{Cc}\p{Cf}]/u;

/** One line, its accents composed; a name may hold line breaks and other white space. Empty when nothing of it shows. */
function tidy(text: string | null): string {
    if (!text || !VISIBLE.test(text)) return "";
    return text.normalize("NFC").replace(DIRECTION_SIGNS, "").replace(/[\s\p{Cc}]+/gu, " ").trim();
}

// Hebrew, Arabic and the scripts beside them; digits and signs among them have no direction of their own.
const RIGHT_TO_LEFT = /(?=\p{L})[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;
const LRI = "\u2066";
const RLI = "\u2067";
const PDI = "\u2069";

/** `name` kept from mixing with the text around it, when it holds letters written from right to left. */
function isolated(name: string): string {
    if (!RIGHT_TO_LEFT.test(name)) return name;
    // The first letter decides, as it does for a paragraph; named outright, so every line of the name keeps it.
    const first = /\p{L}/u.exec(name)?.[0] ?? "";
    return `${RIGHT_TO_LEFT.test(first) ? RLI : LRI}${name}${PDI}`;
}

// File systems take 255 bytes, which 100 emoji or Chinese characters exceed.
const MAX_FILE_NAME_PART = 40;

/** Without its ending. */
export function fileName(session: SessionDto): string {
    const name = [...tidy(session.name).replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")].slice(0, MAX_FILE_NAME_PART).join("");
    const parts = ["raclotto", name.replace(/^-+|-+$/g, ""), session.timestamp.slice(0, 10)];
    return parts.filter(Boolean).join("-");
}

/** A name to show, or what stands in for one that has nothing to see. */
export const shownName = (name: string | null, t: Translate) => isolated(displayName(tidy(name), t));

const graphemes = (text: string) => [...new Intl.Segmenter().segment(text)].map(({ segment }) => segment);

/**
 * Breaks `text` into at most `maxLines` lines that `fits` accepts: after a space or hyphen, inside a word
 * only when it is longer than a line. What doesn't fit ends in "…"; an emoji or accented letter is halved
 * only when it is wider than a line itself. A name isolated for its direction is so on each of its lines.
 */
export function wrap(text: string, fits: (line: string) => boolean, maxLines: number): string[] {
    let rest = graphemes(text).flatMap((letter) => (letter.length === 1 || fits(letter) ? [letter] : [...letter]));
    // How many of the letters left fit on a line that ends in `end`; one at least, or no line would get on.
    const fitting = (end: string) => {
        let count = 1;
        while (count < rest.length && fits(rest.slice(0, count + 1).join("").trimEnd() + end)) count++;
        return count;
    };

    const lines: string[] = [];
    while (rest.length > 0) {
        const count = fitting("");
        if (count === rest.length) return closeIsolates([...lines, rest.join("")]);
        if (lines.length === maxLines - 1) {
            return closeIsolates([...lines, `${rest.slice(0, fitting("…")).join("").replace(/[\s·]+$/, "")}…`]);
        }
        const breakAt = Math.max(rest.lastIndexOf(" ", count), rest.lastIndexOf("-", count - 1)) + 1;
        const end = breakAt > 0 ? breakAt : count;
        lines.push(rest.slice(0, end).join("").trimEnd());
        rest = rest.slice(end);
    }
    return lines;
}

/** Ends an isolate with the line it is cut on, after its "…", and opens it again on the next. */
function closeIsolates(lines: string[]): string[] {
    let open = "";
    return lines.map((line) => {
        const opened = open + line;
        const start = Math.max(opened.lastIndexOf(RLI), opened.lastIndexOf(LRI));
        open = start > opened.lastIndexOf(PDI) ? opened[start] : "";
        return open ? opened + PDI : opened;
    });
}

/** Writes onto `shapes`: text at `x`, `y` within `width`; returns where the next line would start. */
export function writer(shapes: Shape[], measure: Measure) {
    return (text: string, font: Font, color: string, x: number, y: number, width: number, maxLines = 1): number => {
        const height = Math.round(font.size * 1.3);
        const lines = wrap(text, (line) => measure(line, font) <= width, maxLines);
        lines.forEach((line, index) => {
            shapes.push({ kind: "text", text: line, font, color, x, y: y + index * height, width: measure(line, font), height });
        });
        return y + lines.length * height;
    };
}
