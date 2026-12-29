/** Letters by how wide they are in the reels' type, in em; all others are about as wide as an "e". */
const WIDTHS: readonly [letters: string, em: number][] = [
    ["ijlI.,'’|!:", 0.28],
    ["frt()[]/ ", 0.39],
    ["mM", 0.91],
    ["wW", 0.83],
    ["ABCDEFGHJKLNOPQRSTUVXYZÄÖÜ&%", 0.69],
    ["cksvxyzJL", 0.57],
];

const emsOf = (word: string) => [...word].reduce((sum, letter) => sum + (WIDTHS.find(([letters]) => letters.includes(letter))?.[1] ?? 0.605), 0);

/** About how wide the widest word of `text` is, in em of the reels' type. */
export const widestWord = (text: string): number => Math.max(1, ...text.split(/\s+|(?<=-)/).map(emsOf));
