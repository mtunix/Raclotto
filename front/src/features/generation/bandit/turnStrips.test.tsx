import { turn } from "./reelMotion";

interface Played {
    frames: { transform: string; offset: number }[];
    duration: number;
    startTime: number;
}

/** A strip that notes what plays on it, as jsdom animates nothing. */
function recordingStrip() {
    const strip = document.createElement("div");
    let playing: Played[] = [];
    strip.animate = vi.fn((frames: Played["frames"], { duration }: { duration: number }) => {
        const animation = { frames, duration, startTime: 0, cancel: () => (playing = playing.filter((other) => other !== animation)) };
        playing.push(animation);
        return animation as unknown as Animation;
    });
    strip.getAnimations = () => playing as unknown as Animation[];
    return { strip, playing: () => playing };
}

it("keeps a strip to one animation at a time, from the pull to its stop, so the compositor can run it", () => {
    const { strip, playing } = recordingStrip();

    const turning = turn([strip], [12], [3]);
    expect(playing()).toHaveLength(1);
    const { at, ms } = turning.brake(0, 2000);

    expect(playing()).toHaveLength(1);
    const [{ frames, duration, startTime }] = playing();
    expect(startTime + duration).toBeCloseTo(ms);
    expect(frames[0]).toMatchObject({ offset: 0, transform: `translateY(${(-2 / 19) * 100}%)` });
    expect(frames.at(-1)).toMatchObject({ offset: 1, transform: `translateY(${(-(at - 1) / 19) * 100}%)` });
    expect(frames.map(({ offset }) => offset)).toEqual(frames.map(({ offset }) => offset).sort((a, b) => a - b));

    turning.release(0);
    expect(playing()).toHaveLength(0);
});

it("brakes at once for somebody in a hurry, before it is up to speed", () => {
    const { strip, playing } = recordingStrip();

    const { ms } = turn([strip], [12], [3]).brake(0, 900);

    const [{ frames, duration }] = playing();
    expect(duration).toBeCloseTo(ms);
    expect(frames.map(({ offset }) => offset)).toEqual(frames.map(({ offset }) => offset).sort((a, b) => a - b));
});
