import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, oval, pen, pin, put, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { type Ending, LAID, PAPERED, endingOf, handOver } from "../endings";
import { type Chance, between, clamp, easeIn, easeOut, hump, lerp, pick, ramp, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import { COLORS, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { type Sprite, cutout } from "../sprite";
import { castOf } from "./kit";

/** A quiet day at the beach, until two hands unroll a wave of cheese. Somebody has been waiting for one like it. */

const SAND = "#E4C893";
const WHITE = "#FBF5E6";
const towel = (x: number, y: number, degrees: number, color: string): Drawing => put([
  cut("-52,-34! 50,-36! 53,33! -50,36!", WHITE, { lift: 1.2 }),
  ...[-40, -14, 12, 38].map((stripe) => cut(`${stripe - 6},-35! ${stripe + 6},-35! ${stripe + 7},34! ${stripe - 5},35!`, color, { lift: 0.3 })),
], x, y, 1, degrees);

const BEACH = cutout(() => [
  cut("-256,-452! 254,-458! 260,20! -254,20!", "#CFE0DA", { lift: 2, stray: 1.4 }),
  cut(oval(-150, -330, 46, 45), COLORS.cheese, { lift: 2, stray: 1.4 }),
  tear("40,-352 96,-378 170,-370 214,-344 160,-328 76,-330", WHITE, 1.8, { lift: 1.4 }),
  ...["-40,-300", "-6,-318", "110,-280"].flatMap((place) => {
    const [x, y] = place.split(",").map(Number);
    return [pen(`${x - 18},${y - 6} ${x - 8},${y - 10} ${x},${y} ${x + 8},${y - 10} ${x + 18},${y - 7}`, 3, "#5F6E70")];
  }),
  tear("-256,-196! -140,-204 -20,-194 100,-206 258,-196! 258,20! -254,20!", "#5F8E9E", 2.4, { lift: 1.4 }),
  // A boat, folded from the weather report.
  ...put([cut("-34,-2! 34,-4! 22,16! -22,17!", COLORS.cream, { paper: "news", lift: 1.6 }), cut("-14,-2! 1,-36! 15,-3!", COLORS.cream, { paper: "news", lift: 1 })], 146, -182, 1, -5),
  tear("-256,-158! -150,-148 -30,-162 90,-148 258,-160! 258,20! -254,20!", COLORS.blue, 2.4, { lift: 1.4 }),
  tear("-256,-112! -130,-98 0,-116 130,-100 258,-114! 258,20! -254,20!", "#9DBDC0", 2.4, { lift: 1.4 }),
  tear("-256,-74! -120,-58 20,-78 150,-60 258,-76! 264,452! -258,458!", SAND, 2.6, { lift: 2 }),
  ...["-210,40", "-60,8", "90,300", "210,250", "-190,330", "10,392", "170,30"].flatMap((place, i) => {
    const [x, y] = place.split(",").map(Number);
    return [pen(`${x},${y} ${x + 16},${y - 5} ${x + 34 + (i % 3) * 6},${y + 1}`, 2.4, "#C9A768")];
  }),
  ...towel(-124, 100, -8, COLORS.blue),
  ...towel(-6, 176, 5, COLORS.brick),
  ...towel(118, 96, 11, COLORS.cheese),
  ...towel(138, 244, -6, COLORS.green),
  ...towel(-140, 266, 9, COLORS.pink),
  // Parasol, castle, and what floats ashore.
  ...put([cut("-4,-10! 4,-10! 6,178! -5,178!", COLORS.stick, { lift: 1.6 }), cut("-104,10 -78,-50 -10,-84 56,-62 100,2! 66,-10 34,2 0,-12 -34,4 -70,-6", WHITE, { lift: 2.4 }), cut("-104,10 -78,-50 -10,-84! -48,-40 -70,-6", COLORS.brick, { lift: 0.4 }), cut("-34,4! -30,-46 -10,-84! 18,-44 34,2! 0,-12", COLORS.brick, { lift: 0.4 }), cut("66,-10! 44,-56 -10,-84! 60,-62 100,2!", COLORS.brick, { lift: 0.4 })], -196, -70, 1, -9),
  ...put([cut("-40,30! -34,-6! -14,-8! -12,-26! 12,-27! 14,-8! 36,-8! 42,30!", "#CFAE72", { lift: 2 }), cut("0,-26! 1,-52! 20,-44! 3,-38!", COLORS.red, { lift: 1 }), cut("-6,30! -6,12 0,6 7,12 7,30!", "#A9874D", { lift: 0 })], 214, 60, 1, 0),
  ...put([cut("-22,-18! 22,-19! 17,22! -17,22!", COLORS.red, { lift: 1.8 }), pen("-22,-18 0,-44 22,-19", 3, WHITE)], 226, 352, 1, 14),
  ...put([cut("-12,-40! 12,-40! 14,40! -14,40!", "#8FB39A", { lift: 2 }), cut("-6,-62! 6,-62! 7,-40! -7,-40!", "#8FB39A", { lift: 1 }), cut("-6,-22! 7,-22! 6,28! -7,28!", COLORS.cream, { lift: 0.4 })], -408, 80, 1, 66),
  ...put(pencil(), 410, 20, 1, 98),
  ...put(snippets(COLORS.cheese, COLORS.blue, COLORS.cheese, SAND), 400, 190, 1.2),
], { lift: 3 });

/** A panel of the wave is so wide, on paper; its crest begins and ends in the trough. */
const PANEL = 104;
const panel = (paper: string, foam: string) => cutout(() => [
  cut("-54,52! -36,44 -14,14 14,-6 42,-2 56,20 46,40! 34,26 24,34 32,52 54,56! 55,760! -55,760!", paper, { lift: 1.6, stray: 0.8, holes: oval(-14, 88, 13, 12) + oval(24, 190, 19, 17) + oval(-26, 330, 15) + oval(20, 480, 18) }),
  cut("-50,48 -30,36 -10,10 14,-6 40,-2! 20,6 0,26 -20,50 -36,58", foam, { lift: 0.8 }),
  pen("-30,130 -8,120 14,132", 3, "#DFA32A"), pen("-6,268 16,258 36,270", 3, "#DFA32A"),
], { lift: 1, coarse: 0.55 });
const WAVE = [panel(COLORS.cheese, WHITE), panel("#F8BC36", "#F4EAD0")] as const;
const ROLL = cutout(() => [
  cut("-46,0! 46,0! 48,790! -48,790!", "#E3A422", { stray: 0.8 }),
  cut("-40,10! -14,10! -12,780! -40,780!", COLORS.cheese, { lift: 0 }),
  cut(oval(0, 0, 47, 17), COLORS.butter, { lift: 1 }),
  pen("-30,2 -20,-8 4,-11 28,-4 26,5 4,8 -14,4 -8,-3 8,-3 12,1", 3, "#C48A1C"),
], { lift: 10, coarse: 0.55 });

/** She stands on her board, whose middle is at 0/0, and looks to the left. */
const DRESS = "#7C6A93";
const GRANNY = {
  board: cutout(() => [cut("-128,-14 -96,-4 0,2 96,-3 124,-10 100,14 0,20 -96,14", WHITE, { lift: 2 }), cut("-120,-3 -20,7 90,4 112,-2 96,9 0,14 -96,8", COLORS.brick, { lift: 0.4 }), cut("60,14! 88,13! 82,42!", COLORS.night, { lift: 1 })], { lift: 5 }),
  body: cutout(() => [
    cut("-22,-44! -8,-44! -12,-14! -28,-14!", "#D9A184", { lift: 1 }), cut("12,-46! 26,-46! 34,-14! 20,-13!", "#D9A184", { lift: 1 }),
    // In slippers, naturally.
    cut("-46,-2 -40,-17 -14,-18 -10,-1!", COLORS.pink, { lift: 1.6 }), cut("0,0 8,-17 34,-17 38,0!", COLORS.pink, { lift: 1.6 }),
    cut("-30,-122 -8,-134 16,-130 32,-112 46,-42! 6,-34 -40,-44!", DRESS, { lift: 2, stray: 1.4 }),
    ...["-14,-104", "12,-110", "-2,-82", "24,-84", "-20,-62", "8,-58", "32,-58"].map((place) => cut(oval(Number(place.split(",")[0]), Number(place.split(",")[1]), 5.4), WHITE, { lift: 0.3 })),
  ], { lift: 5 }),
  head: cutout(() => [
    cut(oval(26, -46, 17, 16), "#D8D6D0", { lift: 1.4 }),
    cut("-32,-4 -30,-30 -10,-44 14,-42 30,-24 28,2 12,20 -12,22 -28,12", "#D9A184", { lift: 1.6, stray: 1.2 }),
    cut("-34,-16 -28,-42 -4,-54 24,-48 38,-24 32,6 24,4 20,-20 0,-32 -20,-28", "#D8D6D0", { lift: 1.4 }),
    cut("-36,-14! 14,-18! 13,-4 2,4 -8,-4 -12,-8! -18,4 -30,4", COLORS.dark, { lift: 1.2 }), pen("13,-13 26,-14", 3, COLORS.dark),
    pen("-24,8 -14,15 0,9", 3.4, "#8A3E30"),
    ...[-14, -5, 4, 13].map((x, i) => cut(oval(x, 23 + (i % 3 ? 3 : 0), 5), WHITE, { lift: 0.8 })),
  ], { lift: 6 }),
  arm: cutout(() => [cut("-9,-10! 9,-10! 10,20 8,46! -8,46!", DRESS, { lift: 1.6 }), cut("-7,42! 7,42! 9,62 0,72 -9,62", "#D9A184", { lift: 1.4 }), ...pin(0, -2, 3.6)], { lift: 6 }),
  bag: cutout(() => [pen("-18,2 -12,-20 10,-20 18,2", 4, "#7E2A1C"), cut("-32,0! 32,-1! 27,40! -28,41!", COLORS.brick, { lift: 1.8 }), cut("-34,-2! 34,-3! 26,16 0,20 -26,16", "#A33C22", { lift: 1 }), ...pin(0, 14, 5)], { lift: 6 }),
};

const TOWEL = cutout(() => [
  cut("-240,-168! 234,-178! 242,170! -234,180!", WHITE, { lift: 1, stray: 1.2 }),
  ...[-190, -112, -34, 44, 122, 200].map((x, i) => cut(`${x - 21},-174! ${x + 21},-175! ${x + 23},172! ${x - 19},173!`, i % 2 ? "#9DBDC0" : COLORS.blue, { lift: 0.4 })),
  ...Array.from({ length: 13 }, (_, i) => [thread(`-237,${-156 + i * 26} -254,${-154 + i * 26}`, 3, COLORS.cream, 1), thread(`239,${-164 + i * 26} 255,${-162 + i * 26}`, 3, COLORS.cream, 1)]).flat(),
], { lift: 4, coarse: 0.7 });
const GULL = {
  body: cutout(() => [
    pen("-4,30 -6,62 -22,64", 5, "#D9822B"), pen("16,30 18,60 3,63", 5, "#D9822B"),
    cut("-40,-14 -26,8 0,32 34,30 62,8 84,-6! 50,-14 20,-26 -14,-32", WHITE, { lift: 2, stray: 1.2 }),
    cut("-12,-16 24,-20 60,-4 100,-8! 66,12 22,16 -6,4", "#A9B4B8", { lift: 1.6 }), cut("66,-3! 100,-8! 74,8!", COLORS.night, { lift: 0.4 }),
  ], { lift: 4 }),
  head: cutout(() => [
    cut("14,34! -10,30! -22,6 -20,-16 0,-28 20,-18 24,4", WHITE, { lift: 1.8, stray: 1.2 }),
    cut("-18,-10! -56,2! -58,12! -44,9! -18,6!", "#E8952F", { lift: 1.4 }), pen("-20,-2 -44,4", 2.4, "#A85C16"),
    cut(oval(-4, -10, 6), COLORS.dark, { lift: 0.4 }), pen("-15,-22 2,-19", 4, COLORS.dark),
  ], { lift: 5 }),
  yarn: cutout(() => [thread("0,0 -9,24 7,52 0,80", 5, "#5E8FA0", 0.4)], { lift: 2 }),
};
/** On a towel. Somebody found a loose thread in it, and will not be reasoned with. */
const TUGGED: Ending = {
  props: [TOWEL, ...Object.values(GULL)],
  home: { ...HOME, x: 2, y: -9, turn: 0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.12));
    const over = hump(ramp(since, 0.18, LAID));
    p.raised = 8 * (1 - u);
    p.sprite(TOWEL, lerp(20, 1, u), lerp(-m.view.halfHeight - 50, -6, u) + over * 3, 1.02, -0.05 + (1 - u) * 0.4);
    p.raised = 0;
  },
  over: (p, m, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, 0.3));
    const x = lerp(m.view.halfWidth + 24, 36, u);
    const pulls = since > 0.34 ? 0.5 - 0.5 * Math.cos((since - 0.34) * 11) : 0;
    const y = 49 - Math.abs(Math.sin(u * 13)) * 1.8;
    const beak = { x: x - 18.6 + pulls * 5, y: y - 6.4 + pulls * 2.4 };
    if (since > 0.34) {
      const hem = { x: 15, y: 29 };
      const [across, down] = [beak.x - hem.x, beak.y - hem.y];
      p.sprite(GULL.yarn, hem.x, hem.y, 1.2 - pulls, -Math.atan2(across, down), Math.hypot(across, down) / 16);
    }
    p.sprite(GULL.body, x + pulls * 3, y, 1.1, pulls * 0.16);
    p.sprite(GULL.head, beak.x + 12.6, beak.y - 2.2, 1.1, pulls * 0.1 - (1 - u) * 0.3);
  },
};
const ENDINGS = [TUGGED, PAPERED];
/** Two for the roll, and one for the pan. */
const handsOf = (rnd: Chance) => pick(rnd(9), [[HANDS[2], HANDS[1], HANDS[3]], [HANDS[3], HANDS[2], HANDS[1]], [HANDS[1], HANDS[3], HANDS[2]]] as const);

