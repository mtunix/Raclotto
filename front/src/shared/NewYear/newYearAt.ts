/*
 * When the new year is counted down to and greeted. Midnight is the one of the device's own time zone: the one the people
 * in the room live through.
 */

/** How early the countdown begins, in seconds: on the big screen at the table, and everywhere else. */
export const LEAD = { bigScreen: 15 * 60, elsewhere: 10 };

const GREETING_MS = 16_000;

export interface NewYearMoment {
    /** The one counted down to, or just begun. */
    year: number;
    /** 0 once it has begun. */
    secondsLeft: number;
}

/** What to show at `now`, null nearly always, and in how many milliseconds that changes. */
export function newYearAt(now: number, leadSeconds: number): { moment: NewYearMoment | null; changesIn: number } {
    const year = new Date(now).getFullYear();
    const greetingLeft = new Date(year, 0, 1).getTime() + GREETING_MS - now;
    if (greetingLeft > 0) return { moment: { year, secondsLeft: 0 }, changesIn: greetingLeft };

    const left = new Date(year + 1, 0, 1).getTime() - now;
    const early = left - leadSeconds * 1000;
    if (early > 0) return { moment: null, changesIn: early };
    return { moment: { year: year + 1, secondsLeft: Math.ceil(left / 1000) }, changesIn: left % 1000 || 1000 };
}

/** The time left as a clock shows it: "14:05", and "7" for the last ten seconds. */
export function clockText(secondsLeft: number): string {
    if (secondsLeft <= 10) return String(secondsLeft);
    return `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;
}
