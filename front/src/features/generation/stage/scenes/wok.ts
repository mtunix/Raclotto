import { cut, oval, pen, pin, put, star, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { CARRIED, type Ending, endingOf, handOver } from "../endings";
import { between, easeInOut, easeOut, hump, lerp, ramp, ring, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import { COLORS, PIN, pencil, snippets } from "../props";
import { HANDS, limb } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf, inTurns } from "./kit";

/** The cook throws everything into the air and gets it all back. All but one, which hangs in the lanterns and takes its time. */

const ORANGE = "#DB7327";
const SKIN = "#CD9A6E";
const SHADOW = "#B27F56";
const COUNTER = 33;
/** The line the lanterns hang on. */
const LINE = -57;

const STALL = cutout(() => [
  ...put([cut("-262,-446! 256,-452! 260,430! -258,438!", ORANGE, { lift: 2, stray: 1.4 })], 0, 0, 0.97, -0.6),
  // At the back one looks out into the night, and into other people's kitchens.
  cut("-238,-292! 26,-300! 30,40! -234,48!", COLORS.night, { lift: 0.7 }),
  cut("-236,-120! -196,-124! -194,-170! -132,-174! -130,-96! -84,-100! -82,-196! -30,-200! -28,-70! 28,-74! 30,40! -234,48!", "#1F2B40", { lift: 0.7 }),
  ...inTurns(3, ["-182,-150", "-158,-152", "-181,-118", "-66,-172", "-46,-138", "-66,-104", "-110,-66", "-216,-88", "0,-44", "-158,-84"].map((place, i) => {
    const [x, y] = place.split(",").map(Number);
    return [cut(`${x - 7},${y - 9}! ${x + 7},${y - 10}! ${x + 7},${y + 9}! ${x - 6},${y + 10}!`, i % 3 ? COLORS.butter : COLORS.rind, { lift: 0.3 })];
  })),
  cut("-206,-262 -190,-276 -170,-276 -184,-262 -184,-240 -168,-228 -190,-226 -206,-240", COLORS.cream, { lift: 1.2 }),
  cut("-246,-302! 34,-310! 36,-292! -244,-284!", "#B4581B", { lift: 1.6 }),
  cut("16,-300! 34,-302! 40,44! 22,46!", "#B4581B", { lift: 1.6 }),
  cut("-250,-292! -232,-294! -228,50! -246,52!", "#B4581B", { lift: 1.6 }),
  // The awning, whose fringe has been through some weather.
  ...inTurns(2, [-222, -148, -74, 0, 74, 148, 222].map((x, i) => [cut(`${x - 38},-452! ${x + 38},-453! ${x + 37},-366 ${x},${-346 + (i % 3) * 3} ${x - 37},-366!`, i % 2 ? COLORS.cream : COLORS.brick, { lift: 2.6 })])),
  thread("-262,-312 -130,-288 0,-283 130,-290 262,-314", 2.6, COLORS.choc),
  // The counter: two crates and a board.
  cut("-256,176! 254,168! 252,430! -254,436!", "#B4581B", { lift: 2 }),
  ...alike(...["-250,250 250,244", "-250,338 250,332"].map((slat) => [pen(slat, 3, "#8E4111")])),
  // The delivery, the opening hours, and who is in charge.
  ...put([
    cut("-46,-54! 45,-57! 48,55! -45,58!", COLORS.cream, { lift: 1.8 }),
    cut("-34,18! -30,-2 -8,-4! 0,14! 14,12! 20,-22! 28,-22! 34,20!", COLORS.blue, { lift: 1.2 }),
    cut("-32,-10! -4,-12! -4,-4! -31,-2!", COLORS.dark, { lift: 0.8 }),
    pen("14,-24 23,-24 30,-28", 4),
    ...alike(...[-20, 26].map((x) => [cut(oval(x, 23, 11), COLORS.dark, { lift: 1, stray: 0.5 }), cut(oval(x, 23, 4), COLORS.steel, { lift: 0.4, stray: 0.3 })])),
    ...pin(0, -47, 4),
  ], -148, 262, 1, -4),
  ...put([
    cut("-45,-56! 47,-54! 45,57! -47,54!", COLORS.night, { lift: 1.8 }),
    cut("10,-34 -14,-28 -28,-4 -20,22 4,34 24,26! 4,16 -4,-4 0,-22", COLORS.cream, { lift: 1.2 }),
    ...alike(...["24,-26", "28,2"].map((place) => {
      const [x, y] = place.split(",").map(Number);
      return [cut(star(x, y, 9, 4, 5, x), COLORS.cream, { lift: 0.8 })];
    })),
    ...pin(1, -46, 4),
  ], -8, 268, 1, 3),
  ...put([
    cut("-46,-55! 46,-57! 47,54! -44,57!", COLORS.sage, { lift: 1.8 }),
    cut("-30,55! -28,6 -32,-32! -14,-20 8,-20 26,-32! 26,6 30,53!", COLORS.dark, { lift: 1.2 }),
    ...alike(...[-13, 11].map((x) => [cut(oval(x, -4, 6, 7), COLORS.cream, { lift: 0.6, stray: 0.4 }), pen(`${x + 1},-6 ${x + 1},-1`, 3)])),
    cut("-3,6! 3,6! 0,10!", COLORS.pink, { lift: 0.4, stray: 0.3 }),
    ...pin(-1, -47, 4),
  ], 134, 260, 1, -2),
  cut("-268,152! 264,144! 266,182! -266,190!", "#C99055", { paper: "wood", lift: 3.4 }),
  // Tips, and one trouser button.
  cut("196,96! 236,94! 238,150! 194,152!", "#D6E4E2", { lift: 2, opacity: 0.9 }),
  ...alike(...[[207, 141], [225, 140], [216, 131]].map(([x, y]) => [cut(oval(x, y, 9, 8), "#C98A3C", { paper: "foil", lift: 0.6, stray: 0.4 })])),
  cut(oval(226, 125, 7), COLORS.blue, { lift: 0.6, stray: 0.4 }),
  // Two rings of gas.
  cut("-190,128! -14,124! -6,154! -198,158!", COLORS.choc, { lift: 2.4 }),
  tear("-184,140! -20,136! -20,142! -184,146!", COLORS.steel, 0.6, { lift: 0.4 }),
  ...put(pencil(), 412, 30, 1, 84),
  ...put(snippets(ORANGE, COLORS.night, COLORS.butter, COLORS.red), -404, -90, 1.2),
], { lift: 3 });

const lantern = (fill: string, rib: string) => cutout(() => [
  cut("-14,-1! 14,-2! 13,9! -13,10!", COLORS.choc, { lift: 1 }),
  cut("-16,8! 16,7! 38,28 42,48 32,72 14,86! -14,87! -33,72 -42,48 -36,26", fill, { lift: 1.6, stray: 1.2 }),
  ...alike(...["-36,30 0,35 37,28", "-41,48 0,54 42,47", "-34,67 0,72 33,66"].map((fold) => [pen(fold, 2.6, rib)])),
  cut("-14,84! 14,83! 12,94! -12,95!", COLORS.choc, { lift: 1 }),
  ...alike(...["-6,95 -7,112", "1,95 1,116", "7,95 8,110"].map((tassel) => [thread(tassel, 2.4, COLORS.butter, 1)])),
], { lift: 6 });
const LANTERNS = [lantern(COLORS.red, "#8F2A1D"), lantern(COLORS.butter, "#C78A1C")] as const;

/** The wok, its rim around 0/0: things are in it between its back and its front. The handle ends at the cook's hand. */
const BACK = cutout(() => [
  cut("120,-6! 236,-42! 242,-24! 122,18!", COLORS.choc, { lift: 1.4 }),
  cut(oval(0, 0, 138, 32), "#3A3633", { lift: 1.4, stray: 1.2 }),
  cut(oval(0, 3, 124, 25), "#241F1D", { lift: 0.4 }),
], { lift: 5 });
const FRONT = cutout(() => [
  cut("-138,0! -124,15 -80,27 0,32 82,26 126,13 138,-2! 118,44 76,78 0,92 -78,79 -120,44", "#4A4541", { paper: "foil", lift: 2, stray: 1.3 }),
  cut("-138,0! -124,15 -80,27 0,32 82,26 126,13 138,-2! 128,20 80,38 0,45 -80,39 -130,20", "#6B645E", { lift: 0.7 }),
], { lift: 6 });
const flame = (lean: number) => cutout(() => [
  cut(`-46,4! -58,-24 ${-40 + lean},-52! -28,-34 ${lean},-84! 20,-38 ${36 + lean},-58! 58,-24 46,4!`, COLORS.red, { lift: 1.6 }),
  cut(`-32,4! -38,-18 ${-22 + lean},-32! -10,-22 ${4 + lean},-54! 16,-22 ${26 + lean},-34! 38,-14 32,4!`, COLORS.cheese, { lift: 1.2 }),
], { lift: 3 });
const FLAMES = [flame(6), flame(-9)] as const;

/** The cook: the shirt ends at the counter, 0/0 is where the neck goes in. */
const SHIRT = cutout(() => [
  cut("-26,-6! -84,14 -100,60 -96,238! 96,232! 100,58 82,12 26,-8!", COLORS.night, { lift: 2, stray: 1.3 }),
  cut("-52,74! 50,70! 66,234! -68,238!", COLORS.cream, { lift: 1.6 }),
  thread("-50,76 -28,4", 5, COLORS.cream, 1),
  thread("48,72 28,2", 5, COLORS.cream, 1),
  // Orders, all of them for today.
  ...put([cut("-18,-26! 17,-27! 18,24! -17,25!", "#FBF3DF", { lift: 1 }), ...alike(...["-11,-18 9,-19", "-11,-9 5,-10", "-11,0 8,-1"].map((order) => [pen(order, 2.4)]))], 4, 146, 1, 7),
  cut("-30,150! 30,147! 28,196 0,204 -28,198!", "#E6D7B8", { lift: 1 }),
  ...alike(...["-24,104 -12,110", "18,120 26,116", "-40,222 -30,216"].map((stain) => [pen(stain, 5, COLORS.rind)])),
  // A towel, for the hands and for everything else.
  cut("30,-2! 64,2 72,16! 78,106! 44,110! 40,24!", "#DDE6E2", { lift: 1.8 }),
  ...alike(...["43,84 76,80", "44,95 77,91"].map((stripe) => [pen(stripe, 4, COLORS.brick)])),
  // The other hand is on the hip, where it belongs.
  cut("70,18 96,20 142,92 146,112 96,164 76,158 110,108 62,46", COLORS.night, { lift: 1.6 }),
  cut("70,146 96,140 108,160 90,178 70,172", SKIN, { lift: 1.6 }),
], { lift: 4 });
const HEAD = cutout(() => [
  cut("30,-128 52,-152 82,-140 84,-110 60,-98 38,-106", COLORS.dark, { lift: 1.4 }),
  // Hair has to be up in a kitchen, says the rule. It says nothing about how.
  ...put([cut("-8,-24! 1,-25! 2,24! -5,25!", COLORS.brick, { lift: 1.4 }), cut("2,-25! 10,-24! 7,25! 0,24!", "#D9693F", { lift: 1.4 }), pen("-8,-3 9,-4", 4, COLORS.steel)], 58, -122, 1, 48),
  cut("-22,8! 22,6! 20,-34! -20,-34!", SHADOW, { lift: 1 }),
  cut("-62,-66 -58,-104 -30,-128 14,-130 52,-112 64,-72 54,-34 20,-14 -20,-14 -52,-32", SKIN, { lift: 2, stray: 1.4 }),
  cut("-66,-78! -62,-112 -30,-138 18,-140 58,-116 68,-78! 40,-92 0,-96 -40,-92", COLORS.dark, { lift: 1.4 }),
  cut(oval(64, -54, 10, 13), SHADOW, { lift: 1 }),
  ...put([cut("-34,-4! 26,-5! 26,5! -34,4!", COLORS.cheese, { lift: 1.6, stray: 0.4 }), cut("26,-5! 40,0! 26,5!", COLORS.cream, { lift: 0.4 }), cut("-42,-4! -33,-4! -33,4! -42,4!", COLORS.pink, { lift: 0.6 })], 62, -72, 1, 158),
  cut(oval(-24, -58, 15, 16), "#FBF3DF", { lift: 1, stray: 0.6 }),
  cut(oval(20, -60, 17, 18), "#FBF3DF", { lift: 1, stray: 0.6 }),
  cut("-8,-56 6,-56 10,-38 -2,-32 -12,-38", "#DBAC82", { lift: 1.6 }),
], { lift: 5 });
const PUPIL = cutout(() => [cut(oval(0, 0, 6.4), COLORS.dark, { stray: 0.4 })], { lift: 0.5 });
/** Two mouths to change: one that knows how it's done, one that is counting. */
const GRIN = cutout(() => [cut("-20,-6! 0,0 26,-10! 18,10 0,14 -14,8", "#5A1F1A", { lift: 0.4 }), cut("-15,-4! 0,1 20,-6! 17,1 0,6 -11,3!", "#FBF3DF", { lift: 0.4 })], { lift: 0.4 });
const HMM = cutout(() => [pen("-12,4 -2,-2 8,3 16,-2", 4.4)], { lift: 0 });
const UPPER = cutout(() => [cut("-20,-20 0,-25 100,-19 116,0 100,19 0,24 -20,18", COLORS.night, { lift: 2, stray: 1.2 })], { lift: 6 });
const LOWER = cutout(() => [
  cut("-14,-14 0,-17 96,-15 124,-22 138,-6 132,18 110,22 94,14 0,16 -14,12", SKIN, { stray: 1.2 }),
  ...alike(...["118,-18 124,-4", "128,-14 132,0"].map((knuckle) => [pen(knuckle, 2.6, "#8E6040")])),
  cut("-22,-21! 34,-20! 36,19! -20,20!", "#3D5070", { lift: 1.2 }),
], { lift: 7 });
const ARM = [20, 23] as const;

/** Left on the counter, while the cook gets a new hat. */
const CROWNED: Ending = { props: [], home: { ...HOME, x: -6, y: 15, scale: 1.12, turn: -0.05 }, under: () => {}, over: () => {} };
/** None lays anything over the lanterns, as somebody is still hanging there. */
const ENDINGS = [CROWNED, CARRIED, CROWNED];
const [, , HOLDER] = HANDS;

const START = 0.57;
const BEAT = 0.47;
const WOK = { x: -20, y: 9 };
const COOK = { x: 23, y: -15 };
/** The lanterns, by the place where they hang; the third is above the cook. */
const HANGING = [-40, -13, 23, 45] as const;
const sag = (x: number) => LINE - (x * x) / 460;
/** When the last one gets stuck, and when it lets go. */
const STUCK = 0.42;
const FREE = 1.34;

export const wok: Scene = {
  id: "wok",
  cue: START + 2 * BEAT,
  beat: BEAT,
  reveal: 1.97,
  props: [...LANTERNS, BACK, FRONT, ...FLAMES, SHIRT, HEAD, PUPIL, GRIN, HMM, UPPER, LOWER, PIN, HOLDER.palm, HOLDER.fist],
  endings: ENDINGS,
  look: () => ({ mood: "ember", pattern: "plain", set: STALL }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const crowned = ending === CROWNED;
    const count = 4;
    const lazy = rnd(3) < 0.5 ? 2 : 6;
    const breeze = rnd(4) * 6;
    const askew = Array.from({ length: 12 }, (_, i) => between(rnd(20 + i), -0.6, 0.6));
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const n = m.drawn.length;

      // Down, up with a jerk, and there again when it all comes back.
      const flick = (u: number) => (u < 0.24 ? -easeInOut(u / 0.24) : u < 0.38 ? lerp(-1, 1.1, easeOut((u - 0.24) / 0.14)) : 1.1 * (1 - easeInOut(ramp(u, 0.5, 0.85))));
      const toss = (t - START) / BEAT;
      const u = toss < 0 ? 0 : toss % 1;
      const wrist = r >= 0 ? 1.5 * flick(ramp(r, 0, 0.6)) : toss < 0 ? 0 : flick(u);
      const come = easeOut(ramp(t, 0.16, 0.36));
      const at = { x: WOK.x + wrist * 1.2, y: WOK.y - wrist * 5.4 + (1 - come) * (halfHeight + 40), turn: wrist * 0.13 };

      const twang = ring(r - STUCK, 13, 2.4) + ring(r - FREE, 16, 3);
      const crown = r - 1.64;
      HANGING.forEach((x, i) => {
        if (i === 2 && crowned && crown > 0) return;
        p.sprite(LANTERNS[i % 2], x, sag(x), 0.86, Math.sin(t * 2.2 + i * 1.7 + breeze) * 0.07 + twang * 0.26 * (i % 2 ? 1 : -1));
      });

      // The cook looks after what flies, then into the pan, and then up again: there was one more.
      const enter = (1 - easeOut(ramp(t, 0.2, 0.42))) * 90;
      const missing = r > 0.98 && r < FREE + 0.12;
      const counting = r > 0.72 && !missing && r < 1.72;
      const [lookX, lookY] = missing ? [0.1, -1] : counting ? [-0.8, 1] : r > 1.72 ? [0, crowned ? -0.2 : 0.3] : [-0.9, r < 0 ? 0.5 - Math.sin(Math.PI * ramp(u, 0.3, 1)) * 1.3 : -0.8];
      const nod = missing ? 0.16 : counting ? -0.14 : -0.05 - wrist * 0.05;
      const worn = crowned ? ramp(crown, 0, 0.2) ** 2 : 0;
      const dent = hump(ramp(crown, 0.2, 0.36)) * (crowned ? 3 : 0);
      p.sprite(SHIRT, COOK.x + enter, COOK.y);
      p.push(COOK.x + enter - 0.5, COOK.y + 1 + dent - wrist * 0.5, nod);
      p.sprite(HEAD, 0, 0);
      p.sprite(PUPIL, -4.8 + lookX * 1.5, -11.6 + lookY * 1.6);
      p.sprite(PUPIL, 4 + lookX * 1.7, -12 + lookY * 1.8);
      p.sprite(missing || counting ? HMM : GRIN, 0.4, -5);
      p.pop();
      if (crowned && crown > 0) {
        p.raised = 6 * (1 - worn);
        p.sprite(LANTERNS[0], lerp(HANGING[2], COOK.x + 1, worn), lerp(sag(HANGING[2]), COOK.y - 39 + dent, worn), 0.94, 0.16 * worn + ring(crown - 0.2, 18, 6) * 0.12);
        p.raised = 0;
      }

      const heat = r < 0 ? ramp(t, 0.4, 0.55) * (0.85 + Math.max(0, wrist) * 0.35) : (1 + Math.max(0, wrist) * 0.3) * (1 - 0.6 * ramp(r, 0.7, 1));
      const number = Math.round(t * 12);
      if (heat > 0) for (const i of [0, 1, 2]) p.sprite(FLAMES[(number + i) % 2], WOK.x + (i - 1) * 10, COUNTER - 5.5, 0.78 * (i % 2 ? 1 : -1), 0, heat * (i === 1 ? 1 : 0.8));

      p.sprite(BACK, at.x, at.y, 1, at.turn);
      const inWok = (i: number, of: number) => ({ x: at.x + ((i + 0.5) / of - 0.5) * 34, y: at.y - 4.5 + (i % 2) * 2.4 });
      if (r < 0.14) {
        for (let i = 0; i < count; i++) {
          const land = inWok(i, count);
          const first = ramp(t, 0.36 + i * 0.05, 0.54 + i * 0.05);
          if (first <= 0) continue;
          // They go up together and come down one by one.
          const v = toss < 0 ? 0 : ramp(u, 0.32, 0.9 + i * 0.025);
          p.raised = 7 * hump(v);
          p.sprite(cast(i), land.x + Math.sin(v * Math.PI) * (i - 1.5) * 3.6, land.y - hump(v) * (33 + (i % 3) * 6) - (1 - first * first) * (halfHeight + 40) + Math.max(0, r) * 70, 0.88, askew[i] + v * Math.PI * 2 * (i % 2 ? 1 : -1));
          p.raised = 0;
        }
      }

      /** Up with all of them; most know how to come back. */
      const last = n - 1;
      const up = (i: number) => {
        const from = inWok(i, n);
        const v = easeOut(ramp(r, 0.14, STUCK));
        const top = i === last ? { x: lazy, y: sag(lazy) + 7 } : { x: from.x * 1.15 + (i % 2 ? 4 : -4), y: -40 + (i % 3) * 7 };
        return { x: lerp(from.x, top.x, v), y: lerp(from.y + 9 * (1 - v), top.y, v), turn: askew[i % 12] + (1 - v) * (i % 2 ? 5 : -5) };
      };
      const size = n > 8 ? 0.8 : 0.92;
      if (r > 0.14 && r <= STUCK) m.drawn.forEach((sprite, i) => p.sprite(sprite, up(i).x, up(i).y, size, up(i).turn));
      p.sprite(FRONT, at.x, at.y, 1, at.turn);
      const grip = { x: at.x + Math.cos(at.turn) * 42 + Math.sin(at.turn) * 6, y: at.y + Math.sin(at.turn) * 42 - 6 };
      limb(p, UPPER, LOWER, { x: COOK.x - 14 + enter, y: COOK.y + 8 }, grip, ARM, 1);

      if (r >= 0) {
        handOver(p, m, ending, {
          below: { x: -7, y: 48, scale: 0.98, turn: 0.05 },
          come: STUCK,
          full: 1.56,
          hand: HOLDER,
          way: (i, place) => {
            const top = up(i);
            const falls = i === last ? FREE : STUCK + 0.1 + (i / n) * 0.22;
            const long = i === last ? 0.24 : 0.34;
            const v = (r - falls) / long;
            if (v >= 1) return settled(place, (v - 1) * long);
            if (v <= 0) return { x: top.x, y: top.y + (i === last ? Math.abs(twang) * 2 : 0), scale: size, turn: top.turn + (i === last ? twang * 0.3 + Math.sin(t * 5) * 0.08 : 0) };
            return { x: lerp(top.x, place.x, v), y: lerp(top.y, place.y, v * v), scale: lerp(size, place.scale, v), turn: lerp(top.turn, place.turn, v), high: 12 * hump(v) };
          },
        });
      }
    };
  },
};
