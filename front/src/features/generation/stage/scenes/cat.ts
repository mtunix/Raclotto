import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, once, oval, pen, pin, put, tape } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CLOTHS, endingOf } from "../endings";
import { type Chance, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, shuffled } from "../motion";
import { type Pose, poseBetween, servePan, settled } from "../pan";
import { COLORS, pencil, snippets } from "../props";
import { CAT_ARM, COATS, DOG, FIST, PALM, catHead, catTail, coatSprites, dachshund, handed, limb } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { castOf } from "./kit";

/** The cat looks at the things on the shelf, looks at you, and pushes them off. */

/** Where things stand, and where the shelf ends, which they fall over. */
const SHELF = -4;
const EDGE = -34;
const STANDING = SHELF - 8.4;

const clock = once((): Drawing => [
  cut(oval(0, 0, 66, 64), COLORS.brick, { lift: 2.4, stray: 1.4 }),
  cut(oval(1, -1, 51, 50), COLORS.cream, { paper: "news", turn: 17, stray: 1.2 }),
  ...["0,-41 0,-33", "41,0 33,0", "0,40 0,33", "-40,0 -33,0"].map((hour) => pen(hour, 4)),
  ...["20,-36 18,-32", "35,-21 31,-18", "35,20 31,18", "20,35 18,31", "-20,35 -18,31", "-35,20 -31,18", "-35,-20 -31,-18", "-20,-35 -18,-31"].map((hour) => pen(hour, 2)),
  ...put([cut("-4,6! 4,6! 2,-24! -3,-24!", COLORS.choc, { lift: 1.4, stray: 0.4 })], 0, 0, 1, 126),
  ...put([cut("-3,8! 3,8! 2,-36! -2,-36!", COLORS.choc, { lift: 1.4, stray: 0.4 })], 0, 0, 1, 12),
  ...pin(0, 0, 5),
]);

/** One wall, not quite straight, with a shelf cut from a box; `side` is where the things fall. */
const room = (side: 1 | -1) => {
  // The scene is drawn for one side; of this only the places are mirrored, as tape and print are not.
  const x = (at: number) => at * side;
  return cutout(() => [
    ...put([cut("-262,-450! 254,-456! 258,428! -100,434! -262,427!", COLORS.sage, { lift: 2, stray: 1.4 })], 0, -8, 0.96, -1),
    ...Array.from({ length: 40 }, (_, i) => {
      const [across, down] = [(i % 5) * 96 - 196 + (Math.floor(i / 5) % 2) * 48, Math.floor(i / 5) * 98 - 372];
      return cut(`${across},${down - 7}! ${across + 5},${down}! ${across},${down + 7}! ${across - 4},${down + 1}!`, COLORS.cream, { lift: 0, opacity: 0.45, stray: 1.4 });
    }),
    ...tape(-244, 392, -40),
    ...tape(236, 386, 46),
    ...put(clock(), x(-152), -258, 0.88, 0),
    cut(side > 0 ? "-172,-20! 282,-31! 282,-3! -170,8!" : "-282,-20! 172,-31! 170,-3! -282,8!", COLORS.kraft, { paper: "card", lift: 3.4, stray: 1.4 }),
    cut(`${x(-110)},7! ${x(-84)},6! ${x(-92)},54! ${x(-102)},55!`, COLORS.kraft, { lift: 2 }),
    cut(`${x(150)},0! ${x(176)},-1! ${x(168)},48! ${x(158)},49!`, COLORS.kraft, { lift: 2 }),
    ...tape(x(248), -14, 86, 60),
    ...put(pencil(), 130, 470, 1, 3),
    ...put(snippets(COLORS.cheese, COLORS.brick, COLORS.ginger, COLORS.blue), -90, 468, 1),
    // Only a wide screen shows the rest of the table.
    ...put(pencil(), 430, -80, 1, 74),
    ...put(snippets(COLORS.sage, COLORS.night, COLORS.ginger, COLORS.cream, COLORS.red), -430, 170, 1.2),
  ]);
};
const ROOMS = { left: room(1), right: room(-1) };

