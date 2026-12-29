import { cut, flat, oval, pen, put, thread } from "../../../../shared/ingredientArt/shapes";
import { type Ending, endingOf } from "../endings";
import { type Chance, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { type Flight, HOME, type Pose, servePan, settled } from "../pan";
import { COLORS, PIN, pencil, snippets } from "../props";
import { COATS, catHead, catTail, coatSprites, limb } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf, inTurns } from "./kit";

/** A fine house, a waiter with his nose in the air, and under the cloche is not what was ordered. */

const BLACK = "#29272B";
const PANEL = "#38353B";
const TABLE = 26;

const DINING_ROOM = cutout(() => [
  ...put([cut("-260,-446! 258,-450! 262,430! -258,438!", BLACK, { lift: 2, stray: 1.3 })], 0, 0, 0.97, -0.5),
  ...[[-172, 0.6], [0, -0.5], [172, 0.4]].flatMap(([x, degrees]) => put([
    cut("-70,-150! 71,-152! 69,152! -71,150!", PANEL, { lift: 1.4 }),
    pen("-58,-136 58,-138", 2, "#B99A5E"),
    pen("58,-138 57,138", 2, "#B99A5E"),
    pen("57,138 -58,137", 2, "#B99A5E"),
    pen("-58,137 -58,-136", 2, "#B99A5E"),
  ], x, -110, 1, degrees)),
  // Somebody important, in oil: his grandfather, by the moustache.
  cut(oval(172, -168, 48, 58), "#B99A5E", { paper: "foil", lift: 2.6 }),
  cut(oval(172, -168, 37, 47), "#5C4A3C", { lift: 0.5 }),
  cut("150,-150 152,-182 172,-196 192,-182 194,-152 184,-134 160,-134", "#E3B48F", { lift: 1 }),
  cut("150,-178! 156,-206! 188,-208! 194,-180!", BLACK, { lift: 1 }),
  cut("150,-134! 172,-126! 194,-136! 190,-122! 156,-120!", COLORS.cream, { lift: 0.8 }),
  ...alike(...["163,-168 164,-167", "181,-170 182,-169"].map((eye) => [pen(eye, 5)])),
  cut("172,-160 156,-162 146,-152 158,-147 172,-153 186,-147 198,-152 188,-162", COLORS.dark, { lift: 0.8 }),
  // Two lights, both a little out of true.
  thread("-196,-446 -194,-380", 2.4, "#B99A5E"),
  cut("-226,-380! -164,-384! -176,-352! -216,-350!", COLORS.butter, { lift: 2 }),
  thread("60,-446 60,-400", 2.4, "#B99A5E"),
  cut("30,-400! 92,-402! 80,-370! 42,-368!", COLORS.butter, { lift: 2 }),
  // The cloth, ironed by nobody.
  cut("-264,128! 262,120! 258,440! -262,446!", COLORS.cream, { lift: 4, stray: 1.2 }),
  flat("M-262 128L260 121L260 134L-262 142Z", "#fffdf5"),
  ...alike(...["-196,170 -204,300 -192,430", "-72,190 -66,320 -78,436", "84,180 78,300 90,430", "204,164 212,300 202,428"].map((fold) => [pen(fold, 2.4, "#D3C4A4")])),
  cut("-256,398! 256,392! 256,404! -256,410!", "#B99A5E", { lift: 0.4 }),
  cut("-236,163! 238,158! 214,182 -210,186!", "#A9A8A4", { paper: "foil", stray: 0.6, lift: 3 }),
  ...put(pencil(), 408, 110, 1, 80),
  ...put(snippets(BLACK, COLORS.cream, "#B99A5E", COLORS.brick), -404, -60, 1.2),
]);

/** The cloche stands on 0/0 and is large enough for a pan, or for somebody who fits in anywhere. */
const CLOCHE = cutout(() => [
  cut(oval(0, -262, 15, 14), "#B99A5E", { lift: 1.6, stray: 0.7 }),
  cut("-17,-252! 16,-253! 22,-234! -24,-233!", "#A78748", { lift: 1 }),
  cut("-208,-18! -200,-96 -158,-174 -88,-224 0,-238 92,-222 160,-170 202,-92 208,-20!", "#BDBCB8", { paper: "foil", lift: 2.6, stray: 1.4 }),
  cut("92,-216! 150,-168 190,-92 196,-24! 150,-24! 146,-100 122,-166", "#9F9E9C", { paper: "foil", lift: 0.6 }),
  cut("-172,-44! -164,-104 -130,-158 -92,-186! -84,-174! -120,-140 -144,-92 -150,-42!", "#E4E3DD", { lift: 0.5 }),
  cut("-226,-24! 224,-30! 228,0! -224,4!", "#CFCEC9", { paper: "foil", lift: 1.8, stray: 0.6 }),
], { lift: 5, coarse: 0.8 });

