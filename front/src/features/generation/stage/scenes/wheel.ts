import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, oval, pen, pin, put, star, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { CLOTHS, type Ending, LAID, endingOf, handOver } from "../endings";
import { type Chance, TAU, between, clamp, easeIn, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import { COLORS, PIN, snippets } from "../props";
import { HANDS, touch } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf, inTurns } from "./kit";

/** The wheel of fortune at a fair, late in the evening. It stops just before the star, which somebody can't leave at that. */

const FIELDS = 10;
const STEP = TAU / FIELDS;
/** On paper; the stage has five of its units to one. */
const RADIUS = 305;
const HUB = { x: 10, y: -50 };
/** Where the peg holds the wheel and where the finger gets at it, clockwise from the top; for a wheel that turns clockwise. */
const PEG_AT = -2.5;
const FINGER_AT = 2.66;

const DUSK = { high: "#503754", middle: "#71455F", low: "#A85C62", last: "#DB8D5B", ground: "#30243A" } as const;
const BULB = [COLORS.cheese, COLORS.butter, "#E9A35B"];

const BULBS = [-214, -166, -116, -64, 74, 122, 170, 216];
/** On the string between the two tapes. */
const hung = (x: number, drawing: Drawing) => put(drawing, x, -307 - (x / 34) ** 2 * 0.98, 1, -x / 13);
const CABINS = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785 + 0.2) * 62, Math.sin(i * 0.785 + 0.2) * 62]);
const FAIR = cutout(() => [
  cut("-256,-452! 254,-458! 260,452! -254,458!", DUSK.high, { lift: 2, stray: 1.4 }),
  tear("-256,-40! -170,-66 -40,-30 90,-62 258,-36! 260,300! -256,300!", DUSK.middle, 2.4, { lift: 1.2 }),
  tear("-256,70! -120,44 20,74 140,42 260,66! 260,300! -256,300!", DUSK.low, 2.4, { lift: 1.2 }),
  tear("-256,158! -100,146 60,164 260,142! 260,300! -256,300!", DUSK.last, 2, { lift: 1.2 }),
  // Early stars, and a moon somebody cut off his own fingernail for.
  ...alike(...["-206,-404", "-92,-436", "168,-420", "222,-300"].map((place, i) => {
    const [x, y] = place.split(",").map(Number);
    return [cut(star(x, y, 9, 4, 5, i * 31), COLORS.butter, { lift: 0.8 })];
  })),
  cut("-214,-300! -238,-286 -246,-258 -232,-230 -204,-222! -222,-240 -230,-262 -226,-284", COLORS.butter, { lift: 1.4 }),
  // Tents, and what goes round behind them.
  ...put([
    pen("0,0 0,130", 6, "#4A2E44"),
    ...alike(...CABINS.map(([x, y]) => [pen(`0,0 ${x / 2},${y / 2 + 1} ${x},${y}`, 3, "#4A2E44")])),
    ...inTurns(3, CABINS.map(([x, y], i) => [cut(`${x - 10},${y}! ${x + 10},${y}! ${x + 8},${y + 13}! ${x - 8},${y + 13}!`, BULB[i % 3], { lift: 1 })])),
  ], 196, 120, 1),
  ...put([
    cut("-88,0! -78,-58! 80,-60! 92,0!", "#D9BFA6", { lift: 1.4 }),
    ...alike(...[-62, -10, 42].map((x) => [cut(`${x},0! ${x * 0.92},-58! ${x * 0.92 + 24},-58! ${x + 27},0!`, "#8E3A44", { lift: 0.4 })])),
    cut("-98,-54! -10,-122! 0,-124! 98,-56! 66,-44 34,-56 2,-43 -32,-56 -64,-43", "#8E3A44", { lift: 1.8 }),
    cut("-3,-122! -4,-158! 30,-148! 0,-138!", COLORS.cheese, { lift: 1.2 }),
  ], -152, 268, 1.1, -1),
  tear("-256,262! -90,248 60,262 260,244! 260,456! -254,458!", DUSK.ground, 2, { lift: 2 }),
  // What the evening leaves on the ground.
  ...put(snippets(COLORS.pink, COLORS.cheese, COLORS.blue), 150, 352, 0.8),
  ...put([cut("-3,0! 3,0! 4,92! -4,92!", COLORS.stick, { lift: 1.2 }), ...[0, 90, 180, 270].flatMap((degrees, i) => put([cut("0,0! 0,-38! 28,-30!", i % 2 ? COLORS.cream : COLORS.blue, { lift: 1.2 })], 0, 0, 1, degrees)), ...pin(0, 0, 5)], -178, 350, 1, 58),
  thread("-256,-352 -150,-318 -20,-310 130,-326 256,-366", 2, COLORS.dark),
  ...alike(...BULBS.map((x) => hung(x, [cut("-4,-8! 5,-8! 5,2! -4,2!", COLORS.dark, { lift: 0.6 })]))),
  ...inTurns(3, BULBS.map((x, i) => hung(x, [cut(oval(0, 13, 9, 12), BULB[i % 3], { lift: 1.4 })]))),
  ...tape(-240, -350, -20, 46),
  ...tape(242, -362, 22, 46),
  ...put([cut("-90,-54! 86,-62! 92,50! -84,60!", COLORS.cream, { paper: "squared", lift: 1 }), pen("-58,-22 -30,-30 0,-20 34,-28 60,-24", 2.6), pen("-58,6 -20,0 10,8", 2.6), cut(star(56, 18, 20, 9, 5, 10), COLORS.cheese, { lift: 1 })], -404, -60, 1, -8),
  ...put(snippets(COLORS.cheese, DUSK.low, COLORS.cream, COLORS.blue), 400, 40, 1.2),
], { lift: 3 });

