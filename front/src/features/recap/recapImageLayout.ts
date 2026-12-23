import type { PanDto, SessionRecapDto } from "../../api/generated/model";
import { formatDate, formatNumber, formatRating } from "../../lib/language";
import type { Palette } from "../../palette";
import { displayName } from "../../shared/displayName";

/**
 * What the recap's image says and where each piece of it goes, without a canvas: `recapImageContent`
 * picks the texts, `layOut` places them. `recapImage.ts` paints the result.
 */

type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface PanCardContent {
    kind: "best" | "boldest" | "worst";
    label: string;
    xp: string | null;
    name: string;
    author: string | null;
    rating: { stars: number; figure: string; count: string } | null;
    ingredients: string;
    /** The address of its photo. */
    photo: string | null;
}

export interface RecapImageContent {
    /** Without its ending. */
    fileName: string;
    title: string;
    subtitle: string;
    cards: PanCardContent[];
}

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
    | (Box & { kind: "text"; text: string; font: Font; color: string });

export interface RecapImageLayout {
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

const WIDTH = 1080;
const MARGIN = 56;
const PADDING = 48;
const CARD_GAP = 32;
// The wordmark's own proportions, 358 by 112.
const LOGO = { width: 300, height: 94 };
const STAR = 46;
// Beside the name rather than across the card: chat apps shrink a tall image until its texts are unreadable.
const PHOTO = { width: 360, height: 270, gap: 32 };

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

function fileName(recap: SessionRecapDto): string {
    const name = [...tidy(recap.session.name).replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")].slice(0, MAX_FILE_NAME_PART).join("");
    const parts = ["raclotto", name.replace(/^-+|-+$/g, ""), recap.session.timestamp.slice(0, 10)];
    return parts.filter(Boolean).join("-");
}

/** A name to show, or what stands in for one that has nothing to see. */
const shownName = (name: string | null, t: Translate) => isolated(displayName(tidy(name), t));

/** The texts of the image in the reader's language, or null while the session has no pan to name. */
export function recapImageContent(recap: SessionRecapDto, t: Translate, language: string | undefined): RecapImageContent | null {
    const card = (kind: PanCardContent["kind"], label: string, pan: PanDto, xp: string | null): PanCardContent => ({
        kind,
        label,
        xp,
        name: shownName(pan.name, t),
        author: pan.author && t("recap.by", { name: shownName(pan.author.name, t) }),
        rating:
            pan.ratings.length > 0
                ? {
                      stars: pan.rating,
                      figure: formatRating(pan.rating, language),
                      count: t("recap.ratingCount", { count: pan.ratings.length }),
                  }
                : null,
        // The dot stays on the line of the name before it.
        ingredients: pan.ingredients.map((ingredient) => shownName(ingredient.name, t)).join("\u00a0· "),
        photo: pan.photo,
    });

    const cards: PanCardContent[] = [];
    if (recap.best_pan) cards.push(card("best", t("recap.bestPan"), recap.best_pan, null));
    if (recap.boldest_pan) {
        const { pan, xp } = recap.boldest_pan;
        cards.push(card("boldest", t("recap.boldestPan"), pan, `${formatNumber(xp, language)} XP`));
    }
    if (recap.worst_pan) cards.push(card("worst", t("recap.worstPan"), recap.worst_pan, null));
    if (cards.length === 0) return null;

    const subtitle = [
        formatDate(recap.session.timestamp, language, { dateStyle: "long" }),
        t("dashboard.panCount", { count: recap.pan_count }),
    ];
    if (recap.session.active) subtitle.push(t("recap.stillOpen"));
    return { fileName: fileName(recap), title: shownName(recap.session.name, t), subtitle: subtitle.join(" · "), cards };
}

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

/** Places `content` from top to bottom, as tall as it needs; `measure` gives a text's width in a font. */
export function layOut(
    content: RecapImageContent,
    measure: (text: string, font: Font) => number,
    colors: ImageColors,
): RecapImageLayout {
    const shapes: Shape[] = [];

    /** Text at `x`, `y` within `width`; returns where the next line would start. */
    function write(text: string, font: Font, color: string, x: number, y: number, width: number, maxLines = 1): number {
        const height = Math.round(font.size * 1.3);
        const lines = wrap(text, (line) => measure(line, font) <= width, maxLines);
        lines.forEach((line, index) => {
            shapes.push({ kind: "text", text: line, font, color, x, y: y + index * height, width: measure(line, font), height });
        });
        return y + lines.length * height;
    }

    function placeCard(card: PanCardContent, top: number): number {
        const accent = { best: colors.gold, boldest: colors.primary, worst: colors.starEmpty }[card.kind];
        const box = { kind: "card" as const, x: MARGIN, y: top, width: WIDTH - 2 * MARGIN, height: 0, fill: colors.container, accent };
        shapes.push(box);
        const left = MARGIN + PADDING;
        const width = box.width - 2 * PADDING;

        const xpWidth = card.xp ? measure(card.xp, FONTS.label) : 0;
        if (card.xp) write(card.xp, FONTS.label, colors.primary, left + width - xpWidth, top + PADDING, xpWidth);
        let y = write(card.label, FONTS.label, colors.textSecondary, left, top + PADDING, width - (card.xp ? xpWidth + 24 : 0));
        y += 8;
        const beside = card.photo ? width - PHOTO.width - PHOTO.gap : width;
        const photoTop = y;
        y = write(card.name, FONTS.name, colors.text, left, y, beside, card.photo ? 3 : 2);
        if (card.author) y = write(card.author, FONTS.body, colors.textSecondary, left, y, beside);
        if (card.photo) {
            const { height, width: photoWidth } = PHOTO;
            shapes.push({ kind: "photo", photo: card.photo, x: left + width - photoWidth, y: photoTop, width: photoWidth, height });
            y = Math.max(y, photoTop + height);
        }
        if (card.rating) {
            const { stars, figure, count } = card.rating;
            const line = y + 16;
            for (let star = 1; star <= 5; star++) {
                // Halves as the app's stars show them.
                const filled = stars >= star ? 1 : stars + 0.5 >= star ? 0.5 : 0;
                shapes.push({
                    kind: "star", x: left + (star - 1) * (STAR + 6), y: line + 3, width: STAR, height: STAR,
                    filled, color: colors.gold, emptyColor: colors.border,
                });
            }
            const figureLeft = left + 5 * (STAR + 6) + 14;
            const countLeft = figureLeft + measure(figure, FONTS.strong) + 20;
            write(figure, FONTS.strong, colors.text, figureLeft, line, countLeft - figureLeft);
            y = write(count, FONTS.body, colors.textSecondary, countLeft, line, left + width - countLeft);
        }
        if (card.ingredients) y = write(card.ingredients, FONTS.body, colors.text, left, y + 16, width, 4);
        box.height = y + PADDING - top;
        return y + PADDING;
    }

    const width = WIDTH - 2 * MARGIN;
    shapes.push({ kind: "logo", x: MARGIN, y: MARGIN, ...LOGO });
    let y = write(content.title, FONTS.title, colors.text, MARGIN, MARGIN + LOGO.height + 32, width, 2);
    y = write(content.subtitle, FONTS.body, colors.textSecondary, MARGIN, y + 8, width);
    for (const card of content.cards) y = placeCard(card, y + CARD_GAP);
    return { width: WIDTH, height: y + MARGIN, background: colors.layout, shapes };
}
