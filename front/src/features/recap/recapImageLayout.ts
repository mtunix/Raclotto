import type { PanDto, SessionRecapDto } from "../../api/generated/model";
import { formatDate, formatNumber, formatRating } from "../../lib/language";
import {
    FONTS, LOGO, MARGIN, WIDTH, fileName, shownName, writer,
    type ImageColors, type ImageLayout, type Measure, type Shape, type Translate,
} from "./imageKit";

/**
 * What the recap's image says and where each piece of it goes, without a canvas: `recapImageContent`
 * picks the texts, `layOut` places them. `recapImage.ts` paints the result.
 */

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

const PADDING = 48;
const CARD_GAP = 32;
const STAR = 46;
// Beside the name rather than across the card: chat apps shrink a tall image until its texts are unreadable.
const PHOTO = { width: 360, height: 270, gap: 32 };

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
    return { fileName: fileName(recap.session), title: shownName(recap.session.name, t), subtitle: subtitle.join(" · "), cards };
}

/** Places `content` from top to bottom, as tall as it needs; `measure` gives a text's width in a font. */
export function layOut(content: RecapImageContent, measure: Measure, colors: ImageColors): ImageLayout {
    const shapes: Shape[] = [];
    const write = writer(shapes, measure);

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
