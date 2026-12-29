import { cut, flat, oval, pen, pin, put, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, type Ending, LAID, endingOf, handOver } from "../endings";
import { between, clamp, easeIn, easeInOut, easeOut, hump, lerp, ramp, ring, shuffled } from "../motion";
import { HOME, PUFF, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { castOf } from "./kit";

/** A dragon folded like a concertina, who guards a hoard and can't breathe fire. It has brought matches. */

const STONE = "#B3ABBB";
const HILLS = cutout(() => [
  cut("-256,-452! 254,-458! 260,120! -254,120!", "#A79DB8", { lift: 2, stray: 1.4 }),
  tear("-230,-352 -190,-380 -130,-374 -100,-350 -140,-334 -210,-332", "#D6CFDD", 1.8, { lift: 1.4 }),
  tear("40,-300 84,-330 150,-326 190,-300 150,-280 70,-282", "#D6CFDD", 1.8, { lift: 1.4 }),
  tear("-256,-40! -150,-150 -90,-96 10,-190 110,-90 190,-140 258,-60! 258,140! -254,140!", "#8A7FA0", 2.4, { lift: 1.6 }),
  cut("-28,-152! 8,-190! 44,-156! 26,-160! 12,-140! -4,-158!", "#E5DFE8", { lift: 0.8 }),
  tear("-256,40! -140,4 0,36 130,0 258,34! 258,180! -254,180!", "#726788", 2.4, { lift: 1.6 }),
  ...[-206, -174, 196, 224].map((x, i) => cut(`${x - 16},46! ${x + 1},${-24 - (i % 2) * 14}! ${x + 17},45!`, "#51496A", { lift: 1.4 })),
  tear("-258,116! -120,92 40,118 258,98! 264,452! -258,458!", "#5D536F", 2.6, { lift: 2 }),
  ...["-200,190", "170,214", "-90,372", "206,384", "-214,330"].flatMap((place, i) => {
    const [x, y] = place.split(",").map(Number);
    return [cut(oval(x, y, 22 - (i % 3) * 4, 10), "#766B8A", { lift: 1.4 })];
  }),
  // What is left of those who came before.
  ...put([cut("-18,-34! 14,-36! 12,-4 40,6 44,22! -20,22!", COLORS.kraft, { lift: 1.6 }), cut("-22,18! 46,18! 46,28! -22,28!", COLORS.choc, { lift: 0.8 }), pen("-8,-18 8,-16", 2.4, COLORS.cream), pen("-8,-6 8,-5", 2.4, COLORS.cream)], 146, 330, 1, 16),
  ...put([cut("-7,-34! 7,-34! 3,44! -3,44!", COLORS.steel, { paper: "foil", lift: 1.4 }), cut("-24,-38! 24,-38! 24,-29! -24,-29!", COLORS.kraft, { lift: 1.4 }), cut("-5,-60! 5,-60! 5,-36! -5,-36!", COLORS.choc, { lift: 1.2 })], 206, 310, 1, 158),
  ...put(pencil(), -404, 60, 1, 100),
  ...put([cut("-64,-46! 60,-52! 66,44! -60,50!", COLORS.cream, { paper: "squared", lift: 1.4 }), pen("-36,16 -20,-14 0,-20 22,-30 40,-22 24,-12 44,-4 14,2 -4,22", 3), ...["-20,-26 -14,-40 -4,-28", "50,-16 58,-20", "52,-6 60,-6"].map((mark) => pen(mark, 2.4))], 404, -70, 1, 7),
  ...put(snippets("#3F7F7A", COLORS.cheese, "#2F6663", "#8A7FA0"), 396, 110, 1.2),
], { lift: 3 });

/** The tower with its top at 0/0, and somebody on duty. */
const TOWER = cutout(() => [
  cut("-70,4! -70,-30! -44,-30! -44,-8! -16,-9! -16,-32! 13,-32! 14,-8! 42,-8! 42,-31! 69,-30! 70,30! 58,48! 62,470! -64,472! -58,48! -72,30!", STONE, { stray: 1.2 }),
  ...["-40,80", "8,120", "-30,190", "22,240", "-44,300", "14,350"].flatMap((place) => {
    const [x, y] = place.split(",").map(Number);
    return [cut(`${x},${y}! ${x + 30},${y - 1}! ${x + 31},${y + 14}! ${x},${y + 15}!`, "#A198AC", { lift: 0.4 })];
  }),
  cut("-14,64! -12,40 1,30 14,40 15,64!", "#4A4258", { lift: 0.4 }),
  ...put([cut("-18,-2! 18,-2! 18,46! 0,62! -18,46!", COLORS.brick, { lift: 1.6 }), cut("-12,32! 12,29! 1,12!", COLORS.cheese, { lift: 0.6 })], 0, 90),
], { lift: 6, coarse: 0.85 });
const KNIGHT = cutout(() => [
  cut("10,-46 34,-86 66,-78 50,-66 62,-54 36,-50 20,-36", COLORS.brick, { lift: 1.4 }),
  cut("-32,50! -30,-20 -18,-44 2,-50 24,-42 32,-18 34,50!", COLORS.steel, { paper: "foil", lift: 1.6 }),
  cut("-34,-18! 36,-22! 34,10! 2,22! -32,12!", "#A9AAAE", { paper: "foil", lift: 1.4 }),
  cut("-25,-9! 26,-12! 25,-3! -24,0!", COLORS.dark, { lift: 0.3 }),
  flat(oval(-9, -5, 3), COLORS.cream), flat(oval(11, -7, 3), COLORS.cream),
  ...pin(-32, -12, 4.5), ...pin(34, -14, 4.5),
], { lift: 4 });

const SKIN = "#3F7F7A";
const SHADE = "#2F6663";
const LIGHT = "#5C9A91";
/** Folds of its body, its back at the top. */
const FOLDS = [SKIN, SHADE].map((paper, i) => cutout(() => [
  cut("-20,-44! 2,-78! 21,-45!", i ? "#D9912F" : COLORS.cheese, { lift: 1 }),
  cut("-26,-48! 26,-46! 26,52! -26,50!", paper, { stray: 0.8 }),
  cut("-26,26! 26,28! 26,53! -26,51!", i ? "#D8B878" : COLORS.stick, { lift: 0.6 }),
], { lift: 6 }));
const HEAD = {
  /** Its neck is at 0/0, its nose to the left. */
  skull: cutout(() => [
    cut("-8,-56! 44,-118! 26,-40!", COLORS.cheese, { lift: 1.4 }), cut("-34,-62! -6,-116! 2,-52!", COLORS.butter, { lift: 1.6 }),
    ...["-134,-6! -126,18! -116,-4!", "-104,-4! -96,16! -86,-2!", "-74,-2! -67,14! -58,0!"].map((tooth) => cut(tooth, COLORS.cream, { lift: 0.8 })),
    cut("30,-24 6,-60 -40,-72 -84,-54 -128,-50 -160,-36 -164,-12 -144,2! -60,8! -10,34 32,32", SKIN, { lift: 2, stray: 1.6 }),
    cut("-158,-32 -126,-46 -86,-48 -96,-34 -130,-28", LIGHT, { lift: 0.6 }),
    pen("-150,-26 -144,-31 -138,-26", 4, SHADE),
    ...["6,-20 14,-16", "0,-4 8,0", "14,2 22,4"].map((scale) => pen(scale, 3, SHADE)),
    thread("-150,-10 -176,6 -186,30", 3, COLORS.brick, 1.6),
    cut(oval(-58, -58, 24, 24), "#FBF3DF", { lift: 1.6, stray: 0.8 }), cut(oval(-64, -54, 8.6), COLORS.dark, { lift: 0.5 }),
    cut("6,-44! 48,-66! 40,-34! 56,-18! 20,-8!", COLORS.brick, { lift: 1.4 }),
  ], { lift: 7 }),
  jaw: cutout(() => [cut("14,-14 -40,-6 -104,-6 -128,2 -116,20 -60,32 0,28 20,12", SHADE, { stray: 1.2 }), cut("-110,-4! -103,-20! -95,-5!", COLORS.cream, { lift: 0.8 }), cut("-34,34! -22,58! -8,32!", COLORS.brick, { lift: 1 }), ...pin(0, 8, 6)], { lift: 5 }),
  cheek: cutout(() => [cut("-52,-6 -36,-40 4,-48 40,-28 48,8 26,40 -16,46 -48,26", LIGHT, { lift: 2, stray: 1.4 }), pen("-20,-12 -8,-20 6,-16", 3, SHADE), pen("8,18 20,14 26,4", 3, SHADE)], { lift: 4 }),
  /** Not amused, straining and, for once, content. */
  lid: cutout(() => [cut("-84,-58! -76,-80 -56,-88 -36,-76 -32,-54!", SHADE, { lift: 1.2 })], { lift: 1 }),
  shut: cutout(() => [cut(oval(-58, -58, 26, 26), SKIN), pen("-78,-62 -60,-50 -40,-60", 6, "#1D4442"), pen("-80,-74 -58,-66 -38,-78", 4, "#1D4442")], { lift: 0.8 }),
  proud: cutout(() => [cut(oval(-58, -58, 26, 26), SKIN), pen("-78,-54 -58,-68 -38,-54", 6, "#1D4442")], { lift: 0.8 }),
};

/** A claw and the match in it, whose head is at 0/0. */
const MATCH = cutout(() => [
  cut("-7,8! 7,8! 9,190! -9,190!", COLORS.stick, { stray: 0.4 }),
  cut("-11,-2 0,-14 11,-2 10,14 -10,14", COLORS.dark, { lift: 1.6 }),
  cut("-40,172 -30,142 0,134 32,146 42,178 46,460! -46,460!", SKIN, { lift: 2 }),
  ...[-26, 0, 25].flatMap((x, i) => [cut(`${x - 13},150 ${x},134 ${x + 13},150 ${x + 10},186 ${x - 10},186`, i % 2 ? LIGHT : SKIN, { lift: 1.4 }), cut(`${x - 7},182! ${x + 7},182! ${x},202!`, COLORS.cheese, { lift: 1 })]),
], { lift: 7 });
const FLAMES = [4, -5].map((lean) => cutout(() => [
  cut(`-22,10 -26,-14 ${lean - 8},-34 ${lean},-72! 18,-36 26,-10 20,12 0,20`, "#DE7A2A", { lift: 1.6 }),
  cut(`-12,10 -14,-8 ${lean},-38! 14,-6 11,11 0,16`, COLORS.cheese, { lift: 1 }),
], { lift: 6 }));

const HOARD = cutout(() => [
  cut("-190,66! -150,10 -80,-30 0,-46 90,-26 160,14 196,68!", "#C48F2B", { lift: 2, stray: 1.6 }),
  ...Array.from({ length: 22 }, (_, i) => {
    const row = i < 10 ? 0 : i < 17 ? 1 : 2;
    const x = [i * 38 - 170, (i - 10) * 40 - 120, (i - 17) * 38 - 74][row] + ((i * 17) % 11);
    return cut(oval(x, 52 - row * 36 + ((i * 13) % 9), 20, 14, (i * 37) % 40 - 20), [COLORS.cheese, "#DFA63A", COLORS.butter][i % 3], { lift: 1.4 });
  }),
], { lift: 4 });

/** On the shield of the last one who tried. */
const SHIELD = cutout(() => [
  cut("-226,-176! 0,-196 224,-180! 226,-20 170,110 0,214 -176,112 -230,-20", COLORS.steel, { paper: "foil", stray: 1.4 }),
  cut("-206,-160! 0,-178! 0,14! -208,10!", COLORS.brick, { lift: 0.8 }), cut("0,-178! 204,-162! 205,10! 0,14!", COLORS.cream, { lift: 0.8 }),
  cut("-208,10! 0,14! 0,190! -160,98 -204,20", COLORS.cream, { lift: 0.8 }), cut("0,14! 205,10! 198,30 152,100 0,190!", COLORS.brick, { lift: 0.8 }),
  ...[[-196, -146], [194, -148], [-206, -6], [206, -8]].flatMap(([x, y]) => pin(x, y, 8)),
  pen("150,40 128,66 138,84", 3, COLORS.choc),
  ...tape(126, 70, 40, 56),
], { lift: 5, coarse: 0.8 });
const DEFENDED: Ending = {
  props: [SHIELD],
  home: { ...HOME, x: 1, y: -9, turn: 0.07 },
  under: (p, m, since) => {
    if (since < 0) return;
    // It has been lying about; it rolls in on its rim and falls over.
    const u = easeOut(ramp(since, 0, LAID - 0.12));
    p.raised = 9 * (1 - u);
    p.sprite(SHIELD, lerp(-m.view.halfWidth - 60, 0, u), lerp(30, -9, u), 1.02, (1 - u) * -2.2 + 0.05 + ring(since - LAID + 0.12, 22, 9) * 0.05);
    p.raised = 0;
  },
  over: () => undefined,
};
const ENDINGS = [DEFENDED, BOARDED];

/** One attempt: it breathes in, blows, coughs. */
const TRY = 0.7;
const FIRST = 0.48;
const SNEEZE = 0.3;
const LINKS = 11;

export const dragon: Scene = {
  id: "dragon",
  cue: 1.9,
  beat: 0,
  reveal: 2.2,
  props: [TOWER, KNIGHT, HOARD, ...FOLDS, ...Object.values(HEAD), MATCH, ...FLAMES, HANDS[2].palm, HANDS[2].fist],
  endings: ENDINGS,
  look: () => ({ mood: "cream", pattern: "plain", set: HILLS }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const side = rnd(3) < 0.5 ? -1 : 1;
    const heap = Array.from({ length: 9 }, (_, i) => {
      const row = i < 4 ? 0 : i < 7 ? 1 : 2;
      const inRow = i - [0, 4, 7][row];
      return { x: (inRow - ([4, 3, 2][row] - 1) / 2) * 14 + between(rnd(20 + i), -2, 2), y: 47 - row * 11 + between(rnd(40 + i), -2, 2), turn: between(rnd(60 + i), -0.6, 0.6), out: between(rnd(80 + i), -1, 1) };
    });
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const n = m.drawn.length;

      // How far it has breathed in, how hard it blows, and how it feels about that.
      const tried = r < 0 && t > FIRST ? ((t - FIRST) % TRY) / TRY : 0;
      const breath = r < 0 ? easeOut(ramp(tried, 0, 0.42)) * (1 - ramp(tried, 0.52, 0.6)) : easeOut(ramp(r, 0, 0.2)) * 1.6 * (1 - ramp(r, SNEEZE, SNEEZE + 0.08));
      const blow = r < 0 ? hump(ramp(tried, 0.52, 0.82)) : 1.7 * hump(ramp(r, SNEEZE, SNEEZE + 0.34));
      const cough = r < 0 && tried > 0.66 ? Math.sin(t * 46) * (1 - tried) * 2.4 : 0;
      const proud = r > 1.42;

      const comes = easeOut(ramp(t, 0.02, 0.4));
      const back = easeInOut(ramp(r, 0.62, 1.1));
      // Above the pan on a phone, beside it where there is room.
      const [aside, above] = halfWidth < 80 ? [27, -64] : [89, -26];
      const resting = { x: side * lerp(20, aside, back), y: lerp(-22, above, back) };
      const head = {
        x: lerp(side * (halfWidth + 50), resting.x, comes) + side * (breath * 7 - blow * 9) + cough,
        y: resting.y - breath * 8 + blow * 8 + Math.sin(t * 3) * 0.8 - (1 - comes) * 20,
        turn: side * (breath * 0.24 - blow * 0.2) + (proud ? Math.sin(t * 6) * 0.03 : 0),
      };

      const duck = r < 0 ? hump(ramp(tried, 0.5, 0.95)) * 9 : r < 0.25 ? 0 : 16 * easeOut(ramp(r, 0.25, 0.36)) * (1 - easeOut(ramp(r, 1.5, 1.7)));
      const tower = { x: side * -36, y: Math.max(-42, 24 - halfHeight) };
      p.sprite(KNIGHT, tower.x + side * 2, tower.y - 9 + duck + (1 - easeOut(ramp(t, 0.4, 0.55))) * 18, -side * 0.95, 0, 0.95);
      p.sprite(TOWER, tower.x, tower.y);

      // The body is one long strip, folded; it gets longer as it reaches out.
      const tail = { x: side * (halfWidth + 24), y: lerp(8, -18, back) };
      const knee = { x: head.x * 0.45 + side * (halfWidth + 24) * 0.55, y: head.y - 26 - breath * 8 };
      const on = (u: number) => ({ x: (1 - u) ** 2 * tail.x + 2 * u * (1 - u) * knee.x + u * u * (head.x + side * 2), y: (1 - u) ** 2 * tail.y + 2 * u * (1 - u) * knee.y + u * u * (head.y + 1) });
      for (let i = 0; i < LINKS; i++) {
        const [from, to] = [on(i / LINKS), on((i + 1) / LINKS)];
        const along = Math.hypot(to.x - from.x, to.y - from.y);
        const size = lerp(1.2, 0.8, i / (LINKS - 1)) * (1 + breath * 0.1 * Math.sin((i / LINKS) * Math.PI));
        const flip = side > 0 ? Math.PI : 0;
        p.sprite(FOLDS[i % 2], (from.x + to.x) / 2, (from.y + to.y) / 2, ((along + 2.4) / 10.4) * -side, Math.atan2(to.y - from.y, to.x - from.x) + flip, size);
      }

      if (r < 0.9) p.sprite(HOARD, 0, 47 + easeIn(ramp(r, 0.6, 0.9)) * 76, 1.08);
      heap.forEach((lying, i) => {
        const gone = (r - SNEEZE - 0.02 - (8 - i) * 0.008) / 0.3;
        if (gone >= 1) return;
        const u = Math.max(0, gone);
        const jolt = r < 0 ? Math.abs(cough) * 0.7 : 0;
        const drop = ramp(t, 0, 0.01);
        p.raised = u * 14;
        p.sprite(cast(i), lying.x + lying.out * u * 34 - side * u * 10, lying.y * drop - jolt - u * (halfHeight + lying.y + 14), 0.98, lying.turn + u * lying.out * 7);
        p.raised = 0;
      });

      drawHead(p, head, side, { breath, blow, eye: proud ? "proud" : blow > 0.2 || breath > 1 ? "shut" : "lid" });
      // All that comes of it.
      const smoke = (since: number, size: number, seconds: number) => {
        if (since <= 0 || since >= seconds) return;
        const u = since / seconds;
        for (let i = 0; i < 3; i++) {
          const grown = size * (0.5 + 0.5 * easeOut(u)) * (1 - i * 0.22) * (u > 0.75 ? 0.6 : 1);
          p.sprite(PUFF, head.x - side * (28 + easeOut(u) * (12 + i * 11) * size), head.y + 10 + i * 5 * size - u * 12, grown * side, u * side * (0.5 + i * 0.3), grown);
        }
      };
      if (r < 0) smoke(tried * TRY - 0.56 * TRY, 0.62, 0.28);
      else smoke(r - SNEEZE - 0.02, 1.5, 0.42);

      if (r < 0) return;
      const full = 1.42;
      handOver(p, m, ending, {
        full,
        below: { x: side * -4, y: 47, scale: 0.98, turn: side * -0.05 },
        come: 0.5,
        hand: HANDS[2],
        way: (i, place) => {
          // What goes up comes down, though not all of it.
          const start = 0.72 + (i / n) * 0.28;
          const u = clamp((r - start) / 0.38);
          if (u <= 0) return null;
          if (u >= 1) return settled(place, r - start - 0.38);
          return { ...place, x: lerp(place.x * 1.5, place.x, u), y: lerp(-halfHeight - 14, place.y, 0.35 * u + 0.65 * u * u), turn: place.turn + (1 - u) * (i % 2 ? 3 : -3), high: 8 * (1 - u) };
        },
      });
      const lights = easeOut(ramp(r, 1.36, 1.62)) + 0.06 * hump(ramp(r, 1.56, 1.76));
      if (lights > 0) {
        const at = { x: lerp(-70, -31, lights), y: lerp(halfHeight + 20, 28, lights) };
        p.sprite(MATCH, at.x, at.y, 1, 0.2);
        p.sprite(FLAMES[Math.round(t * 12) % 2], at.x - 0.4, at.y - 1.6, 0.92, 0.06);
      }
    };
  },
};

/** Its head with the neck at a place, looking away from `side`, where the rest of it is. */
function drawHead(p: Picture, { x, y, turn }: { x: number; y: number; turn: number }, side: number, { breath, blow, eye }: { breath: number; blow: number; eye: "lid" | "shut" | "proud" }) {
  p.push(x, y, turn, side * 1.12, 1.12);
  p.sprite(HEAD.jaw, -3.4, 5, 1, -Math.min(0.55, blow * 0.5) + (breath > 0.3 ? 0.04 : 0));
  p.sprite(HEAD.skull, 0, 0, 1, Math.min(0.2, blow * 0.14));
  p.sprite(HEAD[eye], 0, 0, 1, Math.min(0.2, blow * 0.14));
  if (breath > 0.25) p.sprite(HEAD.cheek, -7, 5, 0.7 + 0.3 * Math.min(1.5, breath));
  p.pop();
}
