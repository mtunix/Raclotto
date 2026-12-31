import { type StrictBrush, StrictCanvas, stubCanvas } from "../../../shared/ingredientArt/__fixtures__/strictCanvas";
import { paint } from "../../../shared/ingredientArt/paper";
import { boundsOf } from "../../../shared/ingredientArt/path";
import { CHEESE } from "../../generation/bandit/art/papers";
import type { Chapter } from "./chapters";
import { sceneryOf } from "./scenery";

beforeEach(stubCanvas);
afterEach(() => vi.unstubAllGlobals());

const PHONE = { width: 360, height: 744 };
const CARDS = [PHONE, { width: 504, height: 864 }, { width: 744, height: 360 }];
const pans = (count: number) => ({ kind: "pans", count, ingredients: 3, noneTwice: false }) as Chapter;
const favorite = (stars: number) => ({ kind: "favorite", stars }) as Chapter;
const extras = (cheese: number, golden: number): Chapter => ({ kind: "extras", cheese, golden });
const table = (place: number | null): Chapter => ({ kind: "table", place, of: 5, xp: 1, ratings: 1 });
// The scenery goes by nothing else a chapter holds.
const plain = (["opening", "first", "top", "pair", "largest", "closing"] as const).map((kind) => ({ kind }) as Chapter);
const chapters = [
    ...plain, pans(1), pans(7), pans(60), pans(5000), extras(1, 0), extras(0, 1), extras(2, 2), table(1), table(null),
    ...[0.5, 1, 3.5, 5].map(favorite),
];

it.each(chapters.map((chapter, index) => [index, chapter, CARDS[index % CARDS.length]] as const))("can be painted: chapter %i", (_, chapter, card) => {
    const brush = new StrictCanvas().getContext("2d") as StrictBrush;
    paint(brush as unknown as CanvasRenderingContext2D, sceneryOf(chapter, card).draw(), 1);
    expect(brush.drawn).toBeGreaterThan(0);
});

it("has another key for whatever looks different", () => {
    const pictures = new Map(chapters.map((chapter) => {
        const { key, draw } = sceneryOf(chapter, PHONE);
        return [key, JSON.stringify(draw())];
    }));
    expect(pictures.size).toBe(chapters.length);
    expect(new Set(pictures.values()).size).toBe(chapters.length);
});

it("cuts out a star for each given, and the left half of one for half a star", () => {
    const cheese = (stars: number) => sceneryOf(favorite(stars), PHONE).draw().filter(({ fill }) => fill === CHEESE);
    expect([0.5, 1, 3, 3.5, 5].map((stars) => cheese(stars).length)).toEqual([1, 1, 3, 4, 5]);
    // The fourth of five stands right of the middle; its half reaches to its own middle and no further.
    const [half, whole] = [cheese(3.5)[3], cheese(4)[3]].map((piece) => boundsOf([piece]));
    expect(half.left).toBeCloseTo(whole.left, -1);
    expect(half.right - half.left).toBeLessThan((whole.right - whole.left) * 0.75);
});

it("tallies every pan", () => {
    const strokes = (count: number) => sceneryOf(pans(count), PHONE).draw().filter(({ stroke }) => stroke).length;
    expect(strokes(7) - strokes(1)).toBe(6);
    expect(strokes(60) - strokes(1)).toBe(59);
});
