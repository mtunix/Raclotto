import { rollOutcome, roundEvent } from "../../lib/api/__fixtures__/backendResponses";
import { idle, type RollEvent, rollSession, type RollState } from "./rollSession";

const pan = rollOutcome.pan;
const other = { ...pan, id: pan.id + 1 };
const noLevelUp = { leveledUp: false };
const events = [roundEvent];
const levelUp = (newLevelId: number) => ({ leveledUp: true, newLevelId });

const run = (...events: RollEvent[]): RollState => events.reduce(rollSession, idle);
const close: RollEvent = { type: "close", pictures: true };

it("shows the result once both the outcome and the animation are in", () => {
    const outcomeFirst = run({ type: "roll", animated: true }, { type: "rolled", pan, levelUp: noLevelUp, events });
    expect(outcomeFirst).toEqual({ phase: "revealing", pan, leveledUp: false, levelUpId: undefined, events });
    expect(rollSession(outcomeFirst, { type: "animationDone" })).toMatchObject({ phase: "result", pan });

    const animationFirst = run({ type: "roll", animated: true }, { type: "animationDone" });
    expect(animationFirst).toMatchObject({ phase: "rolling", animationDone: true });
    expect(rollSession(animationFirst, { type: "rolled", pan, levelUp: noLevelUp, events })).toMatchObject({ phase: "result", pan });
});

it("shows a roll without animation as soon as it is in", () => {
    expect(run({ type: "roll", animated: false }, { type: "rolled", pan, levelUp: noLevelUp, events }))
        .toEqual({ phase: "result", pan, leveledUp: false, levelUpId: undefined, events });
});

it("offers the level-up picture when the result closes", () => {
    const result = run({ type: "roll", animated: false }, { type: "rolled", pan, levelUp: levelUp(3), events });
    expect(result).toMatchObject({ phase: "result", leveledUp: true, levelUpId: 3 });

    const picture = rollSession(result, close);
    expect(picture).toEqual({ phase: "picture", levelUpId: 3 });
    expect(rollSession(picture, { type: "pictureClosed" })).toEqual(idle);
});

it("closes a level-up straight to idle when the server can't generate pictures", () => {
    const result = run({ type: "roll", animated: false }, { type: "rolled", pan, levelUp: levelUp(3), events });
    expect(rollSession(result, { type: "close", pictures: false })).toEqual(idle);
});

it("closes straight to idle without a level-up", () => {
    expect(run({ type: "roll", animated: false }, { type: "rolled", pan, levelUp: noLevelUp, events }, close))
        .toEqual(idle);
});

it("keeps a level-up to offer when rolling again from the result", () => {
    const again = run(
        { type: "roll", animated: false },
        { type: "rolled", pan, levelUp: levelUp(3), events },
        { type: "roll", animated: false },
        { type: "rolled", pan: other, levelUp: noLevelUp, events },
    );
    expect(again).toMatchObject({ phase: "result", pan: other, leveledUp: false, levelUpId: 3 });
    expect(rollSession(again, close)).toEqual({ phase: "picture", levelUpId: 3 });
});

it("goes back to where it started when the roll fails", () => {
    expect(run({ type: "roll", animated: true }, { type: "failed" })).toEqual(idle);

    const result = run({ type: "roll", animated: false }, { type: "rolled", pan, levelUp: levelUp(3), events });
    expect(run({ type: "roll", animated: false }, { type: "rolled", pan, levelUp: levelUp(3), events },
        { type: "roll", animated: true }, { type: "failed" })).toEqual(result);
});

it("ignores what does not fit the phase", () => {
    const rolling = run({ type: "roll", animated: true });
    expect(rollSession(rolling, { type: "roll", animated: true })).toBe(rolling);
    expect(rollSession(rolling, close)).toBe(rolling);
    expect(rollSession(idle, { type: "rolled", pan, levelUp: noLevelUp, events })).toBe(idle);
    expect(rollSession(idle, { type: "animationDone" })).toBe(idle);
    expect(rollSession(idle, { type: "pictureClosed" })).toBe(idle);
});

it("shows a pan a round got the user, with its level-up, only when nothing else is open", () => {
    const reached = { ...pan, reached_level: { id: 4, name: "Connoisseur" } } as typeof pan;

    const served = run({ type: "served", pan: reached });

    expect(served).toEqual({ phase: "result", pan: reached, leveledUp: true, levelUpId: 4 });
    expect(rollSession(served, close)).toEqual({ phase: "picture", levelUpId: 4 });
    expect(run({ type: "served", pan: { ...pan, reached_level: null } })).toMatchObject({ leveledUp: false, levelUpId: undefined });
    const rolling = run({ type: "roll", animated: true });
    expect(rollSession(rolling, { type: "served", pan })).toBe(rolling);
});
