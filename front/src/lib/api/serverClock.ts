/** The newest server time an answer named, and when it came by the clock that nobody sets; null until one did. */
let known: { time: number; at: number } | null = null;

/** Learns the server's time from a response's `Date`. An answer the browser had kept names an earlier one, so the latest counts. */
export function learnServerTime(date: unknown): void {
  const time = typeof date === "string" ? Date.parse(date) : NaN;
  if (time > (known?.time ?? -Infinity)) known = { time, at: performance.now() };
}

/**
 * Now by the server's clock, to compare its timestamps with: a phone's own may be wrong, or put right meanwhile.
 * It falls behind while a phone sleeps, where `performance.now()` stands still, until the next answer.
 */
export function serverNow(): number {
  return known ? known.time + performance.now() - known.at : Date.now();
}