/** The coat of the paw that comes back at the end, if one does. */
const castBy = (rnd: Chance) => {
  const ending = endingOf(rnd, ENDINGS);
  return { ending, coat: COATS[CLOTHS.indexOf(ending)] ?? pick(rnd(3), COATS) };
};
const ENDINGS = [...CLOTHS, BOARDED];
const sideOf = (rnd: Chance) => (rnd(4) < 0.5 ? -1 : 1);

export const cat: Scene = {
  id: "cat",
  cue: 1.95,
  beat: 0.7,
  reveal: 2.1,
  props: (rnd) => [...coatSprites(castBy(rnd).coat), ...Object.values(DOG), PALM, FIST],
  endings: ENDINGS,
  look: (rnd) => ({ mood: "cream", pattern: "plain", set: sideOf(rnd) > 0 ? ROOMS.left : ROOMS.right }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const { ending, coat } = castBy(rnd);
    const side = sideOf(rnd);
    const places = [-24, -4, 16];
    const knocks = [0.92, 1.5];
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const n = m.drawn.length;
      const gap = Math.min(15, 60 / Math.max(1, n - 1));

      // Where the paw is, by its pads: it feels its way, taps, and at last clears the shelf.
      const rest = 34;
      const far = 47;
      const tease = t > 1.7 && r < 0 ? hump(clamp(((t - 1.95) / 0.7 + 1) % 1)) : 0;
      const push = (at: number) => lerp(far, EDGE + 7, easeInOut(ramp(at, 0.3, 1.18)));
      let pads = rest;
      let dip = 0;
      if (r < 0) {
        knocks.forEach((at, i) => {
          const u = ramp(t, at - 0.2, at + 0.32);
          if (u > 0 && u < 1) pads = lerp(rest, places[i] - 2 - easeOut(ramp(t, at, at + 0.1)) * 12, u < 0.38 ? easeInOut(u / 0.38) : u < 0.58 ? 1 : 1 - easeInOut((u - 0.58) / 0.42));
          dip += u > 0 && u < 1 ? hump(clamp(u * 2.4)) : 0;
        });
        if (tease > 0) pads = lerp(rest, places[2] + 5, tease);
      } else {
        pads = r < 0.3 ? lerp(rest, far, easeInOut(ramp(r, 0, 0.2))) : push(r);
        dip = r < 0.3 ? hump(ramp(r, 0, 0.25)) * 1.6 : 0;
      }

      const awake = easeOut(ramp(t, 0.3, 0.62)) + 0.08 * hump(ramp(t, 0.5, 0.75));
      const content = r > 1.15;
      const stare = r < 0 && t > 1.7 ? 1 - tease : 0;
      const sunk = (1 - awake) * 74;
      p.push(0, 0, 0, side, 1);
      if (awake > 0) {
        catTail(p, coat, 38, SHELF - 6 + sunk, Math.sin(t * 3.4) * 0.05 - 0.1, 0.42 + Math.sin(t * 3.4) * 0.12);
        p.sprite(coat.body, 24, SHELF - 21 + sunk, 0.8);
      }
      p.pop();
      p.push(0, 0, 0, side, 1);
      if (awake > 0) {
        catHead(p, coat, 21 + (stare > 0.5 ? -1 : 0), SHELF - 38 + sunk + dip * 0.8, content ? 0.1 : stare > 0.5 ? 0.06 : -0.09, 0.96, {
          lookX: stare > 0.5 ? 0 : clamp((pads - 40) / 34, -1, 0.4),
          lookY: stare > 0.5 ? 0 : 0.7,
          bored: !(r > 0 && r < 0.3),
          content,
        });
      }
      p.pop();

      const fall = (x: number, since: number) => ({ x: x - since * 34, y: STANDING + since * since * 300, turn: -since * 6 });
      if (r < 0.62) {
        places.forEach((x, i) => {
          const set = easeIn(ramp(t, 0.1 + i * 0.09, 0.3 + i * 0.09));
          const pushed = i < 2 ? t - knocks[i] : r >= 0 ? r - 0.02 : -1;
          let place = { x: i === 2 && tease > 0.5 ? x - (tease - 0.5) * 7 : x, y: STANDING - (1 - set) * (halfHeight + 30), turn: 0 };
          if (pushed > 0 && i < 2) {
            const slide = ramp(pushed, 0, 0.13);
            place = pushed < 0.13 ? { x: lerp(x, EDGE - 4, easeOut(slide)), y: STANDING, turn: -slide * 0.3 } : fall(EDGE - 4, pushed - 0.13);
          } else if (pushed > 0) {
            // The last one goes over the back of the shelf, to make room.
            place = { x: x + pushed * 60, y: STANDING - 40 * pushed + pushed * pushed * 420, turn: pushed * 7 };
          }
          p.raised = i < 2 && pushed > 0.13 ? 9 : 0;
          if (place.y < halfHeight + 20) p.sprite(cast(i), place.x * side, place.y, 1, place.turn * side);
        });
        p.raised = 0;
      }

      // Somebody else hopes.
      const come = lerp(74, 0, easeOut(ramp(t, 0.5, 0.95)));
      p.push(0, 0, 0, side, 1);
      dachshund(p, 27 + come, 55, 0.7, { step: come > 0 ? come : 0, wag: Math.sin(t * (r > 0 ? 22 : 11)), nod: r > 0.4 ? 0.42 : 0.2, tongue: t > 1.2 });
      p.pop();

      if (r > 1.16) ending.under(p, m, r - 1.2);
      if (r > 0.1) {
        const below: Pose = { x: side * -20, y: 46, scale: 0.92, turn: side * 0.12 };
        const come = easeOut(ramp(r, 0.1, 0.42)) + 0.05 * hump(ramp(r, 0.32, 0.55));
        const pose = poseBetween(poseBetween({ ...below, y: halfHeight + 45 }, below, come), ending.home, easeInOut(ramp(r, 1.45, 1.78)));
        handed(p, pose, easeIn(ramp(r, 1.8, 2.1)), () => {
          servePan(p, m, {
            pose,
            full: 1.62,
            way: (i, place) => {
              // In a row before the paw; whoever reaches the edge goes over it.
              const inRow = (at: number) => push(at) - 13 - (n - 1 - i) * gap;
              let over = 0.3;
              while (over < 1.2 && inRow(over) > EDGE - 1) over += 0.01;
              if (r < over) {
                const set = ramp(r, (i / n) * 0.05, 0.24 + (i / n) * 0.05) ** 2;
                return { x: inRow(r) * side, y: STANDING - (1 - set) * (halfHeight + 8) - (i % 2) * (gap < 9 ? 3 : 0), scale: 0.92, turn: Math.sin(i * 5) * 0.12 };
              }
              const u = (r - over) / 0.36;
              if (u >= 1) return settled(place, r - over - 0.36);
              return { x: lerp((EDGE - 1) * side, place.x, easeOut(u)), y: lerp(STANDING, place.y, u * u), scale: lerp(0.92, place.scale, u), turn: place.turn - (1 - u) * side * 0.4 - hump(u) * 1.6 * side, high: 9 * hump(u) };
            },
          });
        });
      }
      if (r < 1.2 && awake > 0) {
        p.push(0, 0, 0, side, 1);
        limb(p, coat.upper, coat.lower, { x: 13, y: SHELF - 24 + sunk }, { x: pads + 2, y: SHELF - 7 - dip * 3 + sunk }, CAT_ARM, 1);
        p.pop();
      }
      if (r > 1.62) ending.over(p, m, r - 1.62);
    };
  },
};
