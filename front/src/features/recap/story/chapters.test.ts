import type { PersonalRecapDto } from "../../../api/generated/model";
import { personalRecap as recorded } from "../../../lib/api/__fixtures__/backendResponses";
import { chaptersOf } from "./chapters";

const first = recorded.first_pan!;
const later = { ...first, id: first.id + 100, name: "Zugabe" };
const [potato, pork] = first.ingredients;
const usage = (...counts: number[]) => counts.map((pan_count, index) => ({ ingredient: { ...potato, id: index + 1 }, pan_count }));

const full: PersonalRecapDto = {
    ...recorded,
    pan_count: 7,
    largest_pan: later,
    top_ingredients: usage(4, 2, 1),
    favorite_pan: { pan: later, stars: 4.5 },
    pair: { first: potato, second: pork, pan_count: 3 },
    cheese_pan_count: 2,
    golden_pan_count: 1,
    place: 2,
    participant_count: 6,
    ratings_given: 9,
};
const kindsOf = (recap: PersonalRecapDto) => chaptersOf(recap).map(({ kind }) => kind);
const find = (recap: PersonalRecapDto, kind: string) => chaptersOf(recap).find((chapter) => chapter.kind === kind);

it("tells a full evening in ten chapters", () => {
    expect(kindsOf(full)).toEqual(["opening", "first", "pans", "top", "pair", "largest", "extras", "favorite", "table", "closing"]);
});

it("leaves out what the evening didn't have", () => {
    expect(kindsOf({ ...full, pair: null })).not.toContain("pair");
    expect(kindsOf({ ...full, favorite_pan: null })).not.toContain("favorite");
    expect(kindsOf({ ...full, cheese_pan_count: 0, golden_pan_count: 0 })).not.toContain("extras");
    expect(kindsOf({ ...full, cheese_pan_count: 0 })).toContain("extras");
    expect(kindsOf({ ...full, top_ingredients: usage(1, 1, 1) })).not.toContain("top");
});

it("counts only what came more than once among what came most often", () => {
    expect(find(full, "top")).toMatchObject({ ingredients: [{ pan_count: 4 }, { pan_count: 2 }] });
});

it("tells a single pan once", () => {
    const single = { ...full, pan_count: 1, largest_pan: first, top_ingredients: usage(1, 1), favorite_pan: null, pair: null, cheese_pan_count: 0, golden_pan_count: 0 };
    expect(kindsOf(single)).toEqual(["opening", "first", "pans", "table", "closing"]);
    expect(find(single, "pans")).toMatchObject({ count: 1, noneTwice: false });
});

it("says that no ingredient came twice, over several pans only", () => {
    expect(find({ ...full, top_ingredients: usage(1, 1) }, "pans")).toMatchObject({ noneTwice: true });
    expect(find(full, "pans")).toMatchObject({ noneTwice: false });
    expect(find({ ...full, top_ingredients: [], ingredient_count: 0 }, "pans")).toMatchObject({ noneTwice: false });
});

it("says when the largest pan was the first", () => {
    expect(find(full, "largest")).toMatchObject({ isFirst: false });
    expect(find({ ...full, largest_pan: first }, "largest")).toMatchObject({ isFirst: true });
});

it("names no place to somebody who was alone, and no table without anything to say of it", () => {
    const alone = { ...full, place: 1, participant_count: 1 };
    expect(find(full, "table")).toMatchObject({ place: 2, of: 6 });
    expect(find(alone, "table")).toMatchObject({ place: null, ratings: 9 });
    // Only hand-picked pans, which earn no XP.
    expect(kindsOf({ ...alone, xp: 0, ratings_given: 0 })).not.toContain("table");
});

it("has nothing to tell without a pan", () => {
    expect(chaptersOf({ ...full, pan_count: 0, first_pan: null, largest_pan: null, top_ingredients: [] })).toEqual([]);
});
