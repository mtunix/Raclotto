/**
 * Where a word may break. The table types its names in any language, and none that a hyphenation dictionary could be told,
 * so that is decided here: between syllables as they are spelled, never with fewer than three letters on either side.
 */
export const SOFT_HYPHEN = "\u00ad";
export const FEWEST = 3;

/** The last consonant before a vowel begins a syllable, with those that spell one sound. */
const ONSET = /(?:sch|ch|ck|ph|th|qu|[^\P{L}aeiouyäöüàáâãåæèéêëìíîïòóôõøœùúû])(?=[aeiouyäöüàáâãåæèéêëìíîïòóôõøœùúû])/giu;

/** The places between the word's syllables, counted from its start. */
export const syllablesOf = (word: string): number[] =>
    [...word.matchAll(ONSET)].map(({ index }) => index).filter((at) => at >= FEWEST && word.length - at >= FEWEST);

/** The name with a soft hyphen at each, for text whose lines the browser breaks. */
export function softHyphenated(name: string): string {
    return name.replace(/\p{L}+/gu, (word) => {
        const at = syllablesOf(word);
        return [0, ...at].map((from, index) => word.slice(from, at[index])).join(SOFT_HYPHEN);
    });
}
