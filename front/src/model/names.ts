/**
 * When two names count as the same, exactly as the backend's `clean_name` and `same_name` have it.
 *
 *     cleanName(" Ka\u0308se\u200B ")          // "Käse": one spelling, without anything nobody sees
 *     sameName(" KÄSE ") === sameName("Käse")
 *     namesake("käse", ingredients)          // the ingredient that already has the name
 *
 * Only what holds an emoji together stays, where it does: the joiner between two of them, the selector after one, the
 * tags of a flag.
 */

// `\s` counts U+FEFF as one, which nobody sees, and not these separators, which Python does.
// eslint-disable-next-line no-control-regex -- the separators are control characters
const SPACE = /[^\S\uFEFF]|[\u001C-\u001F\u0085]/g;
// The joiner and the tags may belong to an emoji.
const CONTROL = /(?![\u200D\u{E0000}-\u{E0FFF}])[\p{Cc}\p{Cf}\p{Cs}]/gu;

// The backend's own table instead of \p{Extended_Pictographic}, which knows other characters in each browser.
const PICTURE =
  "[\\u00A9\\u00AE\\u203C\\u2049\\u2122\\u2139\\u2194-\\u2199\\u21A9\\u21AA\\u231A\\u231B\\u2328\\u23CF\\u23E9-\\u23FA\\u24C2" +
  "\\u25AA\\u25AB\\u25B6\\u25C0\\u25FB-\\u25FE\\u2600-\\u27BF\\u2934\\u2935\\u2B05-\\u2B07\\u2B1B\\u2B1C\\u2B50\\u2B55" +
  "\\u3030\\u303D\\u3297\\u3299\\u{1F000}-\\u{1FAFF}][\\uFE0E\\uFE0F]?";
const EMOJI = [
  "\\u{1F3F4}[\\u{E0030}-\\u{E0039}\\u{E0061}-\\u{E007A}]+\\u{E007F}", // the flag of a region
  "[0-9#*]\\uFE0F\\u20E3", // a keycap
  `${PICTURE}(?:\\u200D${PICTURE})*`,
].join("|");
/** A whole emoji, or what is only seen in one; and blanks, which Unicode counts as letters, marks or a symbol. */
const EMOJI_OR_UNSEEN = new RegExp(
  `(${EMOJI})|[\\uFE00-\\uFE0F\\u034F\\u17B4\\u17B5\\u180B-\\u180F` +
    "\\u{E0000}-\\u{E0FFF}\\u115F\\u1160\\u2065\\u2800\\u3164\\uFFA0\\uFFF0-\\uFFF8\\u200D]",
  "gu",
);

/** The name as it is stored and compared; empty if nobody would see any of it. */
export function cleanName(name: string): string {
  return name
    .replace(SPACE, " ")
    .replace(CONTROL, "")
    .replace(EMOJI_OR_UNSEEN, "$1")
    .normalize("NFC")
    .replace(/ +/g, " ")
    .trim();
}

/** The key two names share when they count as the same; null for one that shows nothing. */
export function sameName(name: string | null): string | null {
  // By way of capitals, which is how "ß" and "ss" become the same; "ı" would become the same as "i".
  const key = cleanName(name ?? "").toLowerCase().replace(/[^ı]+/g, (part) => part.toUpperCase());
  return key || null;
}

/** The one of `others` that has the name already, one in stock before one that is unavailable. */
export function namesake<T extends { name: string | null; available?: boolean }>(name: string, others: readonly T[]): T | null {
  const key = sameName(name);
  if (key === null) return null;
  const same = others.filter((other) => sameName(other.name) === key);
  return same.find((other) => other.available !== false) ?? same[0] ?? null;
}
