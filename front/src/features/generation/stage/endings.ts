import { cut, oval, pen, put } from "../../../shared/ingredientArt/shapes";
import { type Chance, TAU, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp } from "./motion";
import { HOME, type Pose, type Service, poseBetween, servePan } from "./pan";
import type { Picture } from "./picture";
import { BOARD, COLORS, FORK, TABLECLOTH } from "./props";
import { CAT_ARM, COATS, DOG, HANDS, type Hand, coatSprites, dachshund, handed, limb } from "./puppets";
import type { Moment, Scene } from "./scene";
import { type Sprite, cutout } from "./sprite";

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

/** On the chopping board, with a fork handed in by somebody else at the table. */
const [, , , HOST] = HANDS;
export const BOARDED: Ending = {
  props: [BOARD, FORK, HOST.palm, HOST.fist],
  home: { ...HOME, x: -2, y: -10, scale: 1.12, turn: -0.12 },
  under: (p, m, since) => laid(p, BOARD, since, { x: m.view.halfWidth + 80, y: 10 }, { x: 3, y: -11, scale: 1, turn: -0.09 }),
  over: (p, _, since) => {
    if (since < 0.08) return;
    const near = easeOut(ramp(since, 0.08, 0.3));
    const back = easeIn(ramp(since, 0.55, 0.85));
    const at = { x: lerp(74, 40, near), y: lerp(90, 40, near) };
    const part = (sprite: Sprite) => {
      p.push(at.x + back * 40, at.y + 22 + back * 70, -0.42);
      p.sprite(sprite, 0, 0, 0.62);
      p.pop();
    };
    // The fork stays, the hand doesn't.
    part(HOST.palm);
    p.sprite(FORK, at.x - 7, at.y + 6, 1.05, -0.42);
    part(HOST.fist);
  },
};

const NEWS = cutout(() => [
  cut("-236,-170! -4,-184! 0,176! -228,186!", COLORS.cream, { paper: "news", turn: -2 }),
  cut("-4,-184! 232,-172! 240,182! 0,176!", "#EDE2CC", { paper: "news", turn: 2, lift: 0.6 }),
  // A picture in the paper: somebody with a fish, or a hat.
  cut("60,-150! 196,-146! 194,-62! 58,-66!", "#B9B2A2", { lift: 0.4 }),
  cut("92,-70! 100,-100 124,-122 150,-102 160,-68!", "#6F6A60", { lift: 0.4 }),
], { lift: 3, coarse: 0.8 });
const FLOWER = cutout(() => [
  pen("0,0 -4,46 2,96", 5, COLORS.green),
  cut("-3,50! -34,34 -40,48 -20,62!", COLORS.green, { lift: 1 }),
  cut("0,70! 30,58 38,70 18,84!", COLORS.green, { lift: 1 }),
  ...[0, 1, 2, 3, 4].flatMap((i) => put([cut("-8,-10 -13,-32 0,-42 13,-31 8,-10", i % 2 ? COLORS.pink : "#F0BFB2", { lift: 1.2 })], 0, 0, 1, i * 72 + 8)),
  cut(oval(0, 0, 12, 11), COLORS.cheese, { lift: 1.4 }),
], { lift: 5 });
const [, WAITER] = HANDS;

/** On the newspaper, as the good cloth is in the wash; but with a flower. */
export const PAPERED: Ending = {
  props: [NEWS, FLOWER, WAITER.palm, WAITER.fist],
  home: { ...HOME, x: -2, y: -9, turn: -0.07 },
  under: (p, m, since) => laid(p, NEWS, since, { x: -m.view.halfWidth - 90, y: 6 }, { x: 0, y: -5, scale: 1.02, turn: 0.05 }),
  over: (p, _, since) => {
    if (since < 0.08) return;
    const near = easeOut(ramp(since, 0.08, 0.3));
    const back = easeIn(ramp(since, 0.5, 0.8));
    const x = lerp(-80, -37, near);
    const y = lerp(86, 38, near);
    const part = (sprite: Sprite) => p.sprite(sprite, x + 3 - back * 40, y + 17 + back * 80, 0.6, 0.35);
    part(WAITER.palm);
    p.sprite(FLOWER, x, y, 1.05, 0.2);
    part(WAITER.fist);
  },
};

/** On the dachshund's back. It had other plans for this pan, but it stands still. */
export const CARRIED: Ending = {
  props: Object.values(DOG),
  home: { ...HOME, x: 6, y: -11, scale: 1.08, turn: 0.04 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = ramp(since, 0, LAID);
    const x = lerp(m.view.halfWidth + 40, -21, easeOut(u));
    const sniff = m.r > 0 ? Math.sin(m.t * 5) * 0.05 : 0;
    dachshund(p, x, 33 - Math.abs(Math.sin(u * TAU)) * 1.5, 0.94, { step: u < 1 ? x + 200 : 0, wag: Math.sin(m.t * 14), nod: 0.28 + sniff, tongue: u >= 1 });
  },
  over: () => {},
};

/** One for each of `COATS`, so that a scene with the cat can have the same one come back. */
export const CLOTHS: readonly Ending[] = COATS.map(cloth);

/** How the full pan is handed over; the times are seconds of the reveal. */
interface Handover {
  way: Service["way"];
  /** When all are in it: then it goes to where the ending wants it, and the hand is gone 0.45 s later. */
  full: number;
  /** Where it is held to be filled, and when it comes there. */
  below: Pose;
  come: number;
  hand?: Hand;
  /** Where it comes from, unless it is from below. */
  from?: Pose;
}

/** The end of nearly every scene: somebody holds the pan, it is filled, and the ending puts it on what it lays down. */
export function handOver(p: Picture, m: Moment, ending: Ending, { way, full, below, come, hand, from = { ...below, y: m.view.halfHeight + 45 } }: Handover) {
  const { r } = m;
  ending.under(p, m, r - full + LAID);
  if (r > come) {
    const near = easeOut(ramp(r, come, come + 0.32)) + 0.05 * hump(ramp(r, come + 0.24, come + 0.46));
    const pose = poseBetween(poseBetween(from, below, near), ending.home, easeInOut(ramp(r, full - 0.2, full + 0.12)));
    handed(p, pose, easeIn(ramp(r, full + 0.16, full + 0.45)), () => servePan(p, m, { pose, full, way }), hand);
  }
  ending.over(p, m, r - full);
}

/** The seed's ending among those a scene has; none if it presents the pan itself. */
export const endingOf = (rnd: Chance, endings: readonly Ending[]): Ending => pick(rnd(9_000), endings);

/** All that a scene shows with this seed beside its cast. */
export function propsOf({ props, endings }: Pick<Scene, "props" | "endings">, rnd: Chance): Sprite[] {
  const own = typeof props === "function" ? props(rnd) : props;
  return [...own, ...(endings ? endingOf(rnd, endings).props : [])];
}
