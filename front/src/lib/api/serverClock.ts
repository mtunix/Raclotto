/** The newest server time an answer named, and when it came by the clock that nobody sets; null until one did. */
let known: { time: number; at: number } | null = null;

/** The most the server's clock was ever ahead of `performance.now()`. */
let ahead = -Infinity;
const onAhead = new Set<() => void>();

/** Learns the server's time from a response's `Date`. An answer the browser had kept names an earlier one, so the latest counts. */
export function learnServerTime(date: unknown): void {
  const time = typeof date === "string" ? Date.parse(date) : NaN;
  const at = performance.now();
  if (time > (known?.time ?? -Infinity)) known = { time, at };
  if (time - at > ahead) {
    ahead = time - at;
    onAhead.forEach((listener) => listener());
  }
}

/**
 * Now by the server's clock, to compare its timestamps with: a phone's own may be wrong, or put right meanwhile.
 * It falls behind while a phone sleeps, where `performance.now()` stands still, until the next answer.
 */
export function serverNow(): number {
  return known ? known.time + performance.now() - known.at : Date.now();
}

/**
 * The same clock for a countdown: it never goes back. A `Date` is cut to the second, so `serverNow` moves by up to one
 * with each answer, in either direction; this goes by the one that came closest to the truth, as none is ahead of it.
 */
export function steadyServerNow(): number {
  return ahead === -Infinity ? Date.now() : ahead + performance.now();
}

/** Calls `listener` whenever an answer moves `steadyServerNow` on, as the first one after a phone slept does; returns the stop. */
export function onServerClockAhead(listener: () => void): () => void {
  onAhead.add(listener);
  return () => void onAhead.delete(listener);
}
