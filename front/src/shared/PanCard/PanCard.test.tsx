import { render, screen } from "@testing-library/react";
import { panPage } from "../../lib/api/__fixtures__/backendResponses";
import { IngredientType } from "../../api/generated/model";
import { PanCardIngredients } from "./PanCard";

it("lists the sauces last, and only those with an icon", () => {
    const [first] = panPage.items[0].ingredients;
    const of = (id: number, name: string, type: IngredientType) => ({ ...first, id, name, type });
    render(
        <PanCardIngredients
            ingredients={[of(1, "Leek", IngredientType.FILL), of(2, "Salsa", IngredientType.SAUCE), of(3, "Potato", IngredientType.FILL)]}
        />,
    );

    const names = screen.getAllByText(/Leek|Salsa|Potato/);
    expect(names.map(({ textContent }) => textContent)).toEqual(["Leek", "Potato", "Salsa"]);
    expect(names.map((name) => name.querySelector("svg") !== null)).toEqual([false, false, true]);
});
