import type { IngredientDto, IngredientUsageDto, PanDto, PersonalRecapDto } from "../../../api/generated/model";
import { IngredientType } from "../../../api/generated/model";

/**
 * What a personal recap has to tell, in the order it is told. The story shows a card for each chapter and the text a
 * paragraph, so both say the same; what the evening didn't have is no chapter.
 */
export type Chapter =
    | { kind: "opening" }
    | { kind: "first"; pan: PanDto }
    /** `noneTwice`: over several pans every ingredient was a different one. */
    | { kind: "pans"; count: number; ingredients: number; noneTwice: boolean }
    | { kind: "top"; ingredients: IngredientUsageDto[] }
    | { kind: "pair"; first: IngredientDto; second: IngredientDto; count: number }
    | { kind: "largest"; pan: PanDto; isFirst: boolean }
    | { kind: "extras"; cheese: number; golden: number }
    | { kind: "favorite"; pan: PanDto; stars: number }
    /** `place` only where there was somebody to compare with. */
    | { kind: "table"; place: number | null; of: number; xp: number; ratings: number }
    | { kind: "closing" };

export type ChapterKind = Chapter["kind"];

/** What came more than once: of the rest, one is as good as another. */
export const regularsOf = ({ top_ingredients }: PersonalRecapDto): IngredientUsageDto[] => top_ingredients.filter(({ pan_count }) => pan_count > 1);

/** None for whoever has no pan in the session. */
export function chaptersOf(recap: PersonalRecapDto): Chapter[] {
    const { first_pan: first, largest_pan: largest, pair, favorite_pan: favorite } = recap;
    if (recap.pan_count === 0 || !first) return [];
    const several = recap.pan_count > 1;
    const top = regularsOf(recap);
    const place = recap.participant_count > 1 ? recap.place : null;

    const chapters: Chapter[] = [
        { kind: "opening" },
        { kind: "first", pan: first },
        { kind: "pans", count: recap.pan_count, ingredients: recap.ingredient_count, noneTwice: several && top.length === 0 && recap.ingredient_count > 0 },
    ];
    if (top.length > 0) chapters.push({ kind: "top", ingredients: top });
    if (pair) chapters.push({ kind: "pair", first: pair.first, second: pair.second, count: pair.pan_count });
    // Of a single pan the first chapter has told already.
    if (several && largest && largest.ingredients.length > 0) chapters.push({ kind: "largest", pan: largest, isFirst: largest.id === first.id });
    if (recap.cheese_pan_count + recap.golden_pan_count > 0) {
        chapters.push({ kind: "extras", cheese: recap.cheese_pan_count, golden: recap.golden_pan_count });
    }
    if (favorite) chapters.push({ kind: "favorite", pan: favorite.pan, stars: favorite.stars });
    if (place !== null || recap.xp > 0 || recap.ratings_given > 0) {
        chapters.push({ kind: "table", place, of: recap.participant_count, xp: recap.xp, ratings: recap.ratings_given });
    }
    chapters.push({ kind: "closing" });
    return chapters;
}

/** A pan's ingredients as everywhere else: fills, then sauces. */
export const inOrder = ({ ingredients }: PanDto): IngredientDto[] =>
    [IngredientType.FILL, IngredientType.SAUCE].flatMap((type) => ingredients.filter((ingredient) => ingredient.type === type));

export const isGolden = ({ highlights }: PanDto): boolean => highlights.includes("golden_pan");
