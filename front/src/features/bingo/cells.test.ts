import { cellAfter, cellsInLines, cellText } from "./cells";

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
    expect(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].map((key) => cellAfter(12, key))).toEqual([11, 13, 7, 17]);
    expect([cellAfter(5, "ArrowLeft"), cellAfter(4, "ArrowRight"), cellAfter(2, "ArrowUp"), cellAfter(22, "ArrowDown")]).toEqual([5, 4, 2, 22]);
    expect(cellAfter(12, "Enter")).toBeUndefined();
});

it("knows the cells of all full lines", () => {
    expect([...cellsInLines({ lines: [[0, 1, 2, 3, 4], [0, 6, 12, 18, 24]] })].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 6, 12, 18, 24]);
});
