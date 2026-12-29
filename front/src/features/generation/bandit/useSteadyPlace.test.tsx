import { renderHook } from "@testing-library/react";
import { useSteadyPlace } from "./useSteadyPlace";

const SCREEN = 800;

/** A page with the counter below a machine `above` high, and `below` more after the counter's page. */
function layOut({ above, scrolled = 0, below = 0 }: { above: number; scrolled?: number; below?: number }) {
    const page = document.createElement("main");
    const counter = page.appendChild(document.createElement("section"));
    const layout = { above, scrolled };
    const px = (length: string) => parseFloat(length || "0");
    const pageHeight = () => Math.max(layout.above + px(counter.style.marginTop) + 200, px(page.style.minHeight));
    Object.defineProperty(page, "offsetHeight", { get: pageHeight });
    const top = () => layout.above + px(counter.style.marginTop) - layout.scrolled;
    counter.getBoundingClientRect = () => new DOMRect(0, top(), 300, 200);
    vi.spyOn(window, "scrollBy").mockImplementation((by) => {
        const end = Math.max(0, pageHeight() + below - SCREEN);
        layout.scrolled = Math.min(end, Math.max(0, layout.scrolled + ((by as ScrollToOptions).top ?? 0)));
    });
    const { result, rerender } = renderHook(({ height }) => useSteadyPlace({ current: counter }, height), { initialProps: { height: above } });
    const change = (height: number, keep = true) => {
        if (keep) result.current();
        layout.above = height;
        rerender({ height });
    };
    return { top, change, layout, counter };
}

afterEach(() => vi.restoreAllMocks());

it.each([
    ["in the middle of a long page", { above: 600, scrolled: 300, below: 900 }],
    ["on a page a little lower than the screen", { above: 560 }],
    ["at the end of the page", { above: 700, scrolled: 100 }],
])("keeps the counter below the finger, %s, whatever the number of reels does to the machine", (_, at) => {
    const { top, change } = layOut(at);
    const before = top();

    for (const height of [450, 700, 300, 260, 640, 640, 380]) {
        change(height);
        expect(top()).toBe(before);
    }
});

it("leaves no room above the counter once the machine is as high as before", () => {
    const { change, counter } = layOut({ above: 500 });

    change(400);
    expect(counter.style.marginTop).toBe("100px");
    change(500);
    expect(counter.style.marginTop).toBe("0px");
});

it("lets the counter go where it likes when nobody tapped it", () => {
    const { top, change, layout } = layOut({ above: 600, scrolled: 300, below: 900 });

    change(700, false);

    expect(layout.scrolled).toBe(300);
    expect(top()).toBe(400);
});
