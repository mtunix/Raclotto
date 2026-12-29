import { endingOf } from "../endings";
import { chance } from "../motion";
import { Picture, SPRITE } from "../picture";
import { type View, endsAt, momentAt } from "../scene";
import { type Sprite, piece } from "../sprite";
import { SHRED, avalanche } from "./avalanche";
import { factory } from "./belt";
import { EGG, juggle } from "./juggle";
import { pinball } from "./pinball";
import { race } from "./race";
import { rocket } from "./rocket";
import { seesaw } from "./seesaw";
import { whirl } from "./whirl";

const POOL = Array.from({ length: 14 }, (_, i) => piece([{ d: `pool ${i}` }]));
const DRAWN = Array.from({ length: 4 }, (_, i) => piece([{ d: `drawn ${i}` }]));
const FOODS = new Set<Sprite>([...POOL, EGG, SHRED]);
const VIEWS: View[] = [{ halfWidth: 50, halfHeight: 108 }, { halfWidth: 124, halfHeight: 70 }, { halfWidth: 170, halfHeight: 70 }];
/** The pan has been full for at least so long when a scene ends. */
const HANDED_ON = 0.42;

it.each([avalanche, factory, juggle, pinball, race, rocket, seesaw, whirl].map((scene) => [scene.id, scene] as const))("leaves no food beside the finished pan in %s, whatever the ending", (_, scene) => {
  const seen = new Set<string>();
  const played = new Set<unknown>();
  const picture = new Picture();
  for (let i = 1; i <= 12; i++) {
    const seed = i * 7919;
    played.add(endingOf(chance(seed), scene.endings!));
    for (const view of VIEWS) {
      for (const accent of ["none", "gold"] as const) {
        const draw = scene.stage(chance(seed), POOL);
        const end = endsAt(scene, 0, accent);
        for (let t = endsAt(scene, 0, "none") - HANDED_ON; t <= end; t += 0.07) {
          picture.clear();
          draw(picture, momentAt(scene, t, { at: 0, drawn: DRAWN, accent }, view));
          for (let k = 0; k < picture.count; k++) {
            const sprite = picture.sprites[k];
            if (picture.kinds[k] !== SPRITE || !sprite || !FOODS.has(sprite)) continue;
            const [x, y] = picture.geometry.subarray(k * 6, k * 6 + 2);
            if (Math.abs(x) < view.halfWidth + 8 && Math.abs(y) < view.halfHeight + 8) seen.add(sprite === EGG ? "the egg" : sprite === SHRED ? "a shred" : sprite.art[0].d);
          }
        }
      }
    }
  }

  expect(played.size).toBe(scene.endings!.length);
  expect([...seen]).toEqual([]);
});
