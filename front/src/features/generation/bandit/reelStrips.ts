import type { IngredientDto } from "../../../api/generated/model";

/**
 * What stands on the bandit's reels. A reel is a strip of ingredients that repeats itself, so it can turn for as long as
 * it has to; it stands at a position, the cell in its window: 1 is where a strip begins. What a pan drew takes the
 * place of a cell only while the reel turns too fast to be read.
 */
export type Random = () => number;

/** The pan's ingredient on a reel, and the cell it takes. */
export interface Stop {
    at: number;
    ingredient: IngredientDto;
}

export interface Reel {
    strip: readonly IngredientDto[];
    /** Where it stands or is about to; undefined before its first spin. */
    stop?: Stop;
}

/** Cells drawn again below a strip, so a reel may run past its end before it starts over. */
export const OVERRUN = 7;

const FEW_REELS = 6;

function shuffled<T>(list: readonly T[], random: Random): T[] {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

/** `count` reels over `items`, dealt like cards, so every ingredient is on one of them. */
export function dealReels(items: readonly IngredientDto[], count: number, random: Random = Math.random): Reel[] {
    if (items.length === 0) return Array.from({ length: count }, () => ({ strip: [] }));
    const cells = Math.max(count > FEW_REELS ? 8 : 12, Math.ceil(items.length / count));
    let deck: IngredientDto[] = [];
    return Array.from({ length: count }, () => {
        while (deck.length < cells) deck = [...deck, ...shuffled(items, random)];
        const strip = deck.slice(0, cells);
        deck = deck.slice(cells);
        return { strip };
    });
}

/** Every cell of the reel, from the one above its first position on. */
export function cellsOf({ strip, stop }: Reel): IngredientDto[] {
    const turn = [...strip];
    if (stop && turn.length > 0) {
        const place = (at: number) => (at + turn.length) % turn.length;
        const displaced = turn[place(stop.at)];
        turn[place(stop.at)] = stop.ingredient;
        // Not the same one again right above or below it.
        for (const next of [place(stop.at - 1), place(stop.at + 1)]) {
            if (next !== place(stop.at) && turn[next].id === stop.ingredient.id) turn[next] = displaced;
        }
    }
    return Array.from({ length: turn.length === 0 ? 0 : turn.length + OVERRUN }, (_, cell) => turn[cell % turn.length]);
}

export interface ReelLayout {
    /** Reels side by side on a phone, and where there is room. */
    narrow: number;
    wide: number;
    /** Low reels with the name beside the picture. */
    low: boolean;
}

/** How `count` reels stand, so that the lever stays in sight below them and every name can be read. */
export function reelLayout(count: number): ReelLayout {
    if (count <= 3) return { narrow: count, wide: count, low: false };
    if (count <= FEW_REELS) return { narrow: count === 4 ? 2 : 3, wide: count === 6 ? 3 : count, low: false };
    return { narrow: 2, wide: 4, low: true };
}

/** Whether a name of so many letters can be read whole in one of `count` reels; a longer one is cut short there, and whole on the slip. */
export function fitsReel(name: string, count: number): boolean {
    return name.length <= (reelLayout(count).low ? 28 : 60);
}
