import { type Chance, TAU, easeIn, easeOut, hump, lerp, pick, ramp } from "./motion";
import { HOME, type Pose } from "./pan";
import type { Picture } from "./picture";
import { BOARD, FORK, TABLECLOTH } from "./props";
import { CAT_ARM, COATS, DOG, FIST, PALM, coatSprites, dachshund, limb } from "./puppets";
import type { Moment, Scene } from "./scene";
import type { Sprite } from "./sprite";

/**
 * How a scene hands over the full pan. The scene brings the pan to `home`; the ending brings what it stands on, in time
 * before that, and lets somebody have the last word. Which one it is the seed decides among those the scene names.
 */
export interface Ending {
  props: readonly Sprite[];
  /** Where the pan stands once all is over. */
  home: Pose;
  /** What comes below the pan: `since` seconds ago the scene made room for it, and it lies there after `LAID`. */
  under: (p: Picture, m: Moment, since: number) => void;
  /** What comes above it, `since` seconds after the pan was full; it has to be at rest within a second. */
  over: (p: Picture, m: Moment, since: number) => void;
}

/** How long the ending needs to lay down what the pan stands on. */
export const LAID = 0.42;

/** Puts down something large: it comes in askew, slides too far and is pulled straight. */
function laid(p: Picture, sprite: Sprite, since: number, from: { x: number; y: number }, to: Pose) {
  if (since < 0) return;
  const u = easeOut(ramp(since, 0, LAID - 0.12));
  const over = ramp(since, 0.12, LAID) < 1 ? hump(ramp(since, 0.16, LAID)) : 0;
  p.raised = 8 * (1 - u);
  p.sprite(sprite, lerp(from.x, to.x, u + over * 0.04), lerp(from.y, to.y, u + over * 0.04), to.scale, to.turn + (1 - u) * 0.3 - over * 0.03);
  p.raised = 0;
}

/** On the checked cloth. And then somebody's paw, from the side where nobody looked. */
const cloth = (coat: (typeof COATS)[number]): Ending => ({
  props: [TABLECLOTH, ...coatSprites(coat)],
  home: { ...HOME, x: 3, y: -9, turn: 0.1 },
  under: (p, m, since) => laid(p, TABLECLOTH, since, { x: 10, y: -m.view.halfHeight - 70 }, { x: 3, y: -4, scale: 0.98, turn: 0.14 }),
  over: (p, m, since) => {
    if (since < 0.1) return;
    const reach = ramp(since, 0.1, 0.26) - 0.35 * hump(ramp(since, 0.26, 0.4)) + 0.12 * ramp(since, 0.36, 0.44);
    // From beyond whichever edge of the screen is nearer.
    const { halfWidth, halfHeight } = m.view;
    if (halfWidth < 70) limb(p, coat.upper, coat.lower, { x: -73, y: 40 }, { x: lerp(-76, -30, reach), y: lerp(44, 27, reach) }, CAT_ARM, 1);
    else limb(p, coat.upper, coat.lower, { x: -52, y: halfHeight + 8 }, { x: lerp(-56, -31, reach), y: lerp(halfHeight + 40, 37, reach) }, CAT_ARM, 1);
  },
});

/** On the chopping board, with a fork handed in by whoever was at the scissors. */
export const BOARDED: Ending = {
  props: [BOARD, FORK, PALM, FIST],
  home: { ...HOME, x: -2, y: -10, scale: 1.12, turn: -0.12 },
  under: (p, m, since) => laid(p, BOARD, since, { x: m.view.halfWidth + 80, y: 10 }, { x: 3, y: -11, scale: 1, turn: -0.09 }),
  over: (p, _, since) => {
    if (since < 0.08) return;
    const near = easeOut(ramp(since, 0.08, 0.3));
    const back = easeIn(ramp(since, 0.55, 0.85));
    const at = { x: lerp(74, 40, near), y: lerp(90, 40, near) };
    // The fork stays, the hand doesn't.
    p.push(at.x + back * 40, at.y + 22 + back * 70, -0.42);
    p.sprite(PALM, 0, 0, 0.62);
    p.pop();
    p.sprite(FORK, at.x - 7, at.y + 6, 1.05, -0.42);
    p.push(at.x + back * 40, at.y + 22 + back * 70, -0.42);
    p.sprite(FIST, 0, 0, 0.62);
    p.pop();
  },
};

/** On the dachshund's back. It had other plans for this pan, but it stands still. */
export const CARRIED: Ending = {
  props: Object.values(DOG),
  home: { ...HOME, x: 6, y: -11, scale: 1.08, turn: 0.04 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = ramp(since, 0, LAID);
    const x = lerp(m.view.halfWidth + 20, -31, easeOut(u));
    const sniff = m.r > 0 ? Math.sin(m.t * 5) * 0.05 : 0;
    dachshund(p, x, 32 - Math.abs(Math.sin(u * TAU)) * 1.5, 1.08, { step: u < 1 ? x + 200 : 0, wag: Math.sin(m.t * 14), nod: 0.28 + sniff, tongue: u >= 1 });
  },
  over: () => {},
};

/** One for each of `COATS`, so that a scene with the cat can have the same one come back. */
export const CLOTHS: readonly Ending[] = COATS.map(cloth);

/** The seed's ending among those a scene has; none if it presents the pan itself. */
export const endingOf = (rnd: Chance, endings: readonly Ending[]): Ending => pick(rnd(9_000), endings);

/** All that a scene shows with this seed beside its cast. */
export function propsOf({ props, endings }: Pick<Scene, "props" | "endings">, rnd: Chance): Sprite[] {
  const own = typeof props === "function" ? props(rnd) : props;
  return [...own, ...(endings ? endingOf(rnd, endings).props : [])];
}
