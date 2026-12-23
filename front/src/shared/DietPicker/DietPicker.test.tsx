import { fireEvent, render, screen, within } from "@testing-library/react";
import { ALLERGENS, DEFAULT_DIET_PREFERENCES } from "../../model/diet";
import { DietPicker } from "./DietPicker";

it("asks what the user eats apart from what they tolerate", () => {
    const onChange = vi.fn();
    render(<DietPicker values={DEFAULT_DIET_PREFERENCES} onChange={onChange} />);

    const eats = screen.getByRole("group", { name: "diet.eats" });
    const tolerates = screen.getByRole("group", { name: "diet.tolerates" });
    expect(within(eats).getByRole("button", { name: "tags.meat" })).toHaveAttribute("aria-pressed", "false");
    expect(within(tolerates).getByRole("button", { name: /tags\.gluten/ })).toHaveAttribute("aria-pressed", "true");

    expect(within(tolerates).getAllByRole("button")).toHaveLength(ALLERGENS.length);
    expect(screen.getByText("diet.allergenNote")).toBeInTheDocument();

    fireEvent.click(within(eats).getByRole("button", { name: "tags.meat" }));
    expect(onChange).toHaveBeenCalledWith("meat", true);
});
