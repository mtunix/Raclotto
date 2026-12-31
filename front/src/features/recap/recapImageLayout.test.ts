import type { PanDto, SessionRecapDto } from "../../api/generated/model";
import { sessionRecap } from "../../lib/api/__fixtures__/backendResponses";
import de from "../../locales/de/translation.json";
import en from "../../locales/en/translation.json";
import { melt } from "../../palette";
import { wrap, type Font, type ImageLayout, type Shape } from "./imageKit";
import { layOut, recapImageContent } from "./recapImageLayout";

const translate = (texts: object) => (key: string, options: Record<string, unknown> = {}) => {
    const find = (path: string) =>
        path.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], texts);
    const text = find(key) ?? find(`${key}_${options.count === 1 ? "one" : "other"}`);
    return String(text).replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]));
};
const german = translate(de);
const measure = (text: string, font: Font) => [...text].length * font.size * 0.5;
const colors = { ...melt.light, gold: "gold" };

const pan = sessionRecap.best_pan!;
const ingredients = (names: string[]) => names.map((name, id) => ({ ...pan.ingredients[0], id, name }));
const LONG = "Donaudampfschifffahrtsgesellschaftskapitänsmütze".repeat(3).slice(0, 100);
const EMOJI = "👨‍👩‍👧‍👦".repeat(60);
const SPACED = "Käse mit Zwiebeln und Äpfeln über Nacht ".repeat(3).trim();

const crowded = (name: string): PanDto => ({
    ...pan,
    name,
    author: { ...pan.author!, name },
    ingredients: ingredients(Array.from({ length: 18 }, (_, index) => `${index} ${name}`)),
});
const extreme: SessionRecapDto = {
    ...sessionRecap,
    session: { ...sessionRecap.session, name: LONG },
    pan_count: 1234,
    best_pan: crowded(LONG),
    boldest_pan: { pan: crowded(EMOJI), xp: 1234567 },
    worst_pan: crowded(SPACED),
};
const photo = (id: number) => `/api/pictures/photo${id}`;
const normal: SessionRecapDto = { ...sessionRecap, worst_pan: { ...pan, id: 99, name: "Grüner Lauch", rating: 1.5 } };
const pictured: SessionRecapDto = {
    ...extreme,
    best_pan: { ...extreme.best_pan!, photo: photo(1) },
    boldest_pan: { ...extreme.boldest_pan!, pan: { ...pan, name: "Käse", author: null, ratings: [], ingredients: [], photo: photo(2) } },
    worst_pan: { ...normal.worst_pan!, photo: photo(3) },
};
const unrated: PanDto = { ...pan, ratings: [], rating: 0 };
const sparse: SessionRecapDto = {
    ...sessionRecap,
    pan_count: 1,
    rating_count: 0,
    best_pan: null,
    worst_pan: null,
    boldest_pan: { pan: { ...unrated, name: null, author: null, ingredients: [] }, xp: 12 },
};

const imageOf = (recap: SessionRecapDto) => layOut(recapImageContent(recap, german, "de")!, measure, colors);
type TextShape = Extract<Shape, { kind: "text" }>;
const textsOf = (image: ImageLayout) => image.shapes.filter((shape): shape is TextShape => shape.kind === "text");
const cardsOf = (image: ImageLayout) => image.shapes.filter((shape) => shape.kind === "card");

