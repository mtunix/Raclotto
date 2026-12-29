import { act, render, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { ingredientsForUser } from "../../../lib/api/__fixtures__/backendResponses";
import { StrictBrush, type StrictCanvas } from "../../../shared/ingredientArt/__fixtures__/strictCanvas";
import { SlotMachine } from "./SlotMachine";
import { dealReels } from "./reelStrips";

/** The pictures that take memory. */
let kept: Set<string>;

beforeEach(() => {
    kept = new Set();
    let made = 0;
    const brushes = new WeakMap<HTMLCanvasElement, StrictBrush>();
    vi.stubGlobal("Path2D", class {});
    vi.stubGlobal("requestAnimationFrame", (work: () => void) => setTimeout(work));
    vi.stubGlobal("cancelAnimationFrame", clearTimeout);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(358);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
        const brush = brushes.get(this) ?? new StrictBrush(this as unknown as StrictCanvas);
        brushes.set(this, brush);
        return brush as unknown as RenderingContext;
    });
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(new Blob()));
    URL.createObjectURL = () => {
        const url = `blob:${++made}`;
        kept.add(url);
        return url;
    };
    URL.revokeObjectURL = (url) => kept.delete(url);
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(URL, "createObjectURL");
    Reflect.deleteProperty(URL, "revokeObjectURL");
});

const byNight = () => vi.spyOn(window, "matchMedia").mockImplementation((query) =>
    ({ matches: query.includes("dark"), media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList);

function renderMachine(golden = false) {
    const items = ingredientsForUser.slice(0, 2);
    const reels = dealReels(items, 2);
    return render(
        <SlotMachine ref={createRef()} reels={reels} items={items} standing={0} clock={() => undefined} phase="resting" golden={golden} pays={false} canSpin onPush={() => {}} onHurry={() => {}}>
            {null}
        </SlotMachine>,
    );
}
const pictures = (container: HTMLElement) => container.querySelectorAll<HTMLImageElement>(".bandit-cutout");

it("can be used before it is painted, shows its pictures as they come, and gives them back when it leaves", async () => {
    const { container, unmount, getAllByRole } = renderMachine();
    expect(pictures(container)).toHaveLength(0);
    expect(getAllByRole("button", { name: "generate.banditSpin" })).not.toHaveLength(0);

    await waitFor(() => expect(container.querySelector(".bandit-button")).toHaveAttribute("data-painted"));
    await waitFor(() => expect(container.querySelectorAll(".bandit-cell .bandit-cutout")).toHaveLength(container.querySelectorAll(".bandit-cell").length));
    for (const { src } of pictures(container)) expect(kept).toContain(src);

    unmount();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(kept).toEqual(new Set());
});

it("hangs a lamp over the box by night, and leaves the corners in the dark", async () => {
    const day = renderMachine();
    expect(day.container.querySelectorAll(".bandit-dusk")).toHaveLength(0);
    day.unmount();
    byNight();

    const { container } = renderMachine();

    expect(container.querySelectorAll(".bandit-dusk")).toHaveLength(3);
    const lamp = await waitFor(() => {
        const found = container.querySelector<HTMLElement>(".bandit-lamp");
        expect(found).toBeInTheDocument();
        return found!;
    });
    // Its thread comes from above the machine, and its light from where the dusk begins.
    expect(parseFloat(lamp.style.top)).toBeLessThan(0);
    const [x, y] = lamp.style.transformOrigin.split(" ").map(parseFloat);
    expect(parseFloat(lamp.style.left) + x).toBeCloseTo(358 * 0.155);
    expect(parseFloat(lamp.style.top) + y).toBeCloseTo(60 - 13);
});
