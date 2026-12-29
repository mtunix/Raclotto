import { IngredientTrait, IngredientType } from "../../api/generated/model";
import type { Drawing } from "./drawing";
import * as animals from "./drawings/animals";
import * as fruit from "./drawings/fruit";
import { neutralFills, neutralSauces } from "./drawings/neutral";
import * as pantry from "./drawings/pantry";
import * as sauces from "./drawings/sauces";
import * as vegetables from "./drawings/vegetables";
import { drawingOf, type Pictured } from "./ingredientArt";

const { SAUCE } = IngredientType;
const VEGAN = { vegan: true };
const VEGETARIAN = { vegetarian: true };
const MEAT = { meat: true };
const FISH = { fish: true };

const ingredient = (name: string, its: Partial<Pictured>): Pictured => ({
    name, type: IngredientType.FILL, traits: [], meat: false, fish: false, vegetarian: false, vegan: false, allergens_checked: false, egg: false, nuts: false, shellfish: false, ...its,
});

const NAMES = new Map<Drawing, string>([
    ...Object.entries({ ...vegetables, ...fruit, ...animals, ...pantry, ...sauces }).map(([name, draw]) => [draw(), name] as const),
    ...[...neutralFills, ...neutralSauces].map((draw) => [draw(), "neutral"] as const),
]);
const shown = (name: string, its: Partial<Pictured>) => NAMES.get(drawingOf(ingredient(name, its)));

