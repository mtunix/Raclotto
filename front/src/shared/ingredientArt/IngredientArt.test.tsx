import { render } from "@testing-library/react";
import { IngredientType } from "../../api/generated/model";
import type { Drawing } from "./drawing";
import { neutralFills } from "./drawings/neutral";
import { IngredientArt } from "./IngredientArt";

const { hang, takeDown } = vi.hoisted(() => {
    const takeDown = vi.fn();
    return { takeDown, hang: vi.fn((_place: HTMLCanvasElement, _drawing: Drawing) => takeDown) };
});
vi.mock("./pictures", () => ({ hang }));

const NOTHING_KNOWN = {
    name: null, type: IngredientType.FILL, traits: [], meat: false, fish: false, vegetarian: false, vegan: true, allergens_checked: false, egg: false, nuts: false, shellfish: false,
};

it("shows its drawing while it is there, and leaves the name to the text beside it", () => {
    const { container, unmount } = render(<IngredientArt ingredient={NOTHING_KNOWN} className="reel" />);

    const place = container.querySelector("canvas.reel");
    expect(place).toHaveAttribute("aria-hidden", "true");
    expect(hang).toHaveBeenCalledExactlyOnceWith(place, expect.anything());
    expect(neutralFills.map((draw) => draw())).toContain(hang.mock.calls[0][1]);
    expect(takeDown).not.toHaveBeenCalled();

    unmount();
    expect(takeDown).toHaveBeenCalledTimes(1);
});
