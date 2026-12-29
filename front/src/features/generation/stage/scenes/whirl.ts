import { cut, oval, pen, pin, put, ribbon, star, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CLOTHS, type Ending, LAID, endingOf, handOver } from "../endings";
import { type Chance, TAU, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { castOf } from "./kit";

/** Bath time, seen from above. A toe pulls the plug, all goes down the drain, and the duck is what gets stuck in it. */

const TILE = "#57AAA6";
const WATER = "#86CBC4";
const DEEP = "#5BADA9";
const PALE = "#BFE3DC";

const TUB = cutout(() => [
  cut("-247,-440! 244,-437! 246,441! -244,438!", TILE, { lift: 2.4, stray: 1.4 }),
  ...[-168, -84, 2, 86, 170].map((x) => pen(`${x},-438 ${x + 3},0 ${x - 1},438`, 3, "#7FC2BC")),
  ...[-384, -300, 300, 386].map((y) => pen(`-244,${y} 0,${y - 3} 244,${y + 2}`, 3, "#7FC2BC")),
  cut("-190,-338 0,-354 194,-334 218,-190 220,190 194,344 0,362 -194,342 -220,180 -216,-190", COLORS.cream, { lift: 4, stray: 1.6 }),
  cut("-170,-306 0,-322 172,-302 192,-180 194,180 170,312 0,330 -170,310 -194,170 -190,-180", WATER, { lift: 0.6, stray: 1.4 }),
  // The rim throws its shadow on the water.
  cut("-170,-306! 0,-322 172,-302! 192,-180 176,-240 150,-284 0,-300 -150,-286 -170,-240 -176,-160 -180,170 -170,310! -194,170 -190,-180", "#0d4a4a30", { lift: 0 }),
  // The tap, of kitchen foil.
  cut("-20,-392! 22,-394! 20,-300 14,-262 -12,-262 -18,-300", COLORS.steel, { paper: "foil", lift: 3 }),
  cut(oval(-62, -352, 19, 18), COLORS.steel, { paper: "foil", lift: 2, stray: 0.6 }), cut(oval(66, -354, 19, 18), COLORS.steel, { paper: "foil", lift: 2, stray: 0.6 }),
  ...pin(-62, -352, 5), ...pin(66, -354, 5),
  // Soap, and the brush.
  ...put([cut("-34,-18 0,-24 34,-18 38,8 20,20 -22,20 -38,6", COLORS.pink, { lift: 2 }), pen("-16,-4 0,-8 16,-2", 3, "#C98075")], 206, -120, 0.9, 82),
  ...put([
    cut("-64,-10 -40,-15 60,-7! 60,7! -40,15 -64,10", COLORS.stick, { lift: 2.4, stray: 0.6 }),
    cut("-66,-18! -8,-20! -8,20! -66,18!", COLORS.kraft, { lift: 1.2 }),
  ], -208, 150, 1, 88),
  ...tape(-236, -426, -46), ...tape(236, 428, -44),
  ...put(pencil(), 404, 60, 1, 78),
  ...put(snippets(PALE, COLORS.cheese, TILE, COLORS.brick), -402, -70, 1.2),
]);

/** Cut from one sheet, round and round; it is only turned. */
const spiral = (color: string, reach: number, turns: number, from: number) => cutout(() => {
  const count = Math.round(turns * 9);
  const points = Array.from({ length: count + 1 }, (_, i) => {
    const angle = (i / count) * turns * TAU;
    const far = 12 + (reach - 12) * (1 - i / count) ** 0.9;
    return `${(Math.cos(angle) * far).toFixed(1)},${(Math.sin(angle) * far).toFixed(1)}`;
  });
  return [cut(ribbon(points.join(" "), from, 7).form, color, { stray: 1.2 })];
}, { lift: 2, coarse: 0.8 });
const WHIRLS = [spiral(PALE, 176, 2.4, 40), spiral(DEEP, 118, 2.1, 26)] as const;
const DRAIN = cutout(() => [
  cut(oval(0, 0, 40, 39), COLORS.steel, { paper: "foil", stray: 0.8 }),
  cut(oval(0, 0, 29, 28), COLORS.dark, { lift: 0.4, stray: 0.7 }),
], { lift: 1 });
const PLUG = cutout(() => [cut(oval(0, 0, 35, 34), COLORS.night, { stray: 0.8 }), cut(oval(-2, -2, 24, 23), "#43546E", { lift: 1.4, stray: 0.6 }), ...pin(0, 0, 7)], { lift: 3 });
const CHAIN = cutout(() => [thread("0,0 100,0", 3, COLORS.cream, 1.4)], { lift: 1 });

const SKIN = "#C68F66";
/** The right foot, its toes up. Whoever it belongs to lies further down. */
const FOOT = cutout(() => [
  cut("-40,92! -38,50 -46,8 -30,-22 10,-30 40,-14 44,20 36,56 38,92!", SKIN, { stray: 1.4 }),
  pen("-14,40 0,52 18,50", 2.6, "#99663F"),
  ...([[-32, -34, 15, 20, -8], [-6, -44, 11, 15, -2], [14, -42, 10, 14, 4], [31, -34, 9, 12, 12], [44, -20, 8, 11, 22]] as const).flatMap(([x, y, wide, tall, turn]) => [
    cut(oval(x, y, wide, tall, turn), "#D29D74", { lift: 1.2, stray: 0.6 }),
    cut(oval(x + turn * 0.1, y - tall * 0.42, wide * 0.56, tall * 0.36, turn), COLORS.red, { lift: 0.4, stray: 0.4 }),
  ]),
], { lift: 5 });
const FOAM = cutout(() => [
  tear("-96,24 -104,-6 -70,-30 -34,-22 -10,-42 34,-34 52,-14 90,-20 104,12 72,34 -40,38", "#F6F3EA", 2, { stray: 1.4 }),
  ...["-60,-2 -50,-8 -40,-2", "0,-14 12,-20 22,-12", "46,8 58,2 68,10"].map((bubble) => pen(bubble, 2.4, "#BFD8D4")),
], { lift: 3 });

const DUCK = {
  body: cutout(() => [
    cut("-62,2 -52,34 -8,44 44,34 66,2 74,-26! 48,-10 14,-16 -10,-14 -40,-20", COLORS.cheese, { stray: 1.4 }),
    cut("-8,2 20,-6 50,2! 40,18 8,22", "#E3A52A", { lift: 1.2 }),
  ], { lift: 5 }),
  head: cutout(() => [
    cut("-38,2 -40,-28 -20,-46 10,-46 28,-26 24,2 0,16", COLORS.cheese, { stray: 1.2 }),
    cut("-34,-14! -66,-14 -70,-4 -58,4 -34,2!", COLORS.rind, { lift: 1.6 }),
    pen("-62,-5 -48,-6 -38,-4", 2.4, "#8E4513"),
    // Captain, by a hat from the newspaper.
    cut("-52,-38! -6,-84! 40,-36! 14,-30 -24,-31!", COLORS.cream, { paper: "news", turn: 14, lift: 2 }),
    cut("-52,-38! -24,-46! 12,-45! 40,-36! 14,-29! -24,-30!", "#E6DAC2", { lift: 1 }),
  ], { lift: 4 }),
  calm: cutout(() => [cut(oval(-14, -18, 9, 10), "#FFFBEE", { lift: 0.6, stray: 0.4 }), pen("-16,-17 -15,-16", 6), cut("-26,-20! -22,-31 -6,-31 -3,-20!", "#D3961F", { lift: 0.8 })], { lift: 0.5 }),
  alarmed: cutout(() => [cut(oval(-14, -19, 13, 14), "#FFFBEE", { lift: 0.8, stray: 0.5 }), pen("-16,-19 -15,-18", 5.6)], { lift: 0.5 }),
};
function duck(p: Picture, x: number, y: number, side: number, turn: number, scale: number, alarmed: boolean, squeeze = 0) {
  p.push(x, y, turn, scale * side * (1 - squeeze * 0.16), scale * (1 + squeeze * 0.2));
  p.sprite(DUCK.body, 0, 0);
  p.sprite(DUCK.head, -6.4, -5, 1, squeeze * 0.2);
  p.sprite(alarmed ? DUCK.alarmed : DUCK.calm, -6.4, -5, 1, squeeze * 0.2);
  p.pop();
}

const JETS = cutout(() => [
  tear("-20,6! -30,-50 -62,-96 -96,-104 -84,-72 -44,-36 -26,8!", PALE, 1.8, { lift: 1.4 }),
  tear("20,6! 28,-54 66,-104 100,-100 84,-70 48,-34 28,8!", PALE, 1.8, { lift: 1.4 }),
  tear("-18,10! -14,-80 -24,-136 0,-164 26,-132 14,-78 20,10!", "#D8EFEA", 1.8, { lift: 2 }),
], { lift: 6 });
const DROP = cutout(() => [cut("0,-16! 11,4 0,13 -11,4", PALE, { stray: 0.8 })], { lift: 4 });
const STAR = cutout(() => [cut(star(0, 0, 40, 18, 8, 6), "#F6F3EA", { stray: 1.4 })], { lift: 2 });

/** Afloat in the foam, under its captain. */
const AFLOAT: Ending = {
  props: [],
  home: { ...HOME, x: 0, y: 2, scale: 1.1, turn: -0.06 },
  under: (p, _, since) => {
    if (since < 0) return;
    for (let i = 0; i < 6; i++) {
      const u = easeOut(ramp(since, i * 0.03, LAID - 0.1 + i * 0.03));
      if (u <= 0) continue;
      const right = i % 2 ? 1 : -1;
      p.sprite(FOAM, right * lerp(66, 24 + (i % 3) * 5, u), -23 + Math.floor(i / 2) * 25, (0.2 + 0.85 * u) * right, right * (1 - u) * 0.4, 0.2 + 0.95 * u);
    }
  },
  over: () => {},
};
const ENDINGS = [AFLOAT, BOARDED, CLOTHS[0]];
const helperOf = (rnd: Chance) => pick(rnd(8), HANDS);

const HOLE = { x: 0, y: -14 };
const STUCK = 0.5;
const POP = 0.8;

export const whirl: Scene = {
  id: "whirl",
  cue: 1.4,
  beat: 0,
  reveal: 2,
  props: (rnd) => [...WHIRLS, DRAIN, PLUG, CHAIN, FOOT, FOAM, ...Object.values(DUCK), JETS, DROP, STAR, helperOf(rnd).palm, helperOf(rnd).fist],
  endings: ENDINGS,
  look: () => ({ mood: "sky", pattern: "plain", set: TUB }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const helper = helperOf(rnd);
    const way = rnd(4) < 0.5 ? -1 : 1;
    const swimmers = Array.from({ length: 6 }, (_, i) => ({ at: (i / 6) * TAU + rnd(20 + i) * 0.5, far: i % 2 ? 21 : 32 + rnd(30 + i) * 3, late: 0.08 + i * 0.09 }));
    const cruise = rnd(6) * TAU;
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const pulled = r - 0.1;
      const suck = Math.max(0, pulled);
      // It turns by itself a little, and then a lot, until something is stuck.
      const spin = way * (t * 1.1 + 13 * Math.min(suck, STUCK) ** 2 + 9 * clamp(suck - STUCK, 0, 0.12));
      const drawn = easeInOut(ramp(pulled, 0, 0.25)) * (1 - easeInOut(ramp(r, POP, POP + 0.25)));
      p.sprite(WHIRLS[0], HOLE.x, HOLE.y, (0.96 + 0.06 * drawn) * way, spin, 0.96 + 0.06 * drawn);
      p.sprite(WHIRLS[1], HOLE.x, HOLE.y, (0.8 + 0.3 * drawn) * way, spin * 1.5 + 1, 0.8 + 0.3 * drawn);
      p.sprite(DRAIN, HOLE.x, HOLE.y);

      // One of the toes has had the chain all along.
      const jerk = easeOut(ramp(r, 0, 0.12)) - 0.6 * easeInOut(ramp(r, 0.4, 0.7));
      const wiggle = Math.sin(t * 6) * 0.06 + Math.max(0, Math.sin(t * 2.3)) * Math.sin(t * 19) * 0.05;
      const toes = { x: way * 12, y: 47 + jerk * 9 };
      const toe = { x: toes.x - way * 6, y: toes.y - 8 };
      const free = easeOut(ramp(r, 0.05, 0.2));
      const plug = { x: lerp(HOLE.x, toe.x - way * 7, free), y: lerp(HOLE.y, toe.y - 5, free) + ring(r - 0.2, 14, 4) * 2 };
      p.sprite(CHAIN, plug.x, plug.y, Math.hypot(toe.x - plug.x, toe.y - plug.y) / 20, Math.atan2(toe.y - plug.y, toe.x - plug.x), 1);
      p.sprite(PLUG, plug.x, plug.y, 1, free * 1.4);

      const round = (at: number, far: number, gone: number, tempo = 1) => {
        const angle = way * (at + t * 1.1 * tempo) + way * 9 * suck * suck;
        const reach = far * (1 - gone ** 1.4);
        return { x: HOLE.x + Math.cos(angle) * reach, y: HOLE.y + Math.sin(angle) * reach * (1 + 0.12 * (1 - gone)), angle };
      };
      swimmers.forEach(({ at, far, late }, i) => {
        const gone = ramp(pulled, 0.02 + (i % 3) * 0.05, 0.3 + (i % 3) * 0.06);
        if (gone >= 1) return;
        const { x, y } = round(at, far, gone);
        const fall = ramp(t, late, late + 0.3);
        if (fall <= 0) return;
        const bob = Math.sin(t * 3 + i * 2) * 0.12;
        const size = 0.76 * (1 - 0.78 * gone ** 2) * (1 + 0.25 * (1 - fall));
        const splash = ramp(t, late + 0.3, late + 0.5);
        if (splash > 0 && splash < 1) p.sprite(STAR, x, y, 1.3 * hump(0.3 + 0.7 * splash), i);
        p.raised = 14 * (1 - fall);
        p.sprite(cast(i), x, lerp(-halfHeight - 14, y, fall * fall), size, bob + way * gone * 5);
        p.raised = 0;
      });

      for (const foot of [-1, 1]) {
        const own = foot === way;
        const y = own ? toes.y : 49 + Math.sin(t * 2.6) * 1.2;
        p.sprite(FOOT, foot * 12, y, foot * 0.72, (own ? wiggle * 0.5 + jerk * 0.24 * way : foot * 0.1 + wiggle) + foot * 0.05, 0.72);
      }
      for (const [x, y, size] of [[-26, 61, 0.8], [2, 64, 1], [28, 60, -0.86]]) p.sprite(FOAM, x + Math.sin(t * 1.6 + x) * 1.4, y, size, 0, Math.abs(size));

      // The captain paddles against it. That has never helped.
      const lost = easeIn(ramp(pulled, 0.06, STUCK - 0.1)) ** 0.8;
      const plugged = r >= STUCK;
      const at = round(cruise, 30, r < 0 ? 0 : Math.min(1, lost), 0.75);
      const shiver = plugged && r < POP ? Math.sin(r * 60) * 0.07 * ramp(r, STUCK, POP) : 0;
      const pop = r - POP;
      const facing = r < 0 ? (Math.sin(at.angle) * way > 0 ? 1 : -1) : -way;
      if (pop < 0) {
        const come = easeOut(ramp(t, 0.18, 0.5));
        duck(p, lerp(-way * 74, at.x, come), at.y, facing, Math.sin(t * 5) * 0.06 + shiver - (r > 0 && !plugged ? way * lost * 5.6 : 0), 0.74 + 0.1 * lost, r > 0.05, plugged ? 0.4 + ramp(r, STUCK, POP) * 0.8 : 0);
      }

      const spout = pop > 0 ? (1 - easeIn(ramp(r, 1.16, 1.36))) * (easeOut(ramp(pop, 0, 0.12)) + Math.sin(t * 40) * 0.05) : 0;
      if (spout > 0) {
        p.sprite(STAR, HOLE.x, HOLE.y, 1.5 + spout * 0.6, Math.round(t * 12) * 0.7);
        p.sprite(JETS, HOLE.x, HOLE.y, spout * (Math.round(t * 12) % 2 ? 1 : -1), 0, spout);
        for (let i = 0; i < 7; i++) {
          const u = (pop * 1.9 + i / 7) % 1;
          const out = ((i * 5) % 7) - 3;
          p.sprite(DROP, HOLE.x + out * 13 * u, HOLE.y - 62 * u * (1.5 - u) * 1.3 + 40 * u * u, 0.9, out * u, undefined, 1 - easeIn(u));
        }
      }

      const n = m.drawn.length;
      handOver(p, m, ending, {
        full: 1.54,
        below: { x: way * -6, y: 44, scale: 0.92, turn: way * 0.07 },
        come: 0.56,
        hand: helper,
        way: (i, place) => {
          const start = POP + 0.03 + (i / n) * 0.32;
          const u = (r - start) / 0.38;
          if (u < 0) return null;
          if (u >= 1) return settled(place, r - start - 0.38);
          const high = 74 + (i % 3) * 14;
          return { x: lerp(HOLE.x, place.x, u) + Math.sin(u * Math.PI) * ((i % 3) - 1) * 16, y: lerp(HOLE.y, place.y, u) - high * u * (1 - u) * 1.9, scale: lerp(0.3, place.scale, easeOut(ramp(u, 0, 0.5))), turn: place.turn - (1 - u) * 5 * (i % 2 ? 1 : -1), high: 14 * hump(u) };
        },
      });
      // Out with a bang; where it comes down, it stays.
      if (pop > 0) {
        const u = ramp(pop, 0, ending === AFLOAT ? 0.95 : 0.5);
        if (ending === AFLOAT) {
          p.raised = 16 * hump(u);
          duck(p, lerp(HOLE.x, way * 22, u), lerp(HOLE.y, -25, u) - (halfHeight + 60) * hump(u), -way, way * 6.28 * (u < 1 ? u : 0) + (u < 1 ? 0 : ring(r - POP - 0.95, 20, 8) * 0.1), 0.84, u < 1);
          p.raised = 0;
        } else if (u < 1) {
          duck(p, HOLE.x + way * u * 30, HOLE.y - u * (halfHeight + 40) * 1.4, -way, way * u * 5, 0.84, true);
        }
      }
    };
  },
};
