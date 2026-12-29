import { FOODS } from "../../../../shared/ingredientArt/foods";
import { propsOf } from "../endings";
import { chance } from "../motion";
import { COMMON, SPECIAL } from "../pan";
import { SCENES } from "../scenes";
import { type Sprite, piece } from "../sprite";
import { SHEET } from "./atlas";
import { sizeOf } from "./easel";
import { Skyline } from "./skyline";

/** Pixels a stage unit on the widest phone, at the two pixels each way that the stage gives it. */
const PHONE = 8.8;

it.each(SCENES.map((scene) => [scene.id, scene] as const))("has room for all of %s, whatever the seed and the pan", (_, scene) => {
  const pool = FOODS.slice(0, 12).map(({ art }) => piece(art()));

  for (let seed = 1; seed <= 12; seed++) {
    const sheet = new Skyline(SHEET.width, SHEET.gap, SHEET.height);
    const wanted = new Set<Sprite>([...COMMON, ...propsOf(scene, chance(seed)), ...pool, ...Object.values(SPECIAL).flat()]);
    const refused = [...wanted].filter((sprite) => {
      const { width, height } = sizeOf(sprite, PHONE);
      const shadow = { width: 0.42 * sprite.width + 8, height: 0.42 * sprite.height + 8 };
      return !sheet.place(width, height) || (sprite.lift > 0 && !sheet.place(shadow.width, shadow.height));
    });
    expect(refused, `with seed ${seed}`).toHaveLength(0);
  }
});
