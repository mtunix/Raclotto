import type { PersonalRecapDto } from "../../../api/generated/model";
import { personalRecap as recorded } from "../../../lib/api/__fixtures__/backendResponses";
import de from "../../../locales/de/translation.json";
import { melt } from "../../../palette";
import { NIGHT } from "../../generation/bandit/art/papers";
import type { Font, ImageLayout, Shape } from "../imageKit";
import { layOutPersonal, personalImageContent } from "./personalImageLayout";

const german = (key: string, options: Record<string, unknown> = {}) => {
    const find = (path: string) => path.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], de);
    const text = find(key) ?? find(`${key}_${options.count === 1 ? "one" : "other"}`);
    return String(text).replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]));
};
const measure = (text: string, font: Font) => [...text].length * font.size * 0.5;
const colors = { ...melt.light, gold: "gold" };

const LONG = "Donaudampfschifffahrtsgesellschaftskapitänsmütze".repeat(3).slice(0, 100);
const first = recorded.first_pan!;
const [potato, pork] = first.ingredients;
const recap: PersonalRecapDto = {
    ...recorded,
    pan_count: 3,
    first_pan: { ...first, name: "Käseberg" },
    top_ingredients: [{ ingredient: { ...potato, name: "Kartoffel" }, pan_count: 3 }, { ingredient: { ...pork, name: "Speck" }, pan_count: 2 }],
    place: 2,
    participant_count: 5,
};
const long: PersonalRecapDto = {
    ...recap,
    session: { ...recap.session, name: LONG },
    pan_count: 1234,
    ingredient_count: 1234,
    xp: 1234567,
    ratings_given: 1234,
    place: 128,
    participant_count: 1234,
    first_pan: { ...first, name: LONG, ingredients: Array.from({ length: 60 }, (_, id) => ({ ...potato, id, name: `${id} ${LONG}` })) },
    top_ingredients: Array.from({ length: 5 }, (_, id) => ({ ingredient: { ...potato, id, name: `${id} ${LONG}` }, pan_count: 1234 })),
};
const single: PersonalRecapDto = {
    ...recap, pan_count: 1, xp: 0, ratings_given: 0, place: 1, participant_count: 1,
    first_pan: { ...first, name: null, ingredients: [] }, top_ingredients: [], ingredient_count: 0,
};

const imageOf = (of: PersonalRecapDto, withIngredients: boolean) => layOutPersonal(personalImageContent(of, withIngredients, german, "de"), measure, colors);
type TextShape = Extract<Shape, { kind: "text" }>;
const textsOf = (image: ImageLayout) => image.shapes.filter((shape): shape is TextShape => shape.kind === "text");

describe.each(Object.entries({ recap, long, single }))("the image of a %s evening", (_, of) => {
    it.each([true, false])("fills a phone's screen and keeps everything apart, with ingredients: %s", (withIngredients) => {
        const image = imageOf(of, withIngredients);
        expect([image.width, image.height]).toEqual([1080, 1920]);
        for (const shape of image.shapes) {
            expect(shape.x).toBeGreaterThanOrEqual(0);
            expect(shape.x + shape.width).toBeLessThanOrEqual(1080);
            expect(shape.y + shape.height).toBeLessThanOrEqual(1920);
        }
        const texts = textsOf(image);
        for (const [index, text] of texts.entries()) {
            expect(text.font.size).toBeGreaterThanOrEqual(36);
            for (const other of texts.slice(index + 1)) {
                const apart = text.x + text.width <= other.x || other.x + other.width <= text.x
                    // Lines have air above and below their letters.
                    || text.y + text.height - 13 <= other.y || other.y + other.height - 13 <= text.y;
                expect(apart, `${text.text} | ${other.text}`).toBe(true);
            }
        }
    });
});

it("tells nothing of what was eaten unless asked to, neither by name nor by picture", () => {
    const quiet = personalImageContent(recap, false, german, "de");
    expect(quiet.ingredients).toBeNull();
    for (const name of ["Kartoffel", "Speck", "Käseberg"]) expect(JSON.stringify(quiet)).not.toContain(name);

    const others = { ...recap, top_ingredients: long.top_ingredients, first_pan: long.first_pan };
    expect(imageOf(others, false)).toEqual(imageOf(recap, false));
});

it("names and shows them once asked to", () => {
    const texts = textsOf(imageOf(recap, true)).map(({ text }) => text);
    expect(texts).toEqual(expect.arrayContaining(["Kartoffel", "3×", "Speck", "Käseberg"]));
    expect(imageOf({ ...recap, first_pan: { ...recap.first_pan!, ingredients: [] } }, true)).not.toEqual(imageOf(recap, true));
});

it("shows a golden pan as one, but only with its ingredients", () => {
    const golden: PersonalRecapDto = { ...recap, first_pan: { ...recap.first_pan!, highlights: ["golden_pan"] } };
    const plain: PersonalRecapDto = { ...recap, first_pan: { ...recap.first_pan!, highlights: [] } };
    expect(imageOf(golden, true)).not.toEqual(imageOf(plain, true));
    // On the cheese itself nobody would see the gold.
    const papers = (image: ImageLayout) => image.shapes.flatMap((shape) => (shape.kind === "paper" ? shape.drawing.map(({ fill }) => fill) : []));
    expect(papers(imageOf(golden, true))).toContain(NIGHT);
    expect(papers(imageOf(plain, true))).not.toContain(NIGHT);
    expect(imageOf(golden, false)).toEqual(imageOf(plain, false));
});

it("leaves out what is 0, and the place of somebody who was alone", () => {
    const content = personalImageContent(single, false, german, "de");
    expect(content.figures).toEqual([{ value: "1", label: "Pfanne" }]);
    expect(content.place).toBeNull();
    expect(personalImageContent(recap, false, german, "de").place).toBe("Platz 2 von 5");
});

it("shows the favorite pan rather than the first, once there is one", () => {
    const favorite_pan = { pan: { ...first, name: "Liebling" }, stars: 4 };
    expect(personalImageContent({ ...recap, favorite_pan }, true, german, "de").ingredients?.pan.name).toBe("Liebling");
});