const rim = (angle: number, r: number) => [Math.sin(angle) * r, -Math.cos(angle) * r] as const;
const point = (angle: number, r: number) => rim(angle, r).map((v) => v.toFixed(1)).join(",");
const sector = (axis: number, inner: number, outer: number) => [-0.5, -0.25, 0, 0.25, 0.5].map((at, i) => `${point(axis + at * STEP, outer)}${i % 4 ? "" : "!"}`).join(" ") + ` ${point(axis + STEP / 2, inner)}! ${point(axis - STEP / 2, inner)}!`;
const PAPERS = [DUSK.ground, COLORS.cream, COLORS.brick, COLORS.cheese, COLORS.blue, COLORS.cream, COLORS.rind, COLORS.sage, COLORS.cream, COLORS.brick];

const WHEEL = cutout(() => [
  cut(oval(0, 0, RADIUS + 9), COLORS.kraft, { paper: "card", stray: 2 }),
  ...PAPERS.map((paper, i) => cut(sector(i * STEP, 8, RADIUS - 5), paper, { lift: i ? 0.8 : 0, stray: 1 })),
  ...alike(...PAPERS.map((_, i) => {
    const [x, y] = rim((i + 0.5) * STEP, RADIUS - 11);
    return pin(x, y, 7);
  })),
  cut(oval(2, 1, 50), COLORS.kraft, { paper: "card", lift: 1.6 }),
], { lift: 6, coarse: 0.75 });
/** What covers the best field; it folds over the rim, where its 0/0 is. */
const HINGE = (RADIUS - 30) * Math.cos(STEP / 2);
const flap = (paper: string, printed: boolean) => cutout(() => put([
  cut(sector(0, 74, RADIUS - 30), paper, { lift: 1, stray: 0.8 }),
  ...(printed ? [cut(star(0, -198, 60, 27, 5, 6), COLORS.cheese, { paper: "foil", lift: 1.6 }), pen("-18,-104 0,-98 17,-106", 3, COLORS.cheese)] : []),
], 0, HINGE), { lift: 2.4 });
const FLAP = flap("#7E2F4C", true);
const BACK = flap("#D8C2AE", false);

/** A clothes peg, its jaws at 0/0, pointing up. */
const PEG = cutout(() => [
  cut("-14,2! -4,-4! 0,60 -6,176! -26,180! -21,70", COLORS.stick, { paper: "wood", stray: 0.5 }),
  cut("14,0! 3,-5! 1,60 10,178! 29,174! 21,70", "#D3AF78", { paper: "wood", stray: 0.5 }),
  cut("-24,64! 24,60! 24,74! -24,79!", COLORS.steel, { paper: "foil", lift: 1.4 }),
  pen("-22,82 0,86 22,80", 3, "#8B8A86"),
], { lift: 8 });
const POST = cutout(() => [cut("-15,-8! 14,-12! 18,560! -18,560!", "#8A5230", { paper: "wood", turn: 90 }), ...pin(0, 14, 7)], { lift: 5, coarse: 0.8 });

