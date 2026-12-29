import { cut, flat, oval, pen, pin, put, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CLOTHS, type Ending, LAID, endingOf } from "../endings";
import { TAU, between, clamp, cycle, easeIn, easeOut, hump, lerp, ramp, ring, shuffled } from "../motion";
import { HOME, type Pose, poseBetween, servePan, settled } from "../pan";
import { COLORS, pencil, snippets } from "../props";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { castOf } from "./kit";

/** Visitors on a paper plate take samples of the meadow, the cow among them. They return the pan; who flies home is another matter. */

const MEADOW = cutout(() => [
  cut("-256,-452! 254,-458! 260,60! -254,60!", "#1F4650", { lift: 2, stray: 1.4 }),
  // Stars are what holds the sky.
  ...["-212,-398", "-130,-330", "-60,-420", "36,-368", "128,-424", "206,-352", "-196,-250", "92,-272", "222,-228"].flatMap((place, i) => {
    const [x, y] = place.split(",").map(Number);
    return pin(x, y, 3.6 + (i % 3) * 1.4);
  }),
  tear("-256,-150! -170,-196 -60,-160 70,-206 180,-170 258,-192! 258,80! -254,80!", "#2A5A5C", 2.4, { lift: 1.4 }),
  tear("-256,-84! -130,-120 20,-92 150,-128 258,-96! 258,80! -254,80!", "#346A5C", 2.4, { lift: 1.4 }),
  // Somebody is still up.
  ...put([
    cut("-46,-34! 46,-36! 48,38! -46,38!", "#7A3630", { lift: 1.6 }),
    cut("-56,-30! -34,-66! 0,-84! 36,-68! 58,-32!", "#4A3230", { lift: 1.8 }),
    cut("-13,-22! 11,-23! 11,0! -13,1!", COLORS.cheese, { lift: 0.6 }),
    pen("-1,-22 -1,0", 2, "#4A3230"),
    cut("-16,12! 18,11! 18,38! -16,38!", "#5E2A26", { lift: 0.6 }),
  ], -172, -122, 1, -2),
  tear("-258,-40! -150,-62 -20,-40 120,-64 260,-44! 264,450! -258,456!", "#3F7758", 2.6, { lift: 2 }),
  cut("-256,130! -60,96 120,120 262,92! 262,142! 110,164 -70,142 -256,172!", "#4B8560", { lift: 0.6 }),
  cut("-256,262! -90,240 100,262 262,232! 263,290! 90,312 -90,292 -257,314!", "#4B8560", { lift: 0.6 }),
  ...[-236, -176, -116, 96, 156, 216].map((x, i) => cut(`${x},-88! ${x + 12},-91! ${x + 13 + (i % 2) * 3},-26! ${x + 1},-26!`, COLORS.stick, { lift: 1.6 })),
  cut("-256,-76! -96,-72! -96,-62! -256,-65!", COLORS.stick, { lift: 1.8 }),
  cut("88,-70! 258,-78! 258,-67! 88,-60!", COLORS.stick, { lift: 1.8 }),
  ...["-190,34", "-60,206", "150,60", "210,214", "-214,220", "40,350", "-120,372", "190,362"].flatMap((place, i) => {
    const [x, y] = place.split(",").map(Number);
    return put([cut("-14,12! -20,-14! -6,4! -2,-24! 5,3! 18,-16! 13,12!", i % 2 ? "#6A9E68" : "#5B9163", { lift: 1.2 })], x, y);
  }),
  ...put(pencil(), 408, 140, 1, 80),
  ...put(snippets("#3F7758", COLORS.cream, "#1F4650", COLORS.cheese), -404, -90, 1.2),
  ...put([cut(oval(0, 0, 52), COLORS.cream, { lift: 2 }), pen("-30,-6 0,-18 30,-8", 2, "#CDBFA8"), cut(oval(0, 0, 32), "#E9DBC0", { lift: 0.5 })], -404, 120),
], { lift: 3 });

