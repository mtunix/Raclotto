import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { endingOf } from "../endings";
import { chance } from "../motion";
import { HOME, placeOf } from "../pan";
import { MOST_BLOBS, MOST_QUADS, Picture, SPRITE } from "../picture";
import { type Accent, type Answer, LONGEST, type View, endsAt, momentAt, revealAt } from "../scene";
import { type Sprite, piece } from "../sprite";
import { PROGRAMME, SCENES } from ".";

const drawing = (name: string): Drawing => [{ d: name }];
const POOL = Array.from({ length: 14 }, (_, i) => piece(drawing(`pool ${i}`)));
const SECRET = Array.from({ length: 12 }, (_, i) => piece(drawing(`drawn ${i}`)));
const PHONE: View = { halfWidth: 50, halfHeight: 108 };
const DESKTOP: View = { halfWidth: 124, halfHeight: 70 };
const VIEWS = [PHONE, DESKTOP];
const SEEDS = [1, 2, 3, 4];
const FRAME = 1 / 30;

interface Shown {
  art: string;
  x: number;
  y: number;
}

/** The ingredients in a picture, whichever way a scene shows them; its own props are none of them. */
function ingredientsIn(picture: Picture, { halfWidth, halfHeight }: View): Shown[] {
  const shown: Shown[] = [];
  for (let i = 0; i < picture.count; i++) {
    const sprite = picture.sprites[i];
    if (picture.kinds[i] !== SPRITE || !sprite) continue;
    const art = sprite.art[0].d;
    if (!art.startsWith("pool") && !art.startsWith("drawn")) continue;
    const g = i * 6;
    const { geometry, fills } = picture;
    const x = geometry[g];
    const y = geometry[g + 1];
    const area = Math.abs(geometry[g + 2] * geometry[g + 5] - geometry[g + 3] * geometry[g + 4]);
    const seen = fills[i] >>> 24 > 3 && area > 0.01;
    if (seen && Math.abs(x) < halfWidth + 10 && Math.abs(y) < halfHeight + 10) shown.push({ art, x, y });
  }
  return shown;
}

function played(id: string, seed: number, view: View, pool: readonly Sprite[], drawn: readonly Sprite[], accent: Accent = "none", at = 0) {
  const scene = SCENES.find((scene) => scene.id === id)!;
  const draw = scene.stage(chance(seed), pool);
  const picture = new Picture();
  const answer: Answer = { at, drawn, accent };
  return {
    scene,
    end: endsAt(scene, at, accent),
    at(t: number, answered = true) {
      picture.clear();
      draw(picture, momentAt(scene, t, answered ? answer : null, view));
      return picture;
    },
  };
}

function total(numbers: Float32Array, count: number): number {
  let sum = 0;
  for (let i = 0; i < count; i++) sum += numbers[i];
  return sum;
}

const ids = SCENES.map(({ id }) => id);
const names = (sprites: readonly Sprite[]) => sprites.map(({ art }) => art[0].d).sort();

