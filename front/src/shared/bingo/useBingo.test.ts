import { progressOf } from "./useBingo";

it("counts the names of a card of any size, and no free centre", () => {
    const names = Array.from({ length: 36 }, (_, index) => ({ label: `Name ${index}`, marked: index < 2, ran_out: false }));
    const free = { label: null, marked: true, ran_out: false };

    expect(progressOf({ size: 6, cells: names, lines: [], won_turn: null })).toEqual({ count: 2, total: 36 });
    expect(progressOf({ size: 5, cells: [...names.slice(0, 24), free], lines: [], won_turn: null })).toEqual({ count: 2, total: 24 });
});
