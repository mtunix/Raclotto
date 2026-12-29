import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, oval, pen, put, tape, tear } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CLOTHS, type Ending, LAID, endingOf, handOver } from "../endings";
import { type Chance, between, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { HANDS, touch } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** Somebody deals, and has more cards up the sleeve than on the table. Then a hand comes down hard. */

const FELT = "#2C4163";

const heart = (x: number, y: number, scale: number, degrees = 0): Drawing =>
  put([cut("0,-12! 14,-28 32,-22 32,0 0,32! -31,2 -33,-20 -15,-28", COLORS.red, { lift: 1, stray: 0.7 })], x, y, scale, degrees);
const CARD = "-66,-92! 64,-94! 67,90! -64,93!";
const cardBack = (fill: string): Drawing => [
  cut(CARD, COLORS.cream, { lift: 1.4, stray: 0.6 }),
  cut("-54,-80! 53,-82! 55,78! -52,81!", fill, { lift: 0.4, stray: 0.5 }),
  ...alike(...["-52,-44 -18,-80", "-52,12 34,-80", "-52,66 54,-42", "-12,80 54,14", "-52,34 -8,80", "-52,-22 46,79", "-30,-80 54,6", "26,-80 54,-50"].map((line) => [pen(line, 2.4, COLORS.butter)])),
];

const table = (back: string) => cutout(() => [
  ...put([cut("-262,-448! 258,-452! 262,430! -256,438!", FELT, { lift: 2, stray: 1.5 })], 0, 0, 0.97, 0.8),
  pen("-232,-404 -40,-412 228,-410", 3, "#46608A"),
  pen("-232,-404 -238,0 -230,392", 3, "#46608A"),
  pen("228,-410 234,20 230,384", 3, "#46608A"),
  // Coffee, long cold, and what it left on the felt.
  pen("150,-300 172,-318 204,-316 224,-294 222,-262 200,-242", 3.4, "#22324D"),
  cut(oval(-160, -318, 72, 68), COLORS.cream, { lift: 2.4, stray: 1.2 }),
  cut(oval(-162, -320, 50, 47), "#E2D4B8", { lift: 0.5 }),
  cut("-116,-330! -86,-352 -66,-336 -72,-308 -104,-300!", COLORS.brick, { lift: 1.4, holes: oval(-92, -327, 12, 13) }),
  cut(oval(-164, -322, 45, 43), COLORS.brick, { lift: 2.6 }),
  cut(oval(-164, -321, 36, 34), "#5A3726", { lift: 0.4 }),
  pen("-184,-330 -170,-338 -156,-326 -146,-332", 3, "#A9764D"),
  cut("-214,-262! -118,-250! -112,-262 -104,-250 -110,-238! -216,-252!", COLORS.steel, { paper: "foil", lift: 1.8, stray: 0.4 }),
  // The honest part of the deck.
  ...[[4, 5, 6], [2, 1, 3]].flatMap(([x, y, degrees]) => put([cut(CARD, COLORS.cream, { lift: 1.4, stray: 0.6 })], 176 + x, 300 + y, 0.84, 12 + degrees)),
  ...put(cardBack(back), 176, 297, 0.84, 13),
  // Who owes whom, in strokes.
  ...put([
    tear("-50,-40! 48,-46! 52,42! -46,48!", COLORS.cream, 1.8, { paper: "squared", lift: 1.4 }),
    ...alike(...["-32,-24 -34,4", "-22,-25 -23,3", "-12,-26 -12,2", "-1,-26 -2,2", "-40,-6 6,-16", "20,-26 18,2", "-30,16 -31,36", "-18,15 -20,36"].map((stroke) => [pen(stroke, 3)])),
  ], -170, 322, 0.96, -11),
  ...tape(-170, 280, -8, 50),
  ...put(pencil(), 420, -30, 1, 100),
  ...put(snippets(COLORS.red, COLORS.cream, FELT, COLORS.butter), -410, 90, 1.2),
], { lift: 3 });
const TABLES = [table(COLORS.brick), table(COLORS.green), table("#8E3B52")];
const tableOf = (rnd: Chance) => pick(rnd(1), TABLES);

/** A card with a corner mark; what it is worth is laid on it. */
const FACE = cutout(() => [
  cut(CARD, COLORS.cream, { lift: 1, stray: 0.6 }),
  ...heart(-46, -72, 0.4, 3),
  ...heart(47, 72, 0.4, 184),
  pen("-54,-46 -40,-47", 2.6, COLORS.red),
  pen("41,47 54,46", 2.6, COLORS.red),
], { lift: 2.4 });
const ACE = cutout(() => [cut(CARD, "#FBF3DF", { lift: 1, stray: 0.6 }), ...heart(0, 0, 1.15), ...heart(-46, -72, 0.4, 3), ...heart(47, 72, 0.4, 184)], { lift: 2.4 });

/** The jacket, its opening at 0/0; far too wide for that arm, and for a reason. */
const SLEEVE = cutout(() => [
  cut("-76,-6! -88,-520! 96,-520! 82,-2!", "#7B3247", { lift: 2, stray: 1.3 }),
  pen("40,-20 48,-250 52,-510", 2.4, "#5A2233"),
  ...alike(...[-30, -56, -82].map((y) => [cut(oval(-54, y, 9, 8.6), COLORS.cheese, { lift: 1.4, stray: 0.5 })])),
  // Mended at the elbow.
  cut("-36,-300! 40,-306! 46,-206! -30,-200!", COLORS.kraft, { lift: 1 }),
  ...alike(...["-30,-292 -24,-288", "-4,-298 4,-296", "28,-296 32,-288", "38,-262 32,-256", "38,-226 34,-220", "16,-210 8,-206", "-18,-208 -22,-214", "-32,-242 -26,-248"].map((stitch) => [pen(stitch, 2.6, COLORS.cream)])),
], { lift: 7, coarse: 0.75 });

const [PLAYER, , CHEAT, HOLDER] = HANDS;

/** The dealer's arm from above, its fingertips at `x`, `y`; `out` of the sleeve comes an ace. */
function dealer(p: Picture, x: number, y: number, turn: number, out: number) {
  p.push(x, y, turn);
  p.sprite(CHEAT.flat, 0, 0, 0.66, Math.PI);
  if (out > 0) p.sprite(ACE, 8, -36 + out * 21, 0.8, 0.22);
  p.sprite(SLEEVE, 0, -24);
  p.pop();
}

const FAN = [-2, -1, 0, 1, 2];
/** On four aces, all of the same suit. There is a fifth. */
const ACES: Ending = {
  props: [ACE, SLEEVE, CHEAT.flat],
  home: { ...HOME, x: 0, y: 4, scale: 1.14, turn: 0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const { halfHeight } = m.view;
    const late = since - LAID - 0.24;
    FAN.forEach((at, i) => {
      const u = i < 4 ? easeOut(ramp(since, i * 0.05, 0.24 + i * 0.05)) : 1;
      const x = at * 19;
      const y = -29 + at * at * 2.6;
      if (i < 4) p.sprite(ACE, lerp(x * 0.3, x, u), lerp(halfHeight + 40, y, u), 1.05, at * 0.2);
      else if (late > 0) {
        // Put down with one finger, as if it had always been there.
        const come = easeOut(ramp(late, 0, 0.2));
        const go = easeIn(ramp(late, 0.42, 0.7));
        p.sprite(ACE, lerp(x + 20, x, come), lerp(-halfHeight - 30, y, come), 1.05, at * 0.2);
        if (go < 1) dealer(p, lerp(x + 20, x - 2, come) + go * 16, lerp(-halfHeight - 26, y - 2, come) - go * (halfHeight + 20), 0.2, 0);
      }
    });
  },
  over: () => {},
};
const ENDINGS = [ACES, BOARDED, ACES, CLOTHS[1]];

const DEALT = [0.4, 0.58, 0.76] as const;
const CAUGHT = 0.16;

export const cards: Scene = {
  id: "cards",
  cue: 1.45,
  beat: 0.6,
  reveal: 2.05,
  props: [FACE, ACE, SLEEVE, CHEAT.flat, PLAYER.finger, PLAYER.flat, PLAYER.arm, HOLDER.palm, HOLDER.fist],
  endings: ENDINGS,
  look: (rnd) => ({ mood: "night", pattern: "plain", set: tableOf(rnd) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const crooked = Array.from({ length: 16 }, (_, i) => between(rnd(20 + i), -0.13, 0.13));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const spots = [-29, 1, 30].map((x, i) => ({ x: x * side, y: 27 + between(rnd(40 + i), -3, 3) }));
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const n = m.drawn.length;
      const slam = r - CAUGHT;

      // Dealt face up, as a sign of good will; the blow sends them flying.
      spots.forEach(({ x, y }, i) => {
        const u = easeOut(ramp(t, DEALT[i], DEALT[i] + 0.17));
        if (u <= 0 || slam > 0.5) return;
        const flight = Math.max(0, slam);
        const out = i === 1 ? -side * 0.25 : Math.sign(x);
        p.push(lerp(4, x, u) + out * flight * 190, lerp(-18, y, u) - flight * 90 + flight * flight * 460, (1 - u) * 2.2 * side + crooked[i] + out * flight * 7);
        p.raised = flight > 0 ? 9 : 0;
        p.sprite(FACE, 0, 0);
        p.sprite(cast(i), 0, 0, 0.92);
        p.raised = 0;
        p.pop();
      });

      // The drawn ones come out of the sleeve, one after the other, and lie where they fall.
      const perRow = n <= 3 ? n : Math.ceil(n / 2);
      const rows = n <= 3 ? 1 : 2;
      const size = Math.min(rows > 1 ? 0.74 : 0.95, 90 / (perRow * 26));
      const spot = (i: number) => {
        const row = Math.floor(i / perRow);
        const inRow = row === rows - 1 ? n - perRow * (rows - 1) : perRow;
        return { x: ((i % perRow) - (inRow - 1) / 2) * Math.min(29, 94 / perRow), y: (rows > 1 ? -34 + row * 31 : -16) + crooked[i % 16] * 18, turn: crooked[(i + 5) % 16] };
      };
      const falls = (i: number) => CAUGHT + 0.12 + (i / Math.max(1, n)) * 0.3;
      const sweep = easeInOut(ramp(r, 1.08, 1.36));
      const broom = lerp(-halfWidth - 14, halfWidth + 40, sweep);
      const shaken = slam > 0 ? Math.sin(slam * 34) * hump(ramp(slam, 0.04, 0.5)) : 0;
      const arm = {
        x: 5 + shaken * 5,
        y: -12 - easeOut(ramp(slam, 0, 0.08)) * 13,
      };
      /** A card on its way from the sleeve to the table. */
      const card = (i: number) => {
        const u = ramp(r, falls(i), falls(i) + 0.22);
        const { x, y, turn } = spot(i);
        return { u, x: lerp(arm.x + 6, x, easeOut(u)), y: lerp(arm.y - 22, y, u * u), turn: lerp(turn + (i % 2 ? 2.6 : -2.6), turn, u), scale: lerp(0.8, size, u) };
      };
      const hop = (i: number) => 0.76 + (i / Math.max(1, n)) * 0.24;
      if (r > 0 && sweep < 1) {
        for (let i = 0; i < n; i++) {
          const { u, x, y, turn, scale } = card(i);
          if (u <= 0) continue;
          // The arm takes them along, whatever is or isn't on them.
          const at = sweep > 0 ? Math.max(x, broom + 4 + (i % 3) * 4) : x;
          p.sprite(FACE, at, y, scale, turn + (at - x) * 0.012);
        }
      }

      if (r >= 0) {
        handOver(p, m, ending, {
          below: { x: side * 4, y: 45, scale: 0.98, turn: -0.06 * side },
          // With the pan come the ingredients, so it can't be later than the first card.
          come: CAUGHT + 0.12,
          full: 1.56,
          hand: HOLDER,
          way: (i, place) => {
            const { u, x, y, turn, scale } = card(i);
            if (u <= 0) return null;
            const v = (r - hop(i)) / 0.44;
            if (v <= 0) return { x, y, turn, scale: scale * 0.92 };
            if (v >= 1) return settled(place, (v - 1) * 0.44);
            return { x: lerp(x, place.x, v), y: lerp(y, place.y, v * v) - hump(v) * 12, scale: lerp(scale * 0.92, place.scale, v), turn: lerp(turn, place.turn, v) + hump(v) * 0.7 * (i % 2 ? 1 : -1), high: 11 * hump(v) };
          },
        });
      }

      const come = easeOut(ramp(t, 0.24, 0.4));
      const leave = easeIn(ramp(r, 0.78, 1));
      const flick = DEALT.reduce((sum, at) => sum + hump(ramp(t, at - 0.06, at + 0.12)), 0);
      // It slips out, gets noticed, is pushed back. Every time.
      const round = t > 1.45 ? ((t - 1.45) / 0.6) % 1 : 0;
      const slips = r >= 0 ? 0.8 + 0.2 * ramp(r, 0, 0.1) : t < 1.45 ? easeOut(ramp(t, 0.98, 1.08)) * 0.8 : 0.8 - 0.62 * hump(ramp(round, 0.1, 0.7));
      if (leave < 1) {
        dealer(p, arm.x + flick * 3, lerp(-halfHeight - 30, arm.y, come) + flick * 5 - leave * (halfHeight + 40), shaken * 0.16 + Math.sin(t * 2) * 0.02, slam > 0.34 ? 0 : slips);
      }
      if (sweep > 0 && sweep < 1) dealer(p, broom, 6, 0.16, 0);

      // Somebody on this side of the table has eyes.
      const points = easeOut(ramp(t, 1.14, 1.28)) * (1 - easeIn(ramp(r, 0, 0.1)));
      if (points > 0) touch(p, PLAYER, "finger", 14 + (1 - points) * 20, lerp(halfHeight + 10, -2, points) + 2.4 * hump(ramp(round, 0.6, 1)), 0.62, -0.18);
      if (r > 0 && slam < 0.46) {
        const down = r < CAUGHT ? easeIn(ramp(r, 0.06, CAUGHT)) : 1 - easeIn(ramp(slam, 0.22, 0.44));
        p.raised = 14 * (1 - down);
        touch(p, PLAYER, "flat", -4 + (1 - down) * 12, lerp(halfHeight + 16, 18, down) + ring(slam, 30, 12) * 2, lerp(0.95, 0.78, down), -0.08);
        p.raised = 0;
      }
    };
  },
};
