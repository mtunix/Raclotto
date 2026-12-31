import { cellAfter, cellsInLines, cellText, middleOf } from "./cells";

const t = (key: string) => key;
const cell = (label: string | null, marked = false, ran_out = false) => ({ label, marked, ran_out });

it("says a cell's whole name, its mark and the line it is in", () => {
    expect(cellText(cell("Kapuzinerkresse"), false, t)).toBe("Kapuzinerkresse, bingo.open");
    expect(cellText(cell("Lauch", true), true, t)).toBe("Lauch, bingo.marked, bingo.inLine");
    expect(cellText(cell("Lauch", false, true), false, t)).toBe("Lauch, bingo.ranOut");
    expect(cellText(cell(null, true), false, t)).toBe("bingo.free");
});

it("keeps to the mark of what has run out since", () => {
    expect(cellText(cell("Lauch", true, true), false, t)).toBe("Lauch, bingo.marked");
});

it("moves by arrow keys and stops at the edge", () => {
    const arrows = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
    expect(arrows.map((key) => cellAfter(12, key, 5))).toEqual([11, 13, 7, 17]);
    expect(arrows.map((key) => cellAfter(12, key, 7))).toEqual([11, 13, 5, 19]);
    expect([cellAfter(5, "ArrowLeft", 5), cellAfter(4, "ArrowRight", 5), cellAfter(2, "ArrowUp", 5), cellAfter(22, "ArrowDown", 5)]).toEqual([5, 4, 2, 22]);
    expect([cellAfter(6, "ArrowLeft", 6), cellAfter(5, "ArrowRight", 6), cellAfter(2, "ArrowUp", 6), cellAfter(33, "ArrowDown", 6)]).toEqual([6, 5, 2, 33]);
    expect(cellAfter(12, "Enter", 5)).toBeUndefined();
});

it("begins in the middle, or beside it where that is no cell", () => {
    expect([5, 6, 7].map(middleOf)).toEqual([12, 21, 24]);
});

it("knows the cells of all full lines", () => {
    expect([...cellsInLines({ lines: [[0, 1, 2, 3, 4], [0, 6, 12, 18, 24]] })].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 6, 12, 18, 24]);
});
