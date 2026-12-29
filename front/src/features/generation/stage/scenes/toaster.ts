import { box, cut, oval, pen, pin, put, tape, thread } from "../../../../shared/ingredientArt/shapes";
import { CARRIED, type Ending, PAPERED, endingOf, handOver } from "../endings";
import { type Chance, TAU, between, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, PUFF, SPARKLE, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { type Sprite, cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** The toaster means well. All that goes in sticks to the ceiling, until it goes up there itself to fetch it. */

const MINT = "#A3D0BB";
const SHADE = "#86B9A3";
/** Where the ceiling begins and the worktop is, in stage units. */
const CEILING = -53;
const WORKTOP = 53;

const KITCHEN = cutout(() => [
  ...put([cut("-260,-440! 258,-446! 256,436! -262,430!", MINT, { lift: 2, stray: 1.4 })], 0, 0, 0.97, 0.5),
  // Tiles, as far as somebody had the patience.
  ...[84, 140, 196].map((y, i) => pen(`-248,${y} 0,${y + 3} 246,${y - 2}`, 2.4, i % 2 ? SHADE : "#8FC0AB")),
  ...alike(...["-190,82 -192,250", "-128,84 -126,252", "-62,85 -64,252", "2,86 4,252", "70,84 68,250", "134,82 136,250", "198,80 196,250"].map((joint) => [pen(joint, 2.4, "#8FC0AB")])),
  cut("-190,86! -129,88! -128,139! -191,138!", COLORS.cream, { lift: 0.5 }),
  cut("5,143! 68,142! 69,195! 4,197!", COLORS.cream, { lift: 0.5 }),
  cut("136,85! 196,82! 195,137! 137,139!", "#E7A98F", { lift: 0.5 }),
  // A shelf with what is needed before the first coffee.
  cut("88,-52! 236,-60! 238,-38! 90,-30!", COLORS.kraft, { paper: "card", lift: 3 }),
  cut("104,-108! 152,-112! 154,-54! 106,-50!", COLORS.red, { lift: 2 }),
  cut("110,-128! 146,-130! 148,-110! 108,-108!", COLORS.cream, { lift: 1.4 }),
  cut("118,-92 128,-84 140,-94 134,-72 124,-72", COLORS.cream, { lift: 0.6 }),
  cut("172,-100! 222,-104! 218,-56! 178,-54!", COLORS.blue, { lift: 2 }),
  cut("218,-94! 238,-88 236,-68 216,-66!", COLORS.blue, { lift: 1, holes: oval(224, -80, 5, 8) }),
  // The window, and somebody else's roof.
  cut("-218,-190! -86,-196! -82,-30! -216,-24!", COLORS.cream, { lift: 2.4 }),
  cut("-204,-176! -100,-182! -96,-44! -202,-38!", "#D6E4E2", { lift: 0.5 }),
  cut("-203,-84! -166,-118! -128,-86! -98,-92! -96,-44! -202,-38!", COLORS.brick, { lift: 1 }),
  cut("-186,-128! -174,-129! -172,-104! -186,-96!", COLORS.choc, { lift: 0.8 }),
  pen("-153,-184 -150,-38", 6, COLORS.cream),
  cut("-226,-206! -78,-212! -82,-164 -96,-176 -112,-160 -130,-174 -148,-160 -166,-174 -184,-158 -202,-172 -222,-156!", COLORS.cheese, { lift: 2 }),
  // The ceiling has seen breakfasts before.
  cut("-262,-450! 260,-454! 258,-262! -260,-258!", COLORS.cream, { lift: 2.6 }),
  cut("-262,-284! 260,-290! 259,-258! -261,-252!", "#E2D3B4", { lift: 1.6 }),
  ...alike(...["-172,-326 -150,-344 -122,-334 -118,-312 -146,-302", "44,-352 70,-362 84,-344 62,-330", "176,-318 196,-330 214,-316 194,-304"].map((spot) => [cut(spot, "#E6CF9C", { lift: 0, opacity: 0.75 })])),
  // The worktop: a shelf from a wardrobe.
  cut("-262,262! 260,254! 262,300! -260,306!", "#C08A54", { paper: "wood", lift: 3.4 }),
  cut("-256,304! 256,298! 254,424! -258,430!", COLORS.cream, { lift: 1.4 }),
  pen("-4,306 0,424", 3, "#CDBB97"),
  ...pin(-34, 350, 6),
  ...pin(36, 348, 6),
  ...tape(-226, 410, -44),
  ...put(pencil(), 404, 90, 1, 82),
  ...put(snippets(MINT, COLORS.cheese, COLORS.red, COLORS.cream), -400, -100, 1.2),
]);

const LAMP = cutout(() => [
  thread("0,-120 1,-40 0,-2", 3, COLORS.choc),
  cut(oval(0, 24, 15, 17), COLORS.butter, { lift: 1 }),
  cut("-14,-8! 14,-8! 46,22! -46,24!", COLORS.red, { lift: 1.8 }),
], { lift: 7 });

/** The toaster stands on 0/0, on bottle caps. What it holds is between its back and its front. */
const BACK = cutout(() => [
  cut("-104,-168! 108,-172! 112,-130! -108,-128!", "#8A8883", { paper: "foil" }),
  cut("-92,-162! 96,-165! 98,-140! -94,-138!", COLORS.dark, { lift: 0.4 }),
], { lift: 5 });
const front = (fill: string, stripe: string) => cutout(() => [
  ...alike(...[-92, 92].map((x) => [cut(`${x - 17},-14! ${x + 17},-14! ${x + 14},4! ${x - 14},4!`, COLORS.red, { lift: 1, stray: 0.6 })])),
  cut("-134,-146! 132,-152! 142,-10! -138,-4!", fill, { paper: "card", lift: 3, stray: 1.4, holes: box(108, -124, 13, 88, 5) }),
  cut("-137,-58! 139,-64! 140,-34! -138,-28!", stripe, { lift: 1 }),
  cut("-122,-158! 124,-163! 126,-134! -124,-130!", COLORS.steel, { paper: "foil", lift: 1.4 }),
  cut(oval(-84, -92, 25, 24), COLORS.cream, { lift: 1.6, stray: 0.7 }),
  ...alike(...["-104,-92 -99,-92", "-97,-107 -94,-103", "-84,-112 -84,-107", "-71,-107 -74,-103"].map((mark) => [pen(mark, 2.4)])),
  // The far end, where only charcoal comes out.
  cut("-70,-104 -60,-94 -64,-80 -74,-86!", COLORS.red, { lift: 0.4 }),
  cut("-87,-88! -70,-100! -81,-84!", COLORS.dark, { lift: 1.2, stray: 0.4 }),
  ...tape(28, -122, -5, 82),
  ...tape(-128, -30, 78, 48),
], { lift: 6 });
const FRONTS = [front(COLORS.kraft, COLORS.rind), front("#C8894F", COLORS.night), front("#CE9558", COLORS.green)];
const frontOf = (rnd: Chance) => pick(rnd(1), FRONTS);
const LEVER = cutout(() => [cut("-17,-11! 18,-12! 20,10! -15,12!", COLORS.choc, { stray: 0.6 })], { lift: 7 });

function toasterAt(p: Picture, front: Sprite, x: number, y: number, turn: number, scale: number, squeeze: number, lever: number, held: () => void) {
  p.push(x, y, turn, scale * (1 + squeeze * 0.5), scale * (1 - squeeze));
  p.sprite(BACK, 0, 0);
  held();
  p.sprite(front, 0, 0);
  p.sprite(LEVER, 23, -22 + lever * 13);
  p.pop();
}

/** On the toaster, which is good for something after all, and a little out of breath. */
const SERVED: Ending = {
  props: [],
  home: { ...HOME, x: 1, y: -3, scale: 1.14, turn: -0.03 },
  under: () => {},
  over: (p, _, since) => {
    for (const [i, side] of [-1, 1].entries()) {
      const u = ramp(since, 0.06 + i * 0.12, 0.6 + i * 0.12);
      if (u > 0 && u < 1) p.sprite(PUFF, side * (37 + easeOut(u) * 11), 42 - easeOut(u) * 9, side * (0.35 + 0.3 * hump(u)), side * u * 0.5, 0.35 + 0.3 * hump(u));
    }
  },
};
const ENDINGS = [SERVED, CARRIED, SERVED, PAPERED];
const [, , HOLDER] = HANDS;

const FIRST = 0.82;
const EVERY = 0.3;
const RISE = 0.13;
const PING = 0.2;
/** When its own head hits the ceiling. */
const BONK = 0.94;

export const toaster: Scene = {
  id: "toaster",
  cue: 1.4,
  beat: 0,
  reveal: 2.08,
  props: (rnd) => [frontOf(rnd), BACK, LEVER, LAMP, HOLDER.palm, HOLDER.fist],
  endings: ENDINGS,
  look: () => ({ mood: "cream", pattern: "plain", set: KITCHEN }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const box = frontOf(rnd);
    const places = shuffled(rnd, 7).map((slot, i) => ({ x: (slot - 3) * 12.6 + between(rnd(20 + i), -2, 2), turn: between(rnd(40 + i), -0.7, 0.7) }));
    const lamp = rnd(5) < 0.5 ? -30 : 31;
    return (p, m) => {
      const { t, r, turn } = m;
      const { halfHeight } = m.view;
      const n = m.drawn.length;
      const own = ending === SERVED;

      const popped = (i: number) => FIRST + i * EVERY;
      const pops = Array.from({ length: 60 }, (_, i) => popped(i)).filter((at) => at <= t && at < turn - 0.02);
      const last = pops.at(-1);
      const hits = [...pops.map((at) => at + RISE), ...(r > PING + RISE ? [turn + PING + RISE] : []), ...(r > BONK ? [turn + BONK] : [])];
      const swing = hits.reduce((sum, at, i) => sum + ring(t - at, 9, 2.2) * (i % 2 ? 0.22 : -0.22), 0);
      p.sprite(LAMP, lamp, CEILING + 21, 1, swing);

      // What is up there stays, until something bigger hits the ceiling. The eighth has to make somebody room.
      pops.forEach((at, i) => {
        const since = t - at;
        const { x, turn: askew } = places[i % places.length];
        const over = Math.min(r >= 0 ? r - PING - RISE - 0.05 - (i % 3) * 0.05 : -1, 9);
        const room = t - popped(i + places.length) - RISE;
        const loose = Math.max(over, room);
        if (loose > 0.8) return;
        const u = ramp(since, 0, RISE);
        const y = u < 1 ? lerp(WORKTOP - 26, CEILING + 7, easeOut(u)) : CEILING + 6 + Math.max(0, 1 - (since - RISE) * 9) * 1.6 + (loose > 0 ? loose * loose * 330 : 0);
        p.raised = u < 1 || loose > 0 ? 8 : 0;
        if (y < halfHeight + 20) p.sprite(cast(i), lerp((i % 2 ? 1 : -1) * 8, x, u), y, 0.84, askew + (1 - u) * 3 + Math.max(0, loose) * 4 * (i % 2 ? 1 : -1));
        p.raised = 0;
      });

      // The drawn ones are up there together, in two rows if they have to.
      const rows = n > 6 ? 2 : 1;
      const perRow = Math.ceil(n / rows);
      const stuck = (i: number) => {
        const row = i < perRow ? 0 : 1;
        const inRow = row ? n - perRow : perRow;
        const step = Math.min(17, 82 / Math.max(1, inRow - 1));
        return { x: ((i % perRow) - (inRow - 1) / 2) * step, y: CEILING + 6 + row * 13, turn: Math.sin(i * 4.1) * 0.5, scale: n > 6 ? 0.8 : 0.92 };
      };

      const down = easeIn(ramp(t, 0.18, 0.36));
      const landing = hump(ramp(t, 0.36, 0.5)) * 0.14;
      const ready = ramp(t, 0.6, 0.76);
      const rattle = ready * (r < PING ? 1 : 0);
      const kick = last === undefined ? 0 : hump(ramp(t, last, last + 0.2));
      let squeeze = landing + (r < 0 ? 0 : r < PING ? easeOut(ramp(r, 0, 0.12)) * 0.2 : 0) - kick * 0.05;
      let y = WORKTOP - (1 - down) * (halfHeight + 80) - kick * 4;
      let tilt = Math.sin(t * 43) * 0.012 * rattle + (last === undefined ? 0 : ring(t - last, 22, 9) * 0.06);
      let x = Math.sin(t * 57) * 0.5 * rattle;
      if (r >= PING) {
        const since = r - PING;
        y -= hump(ramp(since, 0, 0.22)) * 9;
        squeeze += hump(ramp(r, BONK - 0.36, BONK - 0.1)) * 0.24;
        const up = easeIn(ramp(r, BONK - 0.12, BONK));
        const fall = r - BONK;
        const top = CEILING + 34;
        const drop = fall < 0.06 ? 0 : ramp(fall, 0.06, 0.38) ** 2;
        if (up > 0) y = fall < 0 ? lerp(WORKTOP, top, up) : lerp(top, WORKTOP, drop);
        if (fall > 0 && fall < 0.06) squeeze += 0.24;
        if (fall > 0.38) squeeze += hump(ramp(fall, 0.38, 0.52)) * 0.16;
        // It doesn't land as straight as it took off, but lets itself be straightened for a good cause.
        const crooked = drop * (own ? 1 - easeInOut(ramp(fall, 0.42, 0.6)) : 1);
        x += crooked * -5;
        tilt += Math.sin(drop * Math.PI) * 0.22 - crooked * 0.07;
      }
      const lever = r >= PING ? 0 : clamp(ramp(t, 0.6, 0.7) - (last === undefined ? 0 : hump(ramp(t, last - 0.02, last + EVERY - 0.04))));
      toasterAt(p, box, x, y, tilt, 1.02, squeeze, lever, () => {
        if (r >= PING) return;
        // The next two are waiting in the slots.
        const next = pops.length;
        for (const i of [next, next + 1]) {
          const start = i < 2 ? 0.42 + i * 0.09 : popped(i - 2) + 0.1;
          const u = ramp(t, start, start + 0.15);
          if (u > 0) p.sprite(cast(i), i % 2 ? 9 : -9, lerp(-halfHeight - 70, -37 + ready * 3, u), 0.84, places[i % places.length].turn * 0.4 + (1 - u) * 2);
        }
      });

      if (r >= 0) {
        handOver(p, m, ending, {
          below: { x: 3, y: 42, scale: 0.98, turn: 0.05 },
          come: 0.96,
          full: 1.6,
          hand: HOLDER,
          way: (i, place) => {
            const at = stuck(i);
            const lets = BONK + 0.12 + ((i * 5) % n) / n * 0.14;
            const u = (r - lets) / 0.36;
            if (u <= 0) return { ...at, y: at.y + Math.max(0, ring(r - BONK, 40, 14)) * 3 };
            if (u >= 1) return settled(place, (u - 1) * 0.36);
            return { x: lerp(at.x, place.x, easeInOut(u)), y: lerp(at.y, place.y, u * u), scale: lerp(at.scale, place.scale, u), turn: lerp(at.turn, place.turn, u) + Math.sin(u * TAU) * 0.3, high: 11 * hump(u) };
          },
        });
        // On their way up there is no pan yet.
        if (r > PING && r <= 0.96) {
          m.drawn.forEach((sprite, i) => {
            const { x: toX, y: toY, turn: askew, scale } = stuck(i);
            const start = PING + (i / n) * 0.16;
            const u = ramp(r, start, start + 0.18);
            if (u <= 0) return;
            const splat = u < 1 ? 0 : Math.max(0, 1 - (r - start - 0.18) * 8) * 0.16;
            const wobble = Math.max(0, ring(r - BONK, 40, 14)) * 3;
            p.raised = u < 1 ? 9 : 0;
            p.sprite(sprite, lerp((i % 2 ? 9 : -9), toX, u), lerp(WORKTOP - 30, toY, easeOut(u)) + wobble, scale * (1 + splat), askew + (1 - u) * (i % 2 ? 4 : -4), scale * (1 - splat));
          });
          p.raised = 0;
        }
      }
      // A little of the ceiling comes along each time.
      hits.slice(-3).forEach((at, k) => {
        const u = (t - at) / 0.6;
        if (u >= 1 || u <= 0) return;
        for (let i = 0; i < 4; i++) p.sprite(SPARKLE, ((i * 23 + k * 17) % 64) - 32 + u * (i - 1.5) * 4, CEILING + 4 + u * u * (70 + i * 14), 0.75, u * 5 + i, 0.6, 1, i % 2 ? 0xf4e9d3 : 0xe2d3b4);
      });
    };
  },
};