/** Two paper plates, rim to rim; its hatch is just below 0/0. */
const SAUCER = cutout(() => [
  cut("-46,16! 46,14! 34,34! -36,35!", COLORS.steel, { paper: "foil" }),
  cut("-168,6 -110,-22 0,-34 110,-24 168,4 110,24 0,30 -110,26", "#DCCDB0", { lift: 2 }),
  cut("-172,-4 -120,-28 0,-42 118,-30 172,-6 116,10 0,16 -118,12", COLORS.cream, { lift: 1.8 }),
  ...Array.from({ length: 13 }, (_, i) => pen(`${-150 + i * 25},${-3 + Math.abs(i - 6) * 0.6} ${-132 + i * 22},${-15 + Math.abs(i - 6) * 1.6}`, 2, "#CDBFA8")),
  ...[COLORS.red, COLORS.cheese, COLORS.blue, COLORS.red, COLORS.cheese].map((color, i) => cut(oval(-112 + i * 56, 5 - Math.abs(i - 2) * -2.6 - 4, 9.5), color, { lift: 1.6 })),
  ...tape(118, -20, 14, 46),
], { lift: 9 });
const DOME = cutout(() => [cut("-72,-24! -66,-76 -34,-106 4,-114 42,-104 70,-72 74,-24!", "#9CC3C6", { lift: 1.4 }), pen("-48,-50 -42,-76 -22,-92", 4, "#DCEDEA")], { lift: 9 });
const LINE = cutout(() => [thread("0,-108 3,-400 -2,-760", 2, COLORS.cream, 0)], { lift: 9, coarse: 0.6 });
/** Its light: tracing paper, which it lets down like a blind. */
const BEAM = cutout(() => [cut("-34,0! 34,0! 128,500! -124,504!", "#F3E7A4", { opacity: 0.62, stray: 0.6 }), flat("M-34 0L-20 0L-70 500L-124 504Z", "#FFF9DC", 0.4)], { lift: 0, coarse: 0.6 });

const SPOT = "#3A2A26";
const COW = {
  body: cutout(() => [
    thread("104,-34 128,-20 122,20 132,38", 5, COLORS.cream, 1.6),
    cut("122,30! 142,32! 136,60! 122,54!", SPOT, { lift: 1.4 }),
    cut("-104,-40 -60,-54 30,-50 96,-52 116,-22 110,30 70,44 -60,46 -106,30", COLORS.cream, { stray: 1.6 }),
    cut("-60,-54! -14,-52! -4,-20 -28,2 -58,-12", SPOT, { lift: 0.5 }),
    cut("50,-50! 98,-50! 112,-24 82,-4 54,-16", SPOT, { lift: 0.5 }),
    cut("6,42! 14,14 44,12 58,43!", SPOT, { lift: 0.5 }),
    cut("52,40! 86,38! 80,60 60,60", COLORS.pink, { lift: 1 }),
  ], { lift: 5 }),
  leg: cutout(() => [cut("-11,-6! 11,-6! 10,46! -10,46!", COLORS.cream, { lift: 1.2 }), cut("-12,44! 12,43! 13,60! -13,60!", SPOT, { lift: 1.2 })], { lift: 3 }),
  head: cutout(() => [
    cut("-40,-26! -78,-34 -84,-20 -40,-4!", SPOT, { lift: 1.4 }),
    cut("38,-26! 74,-40 82,-26 40,-4!", COLORS.cream, { lift: 1.4 }),
    cut("-26,-44! -40,-72! -14,-52!", COLORS.stick, { lift: 1.2 }), cut("22,-46! 38,-72! 10,-52!", COLORS.stick, { lift: 1.2 }),
    cut("-42,-34 0,-54 40,-36 34,8 24,30 -26,30 -36,8", COLORS.cream, { lift: 1.8, stray: 1.2 }),
    cut("2,-54! 40,-38 36,-6 14,-2 4,-20", SPOT, { lift: 0.5 }),
    ...[-20, 21].flatMap((x) => [cut(oval(x, -16, 9, 9.6), "#FBF3DF", { lift: 0.8 }), cut(oval(x + 1, -17, 4.4), COLORS.dark, { lift: 0.4 })]),
  ], { lift: 6 }),
  /** Always busy. */
  snout: cutout(() => [cut("-36,2 -20,-14 20,-15 36,2 28,24 0,32 -28,24", COLORS.pink, { lift: 1.6 }), pen("-15,-1 -14,3", 6, "#A5604F"), pen("14,-2 15,2", 6, "#A5604F"), pen("-16,16 0,20 17,14", 3, "#A5604F"), pen("16,14 34,8 46,14", 2.6, "#7BA05F")], { lift: 2 }),
};

const GREEN = "#9DB95A";
const VISITOR = {
  body: cutout(() => [cut("-22,-2! 20,-3! 26,46 30,66! 6,62! 0,48! -8,64! -32,66! -26,44", "#C9C7BE", { paper: "foil" }), ...pin(0, 14, 5)], { lift: 4 }),
  arm: cutout(() => [cut("-6,-7! 6,-7! 7,-40 18,-54 6,-60 0,-52 -10,-60 -12,-46", GREEN, { lift: 1.6 }), ...pin(0, -2, 3.6)], { lift: 5 }),
  head: cutout(() => [
    thread("-16,-52 -24,-78 -20,-90", 3, GREEN, 1.6), thread("14,-53 24,-76 34,-84", 3, GREEN, 1.6),
    ...pin(-20, -92, 6), ...pin(36, -86, 6),
    cut("-54,-22 -36,-52 0,-60 38,-52 52,-22 30,12 0,24 -30,12", GREEN, { lift: 2, stray: 1.4 }),
    cut("-38,-26 -18,-28 -8,-8 -26,-2 -38,-12", COLORS.dark, { lift: 0.6 }), cut("36,-28 16,-28 8,-8 26,-2 38,-14", COLORS.dark, { lift: 0.6 }),
    flat(oval(-28, -19, 4, 3), "#F4F0DC"), flat(oval(22, -20, 4, 3), "#F4F0DC"),
    pen("-8,10 2,12 10,8", 2.6),
  ], { lift: 5 }),
};

