import { cut, oval, pen, put, tape, tear } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, type Ending, PAPERED, endingOf, handOver } from "../endings";
import { type Chance, between, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { HANDS, type Hand } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** Three long forks, and whoever loses something in the pot owes a forfeit. All three do. */

const RED = "#C4392F";

const HUT = cutout(() => [
  ...put([cut("-262,-446! 256,-450! 260,100! -258,108!", "#A9713F", { lift: 2, stray: 1.3 })], 0, 0, 0.98, 0.4),
  ...[-376, -300, -78, 0].map((y, i) => pen(`-254,${y} -80,${y + (i % 2 ? 4 : -3)} 250,${y + 1}`, 3, "#7E4F29")),
  ...alike(...["-226,-410 -214,-404 -224,-396", "212,-350 224,-342 214,-334", "-214,-40 -200,-34 -212,-26", "196,40 208,46"].map((knot) => [pen(knot, 3, "#7E4F29")])),
  // Outside it is cold, which will matter.
  cut("-172,-312! 118,-318! 122,-130! -168,-124!", COLORS.cream, { lift: 1.6 }),
  cut("-160,-302! 106,-307! 110,-141! -157,-135!", "#8FB3C0", { lift: 0.5 }),
  cut("-160,-190! -112,-254! -78,-216! -24,-284! 30,-208! 62,-240! 108,-196! 110,-141! -157,-135!", "#5F8293", { lift: 1 }),
  cut("-46,-256! -24,-284! 0,-250! -14,-256! -24,-244! -34,-258!", "#F2EEE4", { lift: 0.5 }),
  cut("-128,-233! -112,-254! -97,-237! -112,-234!", "#F2EEE4", { lift: 0.5 }),
  tear("-160,-168! -90,-182! -10,-166! 60,-178! 110,-164! 110,-141! -157,-135!", "#F2EEE4", 1.6, { lift: 1 }),
  ...alike(...[[-128, -166, 1], [84, -160, 0.85]].map(([x, y, scale]) => put([cut("-22,0! 0,-26! 22,0!", COLORS.green, { lift: 1 }), cut("-17,-18! 0,-46! 16,-18!", "#6E8F52", { lift: 0.8 })], x, y, scale))),
  // The wall has a cuckoo-less clock and a pair of skis nobody has claimed since.
  ...put([
    cut("-9,-150! 7,-151! 8,120! -8,121!", COLORS.cheese, { lift: 2 }),
    cut("-9,-150! 7,-151! 4,-178 -8,-184 -12,-166", COLORS.cheese, { lift: 2 }),
    cut("-13,-8! 12,-10! 12,8! -13,9!", COLORS.choc, { lift: 1 }),
  ], 204, -168, 1, 9),
  ...put([
    cut("-9,-150! 7,-151! 8,120! -8,121!", COLORS.brick, { lift: 2 }),
    cut("-9,-150! 7,-151! 12,-166 6,-184 -6,-178", COLORS.brick, { lift: 2 }),
    cut("-13,-8! 12,-10! 12,8! -13,9!", COLORS.choc, { lift: 1 }),
  ], 206, -166, 1, -11),
  ...tape(206, -196, 4, 58),
  // The good cloth is on the table already.
  cut("-266,62! 264,54! 262,436! -262,444!", COLORS.cream, { paper: "check", print: RED, lift: 4, stray: 1.4 }),
  cut("-206,348! -150,340! -146,392! -200,398!", COLORS.cream, { lift: 1.4 }),
  cut(oval(-176, 368, 18, 17), "#E6DCC4", { lift: 0.8 }),
  ...put(pencil(), -404, -70, 1, 80),
  ...put(snippets(RED, COLORS.cream, COLORS.night, "#8FB3C0"), 408, 60, 1.2),
], { lift: 3 });

const SHUTTER = cutout(() => [
  cut("-40,-104! 40,-108! 42,104! -41,108!", COLORS.green, { lift: 2.4 }),
  ...alike(...[-82, -64, 48, 68, 88].map((y) => [pen(`-30,${y} 30,${y - 2}`, 3, "#46612F")])),
  cut("0,-26! 12,-42 28,-34 26,-16 0,10! -26,-14 -28,-34 -12,-42", RED, { lift: 0.8 }),
], { lift: 4 });
const SILL = cutout(() => [
  cut("-156,-4! 158,-8! 162,14! -158,18!", "#8E5A30", { lift: 2 }),
  tear("-150,-2! -146,-20 -100,-30 -50,-22 0,-32 60,-24 112,-30 150,-18 154,-4!", "#F2EEE4", 1.4, { lift: 1.6 }),
], { lift: 4 });

/** The pot, its rim around 0/0: what is in it is between its back and its front. */
const BACK = cutout(() => [
  cut(oval(0, 0, 134, 36), "#24324A", { lift: 1.4, stray: 1.2 }),
  cut(oval(0, 3, 118, 28), COLORS.cheese, { lift: 0.4 }),
  cut(oval(-52, -4, 22, 8), COLORS.butter, { lift: 0.4 }),
  cut(oval(46, 4, 15, 6), COLORS.butter, { lift: 0.4 }),
  ...alike(...["-88,6 -80,8 -72,6", "10,-10 18,-8 26,-10", "78,-6 84,-4 90,-6"].map((bubble) => [pen(bubble, 2.4, "#C78A1C")])),
], { lift: 5 });
const FRONT = cutout(() => [
  // What keeps it warm: a tea light in a sardine tin.
  cut("-92,150! 94,146! 104,198! -100,202!", COLORS.choc, { lift: 2 }),
  cut("-30,168! 28,166! 26,192! -28,193!", COLORS.steel, { paper: "foil", lift: 1 }),
  cut("-14,168! -16,154 0,134! 13,152 12,168!", COLORS.rind, { lift: 1.2 }),
  cut("118,38! 170,20 214,6 224,22 212,38 172,56 116,80!", "#24324A", { lift: 1.6 }),
  cut("-134,0! -124,16 -86,29 0,37 86,28 124,14 134,-2! 136,58 118,112 78,148 0,158 -80,150 -120,112 -136,56", COLORS.night, { lift: 2.6, stray: 1.4 }),
  cut("-134,0! -124,16 -86,29 0,37 86,28 124,14 134,-2! 134,14 88,44 0,53 -88,45 -135,18", "#43577A", { lift: 0.8 }),
  // What ran over last time.
  cut("52,40! 88,32! 90,64 80,84 72,66 66,98 56,92", COLORS.cheese, { lift: 1.2 }),
  ...put([
    ...[0, 1, 2, 3, 4, 5].flatMap((i) => put([cut("-7,-6 -9,-22 0,-33 9,-22 7,-6", COLORS.cream, { lift: 0.8 })], 0, 0, 1, i * 60 + 9)),
    cut(oval(0, 0, 9), COLORS.cheese, { lift: 1.2 }),
  ], -34, 100),
], { lift: 6 });

/** A fork as long as an arm, the points at 0/0; the end tells whose it is. */
const fork = (color: string) => cutout(() => [
  cut("-4,-34! 4,-34! 4,-300! -4,-300!", COLORS.steel, { paper: "foil", stray: 0.3 }),
  cut("-13,-46! 13,-46! 13,-2! 9,-2! 7,-32! -7,-32! -9,-1! -13,-1!", COLORS.steel, { paper: "foil", lift: 1.2, stray: 0.4 }),
  cut("-8,-226! 8,-227! 9,-330! -9,-330!", COLORS.choc, { lift: 1.4, stray: 0.5 }),
  cut("-10,-306! 10,-307! 10,-332! -10,-331!", color, { lift: 1, stray: 0.5 }),
], { lift: 7 });
const FORKS = [fork(COLORS.cheese), fork(RED), fork(COLORS.blue)] as const;
const STRAND = cutout(() => [cut("-9,0! 9,0! 4,30 3,80 8,120! -9,120! -3,70 -5,26", COLORS.butter, { lift: 1 })], { lift: 3 });
const PLOP = cutout(() => [cut("-34,6! -40,-14 -26,-6 -20,-30 -6,-8 6,-38 14,-8 30,-24 28,-4 42,-10 34,6!", COLORS.butter, { lift: 1.4 })], { lift: 4 });

/** A forfeit is a forfeit: once around the hut. */
const RUNNER = cutout(() => [
  cut("-6,-20! 26,-34 44,-56 54,-50! 46,-26 18,-6!", "#D99E7E", { lift: 1 }),
  cut("-26,-34 0,-42 24,-32 26,10 22,40! -24,42! -28,4", "#E3AC8C", { lift: 1.6 }),
  cut("-28,22! 26,20! 28,52! 4,54! 0,42! -6,56! -30,54!", RED, { lift: 1.2 }),
  ...alike(...["-20,34 -19,35", "-2,32 -1,33", "16,34 17,35", "-12,46 -11,47", "14,46 15,47"].map((dot) => [pen(dot, 4.4, COLORS.cream)])),
  pen("-8,-14 -6,-12", 3, "#B97A5C"),
  cut("-20,-28! -50,-18 -58,-44 -46,-48! -38,-32 -14,-14!", "#E3AC8C", { lift: 1.6 }),
  cut("-24,-66 -20,-92 6,-98 26,-84 26,-56 6,-40 -14,-46", "#E3AC8C", { lift: 1.6 }),
  cut(oval(22, -66, 8, 7), "#D06A4E", { lift: 1 }),
  cut(oval(10, -74, 6, 7), "#FBF3DF", { lift: 0.6 }),
  pen("12,-73 13,-72", 4.4),
  cut("4,-58! 20,-56! 16,-46 6,-46!", COLORS.dark, { lift: 0.4 }),
  cut("-28,-78! -20,-106 4,-114 26,-100 30,-80!", COLORS.blue, { lift: 1.8 }),
  cut("-32,-84! 34,-88! 34,-74! -31,-70!", COLORS.cream, { lift: 1.2 }),
  cut(oval(2, -118, 12, 11), COLORS.cream, { lift: 1.6, stray: 1.6 }),
], { lift: 3 });
const LEG = cutout(() => [cut("-9,-6! 10,-6! 8,24 6,46! 22,52! 20,61! -8,60! -8,24", "#E3AC8C", { lift: 1.2 })], { lift: 2 });

const WINDOW = { x: -5, y: -44.5 };
/** From one shutter to the other, and he doesn't stop to chat. The scene shows him, as he is behind all the rest. */
const FORFEIT: Ending = { props: [RUNNER, LEG], home: { ...HOME, x: 2, y: 8, scale: 1.14, turn: 0.05 }, under: () => {}, over: () => {} };
const [LEAVES, BACK_IN] = [1.36, 2];
function outside(p: Picture, t: number, u: number) {
  const x = WINDOW.x + lerp(-38, 38, u);
  const y = WINDOW.y + 3 - Math.abs(Math.sin(t * 13)) * 2;
  for (const step of [0, Math.PI]) p.sprite(LEG, x - 0.5, y + 9, 0.88, Math.sin(t * 13 + step) * 0.9);
  p.sprite(RUNNER, x, y, 0.88, 0.12);
}
function frame(p: Picture) {
  p.sprite(SHUTTER, WINDOW.x - 36, WINDOW.y + 1, 1, 0.01);
  p.sprite(SHUTTER, WINDOW.x + 36, WINDOW.y - 0.5, 1, -0.015);
  p.sprite(SILL, WINDOW.x, WINDOW.y + 19);
}
const ENDINGS = [FORFEIT, BOARDED, FORFEIT, PAPERED];

/** Hands further off, for which half the pixels are plenty. */
const far = ({ palm, fist, arm }: Hand) => [palm, fist, arm].map((part) => ({ ...part, coarse: 0.55 }));
const EATERS = [
  { hand: far(HANDS[1]), lean: -0.62, x: -13 },
  { hand: far(HANDS[0]), lean: 0.6, x: 13 },
  { hand: far(HANDS[3]), lean: 0.06, x: 1 },
] as const;
const [, , HOLDER] = HANDS;

const POT = { x: -3, y: -3 };
/** The deepest point of a fork, and how far up it is held to look at it. */
const DEEP = POT.y + 9;
const DIP = 0.62;
const BEAT = 0.55;

export const fondue: Scene = {
  id: "fondue",
  cue: 1.42,
  beat: BEAT,
  reveal: 2.06,
  props: [SHUTTER, SILL, BACK, FRONT, ...FORKS, STRAND, PLOP, ...EATERS.flatMap(({ hand }) => hand), HOLDER.palm, HOLDER.fist],
  endings: ENDINGS,
  look: () => ({ mood: "berry", pattern: "plain", set: HUT }),
  stage: (rnd: Chance, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const order = pick(rnd(2), [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 1, 0]]);
    const stir = rnd(4) * 6;
    const tilt = between(rnd(5), -0.06, 0.06);
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const n = m.drawn.length;
      if (ending === FORFEIT && r > LEAVES && r < BACK_IN) outside(p, t, ramp(r, LEAVES, BACK_IN));
      frame(p);

      const come = easeOut(ramp(t, 0.12, 0.34));
      // Empty now, it is pulled away by its handle.
      const cleared = easeIn(ramp(r, 1.14, 1.42)) * (halfWidth + 50);
      const pot = { x: POT.x + cleared, y: POT.y + (1 - come) * (halfHeight + 60) + ring(t - DIP - 0.12, 30, 9) };
      p.sprite(BACK, pot.x, pot.y);

      /** Down with what is on it, around, up without; once more with feeling; and then all at once. */
      const height = (i: number) => {
        const late = order.indexOf(i) * 0.12;
        if (r < 0) {
          const round = t > 1.42 ? ((t - 1.42) / BEAT) % 1 : 0;
          const enter = (1 - easeOut(ramp(t, 0.26 + late * 0.6, 0.48 + late * 0.6))) * (halfHeight + 40);
          const first = 26 * (1 - easeIn(ramp(t, DIP + late - 0.14, DIP + late))) + 25 * easeOut(ramp(t, DIP + late + 0.26, DIP + late + 0.38));
          return enter + first - 22 * hump(ramp(round, i * 0.12, 0.6 + i * 0.12));
        }
        const held = lerp(25, 0, easeIn(ramp(r, 0, 0.14)));
        const heave = easeOut(ramp(r, 0.36, 0.56)) + 0.07 * hump(ramp(r, 0.5, 0.7)) - 0.12 * hump(ramp(r, 0.24, 0.38));
        return held + heave * 30 + easeIn(ramp(r, 1.16, 1.42)) * (halfHeight + 60);
      };
      const forks = EATERS.map(({ lean, x }, i) => {
        const up = height(i);
        const digging = r >= 0 ? hump(ramp(r, 0.08, 0.4)) : hump(ramp(t, DIP + 0.1, DIP + 0.42));
        const turn = lean + tilt + Math.sin(t * 15 + i * 2) * 0.09 * digging;
        return { up, turn, x: POT.x + x + Math.sin(turn) * up * 0.7 + Math.sin(t * 13 + i + stir) * 3 * digging, y: DEEP - up };
      });
      const along = ({ x, y, turn }: { x: number; y: number; turn: number }, far: number) => ({ x: x + Math.sin(turn) * far, y: y - Math.cos(turn) * far });

      // What fell off swims, and dives when a fork comes near.
      EATERS.forEach((_, i) => {
        const lost = DIP + order.indexOf(i) * 0.12 + 0.34;
        if (t < lost) return;
        const splash = ramp(t, lost, lost + 0.14);
        const dive = r >= 0 ? easeIn(ramp(r, 0, 0.16)) : t > 1.42 ? hump(ramp(((t - 1.42) / BEAT) % 1, 0.05, 0.7)) * 0.8 : 0;
        if (dive >= 1) return;
        p.sprite(cast(i), pot.x + [-15, 15, 0][i], pot.y - 1.5 + dive * 13 - (1 - splash) * 9 + Math.sin(t * 4 + i * 2) * 0.8, 0.8, [0.3, -0.25, 0.1][i] + Math.sin(t * 3 + i) * 0.1);
      });

      const hands = (show: (i: number) => void) => EATERS.forEach((_, i) => show(i));
      hands((i) => {
        const fork = forks[i];
        const grip = along(fork, 52);
        if (grip.y < -halfHeight - 40) return;
        const [palm, fist, arm] = EATERS[i].hand;
        p.sprite(palm, grip.x, grip.y, 0.54, fork.turn + Math.PI);
        // Whatever has been in there doesn't come out without a thread.
        const pulled = r < 0 ? t - (DIP + order.indexOf(i) * 0.12 + 0.28) : r - 0.38;
        if (pulled > 0 && pulled < 0.42 && fork.up > 4) p.sprite(STRAND, fork.x, fork.y - 1, 1 - pulled, 0, Math.max(0.1, (pot.y + 3 - fork.y) / 24));
        p.sprite(FORKS[i], fork.x, fork.y, 1, fork.turn);
        if (r < 0) {
          const lost = DIP + order.indexOf(i) * 0.12 + 0.34;
          if (t < lost && t > 0.26) p.sprite(cast(i), along(fork, 4).x, along(fork, 4).y, 0.86, fork.turn * 0.5);
        }
        p.sprite(fist, grip.x, grip.y, 0.54, fork.turn + Math.PI);
        p.sprite(arm, grip.x, grip.y, 0.54, fork.turn + Math.PI);
      });

      // Everybody's catch, threaded one behind the other.
      const threaded = (k: number) => {
        const fork = forks[k % 3];
        const row = Math.floor(k / 3);
        return { ...along(fork, 3 + row * 9.5), turn: fork.turn * 0.6 + (k % 2 ? 0.2 : -0.15) };
      };
      const small = n > 6 ? 0.76 : 0.92;
      const off = 0.8;
      if (r > 0.34 && r < off) m.drawn.forEach((sprite, k) => p.sprite(sprite, threaded(k).x, threaded(k).y, small, threaded(k).turn));
      p.sprite(FRONT, pot.x, pot.y);
      [DIP + 0.02, ...(r > 0.1 ? [m.turn + 0.14] : [])].forEach((at, i) => {
        const u = ramp(t, at, at + 0.22);
        if (u > 0 && u < 1) p.sprite(PLOP, pot.x + (i ? 2 : -9), pot.y - 3 - hump(u) * 5, 0.7 + hump(u) * 0.5);
      });

      if (r >= 0) {
        handOver(p, m, ending, {
          below: { x: 6, y: 47, scale: 0.98, turn: -0.06 },
          come: off - 0.02,
          full: 1.58,
          hand: HOLDER,
          way: (k, place) => {
            const at = threaded(k);
            const u = (r - off - 0.1 - (k / n) * 0.2) / 0.4;
            if (u <= 0) return { ...at, scale: small };
            if (u >= 1) return settled(place, (u - 1) * 0.4);
            return { x: lerp(at.x, place.x, easeInOut(u)), y: lerp(at.y, place.y, u * u), scale: lerp(small, place.scale, u), turn: lerp(at.turn, place.turn, u) + hump(u) * 0.6, high: 9 * hump(u) };
          },
        });
      }
    };
  },
};
