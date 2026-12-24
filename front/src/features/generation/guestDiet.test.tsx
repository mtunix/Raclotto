import { DEFAULT_DIET_PREFERENCES } from "../../model/diet";
import i18n from "../../i18n";
import { dietSentence } from "./guestDiet";

const say = (name: string, prefs: Partial<typeof DEFAULT_DIET_PREFERENCES>, language: "de" | "en") =>
  dietSentence(name, { ...DEFAULT_DIET_PREFERENCES, ...prefs }, i18n.getFixedT(language), language);

it("says what somebody eats and avoids, in both languages", () => {
  expect(say(" Oma ", { meat: true, nuts: false, egg: false }, "de")).toBe(
    "Oma isst Fleisch und Vegetarisches, aber keinen Fisch, und meidet Nüsse (auch Erdnüsse) und Ei.",
  );
  expect(say("", { vegetarian: false, fish: true }, "en")).toBe(
    "This person eats vegan food and fish, nothing else from animals, and avoids none of the seven allergens.",
  );
});

it("says what is stored, not what was ticked", () => {
  expect(say("Oma", { vegetarian: false, vegan: false }, "en")).toContain("only vegetarian food");
});