/** The waiter, in parts: the coat ends at the table, 0/0 is where the neck goes in. */
const JACKET = cutout(() => [
  cut("-34,-6! -86,18 -112,70 -117,266! 111,264! 108,66 84,16 34,-8!", "#4A464F", { lift: 2, stray: 1.3 }),
  cut("-30,-4! 30,-6! 40,60 2,196! -38,62!", COLORS.cream, { paper: "news", turn: 4, lift: 1 }),
  cut("-34,-6! -58,40! -38,58! 0,204! -14,206! -78,80!", "#322F36", { lift: 1.2 }),
  cut("34,-8! 60,38! 42,56! 0,204! 16,206! 80,78!", "#322F36", { lift: 1.2 }),
  cut("-34,4! -4,18! -34,38!", COLORS.brick, { lift: 1.6 }),
  cut("36,2! 4,18! 38,36!", COLORS.brick, { lift: 1.6 }),
  cut("-8,9! 9,8! 10,27! -7,28!", "#8E3519", { lift: 1 }),
  cut("50,86! 88,82! 82,110! 70,98! 56,112!", COLORS.cream, { lift: 1 }),
], { lift: 4 });
/** Seen from below, as he likes it: the chin first, the nostrils in the middle of everything. */
const HEAD = cutout(() => [
  cut("-30,10! 30,8! 26,-40! -28,-40!", "#A5714A", { lift: 1 }),
  cut("-58,-60 -62,-110 -46,-160 -4,-176 44,-164 62,-116 58,-62 30,-24 -2,-14 -34,-26", "#BD855A", { lift: 2, stray: 1.4 }),
  cut(oval(-64, -92, 12, 17), "#A5714A", { lift: 1 }),
  cut(oval(66, -96, 12, 17), "#A5714A", { lift: 1 }),
  pen("-38,-122 -28,-114 -16,-118", 4),
  pen("14,-120 26,-115 38,-124", 4),
  // The monocle, which is a curtain ring.
  thread("40,-106 58,-60 48,-6", 2, "#B99A5E", 1),
  cut(oval(26, -120, 21, 21), "#C9A95F", { lift: 1.2, stray: 0.4, holes: oval(26, -120, 15.5, 15.5) }),
  cut("-10,-136! 6,-138! 20,-88 10,-74 -14,-73 -22,-86!", "#CF9869", { lift: 2 }),
  ...alike(...["-10,-81 -9,-80", "6,-82 7,-81"].map((nostril) => [pen(nostril, 6)])),
  cut("-2,-66! -22,-70 -44,-60 -56,-72! -50,-48 -26,-44 -2,-54 22,-46 48,-52 54,-76! 42,-62 20,-71!", COLORS.dark, { lift: 1.6 }),
  pen("-10,-37 0,-34 12,-39", 3),
], { lift: 5 });
const BROWS = cutout(() => [cut("-46,-140! -18,-152! -14,-143! -44,-131!", COLORS.dark, { lift: 1 }), cut("12,-153! 42,-146! 44,-137! 12,-144!", COLORS.dark, { lift: 1 })], { lift: 1 });
/** All he has left up there, and not grown there either. */
const HAIR = cutout(() => [
  cut("-58,10! -52,-22 -20,-40 18,-42 50,-24 60,8! 34,-8 22,6 4,-10 -14,8 -30,-8", COLORS.dark, { stray: 1.4 }),
  pen("-34,-14 -10,-30 16,-30", 2.4, "#6B5A50"),
  pen("-28,-4 -4,-20 26,-20", 2.4, "#6B5A50"),
], { lift: 3 });
const UPPER = cutout(() => [cut("-24,-24 0,-30 150,-26 178,-20 188,0 176,22 150,26 0,29 -24,20", "#4A464F", { lift: 2, stray: 1.2 })], { lift: 5 });
const LOWER = cutout(() => [cut("-22,-20 0,-26 160,-19 172,0 160,19 0,25 -22,18", "#524E58", { lift: 2, stray: 1.2 })], { lift: 6 });
/** The gloved hand around the knob; its fingers close over what is at 0/0. */
const GLOVE = cutout(() => [
  cut("-30,-52! 34,-54! 32,-14 24,14 -22,16 -34,-14", "#EDE6D6", { lift: 1.4 }),
  cut("-38,-66! 40,-70! 42,-44! -36,-40!", COLORS.cream, { lift: 1.8 }),
  ...inTurns(2, [-22, -7, 8, 22].map((x, i) => [cut(`${x - 8},-18 ${x + 7},-20 ${x + 8},${16 - (i % 2) * 4} ${x},${24 - (i % 2) * 5} ${x - 8},${15 - (i % 2) * 4}`, i % 2 ? "#F7F1E3" : "#EDE6D6", { lift: 1.2 })])),
], { lift: 7 });
const NAPKIN = cutout(() => [cut("-40,-14! 44,-18! 52,120 36,128 18,112 -4,130 -24,114 -44,126!", "#FBF6E8", { lift: 1 }), pen("-16,0 -20,96", 2.2, "#D3C4A4"), pen("14,0 18,92", 2.2, "#D3C4A4")], { lift: 7 });
const WAITER = [JACKET, HEAD, BROWS, HAIR, UPPER, LOWER, PIN, GLOVE, NAPKIN];
const PAW = cutout(() => [cut("-20,-18 0,-22 66,-18 78,0 66,18 0,20 -20,16", COLORS.cream, { lift: 1 })], { lift: 3 });

