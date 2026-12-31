import { learnServerTime, onServerClockAhead, serverNow, steadyServerNow } from "./serverClock";

const NINE = Date.parse("2026-12-31T21:00:00Z");
const answer = (secondsAfterNine: number) => learnServerTime(new Date(NINE + secondsAfterNine * 1000).toUTCString());
const pass = (ms: number) => vi.advanceTimersByTime(ms);

beforeEach(() => vi.useFakeTimers({ now: NINE - 3_600_000 }));
afterEach(() => vi.useRealTimers());

it("is this device's own clock until an answer came, then steadily the server's", () => {
  expect(steadyServerNow()).toBe(Date.now());

  learnServerTime("rubbish");
  expect(steadyServerNow()).toBe(Date.now());

  answer(0);
  pass(1500);
  expect(steadyServerNow()).toBe(NINE + 1500);
});

it("doesn't go back with an answer whose second was cut off, and goes on with one that knows better", () => {
  const moved = vi.fn();
  const stop = onServerClockAhead(moved);
  answer(10);
  expect(moved).toHaveBeenCalledTimes(1);

  pass(1900);
  answer(11);
  expect(serverNow()).toBe(NINE + 11_000);
  expect(steadyServerNow()).toBe(NINE + 11_900);
  expect(moved).toHaveBeenCalledTimes(1);

  // Asleep for a minute, while `performance.now()` stood still.
  answer(72);
  expect(steadyServerNow()).toBe(NINE + 72_000);
  expect(moved).toHaveBeenCalledTimes(2);

  stop();
  answer(200);
  expect(moved).toHaveBeenCalledTimes(2);
});