describe.each(Object.entries({ extreme, normal, pictured, sparse }))("the image of a %s evening", (_, recap) => {
    const image = imageOf(recap);

    it("keeps everything on the image, and what starts on a card on that card", () => {
        for (const shape of image.shapes) {
            expect(shape.x).toBeGreaterThanOrEqual(0);
            expect(shape.x + shape.width).toBeLessThanOrEqual(image.width);
            expect(shape.y + shape.height).toBeLessThanOrEqual(image.height);
        }
        for (const text of image.shapes.filter(({ kind }) => kind === "text" || kind === "photo")) {
            const card = cardsOf(image).find(({ y, height }) => text.y >= y && text.y < y + height);
            if (!card) continue;
            expect(text.x + text.width).toBeLessThanOrEqual(card.x + card.width);
            expect(text.y + text.height).toBeLessThanOrEqual(card.y + card.height);
        }
    });

    it("draws nothing over anything else", () => {
        const drawn = image.shapes.filter((shape) => shape.kind !== "card");
        const meeting = drawn.flatMap((a, index) =>
            drawn
                .slice(index + 1)
                .filter((b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height)
                .map((b) => [a, b]),
        );
        expect(meeting).toEqual([]);
    });

    it("stays readable on a phone, which shows it at a third", () => {
        for (const text of textsOf(image)) expect(text.font.size).toBeGreaterThanOrEqual(36);
    });
});

it.each([
    ["one long word", LONG],
    ["words", SPACED],
    ["emoji", EMOJI],
])("ends a name of %s that is too long in an ellipsis on its second line", (_, name) => {
    const [first, second, ...others] = wrap(name, (line) => [...line].length <= 30, 2);
    expect(others).toEqual([]);
    expect(name.startsWith(first)).toBe(true);
    expect(second.endsWith("…")).toBe(true);
    // A family is one sign of seven code points: whole ones only.
    if (name === EMOJI) expect((first + second.slice(0, -1)).replaceAll("👨‍👩‍👧‍👦", "")).toBe("");
});

it.each([
    ["after a hyphen", "Käse-Überraschung", ["Käse-", "Überraschung"]],
    ["at a space that ends a full line", "Käse abcdefg Salsa", ["Käse abcdefg", "Salsa"]],
    ["inside a word that is longer than a line", "Raclettepfännchen", ["Raclettepfän", "nchen"]],
    ["with the start of a word that is too long for the last line", "Der Raclettepfännchenabend am See", ["Der", "Raclettepfä…"]],
])("breaks %s", (_, text, lines) => {
    expect(wrap(text, (line) => line.length <= 12, 2)).toEqual(lines);
});

it("leaves a text that fits as it is", () => {
    expect(wrap("Goldene Kartoffel", (line) => line.length <= 10, 2)).toEqual(["Goldene", "Kartoffel"]);
});

it("names the best, the boldest and the worst pan with their authors, stars and ingredients", () => {
    const texts = textsOf(imageOf(normal)).map(({ text }) => text);
    expect(texts).toEqual(expect.arrayContaining(["Beste Pfanne", "Mutigste Pfanne", "Schlechteste Pfanne", "Grüner Lauch", "von Ada", "1,5"]));
    expect(texts.join(" ")).toContain("Potato\u00a0· Pork\u00a0· Aioli");
});

it("leaves out a pan the evening doesn't have, without a gap", () => {
    const image = imageOf({ ...normal, worst_pan: null });
    expect(cardsOf(image)).toHaveLength(2);
    expect(image.height).toBeLessThan(imageOf(normal).height);
});

it("places each pan's photo on its card, and leaves no gap without one", () => {
    const image = imageOf(pictured);
    const photos = image.shapes.filter((shape) => shape.kind === "photo");
    expect(photos.map((shape) => shape.photo)).toEqual([photo(1), photo(2), photo(3)]);
    cardsOf(image).forEach((card, index) => {
        expect(photos[index].y).toBeGreaterThan(card.y);
        expect(photos[index].y + photos[index].height).toBeLessThan(card.y + card.height);
    });
    expect(imageOf(normal).shapes.some(({ kind }) => kind === "photo")).toBe(false);
    expect(imageOf(normal).height).toBeLessThan(imageOf({ ...normal, best_pan: { ...pan, photo: photo(1) } }).height);
});

it("shows an unrated pan of nobody without stars or an author", () => {
    const image = imageOf(sparse);
    expect(textsOf(image).map(({ text }) => text).slice(-3)).toEqual(["12 XP", "Mutigste Pfanne", "Unbenannt"]);
    expect(image.shapes.some(({ kind }) => kind === "star")).toBe(false);
});

it("has nothing to draw without a pan to name", () => {
    expect(recapImageContent({ ...sparse, boldest_pan: null }, german, "de")).toBeNull();
});

it("writes dates and numbers in the reader's language", () => {
    const recap = {
        ...normal,
        session: { ...normal.session, timestamp: "2026-11-19T12:00:00+01:00", active: true },
        best_pan: { ...pan, rating: 4.5 },
        boldest_pan: { pan, xp: 1250 },
        pan_count: 7,
    };
    const [inGerman, inEnglish] = [recapImageContent(recap, german, "de")!, recapImageContent(recap, translate(en), "en")!];
    expect(inGerman.subtitle).toBe("19. November 2026 · 7 Pfannen · Läuft noch");
    expect(inEnglish.subtitle).toBe("November 19, 2026 · 7 pans · Still going");
    expect([inGerman.cards[0].rating?.figure, inEnglish.cards[0].rating?.figure]).toEqual(["4,5", "4.5"]);
    expect([inGerman.cards[1].xp, inEnglish.cards[1].xp]).toEqual(["1.250 XP", "1,250 XP"]);
});

it("shows five stars for 4.5 as four whole ones and a half", () => {
    const image = imageOf({ ...normal, best_pan: { ...pan, rating: 4.5 } });
    const stars = image.shapes.filter((shape) => shape.kind === "star").slice(0, 5);
    expect(stars.map(({ filled }) => filled)).toEqual([1, 1, 1, 1, 0.5]);
});

it("lists a pan's ingredients on four lines at most", () => {
    const [card, next] = cardsOf(imageOf(extreme));
    const body = textsOf(imageOf(extreme)).filter(({ y, color }) => y > card.y && y < next.y && color === colors.text);
    // Two lines of name, the rating's figure, the ingredients.
    expect(body).toHaveLength(2 + 1 + 4);
    expect(body.at(-1)?.text).toMatch(/…$/);
});

it.each([null, "", " \n\u00a0 ", "\u200b\u2060"])("calls what has no visible name (%j) unnamed", (name) => {
    const blank = name as string;
    const unnamed: PanDto = { ...pan, name, author: { ...pan.author!, name: blank }, ingredients: ingredients([blank, "Lauch"]) };
    const content = recapImageContent(
        { ...sparse, session: { ...sparse.session, name: blank }, best_pan: unnamed, boldest_pan: null }, german, "de",
    )!;
    expect(content.title).toBe("Unbenannt");
    expect(content.cards[0]).toMatchObject({ name: "Unbenannt", author: "von Unbenannt", ingredients: "Unbenannt\u00a0· Lauch" });
});

describe("a name written from right to left", () => {
    const [RLI, PDI] = ["\u2067", "\u2069"];
    const ofIngredients = (names: string[]) =>
        recapImageContent({ ...normal, best_pan: { ...pan, name: "שלום", ingredients: ingredients(names) } }, german, "de")!.cards[0];

    it("is isolated, so its neighbours keep their places", () => {
        const card = ofIngredients(["גבינה", "Lauch", "בצל"]);
        expect(card.name).toBe(`${RLI}שלום${PDI}`);
        expect(card.ingredients).toBe(`${RLI}גבינה${PDI}\u00a0· Lauch\u00a0· ${RLI}בצל${PDI}`);
    });

    it("loses the signs that would turn what follows it", () => {
        expect(ofIngredients(["\u202eLauch", "Salsa\u2069", "\u202eבצל\u2069"]).ingredients).toBe(
            `Lauch\u00a0· Salsa\u00a0· ${RLI}בצל${PDI}`,
        );
    });

    it("stays isolated on every line it is broken into, its ellipsis with it", () => {
        const fits = (line: string) => line.replace(/[\u2066-\u2069]/g, "").length <= 10;
        expect(wrap(`von ${RLI}גבינה צהובה ובצל${PDI}`, fits, 2)).toEqual([`von ${RLI}גבינה${PDI}`, `${RLI}צהובה ובצל${PDI}`]);
        expect(wrap(`von ${RLI}גבינה צהובה ובצל ירוק${PDI}`, fits, 2)).toEqual([`von ${RLI}גבינה${PDI}`, `${RLI}צהובה ובצ…${PDI}`]);
        expect(wrap(`${RLI}גבינהצהובהובצל${PDI}`, fits, 1)).toEqual([`${RLI}גבינהצהוב…${PDI}`]);
    });
});

it("breaks a chain of joined emoji that is wider than a line", () => {
    const chain = Array.from({ length: 50 }, () => "🧀").join("\u200d");
    const lines = wrap(chain, (line) => [...line].length <= 30, 2);
    expect(lines).toHaveLength(2);
    for (const line of lines) expect([...line].length).toBeLessThanOrEqual(30);
    const image = imageOf({ ...normal, best_pan: { ...pan, name: chain } });
    for (const text of textsOf(image)) expect(text.x + text.width).toBeLessThanOrEqual(image.width);
});

it.each([
    ["Raclette bei Müllers / 2. Stock", "raclotto-Raclette-bei-Müllers-2-Stock-2026-11-19"],
    ["🧀🧀", "raclotto-2026-11-19"],
    ["乳".repeat(100), `raclotto-${"乳".repeat(40)}-2026-11-19`],
])("names the file after the session %s and its day", (name, file) => {
    const session = { ...normal.session, name, timestamp: "2026-11-19T12:00:00+01:00" };
    expect(recapImageContent({ ...normal, session }, german, "de")?.fileName).toBe(file);
});

it("keeps the join code, addresses and pictures out", () => {
    const session = { ...normal.session, key: "SESSIONKEY", join_code: "JOINCODE" };
    const content = JSON.stringify(recapImageContent({ ...normal, session }, german, "de"));
    for (const secret of ["JOINCODE", "SESSIONKEY", "/api/pictures", "http"]) expect(content).not.toContain(secret);
});
