import { useState } from "react";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { IngredientForUserDto } from "../../api/generated/model";
import { useAuthStore } from "../../AuthSlice";
import {
    availableCounts,
    generatedPicture,
    imageGeneration,
    ingredientsForUser,
    me,
    rating,
    rollOutcome,
    session,
} from "../../lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { renderRoute } from "../../testUtils";
import { BanditView } from "./BanditView";

// A bandit pan has one ingredient per column; the fixture's comes from a roll of three.
const pan = { ...rollOutcome.pan, ingredients: rollOutcome.pan.ingredients.slice(0, 2) };

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport()
        .on("GET", "/ingredients/available-counts", availableCounts)
        .on("POST", "/pans/generate/bandit", { ...rollOutcome, pan })
        .on("POST", "/ratings", rating)
        .on("GET", `/pans/${pan.id}`, pan)
        .on("POST", "/images/generate-profile-picture", generatedPicture)
        .on("GET", "/auth/me", me)
        .on("GET", "/images/generation", imageGeneration);
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
});

afterEach(() => {
    setTransport(previous);
    vi.useRealTimers();
});

let update: (ingredients: IngredientForUserDto[]) => void;

function Bandit() {
    const [ingredients, setIngredients] = useState(ingredientsForUser);
    update = setIngredients;
    return (
        <BanditView
            ingredients={ingredients}
            sessionKey={session.key}
            rollPreparationType={false}
            onRollPreparationTypeChange={() => {}}
            rollCheese={true}
            onRollCheeseChange={() => {}}
        />
    );
}

function renderBandit() {
    renderRoute(<Bandit />);
}

/** Spins two columns, the most the fixture's applicable ingredients allow, and lets them stop. */
async function spin() {
    renderBandit();
    fireEvent.click(await screen.findByRole("button", { name: "generate.decrease" }));
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "generate.banditSpin" }));
    await act(async () => {
        await vi.advanceTimersByTimeAsync(20000);
    });
    vi.useRealTimers();
    return screen.findByRole("dialog");
}

it("rolls the pan for the columns, then shows it once they stop", async () => {
    const dialog = await spin();

    expect(fake.last("POST", "/pans/generate/bandit")).toMatchObject({
        query: { session_key: session.key },
        body: { total_columns: 2, roll_prep_type: false, roll_cheese: true },
    });
    expect(within(dialog).getByText(pan.name as string)).toBeInTheDocument();
    expect(useAuthStore.getState().user?.experience_points).toBe(rollOutcome.reward.xp_after);
});

it("says when the pan is golden, and when a cheese strike kept its cheese from it", async () => {
    fake.on("POST", "/pans/generate/bandit", { ...rollOutcome, pan: { ...pan, highlights: ["golden_pan"], rolled_cheese: false, cheese_on_strike: true } });

    const dialog = await spin();

    expect(within(dialog).getByText("generate.goldenPan")).toBeInTheDocument();
    expect(within(dialog).getByText("generate.cheeseStruck")).toBeInTheDocument();
});

it("rates the result, and offers the level-up picture once it closes", async () => {
    const dialog = await spin();

    const fourthStar = within(dialog).getAllByRole("radio")[3];
    fireEvent.click(fourthStar.querySelector(".ant-rate-star-second") as HTMLElement);
    await waitFor(() => expect(fake.last("POST", "/ratings")?.body).toEqual({ pan_id: pan.id, rating: 4 }));
    expect(fake.last("POST", "/images/generate-profile-picture")).toBeUndefined();

    fireEvent.click(within(dialog.closest(".ant-modal") as HTMLElement).getByRole("button", { name: "Close" }));

    await waitFor(() => expect(fake.last("POST", "/images/generate-profile-picture")?.body)
        .toEqual({ level_id: rollOutcome.reward.level?.id }));
});

it("pulls the lever from the keyboard", async () => {
    const user = userEvent.setup();
    renderBandit();
    await user.click(await screen.findByRole("button", { name: "generate.decrease" }));

    const lever = screen.getByRole("button", { name: "generate.banditSpin" });
    act(() => lever.focus());
    expect(lever).toHaveFocus();
    await user.keyboard("{Enter}");

    await waitFor(() => expect(fake.last("POST", "/pans/generate/bandit")).toBeDefined());
});

it("stops every column on the pan's ingredients", async () => {
    const dialog = await spin();

    expect(within(dialog).getByText("Potato")).toBeInTheDocument();
    expect(within(dialog).getByText("Pork")).toBeInTheDocument();
    expect(dialog.querySelectorAll(".bandit-locked-emoji")).toHaveLength(2);
    expect(dialog.querySelector(".bandit-spinning-emoji")).toBeNull();
});

it("counts what the diet excludes against all available ingredients", async () => {
    renderBandit();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("generate.availableIngredients: 2 / 3 (1 generate.excluded)");
    expect(alert).toHaveTextContent("generate.availableSauces: 0 / 1 (1 generate.excluded)");
});

it("reports a failed roll and offers the lever again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("POST", "/pans/generate/bandit", () => {
        throw Object.assign(new Error("Server error"), { status: 500 });
    });
    renderBandit();
    fireEvent.click(await screen.findByRole("button", { name: "generate.decrease" }));
    fireEvent.click(screen.getByRole("button", { name: "generate.banditSpin" }));

    expect(await screen.findByText("generate.banditError")).toBeInTheDocument();
    expect(screen.getByText("generate.banditSpin")).toBeInTheDocument();
});

describe("when more becomes drawable meanwhile", () => {
    // Someone else has just checked it.
    const more = [...ingredientsForUser, { ...ingredientsForUser[0], id: 91, name: "Corn" }];
    const rolled = [expect.stringContaining("Potato"), expect.stringContaining("Pork")];
    const shownIn = (dialog: HTMLElement) => [...dialog.querySelectorAll(".bandit-reel")].map((reel) => reel.textContent);

    it("the reels keep spinning onto the rolled pan", async () => {
        renderBandit();
        fireEvent.click(await screen.findByRole("button", { name: "generate.decrease" }));
        vi.useFakeTimers();
        fireEvent.click(screen.getByRole("button", { name: "generate.banditSpin" }));
        await act(() => vi.advanceTimersByTimeAsync(3000));

        act(() => update(more));

        expect(document.querySelectorAll(".bandit-spinning-emoji")).toHaveLength(2);
        await act(() => vi.advanceTimersByTimeAsync(17000));
        vi.useRealTimers();
        expect(shownIn(await screen.findByRole("dialog"))).toEqual(rolled);
    });

    it("the open result keeps showing the rolled pan", async () => {
        const dialog = await spin();

        act(() => update(more));

        expect(shownIn(dialog)).toEqual(rolled);
        expect(dialog.querySelectorAll(".bandit-locked-emoji")).toHaveLength(2);
    });
});