/** Where corn was, until somebody landed. */
const CIRCLE = cutout(() => [
  tear("-232,-20 -190,-126 -80,-176 60,-180 190,-130 236,-10 196,120 70,176 -70,178 -194,122", "#C9B455", 2.6, { stray: 2 }),
  ...[0.84, 0.64, 0.42].map((s, i) => cut(oval(0, 0, 226 * s, 172 * s, i * 20), i % 2 ? "#C9B455" : "#A9953F", { lift: 0.5 })),
  ...Array.from({ length: 26 }, (_, i) => {
    const at = (i / 26) * TAU;
    const [c, s] = [Math.cos(at), Math.sin(at)];
    return pen(`${(c * 196).toFixed(1)},${(s * 148).toFixed(1)} ${(Math.cos(at + 0.14) * 206).toFixed(1)},${(Math.sin(at + 0.14) * 156).toFixed(1)}`, 3, "#8F7D30");
  }),
], { lift: 2, coarse: 0.8 });
const LANDED: Ending = {
  props: [CIRCLE],
  home: { ...HOME, x: -3, y: -6, turn: 0.04 },
  under: (p, _, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.12));
    p.raised = 7 * (1 - u);
    p.sprite(CIRCLE, lerp(-70, -2, u), lerp(100, -4, u), 1, (1 - u) * -0.9);
    p.raised = 0;
  },
  over: () => undefined,
};
const ENDINGS = [LANDED, CLOTHS[0], BOARDED];
const FLOOR = 34;

