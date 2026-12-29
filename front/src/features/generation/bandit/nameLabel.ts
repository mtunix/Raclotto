/**
 * How an ingredient's name goes on its label in a reel. Names are typed by the table, in any language and none that a
 * hyphenation dictionary could be told, so where a word may break is decided here: between syllables as they are spelled,
 * and never with fewer than three letters on either line.
 */
import type { BoxPlan } from "./boxPlan";

type Plan = Pick<BoxPlan, "rows" | "cell" | "low" | "wide" | "art">;

/** Letters by how wide they are in the reels' type, in em; all others are about as wide as an "e". */
const WIDTHS: readonly [letters: string, em: number][] = [
    ["ijlI.,'’|!:", 0.28],
    ["frt()[]/ ", 0.39],
    ["mM", 0.91],
    ["W", 1.06],
    ["w", 0.83],
    ["ABCDEFGHJKLNOPQRSTUVXYZÄÖÜ&%", 0.69],
    ["cksvxyzJL", 0.57],
];

const emsOf = (word: string) => [...word].reduce((sum, letter) => sum + (WIDTHS.find(([letters]) => letters.includes(letter))?.[1] ?? 0.605), 0);

/** A label's type, in pixels. */
const SMALLEST = 12;
const largest = ({ wide, low }: Plan) => (low ? 14 : wide ? 16 : 15);
/** The most lines it has (bandit.css). */
const most = ({ low }: Plan) => (low ? 3 : 4);
/** And in more than the smallest type, of which a very low cell holds one less. */
const mostLarge = (plan: Plan) => (plan.cell < 46 ? 2 : most(plan));

const SOFT_HYPHEN = "\u00ad";
const HYPHEN = 0.45;
const FEWEST = 3;

/** The last consonant before a vowel begins a syllable, with those that spell one sound. */
const ONSET = /(?:sch|ch|ck|ph|th|qu|[^\P{L}aeiouyäöüàáâãåæèéêëìíîïòóôõøœùúû])(?=[aeiouyäöüàáâãåæèéêëìíîïòóôõøœùúû])/giu;

/** What `word` is broken into where it is wider than `room`, in em: as much as fits on each line. */
function broken(word: string, room: number): string[] {
    if (emsOf(word) <= room) return [word];
    const fits = (at: number) => at >= FEWEST && word.length - at >= FEWEST && emsOf(word.slice(0, at)) + HYPHEN <= room;
    const syllables = [...word.matchAll(ONSET)].map(({ index }) => index).filter(fits);
    const letters = [...word.matchAll(/(?<=\p{L})(?=\p{L})/gu)].map(({ index }) => index).filter(fits);
    const at = syllables.at(-1) ?? letters.at(-1);
    return at === undefined ? [word] : [word.slice(0, at), ...broken(word.slice(at), room)];
}

/** How many lines of `room` em the `words` take, each in its pieces; endless where one is wider than a line. */
function linesFor(words: readonly string[][], room: number): number {
    let [line, used] = [1, 0];
    for (const pieces of words) {
        for (const [index, piece] of pieces.entries()) {
            const wide = emsOf(piece.trimEnd()) + (index < pieces.length - 1 ? HYPHEN : 0);
            if (wide > room) return Infinity;
            if (used > 0 && used + wide > room) [line, used] = [line + 1, 0];
            used += emsOf(piece);
        }
    }
    return line;
}

/** The label for `name` in a reel of `plan`. */
export function labelOf(name: string, plan: Plan) {
    const room = plan.rows[0].reels[0].width - (plan.low ? plan.art + 17 : 9);
    const words = name.split(/(?<=\s)(?=\S)|(?<=-)/);
    const pieces = words.map((word) => broken(word, room / SMALLEST));
    // As large as lets its widest word stay whole.
    const size = Math.max(SMALLEST, Math.min(largest(plan), room / Math.max(...words.map((word) => emsOf(word.trimEnd())))));
    return {
        /** The name, with soft hyphens where a word too wide for a line may break. */
        text: pieces.map((parts) => parts.join(SOFT_HYPHEN)).join(""),
        /** Its type, in pixels. */
        size: linesFor(pieces, room / size) > mostLarge(plan) ? SMALLEST : size,
        /** Whether all of it can be read there; if not, the slip says it. */
        whole: linesFor(pieces, room / SMALLEST) <= most(plan),
    };
}