describe("the picture of an ingredient", () => {
    it.each([
        // What the demo and the tests put on the table
        ["Kartoffeln", VEGAN, "potato"],
        ["Potato", VEGETARIAN, "potato"],
        ["Raclettekäse", VEGETARIAN, "raclette"],
        ["Champignons", VEGAN, "mushroom"],
        ["Paprika", VEGAN, "pepper"],
        ["Mais", VEGAN, "corn"],
        ["Birne", VEGAN, "pear"],
        ["Speck", MEAT, "bacon"],
        ["Bacon", MEAT, "bacon"],
        ["Lachs", FISH, "salmon"],
        ["Wachteleier", VEGETARIAN, "quailEggs"],
        ["Walnüsse", VEGAN, "walnut"],
        ["Jalapeños", VEGAN, "jalapeno"],
        ["Cornichons", VEGAN, "gherkins"],
        ["Salami", MEAT, "salami"],
        ["Falafel", VEGAN, "falafel"],
        ["Spring onion", VEGAN, "springOnion"],
        ["Knoblauchsoße", { ...VEGETARIAN, type: SAUCE }, "garlicSauce"],
        ["Sweet Chili", { ...VEGAN, type: SAUCE }, "sweetChili"],
        ["Preiselbeeren", { ...VEGAN, type: SAUCE }, "cranberrySauce"],
        ["Kräuterbutter", { ...VEGETARIAN, type: SAUCE }, "herbButter"],
        ["Cocktailsoße", { ...VEGETARIAN, type: SAUCE }, "cocktailSauce"],
        ["Peanut sauce", { ...VEGAN, type: SAUCE }, "peanutSauce"],
        // Spellings and plurals
        ["  KAESE ", VEGETARIAN, "cheese"],
        ["Kase", VEGETARIAN, "cheese"],
        ["Kürbisse", VEGAN, "pumpkin"],
        ["Kuerbis", VEGAN, "pumpkin"],
        ["Knoblauch-Sauce", { ...VEGAN, type: SAUCE }, "garlicSauce"],
        ["Tomatoes", VEGAN, "tomato"],
        ["Jalapenos", VEGAN, "jalapeno"],
        // Compounds, and the words around a food
        ["Kirschtomaten", VEGAN, "cherryTomatoes"],
        ["Cherry tomatoes", VEGAN, "cherryTomatoes"],
        ["Bio-Kidney Bohnen", VEGAN, "kidneyBeans"],
        ["Hähnchenbrustfilet", MEAT, "chicken"],
        ["Käsewürfel", VEGETARIAN, "cheese"],
        ["Eier, hart gekocht", VEGETARIAN, "boiledEgg"],
        ["Käse (gerieben) 200 g", VEGETARIAN, "cheese"],
        ["Thunfisch in Öl", FISH, "tuna"],
        ["Brot mit Käse", VEGETARIAN, "bread"],
        ["Datteln im Speckmantel", MEAT, "baconDates"],
        ["Hähnchen in Sojasoße", MEAT, "chicken"],
        ["Käse mit roten Zwiebeln", VEGETARIAN, "cheese"],
        ["Eier aus Freilandhaltung", VEGETARIAN, "boiledEgg"],
        ["Omas Tomatendip", { ...VEGAN, type: SAUCE }, "redSauce"],
        // A colour it is given
        ["Paprika gelb", VEGAN, "pepperYellow"],
        ["Grüne Paprika", VEGAN, "pepperGreen"],
        ["Rote Zwiebeln", VEGAN, "redOnion"],
        // One word, two foods
        ["Peperoni", MEAT, "salami"],
        ["Peperoni", VEGAN, "pickledPepper"],
        // The slot for sauces decides between a food and the sauce of it
        ["Tomaten", { ...VEGAN, type: SAUCE }, "redSauce"],
        ["Honig", { ...VEGETARIAN, type: SAUCE }, "honey"],
    ])("shows %s %o as %s", (name, its, expected) => {
        expect(shown(name, its)).toBe(expected);
    });

    it.each([
        ["Reis", VEGAN, "rice"],
        ["Butternut", VEGAN, "butternut"],
        ["Erdnüsse", VEGAN, "peanut"],
        ["Erdnussbutter", VEGAN, "nutSpread"],
        ["Fleischtomate", VEGAN, "tomato"],
        ["Süßkartoffel", VEGAN, "sweetPotato"],
        ["Sweet potatoes", VEGAN, "sweetPotato"],
        ["Leberkäse", MEAT, "meatLoaf"],
        ["Kokosmilch", VEGAN, "coconut"],
        ["Eggplant", VEGAN, "eggplant"],
        ["Hering", FISH, "sardines"],
        ["Erdäpfel", VEGAN, "potato"],
        ["Kichererbsen", VEGAN, "chickpeas"],
        ["Eis", VEGETARIAN, "neutral"],
        ["Leipziger Allerlei", VEGETARIAN, "neutral"],
        ["Granatapfel", VEGAN, "pomegranate"],
        ["Kakaobutter", VEGAN, "neutral"],
        ["Käsekuchen", VEGETARIAN, "neutral"],
        ["Kartoffelsalat", VEGETARIAN, "neutral"],
        ["Eier-Salat", VEGETARIAN, "neutral"],
        ["Hafermilch", VEGETARIAN, "neutral"],
    ])("isn't fooled by the false friend %s %o: %s", (name, its, expected) => {
        expect(shown(name, its)).toBe(expected);
    });

    it.each([
        ["Salami", VEGAN],
        ["Salami", VEGETARIAN],
        ["Speck", VEGETARIAN],
        ["Lachs", VEGAN],
        ["Lachs", MEAT],
        ["Käse", VEGAN],
        ["Ei", VEGAN],
        ["Milch", VEGAN],
        ["Butter", VEGAN],
        ["Käsesoße", VEGAN],
        ["Leberkäse", VEGETARIAN],
        ["Kartoffeln", MEAT],
        ["Bohnen im Speckmantel", MEAT],
        ["Tomatensoße", MEAT],
        ["Käse", MEAT],
        ["Vegane Salami", MEAT],
        ["Räuchertofu", FISH],
        ["Potato", {}],
    ])("stays neutral when %s is flagged %o", (name, its) => {
        expect(shown(name, its)).toBe("neutral");
    });

    it.each([
        ["Vegane Salami", VEGAN, "veggieSausage"],
        ["Bratwurst (vegetarisch)", VEGETARIAN, "veggieSausage"],
        ["Veganer Käse", VEGAN, "plantCheese"],
        ["Vegane Butter", VEGAN, "plantButter"],
        ["Räuchertofu", VEGAN, "tofu"],
        ["Vegan bacon", VEGAN, "veggieStrips"],
        ["Tofuwurst", VEGAN, "veggieSausage"],
        ["Veganes Ei", VEGAN, "neutral"],
        ["Veganer Lachs", VEGAN, "neutral"],
    ])("gives %s %o a picture of its own: %s", (name, its, expected) => {
        expect(shown(name, its)).toBe(expected);
    });

    it.each(["", "Omas Geheimnis", "Käse und Schinken", "Zwiebeln, Knoblauch", "Kein Käse", "ohne Ei", "Soße", "Nürnberger"])("guesses nothing about %o", (name) => {
        expect(shown(name, VEGETARIAN)).toBe("neutral");
    });

    it("believes the label over the name", () => {
        expect(shown("Eier", { ...VEGETARIAN, egg: true, allergens_checked: true })).toBe("boiledEgg");
        expect(shown("Eier", { ...VEGETARIAN, egg: false, allergens_checked: true })).toBe("neutral");
        expect(shown("Garnelen", { ...FISH, shellfish: false, allergens_checked: true })).toBe("neutral");
        // Nobody has looked yet, so nothing is contradicted.
        expect(shown("Walnuss", { ...VEGAN, nuts: false })).toBe("walnut");
    });

    it("goes by the one trait that says what it is where the name doesn't", () => {
        expect(shown("Scharfer Max", { ...VEGETARIAN, traits: [IngredientTrait.CHEESE] })).toBe("cheese");
        expect(shown("Scharfer Max", { ...VEGAN, traits: [IngredientTrait.CHEESE] })).toBe("neutral");
        expect(shown("Omas Auflauf", { ...VEGETARIAN, traits: [IngredientTrait.CHEESE, IngredientTrait.POTATO] })).toBe("neutral");
        expect(shown("Salami", { ...VEGETARIAN, traits: [IngredientTrait.CHEESE] })).toBe("neutral");
    });

    it("tells unknown fills from unknown sauces, and shows each the same way every time", () => {
        expect(neutralFills.map((draw) => draw())).toContain(drawingOf(ingredient("Omas Geheimnis", VEGAN)));
        expect(neutralSauces.map((draw) => draw())).toContain(drawingOf(ingredient("Omas Geheimnis", { ...VEGAN, type: SAUCE })));
        expect(drawingOf(ingredient("Omas Geheimnis", VEGAN))).toBe(drawingOf(ingredient("Omas Geheimnis", VEGAN)));
        expect(new Set(["a", "b", "c", "d"].map((name) => drawingOf(ingredient(name, VEGAN)))).size).toBe(neutralFills.length);
    });
});
