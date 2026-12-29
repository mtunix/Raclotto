/**
 * Which food an ingredient's name means. Names are free text in German and English, where the last word says what it
 * is: "Kirschtomaten" are tomatoes, "Knoblauchsoße" is a sauce. A name that leaves a doubt means none.
 */
import { type Colour, type Food, FOODS, SAUCES, UNPICTURED } from "./foods";

export interface NamedFood {
    /** Several where a word means several things, such as "Peperoni"; none for what is known to have no picture. */
    foods: readonly Food[];
    /** It is a sauce of these foods, not the foods themselves. */
    asSauce: boolean;
    /** The name says that plants stand in for meat, fish, egg or milk. */
    plantBased: boolean;
    colour?: Colour;
}

/** One spelling for "Käse", "Kaese" and "Kase", in lower case. */
const spelled = (text: string) =>
    text
        .toLowerCase()
        .replace(/ß/g, "ss")
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .replace(/([aou])e/g, "$1")
        .replace(/sauces?\b|sossen\b|sose\b/g, "sosse");

/** Its words in that spelling, with single spaces between them. */
export const fold = (text: string) => spelled(text).replace(/[^a-z]+/g, " ").trim();

const anyOf = (words: string) => words.replaceAll(" ", "|");

const PLANT_BASED = new RegExp(
    `veg(an|etar|gi|ie)|pflanzlich|\\bplant|soja|soya|\\bsoy\\b|seitan|tofu|lupin|ersatz|alternativ|imitat|substitute|\\bmock|\\bfake|meatless|fleischlos|(meat|dairy|egg|milk|fleisch|milch|ei) ?(frei|free)(e[rsnm]?)?\\b|(${
        anyOf("hafer oat mandel almond cashew reis rice erbsen pea kokos coconut")}) ?(milch|milk|drink|sahne|cream|kase|cheese)`,
);
const DENIAL = /\b(kein|keine|keinen|nicht|no|not)\b|^(ohne|without)\b/;
const ASIDES = /\([^)]*\)|\[[^\]]*\]/g;
const LIST = /[,;/&+]|\s(?:und|and|oder|or)\s/i;
/** From here on a name only describes: "Thunfisch in Öl", "Brot mit Käse". */
const DESCRIPTION = /\s(?:mit|with|in|im|aus|vom|von|from|ohne|without|auf|on|zum|zur|für|for)\s.*/i;

/** What it comes with tells neither its colour nor what it is made of. */
const COMPANY = /\s(?:mit|with|in|im)\s.*/i;

const COLOURS: readonly (readonly [Colour, RegExp])[] = [
    ["red", /\b(rot|red)(e[rsnm]?)?\b/],
    ["green", /\b(grun|green)(e[rsnm]?)?\b/],
    ["yellow", /\b(gelb|yellow)(e[rsnm]?)?\b/],
    ["black", /\b(schwarz|black)(e[rsnm]?)?\b/],
    ["brown", /\b(braun|brown)(e[rsnm]?)?\b/],
    ["white", /\b(weiss|white)(e[rsnm]?)?\b/],
];

/** What may follow a food's name without making it another food. */
const REMARK = new RegExp(`^(?:(?:${anyOf(
    "rot red grun green gelb yellow schwarz black braun brown weiss white frisch roh klein gross dunn dick fein grob mild scharf mittelscharf hart weich " +
    "geschnitten gehackt gerieben gewurfelt gekocht vorgekocht gebraten gerauchert gegrillt gebacken getrocknet eingelegt mariniert gesalzen gerostet gewurzt gehobelt entsteint",
)})(?:e[rsnm]?)?|${anyOf(
    "bio natur pur light extra dose glas tk g gr kg ml l st stk x sliced diced chopped grated shredded cooked boiled raw fresh grilled fried smoked dried roasted canned frozen " +
    "hot spicy small big large thin thick organic plain",
)})$`);
/** How a food is cut, as a word of its own or as the end of one. */
const CUT = new RegExp(`(?:${anyOf(
    "wurfel wurfelchen scheibe scheiben scheibchen streifen stuck stucke stuckchen ring ringe spalte spalten schnitz schnitze stift stifte ecke ecken roschen zehe zehen kopf kopfe blatter " +
    "filet filets brust aufschnitt geschnetzeltes slice slices cube cubes strip strips ring rings wedge wedges piece pieces chunk chunks fillet fillets breast breasts bits",
)})$`);
const SAUCE = /(?:sosse|dip|dips|dressing|creme|aufstrich|spread|paste|puree|mark)$/;

