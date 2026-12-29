import { cut, once, oval, pen, pin, put, ribbon, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { CLOTHS, type Ending, LAID, PAPERED, endingOf, handOver } from "../endings";
import { between, clamp, easeIn, easeInOut, easeOut, hump, lerp, ramp, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** A mouse switches on the heater, and the cheese comes down as a slide. It had only wanted a taste. */

const GREY = "#574D47";
const FUR = "#A39A92";

const GRILL = cutout(() => [
  ...put([cut("-258,-450! 262,-446! 256,436! -262,430!", GREY, { lift: 2, stray: 1.4 })], 0, 0, 0.97, -0.6),
  // The plate everything lands on, with what earlier rounds left there.
  tear("-254,196! -80,186! 96,192! 254,182! 252,424! -254,420!", "#756961", 1.8, { lift: 2 }),
  ...alike(...["-226,226 -90,220 40,224", "80,222 160,216 230,219", "-210,398 -60,404 90,398", "150,396 196,392"].map((line) => [pen(line, 2, "#574D47")])),
  cut("-196,330 -176,312 -148,318 -140,338 -164,350 -190,346", COLORS.cheese, { lift: 1 }),
  cut("170,356 186,344 206,350 204,368 180,372", COLORS.rind, { lift: 1 }),
  // The housing: a biscuit tin in its second life.
  cut("-250,-434! 252,-440! 246,-296! 222,-282! -226,-276! -248,-292!", COLORS.brick, { lift: 3, stray: 1 }),
  cut("-226,-414! 228,-420! 224,-384! -224,-378!", "#D9693F", { lift: 0.7 }),
  cut("-244,-304! 246,-312! 244,-284! -240,-276!", COLORS.steel, { paper: "foil", lift: 1.4 }),
  cut(oval(-178, -344, 30, 29), COLORS.cream, { lift: 1.6, stray: 0.6 }),
  ...alike(...["-200,-344 -194,-344", "-178,-366 -178,-360", "-156,-344 -162,-344", "-194,-360 -190,-356", "-163,-360 -167,-356"].map((mark) => [pen(mark, 2.6)])),
  cut("-182,-342! -160,-358! -174,-338!", COLORS.red, { lift: 1.2, stray: 0.4 }),
  ...pin(-178, -344, 5),
  ...alike(...[60, 96, 132].map((x, i) => [cut(`${x - 5},-366! ${x + 6},-367! ${x + 5},${-326 + i * 2}! ${x - 4},-325!`, COLORS.dark, { lift: 0.4 })])),
  ...tape(228, -368, 82, 64),
  ...put(pencil(), -400, -60, 1, -76),
  ...put(snippets(COLORS.cheese, COLORS.rind, COLORS.butter, COLORS.brick), 400, 90, 1.2),
]);

/** Wire from the drawer, cold and then red-hot: a colder one is taken away for a warmer one. */
const coil = (fill: string, light: string) => cutout(() => {
  const bends = Array.from({ length: 15 }, (_, i) => `${i * 30 - 210},${i % 2 ? 17 : -13}`).join(" ");
  return [pen(`-236,-14 ${bends} 236,-14`, 13, "#2D2320"), pen(`-236,-16 ${bends} 236,-16`, 8, fill), pen(`-236,-18 ${bends} 236,-18`, 2.4, light)];
}, { lift: 3 });
const COILS = [coil("#8D8782", "#B5AFA8"), coil("#B9442C", "#DE7A2A"), coil("#E2622C", "#F6BE34")] as const;

const WHEEL = cutout(() => [
  // Somebody has to hold it.
  cut("-300,26! -120,16! -116,62! -300,70!", "#B07C48", { paper: "wood", lift: 2, stray: 0.7 }),
  cut("-190,-2! 194,-8! 186,62 140,134 64,178 -20,184 -104,158 -164,92", "#A5541C", { lift: 2.4, stray: 1.4 }),
  cut("-172,-3! 176,-8! 168,56 124,120 56,160 -18,166 -94,142 -148,82", "#EDB02C", {
    lift: 1.4, stray: 1.2,
    holes: [oval(96, 46, 17, 15), oval(58, 104, 11), oval(136, 24, 7), oval(-120, 58, 12, 14), oval(26, 132, 9, 8)].join(""),
  }),
  cut("-184,-12! 190,-20! 192,4! 152,14 120,6 86,20 52,8 20,24 -20,8 -70,22 -112,8 -150,18 -186,8!", COLORS.butter, { lift: 1.6 }),
  ...pin(-150, 42, 7),
], { lift: 5, coarse: 0.8 });

/** The slide, one cut-out for each length it has: whoever moves this swaps them. */
const POINTS = ["0,-12", "-12,28", "-46,92", "-40,156", "6,206", "76,230", "146,224", "204,194"];
const WIDE = 104;
const PATH = once(() => ribbon(POINTS.join(" "), WIDE, WIDE));
const tongue = (count: number) => {
  const points = POINTS.slice(0, count);
  const done = count === POINTS.length;
  return cutout(() => {
    const { form, on } = ribbon(points.join(" "), WIDE, WIDE);
    const speck = (share: number, aside: number, r: number) => {
      const [x, y] = on(share, aside);
      return oval(x, y, r, r * 0.9);
    };
    const along = (aside: number, ...shares: number[]) => shares.map((share) => on(share, aside).join(",")).join(" ");
    const [x, y] = on(1);
    // What is still rolled up gets smaller.
    const left = 70 - count * 5;
    const spiral = Array.from({ length: 11 }, (_, i) => {
      const [turn, far] = [2.2 + i * 1.05, left * (0.84 - i * 0.075)];
      return `${x + Math.cos(turn) * far},${y + Math.sin(turn) * far}`;
    }).join(" ");
    return [
      cut(form, "#FFD968", { stray: 1.1, holes: done ? [speck(0.36, 0.5, 8), speck(0.58, -0.5, 10), speck(0.74, 0.55, 6)].join("") : "" }),
      pen(along(-0.72, 0.12, 0.3, 0.44), 2.4, "#D79A2E"),
      pen(along(0.74, 0.5, 0.66, 0.86), 2.4, "#D79A2E"),
      ...(done
        ? [cut(`${along(0.96, 0.95)}! ${along(0.3, 1)} ${along(-0.96, 0.96)}! ${x + 46},${y + 24} ${x + 50},${y - 16} ${x + 18},${y - 50}`, COLORS.cheese, { lift: 1.6 })]
        : [cut(oval(x, y, left, left * 0.95), "#FFE08A", { lift: 2.6, stray: 0.8 }), pen(spiral, 3, "#B9791F")]),
    ];
  }, { lift: 5, coarse: 0.65 });
};
const TONGUES = [2, 3, 5, 6, 8].map(tongue);

const CORD = cutout(() => [thread("0,-150 -2,-70 0,0", 2.4, COLORS.cream), cut(oval(0, 6, 11, 14), COLORS.red, { lift: 1.6, stray: 0.6 })], { lift: 4 });

/** The mouse faces left. Its body stands on 0/0, its head sits on its neck. */
const BODY = cutout(() => [
  thread("20,-14 62,-2 84,-26 116,-24 132,-46", 5, COLORS.pink, 1),
  cut("-32,2! -38,-34 -24,-72 0,-86 24,-70 38,-32 32,3!", FUR, { stray: 1.3 }),
  cut("-26,1! -28,-28 -14,-54 4,-48 12,-22 8,2!", COLORS.cream, { paper: "squared", lift: 0.8 }),
  cut("-36,4 -30,-8 -8,-7 -2,5!", COLORS.pink, { lift: 1.2 }),
  cut("4,5 8,-8 30,-8 36,4!", COLORS.pink, { lift: 1.2 }),
], { lift: 4 });
const HEAD = cutout(() => [
  cut(oval(26, -58, 29, 31), FUR, { lift: 1.6 }),
  cut(oval(27, -56, 18, 20), COLORS.pink, { lift: 0.7 }),
  cut("-74,-14 -44,-36 -12,-54 22,-46 36,-18 20,6 -20,10 -58,2", FUR, { lift: 1.8, stray: 1.2 }),
  cut(oval(-22, -62, 24, 27), "#B3AAA2", { lift: 1.8 }),
  cut(oval(-23, -60, 14, 17), COLORS.pink, { lift: 0.7 }),
  cut(oval(-74, -13, 8, 7), COLORS.red, { lift: 1.4, stray: 0.5 }),
  cut(oval(-32, -24, 9, 10), "#FBF3DF", { lift: 0.8, stray: 0.4 }),
  cut(oval(-35, -23, 5), COLORS.dark, { lift: 0.4, stray: 0.3 }),
  ...alike(...["-58,-2 -84,8 -102,8", "-54,2 -76,18 -92,22"].map((whisker) => [thread(whisker, 1.5, COLORS.cream, 1)])),
], { lift: 5 });
const MOUTH = cutout(() => [cut("-14,-6! 12,-8! 8,8 -4,13 -13,6", "#5A1F1A", { lift: 0.4 }), cut("-10,-7! -2,-8! -3,3! -9,3!", COLORS.cream, { lift: 0.6, stray: 0.4 })], { lift: 0.4 });
const PAW = cutout(() => [cut("-10,-8 0,-12 46,-9 54,0 46,9 0,11 -10,8", "#B3AAA2"), cut("42,-10 58,-9 62,2 54,11 42,9!", COLORS.pink, { lift: 0.8 })], { lift: 4 });
const MOUSE = [BODY, HEAD, MOUTH, PAW];

/** `x`, `y` is where its feet are; each arm has a turn of its own. */
function mouse(p: Picture, x: number, y: number, turn: number, scale: number, { nod = 0, arms = [2.6, 2.2] as readonly [number, number], cries = false }) {
  p.push(x, y, turn, scale);
  p.sprite(PAW, 3, -11, 1, arms[1]);
  p.sprite(BODY, 0, 0);
  p.push(-1, -15, nod);
  p.sprite(HEAD, 0, 0);
  if (cries) p.sprite(MOUTH, -7, -0.4);
  p.pop();
  p.sprite(PAW, -4, -11, 1, arms[0]);
  p.pop();
}

const SLAB = cutout(() => [
  cut("-252,-168! 250,-186! 262,150! 240,176! -244,182!", COLORS.rind, { stray: 1.3 }),
  cut("-238,-156! 238,-172! 246,146! 226,160! -230,166!", COLORS.cheese, {
    lift: 1.2, stray: 1.4,
    holes: [oval(-206, -120, 15, 17), oval(216, -128, 13), oval(-204, 126, 17, 15), oval(208, 118, 20, 18), oval(-128, 146, 9), oval(120, -156, 9, 8)].join(""),
  }),
], { lift: 4, coarse: 0.6 });
/** On a slice of the wheel; somebody looks over its edge and thinks nobody sees. */
const NIBBLED: Ending = {
  props: [SLAB, ...MOUSE],
  home: { ...HOME, x: 0, y: -2, scale: 1.1, turn: 0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const peek = easeOut(ramp(since, LAID + 0.3, LAID + 0.5)) - 0.35 * hump(ramp(since, LAID + 0.45, LAID + 0.75));
    if (peek > 0) mouse(p, 24, lerp(-8, -28, peek), 0.08, 1.15, { nod: 0.1 + Math.sin(m.t * 17) * 0.05, arms: [2.1, 1.9] });
    const u = easeOut(ramp(since, 0, LAID - 0.12));
    p.sprite(SLAB, 0, lerp(m.view.halfHeight + 60, -1, u) - 2.5 * hump(ramp(since, 0.2, LAID)), 1, 0.03 - (1 - u) * 0.2);
  },
  over: () => {},
};
const ENDINGS = [NIBBLED, PAPERED, NIBBLED, CLOTHS[0]];
const [, , , HOLDER] = HANDS;

/** The top of the wheel, and where the slide goes over it. */
const TOP = -37;
const START = -18;
const EVERY = 0.36;
const SLIDE = 0.44;
const onSlide = (share: number) => {
  const [x, y] = PATH().on(clamp(share));
  return { x: START + x / 5, y: TOP + y / 5 };
};

export const melt: Scene = {
  id: "melt",
  cue: 1.4,
  beat: 0,
  reveal: 2.05,
  props: [...COILS, WHEEL, ...TONGUES, CORD, ...MOUSE, HOLDER.palm, HOLDER.fist],
  endings: ENDINGS,
  look: () => ({ mood: "ember", pattern: "plain", set: GRILL }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const wobble = rnd(4) * 6;
    const drift = between(rnd(5), -3, 3);
    return (p, m) => {
      const { t, r, turn } = m;
      const { halfHeight, halfWidth } = m.view;
      const n = m.drawn.length;

      const pull = hump(ramp(t, 0.5, 0.72));
      const hot = t < 0.62 ? 0 : t < 0.78 || Math.sin(t * 9 + wobble) > 0.86 ? 1 : 2;
      p.sprite(COILS[hot], 0, -54.5);
      p.sprite(CORD, 38, -29 + pull * 5, 1, Math.sin(t * 5) * 0.06);

      const wheelIn = easeOut(ramp(t, 0.16, 0.4));
      const wheelX = 2 - (1 - wheelIn) * 110;
      const shudder = t > 0.7 && t < 1.2 ? Math.sin(t * 60) * 0.4 : 0;
      p.sprite(WHEEL, wheelX + shudder, TOP, 1, -0.02 - 0.05 * hump(ramp(t, 0.34, 0.56)));

      // It comes in jerks, like all that is stuck and then isn't.
      const long = [0.78, 0.9, 1, 1.08, 1.18].filter((at) => t >= at).length;
      if (long > 0) p.sprite(TONGUES[long - 1], START, TOP, 1, Math.sin(t * 3 + wobble) * 0.012);

      /** Dropped on the wheel, down the slide, and off its end. */
      const ride = (since: number) => {
        const drop = ramp(since, 0, 0.17);
        if (drop < 1) return { x: START + 3 - (1 - drop) * 6, y: lerp(-halfHeight - 14, TOP - 3, drop), turn: (1 - drop) * 2, share: 0 };
        const share = ramp(since, 0.17, 0.17 + SLIDE) ** 1.35;
        return { ...onSlide(share), turn: Math.sin(share * 9) * 0.3 - share * 0.5, share };
      };
      const off = 0.17 + SLIDE;
      const end = onSlide(1);
      for (let i = 0; i < 40; i++) {
        const since = t - 1 - i * EVERY;
        if (since < 0 || 1 + i * EVERY > turn - 0.05) break;
        if (since > off + 0.5) continue;
        const sprite = cast(i);
        if (since < off) {
          const { x, y, turn: turned } = ride(since);
          p.sprite(sprite, x, y, 0.88, turned);
        } else {
          const u = since - off;
          p.raised = 8;
          p.sprite(sprite, end.x + u * 105, end.y - u * 60 + u * u * 380, 0.88, -0.5 + u * 7);
          p.raised = 0;
        }
      }

      // The mouse goes last, though not because it wants to.
      const slips = r - 0.72;
      const stand = { x: 29, y: TOP - 1 };
      if (slips < 0) {
        const come = easeOut(ramp(t, 0.36, 0.5));
        const alarm = r > 0 ? 1 : t > 0.76 ? 0.6 : 0;
        const hop = t > 0.76 ? Math.abs(Math.sin(t * 8)) * 1.6 : 0;
        if (come > 0) {
          mouse(p, lerp(halfWidth + 22, stand.x, come), stand.y - hop + (r > 0 ? 0 : pull * 1.5), r > 0.5 ? -0.25 : 0.03, 0.98, {
            nod: t < 0.76 ? 0.5 - pull * 0.2 : -0.1 + Math.sin(t * 6) * 0.08,
            arms: t < 0.76 ? [-0.95 + pull * 0.35, 2.4] : [2.75 + Math.sin(t * 14) * 0.4 * alarm, -0.7 - Math.sin(t * 14) * 0.4 * alarm],
            cries: t > 0.76,
          });
        }
      }

      if (r >= 0) {
        handOver(p, m, ending, {
          below: { x: 10 + drift, y: 45, scale: 0.98, turn: 0.07 },
          come: 0.44,
          full: 1.58,
          hand: HOLDER,
          way: (i, place) => {
            const start = 0.06 + (i / n) * 0.52;
            const since = r - start;
            if (since < 0) return null;
            if (since < off) return { ...ride(since), scale: 0.95 };
            const u = (since - off) / 0.33;
            if (u >= 1) return settled(place, since - off - 0.33);
            return {
              x: lerp(end.x, place.x, u),
              y: lerp(end.y, place.y, u * u) - hump(u) * 11,
              scale: lerp(0.95, place.scale, u),
              turn: lerp(-0.5, place.turn, u) + hump(u) * 0.8,
              high: 9 * hump(u),
            };
          },
        });
      }
      if (slips >= 0 && slips < 1.1) {
        const to = easeIn(ramp(slips, 0, 0.16));
        if (to < 1) {
          mouse(p, lerp(stand.x, START + 5, to), stand.y - hump(to) * 7, -0.25 - to * 0.5, 0.98, { nod: -0.2, arms: [2.9, -0.9], cries: true });
        } else {
          const share = ramp(slips, 0.16, 0.5) ** 1.3;
          const u = Math.max(0, slips - 0.5);
          const at = onSlide(share);
          p.raised = 9 * Math.min(1, u * 6);
          mouse(p, at.x + u * 150, at.y + 6 - u * 120 + u * u * 330, easeInOut(share) * -0.9 - u * 5, 0.98, { nod: -0.2, arms: [2.9, -0.9], cries: true });
          p.raised = 0;
        }
      }
    };
  },
};