export const ufo: Scene = {
  id: "ufo",
  cue: 1.8,
  beat: 0,
  reveal: 2.15,
  props: [SAUCER, DOME, LINE, BEAM, ...Object.values(COW), ...Object.values(VISITOR)],
  endings: ENDINGS,
  look: () => ({ mood: "cream", pattern: "plain", set: MEADOW }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const side = rnd(3) < 0.5 ? -1 : 1;
    const guests = Array.from({ length: 5 }, (_, i) => ({ x: (i - 2) * 15 + between(rnd(10 + i), -4, 4), y: FLOOR + 6 + ((i * 7) % 3) * 9, start: 0.72 + ((i * 3) % 5) * 0.15, spin: between(rnd(30 + i), 1, 2.4) * (i % 2 ? 1 : -1) }));
    const cowX = side * -26;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const n = m.drawn.length;
      const high = Math.max(-66, 26 - halfHeight);

      // It hangs on a thread, and whoever holds that has a cold.
      const enter = easeOut(ramp(t, 0, 0.5));
      const off = easeIn(ramp(r, 1.5, 1.95));
      const calm = 1 - easeOut(ramp(r, 0, 0.3));
      const hiccup = ring(r - 0.12, 30, 5) * 1;
      const x = lerp(side * (halfWidth + 50), 0, enter) + Math.sin(t * 2.2) * 6 * enter * calm - off * side * (halfWidth + 60);
      const y = high - (1 - enter) * 14 + Math.sin(t * 3.4) * 1.6 + hiccup * 3 - off * 26;
      const tilt = (1 - enter) * side * -0.4 + Math.cos(t * 2.2) * 0.07 * calm + hiccup * 0.1 + off * side * 0.3;

      const lit = r < 0 ? easeOut(ramp(t, 0.5, 0.68)) : r < 0.4 ? 1 - ramp(r, 0.02, 0.16) : easeOut(ramp(r, 0.42, 0.56)) * (1 - easeIn(ramp(r, 1.36, 1.5)));
      const reach = (FLOOR + 14 - y) / 100;
      const beam = () => {
        if (lit > 0.03) p.sprite(BEAM, x, y + 6, 0.62 + 0.38 * lit, tilt * 0.3, reach * lit);
      };

      // What lay in the grass goes up, one after the other; new ones lie there soon after.
      const taken = (start: number) => {
        const u = (Math.min(t, m.turn) - start) / 0.56;
        const round = Math.max(0, Math.floor(u / 1.9));
        const at = cycle(u, 1.9);
        if (u >= 0 && at > 1 && at < 1.5) return null;
        const lies = u < 0 || at >= 1.5;
        // At the reveal there is no time left to do that nicely.
        return { up: (lies ? 0 : at) + Math.max(0, r) * 4, round: round + (u >= 0 && lies ? 1 : 0) };
      };
      guests.forEach((guest, i) => {
        const on = taken(guest.start);
        if (!on || on.up >= 1) return;
        const v = easeIn(on.up);
        p.raised = v * 9;
        p.sprite(cast(i + on.round * 5), lerp(guest.x, x, v), lerp(guest.y, y + 9, v), 0.92 - 0.3 * ramp(v, 0.7, 1), guest.spin * v * 2.2 + Math.sin(i * 5) * 0.4);
        p.raised = 0;
      });
      beam();

      // The cow looks up, and then it is a passenger.
      const lift = r < 0 ? ramp(t, 1.08, 1.74) : Math.max(ramp(m.turn, 1.08, 1.74), ramp(r, 0, 0.2));
      const aboard = lift >= 1;
      if (!aboard) {
        const v = easeIn(lift);
        const dangling = lift > 0 ? Math.sin(t * 22) * 0.35 : 0;
        const small = 1 - 0.35 * ramp(v, 0.6, 1);
        p.raised = v * 9;
        p.push(lerp(cowX, x, v), lerp(FLOOR - 16, y + 9, v), Math.sin(t * 9) * 0.16 * ramp(lift, 0.05, 0.3) + v * -0.5 * side, small * -side, small);
        [-15, -7, 11, 18].forEach((at, i) => p.sprite(COW.leg, at, 8, 1, dangling * (i % 2 ? 1 : -1)));
        p.sprite(COW.body, 0, 0);
        const looksUp = t > 0.62 ? -0.3 : 0;
        const [headX, headY] = t > 0.62 ? [-21, -13] : [-23, 1];
        p.push(headX, headY, looksUp);
        p.sprite(COW.head, 0, 0);
        p.sprite(COW.snout, Math.sin(t * 13) * 0.7, 3.6);
        p.pop();
        p.pop();
        p.raised = 0;
      }

      const saucer = () => {
        if (off >= 1) return;
        p.push(x, y, tilt);
        p.sprite(LINE, 0, 0);
        p.sprite(DOME, 0, 0);
        const left = r > 1.22;
        if (!left) {
          p.sprite(VISITOR.head, aboard ? side * -6.5 : Math.sin(t * 2) * 2, -10 - Math.abs(Math.sin(t * 7)) * 0.8, aboard ? 0.62 : 0.8, Math.sin(t * 4) * 0.1);
        }
        if (aboard) {
          p.push(left ? 0 : side * 5.5, left ? -13 : -10.5, Math.sin(t * 5) * 0.06, left ? 0.92 : 0.66);
          p.sprite(COW.head, 0, 0);
          p.sprite(COW.snout, Math.sin(t * 13) * 0.7, 3.6);
          p.pop();
        }
        p.sprite(SAUCER, 0, 0);
        p.pop();
      };
      if (r < 0.4) {
        saucer();
        return;
      }

      // The pan is let down to where it stays, and filled from above.
      ending.under(p, m, r - 0.4);
      const full = 1.42;
      const down = easeOut(ramp(r, 0.5, 0.86));
      const from: Pose = { x, y: y - 10, scale: 0.7, turn: 0.3 * side };
      const pose = poseBetween(from, ending.home, down);
      p.raised = 9 * (1 - down);
      if (down > 0) {
        servePan(p, m, {
          pose,
          full,
          way: (i, place) => {
            const start = 0.84 + (i / n) * 0.28;
            const u = clamp((r - start) / 0.27);
            if (r < start) return null;
            if (u >= 1) return settled(place, r - start - 0.27);
            return { x: lerp(x * 0.6, place.x, u), y: lerp(y + 7, place.y, u * u), scale: lerp(0.7, place.scale, u), turn: place.turn + (1 - u) * (i % 2 ? 2.4 : -2.4), high: 6 * (1 - u) };
          },
        });
      }
      p.raised = 0;
      if (r < 1.5) beam();
      saucer();
      ending.over(p, m, r - full);

      // Put out with the last of it. It takes this well.
      const out = ramp(r, 1.22, 1.52);
      if (out > 0) {
        const to = { x: 35, y: 48 };
        const waves = out >= 1 ? Math.sin((r - 1.5) * 24) * 0.5 : 1.4;
        p.raised = 12 * hump(out);
        p.push(lerp(x + 6, to.x, out), lerp(y + 8, to.y, out * out) - hump(out) * 10, (1 - out) * 5);
        p.sprite(VISITOR.arm, 4.4, 1, 1, 0.7 + waves);
        p.sprite(VISITOR.body, 0, 0);
        p.sprite(VISITOR.arm, -4.4, 1.4, -1, out < 1 ? -1.4 : 2.7);
        p.sprite(VISITOR.head, 0, -2.4, 0.92, out < 1 ? 0 : side * -0.12);
        p.pop();
        p.raised = 0;
      }
    };
  },
};
