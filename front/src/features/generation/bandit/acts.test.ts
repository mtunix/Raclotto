import { BEAT, IDEAS, type Idea, nextIdea, poseAt, restingPose, stillPose } from "./acts";

const SPIN = 3800;
/** Every pose of a spin with this idea, and of the three seconds after it. */
const played = (idea: Idea) => {
    const poses = [];
    for (let pulled = 0; pulled < SPIN + 4000; pulled += BEAT) {
        const won = pulled < SPIN ? undefined : pulled - SPIN;
        poses.push({ won, pose: poseAt({ idea, pulled, left: pulled < 400 ? undefined : SPIN - pulled, won, standing: won === undefined ? pulled / SPIN : 1 }) });
    }
    return poses;
};

it("has the dog pull the slip out, whatever the two were up to", () => {
    for (const idea of [undefined, ...IDEAS]) {
        for (const { won, pose } of played(idea)) {
            if (won === undefined) expect(pose.dog).not.toBe("bite");
            else if (won > 350) expect(pose.dog).toBe("bite");
        }
    }
});

it("plays every idea so that it can be seen, and tidies up after it", () => {
    const plain = played(undefined).map(({ pose }) => pose);
    for (const idea of IDEAS) {
        const poses = played(idea).map(({ pose }) => pose);
        expect(poses.filter((pose, i) => JSON.stringify(pose) !== JSON.stringify(plain[i])).length).toBeGreaterThan(5);
        const { hat, ...last } = poses[poses.length - 1];
        expect(last).toMatchObject({ down: 0, away: false, arm: 0, long: 1 });
        expect(hat ?? 0).toBe(0);
    }
});

it("never makes the dog longer than it is, as its tail wags at the page's edge", () => {
    for (const idea of IDEAS) expect(Math.max(...played(idea).map(({ pose }) => pose.long))).toBe(1);
});

it("doesn't let the cat stop a reel nobody knows the end of", () => {
    expect(poseAt({ idea: "slap", pulled: 9000, standing: 0 }).arm).toBe(0);
});

it("sits still where nobody wants motion", () => {
    expect(stillPose("spinning")).toMatchObject({ arm: 0, down: 0, dog: "hope" });
    expect(stillPose("won").dog).toBe("bite");
});

it("blinks and wags at rest", () => {
    const poses = Array.from({ length: 110 }, (_, beat) => restingPose(beat * BEAT));
    expect(new Set(poses.map(({ cat }) => cat))).toEqual(new Set(["you", "shut", "mid"]));
    expect(new Set(poses.map(({ wag }) => wag))).toEqual(new Set([0, 1]));
});

it("has ideas now and then, and none of the last three again", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ideas: Idea[] = [];
    for (let spin = 0; spin < 400; spin++) ideas.push(nextIdea(ideas, false, random));

    const had = ideas.filter((idea) => idea !== undefined);
    expect(had.length / ideas.length).toBeGreaterThan(0.35);
    expect(had.length / ideas.length).toBeLessThan(0.6);
    expect(new Set(had)).toEqual(new Set(IDEAS));
    had.forEach((idea, i) => expect(had.slice(Math.max(0, i - 3), i)).not.toContain(idea));
    expect(ideas.some((idea, i) => i > 1 && [idea, ideas[i - 1], ideas[i - 2]].every((one) => one === undefined))).toBe(false);
});

it("keeps the paw off reels that are too low for it", () => {
    for (let i = 0; i < 100; i++) expect(nextIdea([undefined, undefined], true, () => i / 100)).not.toBe("slap");
});
