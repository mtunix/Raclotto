import { render } from "@testing-library/react";
import { IngredientType } from "../../api/generated/model";
import { neutralFills } from "./drawings/neutral";
import { IngredientArt } from "./IngredientArt";

const NOTHING_KNOWN = {
    name: null, type: IngredientType.FILL, traits: [], meat: false, fish: false, vegetarian: false, vegan: true, allergens_checked: false, egg: false, nuts: false, shellfish: false,
};

it("draws each shape, and leaves the name to the text beside it", () => {
    const { container } = render(<IngredientArt ingredient={NOTHING_KNOWN} className="reel" />);

    const svg = container.querySelector("svg.reel");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    const paths = [...container.querySelectorAll("path")].map((path) => path.getAttribute("d"));
    expect(neutralFills.map((draw) => draw().map(({ d }) => d))).toContainEqual(paths);
});
