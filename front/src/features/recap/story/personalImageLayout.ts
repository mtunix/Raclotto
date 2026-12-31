import type { PersonalRecapDto } from "../../../api/generated/model";
import { formatDate, formatNumber } from "../../../lib/language";
import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { type Pictured, drawingOf } from "../../../shared/ingredientArt/drawingOf";
import { cut, oval, pin, put, star, tape, tear } from "../../../shared/ingredientArt/shapes";
import { BRICK, CHEESE, CREAM, KRAFT, NIGHT, SAGE } from "../../generation/bandit/art/papers";
import { filledPan } from "../../generation/stage/filledPan";
import { FONTS, LOGO, WIDTH, fileName, shownName, writer, type ImageColors, type ImageLayout, type Measure, type Shape, type Translate } from "../imageKit";
import { inOrder, isGolden, regularsOf } from "./chapters";

/**
 * Somebody's own evening as an image for a phone's whole screen, without a canvas: `personalImageContent` picks the
 * texts, `layOutPersonal` places them. An ingredient can tell of a diet, and so can the name somebody gave a pan, so
 * the content holds neither, not even as a picture, unless they asked for it.
 */

export interface PersonalImageContent {
    /** Without its ending. */
    fileName: string;
    title: string;
    session: string;
    date: string;
    figures: { value: string; label: string }[];
    place: string | null;
    /** Only if they are to be shown. */
    ingredients: {
        pan: { name: string; lies: Pictured[]; golden: boolean };
        top: { name: string; count: string; picture: Pictured }[];
    } | null;
}

const HEIGHT = 1920;
/** Pixels a unit of the drawings. */
const SCALE = 4;
const MOST_NAMED = 3;

export const PERSONAL_FONTS = {
    ...FONTS,
    figure: { ...FONTS.title, size: 88 },
    count: { ...FONTS.title, size: 48 },
};

export function personalImageContent(recap: PersonalRecapDto, withIngredients: boolean, t: Translate, language: string | undefined): PersonalImageContent {
    const pan = recap.favorite_pan?.pan ?? recap.first_pan;
    const figures: [number, string][] = [
        [recap.pan_count, t("myRecap.pansLabel", { count: recap.pan_count })],
        [recap.ingredient_count, t("myRecap.ingredientsLabel", { count: recap.ingredient_count })],
        [recap.xp, "XP"],
        [recap.ratings_given, t("myRecap.ratingsLabel", { count: recap.ratings_given })],
    ];
    return {
        fileName: `${fileName(recap.session)}-${t("myRecap.filePart")}`,
        title: recap.session.active ? t("myRecap.imageHeadSoFar") : t("myRecap.imageHead"),
        session: shownName(recap.session.name, t),
        date: formatDate(recap.session.timestamp, language, { dateStyle: "long" }),
        // A 0 is nothing to show around.
        figures: figures.filter(([value]) => value > 0).map(([value, label]) => ({ value: formatNumber(value, language), label })),
        place: recap.place !== null && recap.participant_count > 1
            ? t("myRecap.place", { place: formatNumber(recap.place, language), count: recap.participant_count })
            : null,
        ingredients: withIngredients && pan
            ? {
                  pan: { name: shownName(pan.name, t), lies: inOrder(pan), golden: isGolden(pan) },
                  top: regularsOf(recap).slice(0, MOST_NAMED).map(({ ingredient, pan_count }) => ({
                      name: shownName(ingredient.name, t),
                      count: t("myRecap.times", { count: pan_count }),
                      picture: ingredient,
                  })),
              }
            : null,
    };
}

/** Units of the grid the whole image lies on. */
const [GRID_WIDTH, GRID_HEIGHT] = [WIDTH / SCALE, HEIGHT / SCALE];

/** The table: cardboard with the torn sheet for the title above and the note below. */
const ground = (noteTop: number): Drawing => [
    cut(`M-10 -10L${GRID_WIDTH + 10} -10L${GRID_WIDTH + 10} ${GRID_HEIGHT + 10}L-10 ${GRID_HEIGHT + 10}Z`, KRAFT, { paper: "card", stray: 0, lift: 0 }),
    ...put([cut("-40,-40! 40,-42! 42,40! -41,42!", BRICK, { paper: "check", print: "#8E3519", lift: 2 })], 16, noteTop - 24, 1.2, 14),
    ...put([cut("-40,-30! 36,-26! 44,26! -34,32!", SAGE, { lift: 2 })], 258, 140, 1.1, -12),
    tear(`M-12 -12L${GRID_WIDTH + 12} -12L${GRID_WIDTH + 12} 104L180 109L90 105L-12 110Z`, CREAM, 1.8, { lift: 3 }),
];

const note = (top: number): Drawing => [
    tear(`M13 ${top + 2}L257 ${top}L258 ${GRID_HEIGHT - 13}L12 ${GRID_HEIGHT - 11}Z`, CREAM, 1.2, { paper: "squared", lift: 3 }),
    ...tape(135, top + 1, -3, 56),
    ...pin(24, top + 12, 4),
    cut(star(244, top + 14, 7, 3.2, 5, 12), CHEESE, { lift: 1.4 }),
];