const CREST = -30;

export const tsunami: Scene = {
  id: "tsunami",
  cue: 1.75,
  beat: 0,
  reveal: 2.1,
  props: (rnd) => [...WAVE, ROLL, ...Object.values(GRANNY), ...handsOf(rnd).flatMap(({ palm, fist, arm }) => [palm, fist, arm])],
  endings: ENDINGS,
  look: () => ({ mood: "cream", pattern: "plain", set: BEACH }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const hands = handsOf(rnd);
    // The wave comes from there.
    const side = rnd(3) < 0.5 ? -1 : 1;
    const guests = [[-124, 100], [-6, 176], [118, 96], [138, 244], [-140, 266]].map(([x, y], i) => ({ x: x / 5, y: y / 5, turn: between(rnd(20 + i), -0.5, 0.5), turns: between(rnd(30 + i), 0.45, 1.5) }));
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const n = m.drawn.length;
      const edge = halfWidth + 13;

      // It is pushed out a little, held back, pushed out again, until there is no holding it.
      const impatient = (at: number) => easeOut(ramp(at, 0.62, 0.95)) * (13 + 5 * Math.sin((at - 0.62) * 7));
      const rolled = r < 0 ? impatient(t) : lerp(impatient(m.turn), edge * 2 + 6, easeIn(ramp(r, 0, 0.46)) * 0.5 + ramp(r, 0, 0.46) * 0.5);
      const front = side * (edge - rolled);
      const swell = Math.sin(t * 8) * 1.2;

      guests.forEach((guest, i) => {
        // Under the wave there is no beach.
        if (r > 0 && side * (guest.x - front) > 4) return;
        const turning = hump(ramp(t % 2.4, guest.turns, guest.turns + 0.3));
        const nervous = t > 0.9 ? Math.sin(t * 30 + i * 2) * 0.05 : 0;
        const over = (t % 2.4 > guest.turns + 0.15 ? 1 : 0) + Math.floor(t / 2.4);
        p.raised = turning * 5;
        p.sprite(cast(i), guest.x, guest.y - turning * 4, over % 2 ? -0.96 : 0.96, guest.turn + nervous, 0.96);
        p.raised = 0;
      });

      const count = Math.ceil((edge * 2) / (PANEL / 5)) + 1;
      for (let i = 0; i < count; i++) {
        const x = side * (edge - i * (PANEL / 5));
        if (side * (x - front) < -PANEL / 10) break;
        p.sprite(WAVE[i % 2], x, CREST + (i % 2 ? 3 : 0) + swell * (i % 2 ? 1 : -1), -side, 0, 1);
      }

      // She came with it.
      const rides = r > 0.34 && r < 1.72;
      if (rides) {
        const near = easeOut(ramp(r, 0.34, 0.66));
        const off = easeIn(ramp(r, 1.24, 1.7));
        const x = lerp(side * (halfWidth + 40), side * 7, near) - side * off * (halfWidth + 50);
        const y = CREST - 1 + swell + Math.sin(r * 9) * 1.4;
        const lean = side * (0.1 * Math.sin(r * 7) - 0.06 - off * 0.1);
        const tips = easeOut(ramp(r, 0.6, 0.72)) * (1 - ramp(r, 1.22, 1.34));
        // All of her, on a low screen too.
        const size = Math.min(1.22, (halfHeight + CREST) / 41);
        p.push(x, y, lean, side * size, size);
        p.sprite(GRANNY.board, 0, 0);
        const wave = off > 0 ? 2.5 + Math.sin(r * 30) * 0.35 : -1.2 + Math.sin(r * 8) * 0.2;
        p.sprite(GRANNY.arm, 5.4, -22.5, 1, wave);
        p.sprite(GRANNY.body, 0, 0);
        const reach = 0.5 + tips * 0.9;
        p.sprite(GRANNY.head, -1.6, -28.5, 1.05, tips * -0.12);
        const [handX, handY] = [-5 - Math.sin(reach) * 13, -22 + Math.cos(reach) * 13];
        p.sprite(GRANNY.bag, handX, handY + 3, 0.94, tips * -2.4);
        p.sprite(GRANNY.arm, -5, -22, 1, reach);
        p.pop();
      }

      const gone = r > 0.5;
      if (!gone && t > 0.5) {
        p.push(front - side * 2, 0, side * (r < 0 ? Math.sin(t * 7) * 0.012 : 0.03));
        const grip = (aside: number, y: number, turn: number) => (part: Sprite) => p.sprite(part, side * aside, y, 0.78 * side, side * turn, 0.78);
        const [upper, lower] = [grip(-0.6, 6, 0.16), grip(1.4, 40, 0.1)];
        upper(hands[0].palm);
        lower(hands[1].palm);
        p.sprite(ROLL, 0, CREST - 9);
        for (const part of [hands[0].fist, hands[0].arm]) upper(part);
        for (const part of [hands[1].fist, hands[1].arm]) lower(part);
        p.pop();
      }

      if (r < 0) return;
      const bag = { x: -side * 12, y: CREST - 18 };
      const drops = (i: number) => 0.74 + (i / n) * 0.36;
      handOver(p, m, ending, {
        hand: hands[2],
        full: 1.44,
        below: { x: side * -9, y: 47, scale: 0.98, turn: side * 0.05 },
        come: 0.36,
        way: (i, place) => {
          const since = r - drops(i);
          if (since <= 0) return null;
          const u = clamp(since / 0.32);
          if (u >= 1) return settled(place, since - 0.32);
          return { x: lerp(bag.x, place.x, u), y: lerp(bag.y, place.y, 0.25 * u + 0.75 * u * u), scale: lerp(0.6, place.scale, clamp(u * 2)), turn: place.turn + (1 - u) * (i % 2 ? 2.6 : -2.6), high: 7 * (1 - u) };
        },
      });
    };
  },
};