/** A cushion from the shooting gallery, sewn in a hurry. */
const HEART = cutout(() => {
  const heart = (s: number) => [[0, -118], [-54, -186], [-140, -200], [-222, -150], [-240, -58], [-196, 40], [-104, 130], [0, 214], [108, 128], [200, 36], [242, -62], [220, -154], [138, -204], [56, -188]].map(([x, y], i) => [x * s, y * s, i % 7 ? "" : "!"] as const);
  const cloth = (s: number) => heart(s).map(([x, y, corner]) => `${x},${y}${corner}`).join(" ");
  const seam = heart(0.9);
  // Every other stitch goes under.
  const stitches = Array.from({ length: 46 }, (_, i) => {
    const [from, to] = [i, i + 0.55].map((stitch) => {
      const at = (stitch / 46) * seam.length;
      const [a, b] = [seam[Math.floor(at) % seam.length], seam[(Math.floor(at) + 1) % seam.length]];
      return `${lerp(a[0], b[0], at % 1).toFixed(1)},${lerp(a[1], b[1], at % 1).toFixed(1)}`;
    });
    return [pen(`${from} ${to}`, 5, "#FBF3E2")];
  });
  return [
    cut(cloth(1.04), "#9C3D52", { stray: 1.6 }),
    cut(cloth(1), "#C9607A", { lift: 1.4 }),
    ...alike(...stitches),
    ...put([cut("-34,-28! 32,-31! 35,27! -32,30!", COLORS.blue, { paper: "check", print: "#4F7382", lift: 1.2 }), pen("-26,-20 -18,-20", 3, "#FBF3E2"), pen("16,-22 24,-22", 3, "#FBF3E2"), pen("-24,22 -16,22", 3, "#FBF3E2"), pen("18,20 26,20", 3, "#FBF3E2")], 172, -112, 1, 14),
  ];
}, { lift: 6, coarse: 0.85 });
const BALLOON = cutout(() => [
  thread("0,66 -7,140 6,220 -4,330", 1.8, COLORS.cream, 1),
  cut("-52,-12 -40,-52 0,-70 42,-50 52,-8 34,36 0,60 -36,34", COLORS.red, { lift: 2, stray: 1.2 }),
  cut("-9,72! 0,56! 10,71!", "#A83222", { lift: 1 }),
  cut("-34,-18 -26,-40 -14,-46 -20,-26 -26,-10", "#E98574", { lift: 0.4 }),
], { lift: 8 });
const WON: Ending = {
  props: [HEART, BALLOON],
  home: { ...HOME, x: -2, y: -7, scale: 1.12, turn: 0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.1));
    p.raised = 8 * (1 - u);
    p.sprite(HEART, lerp(-m.view.halfWidth - 50, -1, u), lerp(20, -5, u), 1, -0.07 - (1 - u) * 0.5);
    p.raised = 0;
    const up = easeOut(ramp(since, LAID + 0.06, LAID + 0.36));
    if (up > 0) p.sprite(BALLOON, 35 + up * 4, lerp(20, -50, up) + ring(since - LAID - 0.36, 12, 5) * 3, 0.9, 0.16 - up * 0.04);
  },
  over: () => undefined,
};
const ENDINGS = [WON, CLOTHS[1]];
const helperOf = (rnd: Chance) => pick(rnd(9), [HANDS[1], HANDS[2], HANDS[3]]);

const STUCK = 0.62;
const HELPED = 0.98;
const OPENS = 1.0;
const FALLS = 1.3;