/** A pan on a wheel of cheese, on a grid of 100; a golden one on dark paper, as gold on cheese doesn't show. */
function wheel(lies: Pictured[], golden: boolean): Drawing {
    const hole = (x: number, y: number, r: number) => oval(50 + x, 48 + y, r, r * 0.88);
    return [
        cut(oval(50, 48, 49, 46), "#DE9F27", { lift: 1.6 }),
        cut(oval(49.5, 47, 46, 43), CHEESE, { lift: 0.5, holes: [hole(-34, -21, 4.5), hole(32, -24, 5.5), hole(-32, 20, 5), hole(34, 16, 3.5)].join("") }),
        ...put(put([...(golden ? [cut("4,4! 95,1! 98,60! 2,63!", NIGHT, { lift: 1.6 })] : []), ...filledPan(lies, golden)], -50, -50), 50, 50, 0.82, -8),
    ];
}

const HEADER_END = 440;
const NOTE_PADDING = 96;
const ROW = 168;
const LINE = 88;

export function layOutPersonal(content: PersonalImageContent, measure: Measure, colors: ImageColors): ImageLayout {
    const { ingredients } = content;
    const ink = colors.text;
    // The note is as high as what it says, and the pan takes the room above.
    const noteHeight = 132 + (content.place ? 89 : 0) + Math.ceil(content.figures.length / 2) * ROW + (ingredients?.top.length ?? 0) * LINE;
    const noteTop = HEIGHT - 52 - noteHeight;
    const room = noteTop - HEADER_END;
    const size = Math.min(840, Math.max(600, room - 40));
    const wheelAt = { x: (WIDTH - size) / 2, y: HEADER_END + (room - size) / 2 - (ingredients ? 24 : 0) };
    const whole = { x: 0, y: 0, width: WIDTH, height: HEIGHT };
    const shapes: Shape[] = [{ kind: "paper", drawing: ground(noteTop / SCALE), scale: SCALE, ...whole }];
    shapes.push({ kind: "paper", drawing: wheel(ingredients?.pan.lies ?? [], ingredients?.pan.golden ?? false), scale: size / 100, ...wheelAt, width: size, height: size });
    shapes.push({ kind: "paper", drawing: note(noteTop / SCALE), scale: SCALE, ...whole });
    const write = writer(shapes, measure);
    const inner = WIDTH - 2 * NOTE_PADDING;

    shapes.push({ kind: "logo", x: 72, y: 44, ...LOGO });
    let y = write(content.title, PERSONAL_FONTS.title, ink, 72, 150, WIDTH - 144);
    y = write(content.session, PERSONAL_FONTS.name, ink, 72, y, WIDTH - 144);
    write(content.date, PERSONAL_FONTS.body, ink, 72, y, WIDTH - 144);

    y = noteTop + 72;
    if (content.place) y = write(content.place, PERSONAL_FONTS.name, ink, NOTE_PADDING, y, inner) + 16;
    const column = inner / 2;
    content.figures.forEach(({ value, label }, index) => {
        const [x, top] = [NOTE_PADDING + (index % 2) * column, y + Math.floor(index / 2) * ROW];
        const below = write(value, PERSONAL_FONTS.figure, ink, x, top, column - 24);
        write(label, PERSONAL_FONTS.label, ink, x, below - 12, column - 24);
    });
    y += Math.ceil(content.figures.length / 2) * ROW + 12;

    for (const { name, count, picture } of ingredients?.top ?? []) {
        shapes.push({ kind: "paper", drawing: drawingOf(picture), scale: 0.84, x: NOTE_PADDING, y, width: 84, height: 84 });
        const wide = measure(count, PERSONAL_FONTS.count);
        write(name, PERSONAL_FONTS.strong, ink, NOTE_PADDING + 104, y + 16, inner - 104 - wide - 24);
        write(count, PERSONAL_FONTS.count, ink, NOTE_PADDING + inner - wide, y + 11, wide + 1);
        y += LINE;
    }

    if (ingredients) {
        // On a slip below the pan, as wide as the name.
        const name = ingredients.pan.name;
        const wide = Math.min(measure(name, PERSONAL_FONTS.strong), WIDTH - 2 * NOTE_PADDING - 96);
        const [x, top] = [(WIDTH - wide) / 2, noteTop - 116];
        const [w, h] = [wide / SCALE + 20, 20];
        shapes.push({ kind: "paper", drawing: [tear(`M0 1L${w} 0L${w - 1} ${h}L1 ${h - 1}Z`, CREAM, 0.8, { lift: 2 })], scale: SCALE, x: x - 40, y: top - 14, width: w * SCALE, height: h * SCALE });
        write(name, PERSONAL_FONTS.strong, ink, x, top, wide + 1);
    }
    return { width: WIDTH, height: HEIGHT, background: colors.layout, shapes };
}