/** Where the knob is from where the cloche stands. */
const KNOB = -52.4;
const SHOULDER = { x: 17, y: 11 };

const BONES = [34, 33] as const;

/** On the good cloth where it was uncovered. The cat is back, and would like to know whose it is. */
const RETURNS: Ending = { props: [], home: { ...HOME, x: 0, y: 9, scale: 1.12, turn: 0.03 }, under: () => {}, over: () => {} };
/** The same, but he bows, and one part of him goes further than the rest. */
const BOWS: Ending = { ...RETURNS, home: { ...RETURNS.home, turn: -0.04 } };
const ENDINGS = [RETURNS, BOWS];

const castBy = (rnd: Chance) => ({ ending: endingOf(rnd, ENDINGS), coat: pick(rnd(2), COATS) });
const COVERED = 0.62;
const LIFTED = 0.92;
const SHUT = 1.42;
const BEAT = 0.5;

export const cloche: Scene = {
  id: "cloche",
  cue: 1.6,
  beat: BEAT,
  reveal: 1.85,
  props: (rnd) => [CLOCHE, PAW, ...WAITER, ...coatSprites(castBy(rnd).coat)],
  endings: ENDINGS,
  look: () => ({ mood: "plum", pattern: "plain", set: DINING_ROOM }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const { ending, coat } = castBy(rnd);
    const heap = [[-21, 3, 0.2], [0, 1, -0.2], [21, 4, 0.15], [-11, -9, -0.3], [12, -9, 0.3]] as const;
    const side = rnd(3) < 0.5 ? -1 : 1;
    const airs = rnd(4) * 6;
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const bows = ending === BOWS;
      const round = t > SHUT + 0.18 && r < 0 ? ((t - 1.6) / BEAT + 1) % 1 : 0;

      // Over the food, up again, quickly down, and a last time up for good.
      const over = easeIn(ramp(t, COVERED - 0.16, COVERED));
      const first = easeOut(ramp(t, LIFTED, LIFTED + 0.13)) * (1 - easeIn(ramp(t, SHUT - 0.09, SHUT)));
      const grand = easeOut(ramp(r, 0.5, 0.66)) + 0.08 * hump(ramp(r, 0.6, 0.8));
      const high = halfHeight < 80 ? 50 : 58;
      const lifted = Math.max((1 - over) * 62, first * 40, grand * high);
      const base = {
        x: grand * side * 37 + first * side * 12 + (r >= 0 && r < 0.46 ? Math.sin(r * 52) * 0.9 * hump(ramp(r, 0, 0.46)) : 0),
        y: TABLE + 7 - lifted - Math.max(0, hump(ramp(round, 0.1, 0.5))) * 3.4,
        turn: (grand > 0 ? side * 0.3 * grand : 0) + first * side * 0.12 + hump(ramp(round, 0.1, 0.5)) * 0.07 * side,
      };
      const come = easeOut(ramp(t, 0.24, 0.46)) + 0.05 * hump(ramp(t, 0.36, 0.56));
      const enters = (1 - come) * 110 * -side;

      // He would rather look at the ceiling. Only once does he look.
      const startled = t > LIFTED + 0.2 && t < SHUT + 0.12;
      const bow = bows ? easeInOut(ramp(r, 1.02, 1.24)) * (1 - easeInOut(ramp(r, 1.62, 1.82))) : 0;
      const him = { x: -15 * side + enters, y: -28 - (halfHeight < 80 ? 0 : 2) + bow * 2.4 };
      const nod = -0.1 * side + (startled ? 0.2 * side : 0) + (r > 0.7 ? 0.05 * Math.sin(t * 3) : 0) + Math.sin(t * 1.7 + airs) * 0.03;
      const wigAt = r - 1.2;
      p.sprite(JACKET, him.x, him.y, 1, bow * 0.05);
      p.push(him.x, him.y + 1 + bow * 13, nod + bow * 0.16 * side, 1, 1 - bow * 0.16);
      p.sprite(HEAD, 0, 0);
      p.sprite(BROWS, 0, startled ? -3.4 : 0);
      if (!bows || wigAt < 0) p.sprite(HAIR, 0, -28.6 - (startled ? 1.6 : 0), 1, startled ? 0.1 : 0);
      p.pop();
      p.sprite(NAPKIN, him.x - side * 19, him.y + 23, 1, side * 0.1 + Math.sin(t * 3) * 0.02);

      // What was there before it was covered.
      if (t < COVERED + 0.04) {
        heap.forEach(([x, y, turn], i) => {
          const u = ramp(t, 0.2 + i * 0.05, 0.36 + i * 0.05);
          if (u > 0) p.sprite(cast(i), x, lerp(-halfHeight - 20, TABLE - 5 + y, u * u), 0.98, turn + (1 - u) * 2);
        });
      }
      // And what was there afterwards: somebody who had no idea it was wanted.
      if (first > 0 || (t >= LIFTED && t < SHUT)) {
        catTail(p, coat, side * 14, TABLE + 2, side * 0.5, side * (0.3 + Math.sin(t * 9) * 0.12));
        catHead(p, coat, -1, TABLE - 9 + 1.4 * hump(clamp((t * 4) % 1)), 0.05, 1.06, { lookX: t < LIFTED + 0.26 ? 0 : 0.2 * side, lookY: t < LIFTED + 0.26 ? 0 : -0.8, content: t > LIFTED + 0.38, bored: t < LIFTED + 0.26 });
      }
      // It isn't ready to give up the place.
      const knob = { x: base.x + Math.sin(base.turn) * -KNOB + enters * (t < 0.5 ? 1 : 0), y: base.y + Math.cos(base.turn) * KNOB };
      limb(p, UPPER, LOWER, { x: him.x + side * SHOULDER.x, y: him.y + SHOULDER.y }, { x: knob.x, y: knob.y - 6 }, BONES, side > 0 ? -1 : 1);
      const paw = hump(ramp(round, 0.08, 0.8)) + (r < 0.4 ? hump(ramp(r, 0.02, 0.4)) : 0);
      if (paw > 0.02) p.sprite(PAW, side * lerp(24, 41, paw), TABLE + 6, side, side * 0.12, 1);

      if (r >= 0.54) {
        const shown = ending.home;
        const jolt = ring(r - 0.52, 24, 7);
        const pose: Pose = { ...shown, y: shown.y + Math.max(0, -jolt) * 1.6 };
        // Nobody saw it come: it is there when the cloche goes up.
        const hop = (i: number, place: Flight): Flight => {
          const since = r - 0.56 - (i % 4) * 0.045;
          const u = ramp(since, 0, 0.3);
          return u > 0 && u < 1 ? { ...place, y: place.y - hump(u) * 10, turn: place.turn + hump(u) * 0.35 * (i % 2 ? 1 : -1), high: 9 * hump(u) } : settled(place, since - 0.3);
        };
        servePan(p, m, { pose, full: 1.02, way: hop });
      }

      p.sprite(CLOCHE, base.x + enters * (t < 0.5 ? 1 : 0), base.y, 1, base.turn);
      p.sprite(GLOVE, knob.x, knob.y, 0.86, base.turn);

      const back = easeOut(ramp(r, 1.1, 1.36)) - 0.12 * hump(ramp(r, 1.32, 1.56));
      if (!bows && back > 0) {
        // On a wide table it sits next to the cloth, on a narrow one in front of it.
        const seat = halfHeight < 80 ? { x: 57, y: 40 } : { x: 34, y: 60 };
        const x = -side * lerp(m.view.halfWidth + 34, seat.x, back);
        p.sprite(coat.body, x - side * 5, seat.y + 25, 0.8);
        catHead(p, coat, x, seat.y + Math.abs(Math.sin(back * 9)) * 1.5, side * 0.14, 0.84, { lookX: side * 0.9, lookY: r > 1.6 ? -0.9 : -0.6, bored: r > 1.55 });
      }
      if (bows && wigAt >= 0) {
        // It lands where a hair in the food would still have been the lesser evil: next to it.
        const u = ramp(wigAt, 0, 0.3);
        const to = { x: -side * 33, y: 49 };
        p.raised = 8 * hump(u);
        p.sprite(HAIR, lerp(him.x, to.x, easeOut(u)), lerp(him.y - 24, to.y, u * u), 1, -side * (0.2 + u * 2.6) + ring(wigAt - 0.3, 20, 8) * 0.3);
        p.raised = 0;
      }
    };
  },
};
