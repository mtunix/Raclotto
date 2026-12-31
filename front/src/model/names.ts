/**
 * When two names count as the same: whatever their case, their spaces and how an umlaut is stored, as the backend's
 * `same_name` compares them.
 *
 *     sameName(" KÄSE ") === sameName("Käse")
 *     namesake("käse", ingredients)   // the ingredient that already has the name
 */

const INVISIBLE = /[\p{Cc}\p{Cf}\p{Cs}\u115F\u1160\u2800\u3164\uFFA0]/gu;

/** The key two names share when they count as the same; null for one that shows nothing. */
export function sameName(name: string | null): string | null {
  if (name === null) return null;
  const shown = name.replace(/\s+/g, " ").replace(INVISIBLE, "").replace(/ +/g, " ").trim();
  // By way of capitals, which is how "ß" and "ss" become the same.
  return shown.toUpperCase().toLowerCase().normalize("NFC") || null;
}

/** The one of `others` that has the name already, one in stock before one that is unavailable. */
export function namesake<T extends { name: string | null; available?: boolean }>(name: string, others: readonly T[]): T | null {
  const key = sameName(name);
  if (key === null) return null;
  const same = others.filter((other) => sameName(other.name) === key);
  return same.find((other) => other.available !== false) ?? same[0] ?? null;
}