export const wheel: Scene = {
  id: "wheel",
  cue: 1.3,
  beat: 0,
  reveal: 2.1,
  props: (rnd) => [WHEEL, FLAP, BACK, PEG, POST, PIN, helperOf(rnd).finger, helperOf(rnd).arm, HANDS[0].palm, HANDS[0].fist],
  endings: ENDINGS,
  look: () => ({ mood: "cream", pattern: "plain", set: FAIR }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const helper = helperOf(rnd);
    const way = rnd(3) < 0.5 ? -1 : 1;
    const first = rnd(5) * TAU;
    const askew = Array.from({ length: FIELDS }, (_, i) => between(rnd(20 + i), -0.3, 0.3));
    const hubX = HUB.x * way;
    // All angles are those of a clockwise wheel, and mirrored where they are drawn.
    const flicked = 0.42;
    const spun = (t: number) => first - 0.24 * easeOut(ramp(t, 0.16, 0.36)) + (t < flicked ? 0 : 8.6 * (t - flicked) + 0.24 * ramp(t, flicked, 0.5));
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const n = m.drawn.length;
      let angle = spun(Math.min(t, m.turn));
      let short = 0;
      if (r >= 0) {
        // The last pin before the star comes to lie against the peg.
        short = 0.56 * STEP * (1 - easeOut(ramp(r, 0.84, HELPED)));
        const goal = PEG_AT - 0.56 * STEP;
        const least = angle + 2.6;
        const travel = goal + Math.ceil((least - goal) / TAU) * TAU - angle;
        angle += travel * (1 - (1 - ramp(r, 0, STUCK)) ** 2.3) + 0.56 * STEP - short + ring(r - STUCK, 15, 7) * -0.09 + ring(r - HELPED, 20, 8) * 0.06;
        if (r < STUCK) angle -= 0.56 * STEP - short;
      }
      const fallen = ramp(r, FALLS, FALLS + 0.34) ** 2 * (halfHeight + 140);
      const sag = r > OPENS + 0.1 ? 2.5 * ramp(r, OPENS + 0.1, OPENS + 0.2) : 0;
      const hub = { x: hubX, y: HUB.y + sag + fallen };
      const wheelTurn = way * angle + (fallen / 200) * way;

      const spot = (at: number, reach: number) => {
        const [x, y] = rim(way * at, reach / 5);
        return { x: hubX + x, y: HUB.y + y };
      };
      const peg = spot(PEG_AT, RADIUS + 3);
      p.sprite(POST, peg.x - way * 6, peg.y + 24, 1, way * -0.02);

      const gone = hub.y > halfHeight + 66;
      const opening = ramp(r, OPENS, OPENS + 0.2);
      if (!gone) {
        p.push(hub.x, hub.y, wheelTurn);
        p.sprite(WHEEL, 0, 0);
        for (let i = 1; i < FIELDS; i++) {
          const [x, y] = rim(i * STEP, 41);
          p.sprite(cast(i), x, y, 0.88, i * STEP + askew[i]);
        }
        if (opening === 0) p.sprite(FLAP, 0, -HINGE / 5);
        p.pop();
      }

      // What was behind the flap all evening.
      const spots = [[0, 45], [-6, 52], [6, 51], [-3, 37], [4, 34], [0, 57]] as const;
      const waiting = (i: number) => {
        const [aside, reach] = spots[i % spots.length];
        const [x, y] = rim(way * PEG_AT + aside / reach, reach);
        return { x: hubX + x, y: HUB.y + y, scale: 0.6, turn: askew[i % FIELDS] * 1.6 };
      };
      const drops = (i: number) => OPENS + 0.14 + (i / n) * 0.12;
      if (r > OPENS) {
        for (let i = 0; i < n; i++) {
          const at = waiting(i);
          if (r < drops(i)) p.sprite(m.drawn[i], at.x, at.y, at.scale, at.turn);
        }
      }
      if (opening > 0 && !gone) {
        p.push(hub.x, hub.y, wheelTurn);
        // Folded over the rim: first one sees less of it, then its back.
        if (opening < 0.45) p.sprite(FLAP, 0, -HINGE / 5, 1, 0, 0.45);
        else p.sprite(BACK, 0, -HINGE / 5, 1, 0, -(opening < 0.9 ? 0.55 : 0.92));
        p.pop();
      }
      p.sprite(PIN, hubX, HUB.y, 2.6);

      // Each pin bends the peg a little, and lets it snap back.
      const past = (((angle - PEG_AT) / STEP + 0.5) % 1 + 1) % 1;
      const quick = r < 0 ? ramp(t, flicked, 0.6) : 1 - ramp(r, 0.4, STUCK);
      const bent = quick > 0.2 ? past * 0.34 : r < HELPED ? (r < 0 ? 0 : 0.36 + (0.56 * STEP - short) * 0.9 * ramp(r, 0.84, 0.86)) : ring(r - HELPED, 26, 8) * -0.24;
      p.sprite(PEG, peg.x - way * 1.5, peg.y + 1, 0.86, way * (0.62 + bent));

      // The one who set it going has stayed near.
      const push = r < 0 ? 0 : 0.56 * STEP * easeOut(ramp(r, 0.84, HELPED));
      const flick = r < 0 ? -0.24 * easeOut(ramp(t, 0.16, 0.36)) + 0.5 * easeOut(ramp(t, 0.36, 0.5)) : 0;
      const away = r < 0 ? 1 - easeOut(ramp(t, 0.02, 0.14)) + easeIn(ramp(t, 0.5, 0.78)) : 1 - easeOut(ramp(r, 0.5, 0.76)) + easeIn(ramp(r, 1.02, 1.26));
      if (away < 1) {
        const tip = spot(FINGER_AT + (r < 0 ? flick : push), RADIUS - 14);
        touch(p, helper, "finger", tip.x + way * away * 34, tip.y + away * 100, 0.84, way * -0.42, way);
      }

      if (r < 0) return;
      handOver(p, m, ending, {
        full: 1.64,
        below: { x: way * -9, y: 51, scale: 0.94, turn: way * -0.06 },
        come: 0.66,
        way: (i, place) => {
          const u = clamp((r - drops(i)) / 0.26);
          if (r < drops(i)) return null;
          if (u >= 1) return settled(place, r - drops(i) - 0.26);
          const from = waiting(i);
          return { x: lerp(from.x, place.x, u), y: lerp(from.y, place.y, u * u), scale: lerp(from.scale, place.scale, u), turn: lerp(from.turn, place.turn, u), high: 6 * hump(u) };
        },
      });
    };
  },
};
