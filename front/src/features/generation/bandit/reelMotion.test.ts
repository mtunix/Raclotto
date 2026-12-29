import { braking, positionAt, shift, stopTimes, turning } from "./reelMotion";

it("lets the first reel stand after about two seconds, whatever the server took of them", () => {
    expect(stopTimes(3, 0)[0]).toBeGreaterThanOrEqual(1500);
    expect(stopTimes(3, 0)[0]).toBeLessThanOrEqual(2000);
    expect(stopTimes(3, 600)[0] + 600).toBe(stopTimes(3, 0)[0]);
    // It still has to brake.
    expect(stopTimes(3, 5000)[0]).toBeGreaterThan(800);
});

it.each([1, 2, 3, 5, 8, 19])("lets %i reels stand from left to right within 4.5 s of the answer", (count) => {
    for (const waited of [0, 300, 4000]) {
        for (const hurried of [false, true]) {
            const stops = stopTimes(count, waited, hurried);
            expect(stops).toHaveLength(count);
            expect(stops).toEqual([...stops].sort((a, b) => a - b));
            expect(stops.at(-1)).toBeLessThan(hurried ? 1200 : 4450);
        }
    }
});

it("takes its time with the last reel", () => {
    const [, second, third, last] = stopTimes(4, 0);
    expect(last - third).toBeGreaterThan(third - second);
});

it("turns a strip from its last position to its first and over again", () => {
    expect(positionAt(12, 1000, 1000)).toBe(13);
    const turn = 12 / 14 * 1000;
    expect(positionAt(12, 1000, 1000 + turn / 2)).toBeCloseTo(7);
    expect(positionAt(12, 1000, 1000 + 5.5 * turn)).toBeCloseTo(7);
    expect(positionAt(12, 1000, 1000 - turn / 2)).toBeCloseTo(7);
});

it("lays the turning out as straight ways down, back on the last position at each turn", () => {
    const lap = 12 / 14 * 1000;
    const frames = turning(12, 1000, 1000 + lap / 2, 1000 + 2.5 * lap);
    expect(frames.map(([position]) => Math.round(position))).toEqual([7, 1, 13, 1, 13, 7]);
    expect(frames.map(([, time]) => Math.round((time - 1000) / lap * 2) / 2)).toEqual([0.5, 1, 1, 2, 2, 2.5]);
});

it("brakes where the strip is at that moment, onto a whole cell", () => {
    for (let standsAt = 2000; standsAt < 4000; standsAt += 37) {
        const stop = braking(12, 300, standsAt);
        expect(Number.isInteger(stop.at)).toBe(true);
        expect(stop.at).toBeGreaterThanOrEqual(1);
        expect(stop.at).toBeLessThanOrEqual(12);
        expect(Math.abs(stop.standsAt - standsAt)).toBeLessThan(37);
        // The same place on the strip, perhaps one turn on.
        const jump = Math.abs(stop.from - positionAt(12, 300, stop.brakesAt)) % 12;
        expect(Math.min(jump, 12 - jump)).toBeCloseTo(0);
    }
});

it("moves the strip in shares of its own height, so it fits any size", () => {
    expect(shift(1, 13)).toBe("translateY(0%)");
    expect(shift(3, 13)).toBe("translateY(-10%)");
});
