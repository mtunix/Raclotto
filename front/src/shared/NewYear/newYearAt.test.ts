import { clockText, LEAD, newYearAt } from "./newYearAt";

afterEach(() => void vi.unstubAllEnvs());

const at = (iso: string, lead = LEAD.elsewhere) => newYearAt(Date.parse(iso), lead);
const NOTHING = null;
const DAY = 24 * 60 * 60 * 1000;

describe("in Berlin", () => {
    const berlin = (time: string, lead?: number) => at(`${time}+01:00`, lead);

    beforeEach(() => void vi.stubEnv("TZ", "Europe/Berlin"));

    it.each([
        ["15 minutes", LEAD.bigScreen, "2026-12-31T23:44:59.999", "2026-12-31T23:45:00", 900],
        ["10 seconds", LEAD.elsewhere, "2026-12-31T23:59:49.999", "2026-12-31T23:59:50", 10],
    ])("begins %s before midnight and not a moment sooner", (_, lead, before, begins, secondsLeft) => {
        expect(berlin(before, lead)).toEqual({ moment: NOTHING, changesIn: 1 });
        expect(berlin(begins, lead)).toEqual({ moment: { year: 2027, secondsLeft }, changesIn: 1000 });
    });

    it("counts a second that has begun until it is over", () => {
        expect(berlin("2026-12-31T23:59:52.400")).toEqual({ moment: { year: 2027, secondsLeft: 8 }, changesIn: 600 });
        expect(berlin("2026-12-31T23:59:59.999")).toEqual({ moment: { year: 2027, secondsLeft: 1 }, changesIn: 1 });
    });

    it("greets the new year for 16 seconds from midnight on, and then nobody any more", () => {
        expect(berlin("2027-01-01T00:00:00")).toEqual({ moment: { year: 2027, secondsLeft: 0 }, changesIn: 16_000 });
        expect(berlin("2027-01-01T00:00:15.999")).toEqual({ moment: { year: 2027, secondsLeft: 0 }, changesIn: 1 });
        expect(berlin("2027-01-01T00:00:16").moment).toBe(NOTHING);
        expect(berlin("2027-01-01T09:00:00", LEAD.bigScreen).moment).toBe(NOTHING);
    });

    it("waits for the next one from summer time on, whose clock is an hour ahead", () => {
        const { moment, changesIn } = at("2027-07-01T00:00:00+02:00");
        expect(moment).toBe(NOTHING);
        expect(Date.parse("2027-07-01T00:00:00+02:00") + changesIn).toBe(Date.parse("2027-12-31T23:59:50+01:00"));
    });

    it("waits a day longer in a leap year", () => {
        const wait = (year: number) => berlin(`${year}-01-01T00:00:16`).changesIn;
        expect(wait(2028) - wait(2027)).toBe(DAY);
        expect(berlin("2028-12-30T23:59:55").moment).toBe(NOTHING);
        expect(berlin("2028-12-31T23:59:55").moment).toEqual({ year: 2029, secondsLeft: 5 });
    });
});

it.each([
    // Summer time in Sydney, eleven hours ahead.
    ["Australia/Sydney", "2026-12-31T12:59:55Z"],
    ["America/New_York", "2027-01-01T04:59:55Z"],
])("goes by the midnight of the device's own time zone in %s", (zone, fiveSecondsBefore) => {
    vi.stubEnv("TZ", zone);
    const then = Date.parse(fiveSecondsBefore);

    expect(newYearAt(then, LEAD.elsewhere).moment).toEqual({ year: 2027, secondsLeft: 5 });
    expect(newYearAt(then + 5000, LEAD.elsewhere).moment).toEqual({ year: 2027, secondsLeft: 0 });
    expect(at("2026-12-31T22:59:55Z").moment).toBe(NOTHING);
});

it("shows minutes and seconds, and the last ten seconds alone", () => {
    expect([900, 605, 60, 11, 10, 1].map(clockText)).toEqual(["15:00", "10:05", "1:00", "0:11", "10", "1"]);
});
