import { cleanup, render, screen, within } from "@testing-library/react";
import type { PlaceDto } from "../../../api/generated/model";
import { partyStats } from "../../../lib/api/__fixtures__/backendResponses";
import { HeadToHeadCard } from "./HeadToHeadCard";

const [kitchen, garden] = partyStats.places;
const [potato] = partyStats.pans.flatMap((pan) => pan.ingredients);

const places: PlaceDto[] = [
    { ...kitchen, pan_count: 3, people: 2, average_rating: 4.5, xp: 120, ingredient_of_the_hour: potato },
    { ...garden, pan_count: 1, people: 2, average_rating: null, xp: 150, ingredient_of_the_hour: null },
];

function cells(figure: string) {
    const row = screen.getByRole("rowheader", { name: figure }).closest("tr") as HTMLElement;
    return within(row).getAllByRole("cell");
}

const leading = (figure: string) => cells(figure).map((cell) => cell.classList.contains("dashboard-h2h-lead"));

beforeEach(() => {
    render(<HeadToHeadCard places={places} />);
});

it("puts the places side by side, a closed one marked", () => {
    const columns = screen.getAllByRole("columnheader");

    expect(columns.map((column) => column.textContent)).toEqual([kitchen.session.name, `${garden.session.name} · dashboard.closed`]);
    expect(within(columns[1]).getByText(/dashboard\.closed/)).toHaveClass("dashboard-place-closed");
});

it("shows each figure and highlights the place that leads it", () => {
    expect(cells("dashboard.pansTonight").map((cell) => cell.textContent)).toEqual(["3", "1"]);
    expect(leading("dashboard.pansTonight")).toEqual([true, false]);
    expect(leading("XP")).toEqual([false, true]);
});

it("highlights every place on a tie", () => {
    expect(cells("dashboard.atTheTable").map((cell) => cell.textContent)).toEqual(["2", "2"]);
    expect(leading("dashboard.atTheTable")).toEqual([true, true]);
});

it("keeps a closed place's figures, and a dash where it has none", () => {
    const [rated, unrated] = cells("dashboard.averageStars");
    expect(rated).toHaveTextContent(/^4[.,]5 ★$/);
    expect(unrated).toHaveTextContent("–");
    expect(leading("dashboard.averageStars")).toEqual([true, false]);
    expect(cells("XP").map((cell) => cell.textContent)).toEqual(["120", "150"]);
});

it("shows each place's ingredient of the hour", () => {
    expect(cells("ingredientOfTheHour.title").map((cell) => cell.textContent)).toEqual([potato.name, "–"]);
});

it("highlights nobody before anyone rolled", () => {
    cleanup();
    render(<HeadToHeadCard places={places.map((place) => ({ ...place, pan_count: 0 }))} />);

    expect(leading("dashboard.pansTonight")).toEqual([false, false]);
});