describe.each(ids)("%s", (id) => {
  it("shows only the pool before the pan is known, however long that takes", () => {
    for (const view of VIEWS) {
      for (const seed of SEEDS) {
        const scene = played(id, seed, view, POOL, SECRET);
        const shown = new Set<string>();
        for (let t = 0; t < 5.5; t += 0.11) ingredientsIn(scene.at(t, false), view).forEach(({ art }) => shown.add(art));

        expect([...shown].filter((art) => !art.startsWith("pool"))).toEqual([]);
      }
    }
  });

  it("ends with exactly the drawn ingredients in the pan", () => {
    for (const view of VIEWS) {
      for (const count of [1, 2, 3, 4, 7, 12]) {
        for (const accent of ["none", "gold"] as const) {
          for (const at of [0, 5.3]) {
            const drawn = SECRET.slice(0, count);
            const scene = played(id, count, view, POOL, drawn, accent, at);
            const shown = ingredientsIn(scene.at(scene.end), view);
            const { endings } = scene.scene;
            const home = endings ? endingOf(chance(count), endings).home : HOME;

            expect(shown.map(({ art }) => art).sort(), `${count} ${accent} ${at}`).toEqual(names(drawn));
            shown.forEach(({ art, x, y }) => {
              const place = placeOf(home, SECRET.findIndex((sprite) => sprite.art[0].d === art), count);
              expect(Math.hypot(x - place.x, y - place.y), `${art} of ${count}`).toBeLessThan(3);
            });
          }
        }
      }
    }
  });

  it("ends the same way when the drawn ones are of the pool", () => {
    const drawn = POOL.slice(3, 7);
    for (const seed of SEEDS) {
      const scene = played(id, seed, PHONE, POOL, drawn);

      expect(ingredientsIn(scene.at(scene.end), PHONE).map(({ art }) => art).sort()).toEqual(names(drawn));
    }
  });

  it("plays with a single ingredient on offer, and with one drawn twice", () => {
    const [only] = POOL;
    const scene = played(id, 1, PHONE, [only], [only, only]);
    for (let t = 0; t < scene.end; t += 0.1) scene.at(t);

    expect(ingredientsIn(scene.at(scene.end), PHONE)).toHaveLength(2);
  });

  it("draws nothing broken, and no more than fits", () => {
    const broken: string[] = [];
    let mostQuads = 0;
    let mostBlobs = 0;
    for (const view of VIEWS) {
      for (const seed of SEEDS) {
        const scene = played(id, seed, view, POOL, SECRET, "gold", 2.9);
        for (let t = 0; t <= scene.end + 0.3; t += 0.083) {
          const { count, blobCount, geometry, blobs } = scene.at(t);
          // Summed up, as a single number that is none makes the sum none.
          const sum = total(geometry, count * 6) + total(blobs, blobCount * 7);
          if (!Number.isFinite(sum)) broken.push(`${seed} at ${t.toFixed(2)}`);
          mostQuads = Math.max(mostQuads, count);
          mostBlobs = Math.max(mostBlobs, blobCount);
        }
      }
    }

    expect(broken).toEqual([]);
    expect(mostQuads).toBeLessThan(MOST_QUADS);
    expect(mostBlobs).toBeLessThan(MOST_BLOBS);
  });

  it("leaves no drawn ingredient jumping about on its way", () => {
    const jumps: string[] = [];
    for (const seed of SEEDS) {
      const drawn = SECRET.slice(0, 5);
      const scene = played(id, seed, PHONE, POOL, drawn);
      let before = new Map<string, Shown>();
      for (let t = scene.scene.cue; t <= scene.end; t += FRAME) {
        const shown = ingredientsIn(scene.at(t), PHONE).filter(({ art }) => art.startsWith("drawn"));
        // One seen several times is still in a blur, as on the turning wheel.
        const single = shown.filter(({ art }) => shown.filter((other) => other.art === art).length === 1);
        const now = new Map(single.map((one) => [one.art, one]));
        now.forEach((one, art) => {
          const last = before.get(art);
          if (last && Math.hypot(one.x - last.x, one.y - last.y) > 34) jumps.push(`${art} at ${t.toFixed(2)}, seed ${seed}`);
        });
        before = now;
      }
    }

    expect(jumps).toEqual([]);
  });

  it("differs from seed to seed", () => {
    const looks = SEEDS.map((seed) => {
      const scene = played(id, seed, PHONE, POOL, SECRET);
      return JSON.stringify([0.8, 1.2, 1.6].map((t) => {
        const { count, geometry, fills, sprites } = scene.at(t);
        return [[...geometry.subarray(0, count * 6)], [...fills.subarray(0, count)], sprites.slice(0, count).map((sprite) => sprite?.art[0].d)];
      }));
    });

    expect(new Set(looks).size).toBe(SEEDS.length);
  });

  it("keeps to its time", () => {
    const scene = SCENES.find((scene) => scene.id === id)!;
    const surprise = PROGRAMME.surprises.includes(scene);
    const quick = endsAt(scene, 0.1, "none");

    expect(quick).toBeGreaterThanOrEqual(2.5);
    expect(quick).toBeLessThanOrEqual(surprise ? LONGEST : 3.5);
    for (let at = 0; at < 9; at += 0.11) {
      expect(endsAt(scene, at, "gold") - at).toBeLessThanOrEqual(LONGEST + 1e-6);
      expect(revealAt(scene, at)).toBeGreaterThanOrEqual(at - 1e-6);
    }
  });
});
