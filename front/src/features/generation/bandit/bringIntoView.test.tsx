import { bringSlipIntoView } from "./bringIntoView";

const SCREEN = 800;
const TAB_BAR = 70;

/** A machine whose slip is to come out at `slot`, its stars `down` below its title, and `still` of it in the box. */
function machine({ slot, down, still }: { slot: number; down: number; still: number }) {
    const stand = document.createElement("section");
    stand.style.scrollMarginTop = "60px";
    stand.style.scrollMarginBottom = `${TAB_BAR}px`;
    stand.innerHTML = '<div class="bandit-slot"><div class="bandit-slip"><div class="bandit-stars"></div></div></div>';
    const at = (part: string, top: number, height: number) => {
        (stand.querySelector(part) as HTMLElement).getBoundingClientRect = () => new DOMRect(0, top, 300, height);
    };
    at(".bandit-slot", slot, 100);
    at(".bandit-slip", slot - still, down + 60);
    at(".bandit-stars", slot - still + down - 44, 44);
    document.body.replaceChildren(stand);
    return stand;
}

const scrolled = (stand: HTMLElement) => {
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    bringSlipIntoView(stand);
    return (scrollBy.mock.calls[0]?.[0] as ScrollToOptions | undefined)?.top;
};

beforeEach(() => {
    window.innerHeight = SCREEN;
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it.each([0, 90])("scrolls down to the stars while %i px of the slip are still in the box", (still) => {
    expect(scrolled(machine({ slot: 600, down: 200, still }))).toBe(600 + 200 + TAB_BAR - SCREEN);
});

it("stays where the stars are in sight", () => {
    expect(scrolled(machine({ slot: 400, down: 200, still: 0 }))).toBeUndefined();
});

it("never scrolls past the title", () => {
    expect(scrolled(machine({ slot: 600, down: 900, still: 0 }))).toBe(600 - 60);
});