/** "=salat" has to be the whole name, "-tomate" may end a longer word. */
const WHOLE = new Map<string, Food[]>();
const WORDS = new Map<string, Food[]>();
const WORD_ENDS = new Set<string>();

/** Words are kept without spaces, since "Kidney Bohnen" and "Kidneybohnen" are the same. */
function learn(words: string, food?: Food) {
    for (const entry of spelled(words).replaceAll(" ", "").split(",")) {
        const [, sign, stem, endings] = /^([-=]?)([^/]+)(.*)$/.exec(entry) ?? [];
        for (const ending of endings.split("/")) {
            const word = stem + ending;
            const index = sign === "=" ? WHOLE : WORDS;
            const known = index.get(word) ?? [];
            index.set(word, food && !known.includes(food) ? [...known, food] : known);
            if (sign === "-") WORD_ENDS.add(word);
        }
    }
}
for (const food of [...FOODS, ...SAUCES]) learn(food.words, food);
learn(UNPICTURED);

/** The longest known word that these words end with. */
function foodAtEnd(words: readonly string[]): readonly Food[] | undefined {
    const whole = WHOLE.get(words.join(""));
    if (whole) return whole;
    for (let start = 0; start < words.length; start++) {
        const found = WORDS.get(words.slice(start).join(""));
        if (found) return found;
    }
    const last = words[words.length - 1];
    for (let start = 2; start < last.length; start++) {
        const end = last.slice(start);
        if (WORD_ENDS.has(end)) return WORDS.get(end);
    }
    return undefined;
}

type Meaning = Pick<NamedFood, "foods" | "asSauce">;

function meaningOf(words: readonly string[]): Meaning | null {
    if (words.length === 0) return null;
    const foods = foodAtEnd(words);
    if (foods) return { foods, asSauce: false };

    const [before, last] = [words.slice(0, -1), words[words.length - 1]];
    const without = (end: RegExp) => [...before, last.replace(end, "")].filter(Boolean);
    if (SAUCE.test(last)) {
        const base = meaningOf(without(SAUCE));
        return base && { ...base, asSauce: true };
    }
    if (REMARK.test(last)) return meaningOf(before);
    return CUT.test(last) ? meaningOf(without(CUT)) : null;
}

const sameFood = (a: Meaning, b: Meaning) => a.asSauce === b.asSauce && a.foods.length === b.foods.length && a.foods.every((food, i) => food === b.foods[i]);

/** The one thing that the name's parts mean together. */
function onlyMeaningOf(name: string): Meaning | null {
    // Some set phrases contain what else separates: "Datteln im Speckmantel".
    const phrase = WORDS.get(fold(name).replaceAll(" ", ""));
    if (phrase) return { foods: phrase, asSauce: false };

    const parts = name.split(LIST).map((part) => fold(part.replace(DESCRIPTION, "")).split(" ").filter(Boolean));
    const telling = parts.filter((words) => words.some((word) => !REMARK.test(word)));
    const [first, ...others] = telling.map(meaningOf);
    return first && others.every((other) => other && sameFood(first, other)) ? first : null;
}

export function foodNamed(name: string): NamedFood | null {
    const folded = fold(name);
    if (DENIAL.test(folded)) return null;
    const meaning = onlyMeaningOf(name.replace(ASIDES, " "));
    if (!meaning) return null;
    const itself = fold(name.replace(COMPANY, ""));
    const colours = COLOURS.filter(([, word]) => word.test(itself));
    // "Paprika rot-gelb" has no one colour.
    const colour = colours.length === 1 ? colours[0][0] : undefined;
    return { ...meaning, plantBased: PLANT_BASED.test(itself), colour };
}
