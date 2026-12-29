import { useState } from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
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
import { renderRoute, settle } from "../../testUtils";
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

const machine = () => screen.getByRole("region", { name: "generate.banditMode" });
const reels = () => [...machine().querySelectorAll(".bandit-reel")];
/** What stands in the reels' windows. */
const shown = () => reels().map((reel) => {
    const strip = reel.querySelector<HTMLElement>("[data-strip]")!;
    const [, percent] = /translateY\((-?[\d.]+)%\)/.exec(strip.style.transform)!;
    return strip.children[1 + Math.round((-Number(percent) / 100) * strip.children.length)].textContent;
});
const turning = () => machine().querySelectorAll("[data-turning]").length;
const drawn = pan.ingredients.map(({ name }) => name);
const slip = () => screen.findByRole("heading", { name: pan.name as string });
const pull = () => fireEvent.click(screen.getByRole("button", { name: "generate.banditSpin" }));

/** Spins two columns, the most the fixture's applicable ingredients allow, and lets them stop. */
async function spin() {
    renderBandit();
    await screen.findByRole("button", { name: "generate.banditSpin" });
    vi.useFakeTimers();
    pull();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    vi.useRealTimers();
    await slip();
}

it("rolls the pan for the columns, then prints it once they stand", async () => {
    await spin();

    expect(fake.last("POST", "/pans/generate/bandit")).toMatchObject({
        query: { session_key: session.key },
        body: { total_columns: 2, roll_prep_type: false, roll_cheese: true },
    });
    expect(turning()).toBe(0);
    expect(shown()).toEqual(drawn);
    expect(useAuthStore.getState().user?.experience_points).toBe(rollOutcome.reward.xp_after);
});

it("stops the reels one after another, and keeps the pan to itself until the last", async () => {
    renderBandit();
    await screen.findByRole("button", { name: "generate.banditSpin" });
    vi.useFakeTimers();
    pull();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(turning()).toBe(2);
    await act(() => vi.advanceTimersByTimeAsync(900));
    expect(turning()).toBe(1);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.queryByText(pan.name as string)).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(600));

    expect(turning()).toBe(0);
    expect(screen.getByRole("status")).toHaveTextContent(`generate.yourPan: ${pan.name}. generate.inThisPan: ${drawn.join(", ")}`);
});

it("only ever shows ingredients the diet allows", async () => {
    renderBandit();
    await screen.findByRole("button", { name: "generate.banditSpin" });

    const allowed = ingredientsForUser.filter(({ available, applicable }) => available && applicable).map(({ name }) => name);
    const onReels = new Set([...machine().querySelectorAll(".bandit-cell")].map((cell) => cell.textContent));
    expect(onReels).toEqual(new Set(allowed));
});

it("stops at once when tapped, but not by the tap that pulled the lever", async () => {
    renderBandit();
    await screen.findByRole("button", { name: "generate.banditSpin" });
    vi.useFakeTimers();
    pull();
    await act(() => vi.advanceTimersByTimeAsync(100));
    fireEvent.click(screen.getByRole("button", { name: "generate.banditStop" }));
    expect(turning()).toBe(2);
    await act(() => vi.advanceTimersByTimeAsync(600));
    fireEvent.click(reels()[0]);

    expect(turning()).toBe(0);
    expect(shown()).toEqual(drawn);
    // Meant for the reels, not for another pan.
    fireEvent.click(screen.getByRole("button", { name: "generate.banditAgain" }));
    expect(turning()).toBe(0);
    vi.useRealTimers();
    await slip();
});

it("stops soon after the answer when it was tapped before", async () => {
    let answer = () => {};
    fake.on("POST", "/pans/generate/bandit", () => new Promise((resolve) => (answer = () => resolve({ ...rollOutcome, pan }))));
    renderBandit();
    await screen.findByRole("button", { name: "generate.banditSpin" });
    vi.useFakeTimers();
    pull();
    await act(() => vi.advanceTimersByTimeAsync(700));
    fireEvent.click(screen.getByRole("button", { name: "generate.banditStop" }));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(turning()).toBe(2);
    answer();
    await act(() => vi.advanceTimersByTimeAsync(1200));

    expect(turning()).toBe(0);
    vi.useRealTimers();
    await slip();
});

it("shows the pan even when it has another number of ingredients than the reels", async () => {
    fake.on("POST", "/pans/generate/bandit", rollOutcome);
    await spin();

    expect(shown()).toEqual(rollOutcome.pan.ingredients.map(({ name }) => name));
});

it("says when the pan is golden, and when a cheese strike kept its cheese from it", async () => {
    fake.on("POST", "/pans/generate/bandit", { ...rollOutcome, pan: { ...pan, highlights: ["golden_pan"], rolled_cheese: false, cheese_on_strike: true } });

    await spin();

    expect(screen.getByText("generate.goldenPan")).toBeInTheDocument();
    expect(screen.getByText("generate.cheeseStruck")).toBeInTheDocument();
});

it("rates the result, and offers the level-up picture once it closes", async () => {
    await spin();

    fireEvent.click(screen.getAllByRole("radio")[3].querySelector(".ant-rate-star-second") as HTMLElement);
    await waitFor(() => expect(fake.last("POST", "/ratings")?.body).toEqual({ pan_id: pan.id, rating: 4 }));
    expect(fake.last("POST", "/images/generate-profile-picture")).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "generate.banditDone" }));

    await waitFor(() => expect(fake.last("POST", "/images/generate-profile-picture")?.body)
        .toEqual({ level_id: rollOutcome.reward.level?.id }));
});

it("pulls the lever from the keyboard, and once more from the result", async () => {
    const user = userEvent.setup();
    renderBandit();
    const lever = await screen.findByRole("button", { name: "generate.banditSpin" });
    act(() => lever.focus());
    await user.keyboard("{Enter}");
    await slip();
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 600)));

    // The same button, so the focus never gets lost.
    expect(screen.getByRole("button", { name: "generate.banditAgain" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await settle();
    expect(turning()).toBe(2);
});

describe("another pull from the result", () => {
    const next = { ...rollOutcome, pan: { ...pan, id: pan.id + 1, name: "The next pan" } };
    const old = () => screen.queryByText(pan.name as string);

    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

    /** One roll done and rated, then the lever pulled again, which `answer` tells the pan. */
    async function pullAgain(answer: unknown) {
        renderBandit();
        await screen.findByRole("button", { name: "generate.banditSpin" });
        vi.useFakeTimers();
        pull();
        await pass(6000);
        fireEvent.click(screen.getAllByRole("radio")[3].querySelector(".ant-rate-star-second") as HTMLElement);
        await pass(0);
        expect(fake.last("POST", "/ratings")?.body).toEqual({ pan_id: pan.id, rating: 4 });
        fake.on("POST", "/pans/generate/bandit", answer);
        fireEvent.click(screen.getByRole("button", { name: "generate.banditAgain" }));
    }

    it("takes the old slip away, and never shows it beside the new reels", async () => {
        const seen: string[] = [];
        await pullAgain(next);

        await pass(100);
        expect(old()?.closest("[inert]")).not.toBeNull();
        expect(machine().querySelectorAll(".ant-rate-star-full")).toHaveLength(4);
        await pass(400);
        expect(old()).not.toBeInTheDocument();
        const watch = new MutationObserver(() => old() && seen.push("old slip"));
        watch.observe(machine(), { subtree: true, childList: true, attributes: true });
        await pass(5000);
        watch.disconnect();

        expect(seen).toEqual([]);
        expect(screen.getByRole("heading", { name: "The next pan" })).toBeInTheDocument();
        expect(machine().querySelectorAll(".ant-rate-star-full")).toHaveLength(0);
    });

    it("brings the old slip and its stars back when the roll fails, as its pan stands on the reels again", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        await pullAgain(() => {
            throw Object.assign(new Error("Server error"), { status: 500 });
        });
        await pass(5000);

        expect(screen.getByText("generate.banditError")).toBeInTheDocument();
        expect(old()).toBeInTheDocument();
        expect(old()?.closest("[inert]")).toBeNull();
        expect(shown()).toEqual(drawn);
        expect(machine().querySelectorAll(".ant-rate-star-full")).toHaveLength(4);
        expect(machine().querySelector(".bandit-confetti")).toBeNull();
    });
});

describe("the lever", () => {
    const arm = () => machine().querySelector<HTMLElement>(".bandit-lever")!;
    const drag = async (px: number) => {
        renderBandit();
        await screen.findByRole("button", { name: "generate.banditSpin" });
        arm().setPointerCapture = () => {};
        fireEvent.pointerDown(arm(), { clientY: 100 });
        fireEvent.pointerMove(arm(), { clientY: 100 + px });
        fireEvent.pointerUp(arm(), { clientY: 100 + px });
        fireEvent.click(arm());
        await settle();
    };

    it.each([["dragged down", 80], ["tapped", 0]])("spins when %s", async (_, px) => {
        await drag(px);
        expect(turning()).toBe(2);
    });

    it("springs back when let go too early", async () => {
        await drag(30);
        expect(turning()).toBe(0);
        expect(fake.last("POST", "/pans/generate/bandit")).toBeUndefined();
    });
});

it("counts what the diet excludes against all available ingredients", async () => {
    renderBandit();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("generate.availableIngredients: 2 / 3 (1 generate.excluded)");
    expect(alert).toHaveTextContent("generate.availableSauces: 0 / 1 (1 generate.excluded)");
});

it("reports a failed roll, stops the reels and offers the lever again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("POST", "/pans/generate/bandit", () => {
        throw Object.assign(new Error("Server error"), { status: 500 });
    });
    renderBandit();
    await screen.findByRole("button", { name: "generate.banditSpin" });
    pull();

    expect(await screen.findByText("generate.banditError")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "generate.banditSpin" })).toBeEnabled();
    expect(turning()).toBe(0);
});

describe("when more becomes drawable meanwhile", () => {
    // Someone else has just checked it.
    const more = [...ingredientsForUser, { ...ingredientsForUser[0], id: 91, name: "Corn" }];
    const onReels = () => [...machine().querySelectorAll(".bandit-cell")].map((cell) => cell.textContent);

    it("the reels keep spinning onto the rolled pan", async () => {
        renderBandit();
        await screen.findByRole("button", { name: "generate.banditSpin" });
        vi.useFakeTimers();
        pull();
        await act(() => vi.advanceTimersByTimeAsync(1000));

        act(() => update(more));

        expect(turning()).toBe(2);
        await act(() => vi.advanceTimersByTimeAsync(4000));
        vi.useRealTimers();
        await slip();
        expect(shown()).toEqual(drawn);
    });

    it("the reels keep showing the rolled pan, and have it with the next pull", async () => {
        await spin();

        act(() => update(more));
        expect(shown()).toEqual(drawn);
        expect(onReels()).not.toContain("Corn");

        await act(() => new Promise<void>((resolve) => setTimeout(resolve, 600)));
        fireEvent.click(screen.getByRole("button", { name: "generate.banditAgain" }));
        await settle();
        expect(onReels()).toContain("Corn");
    });
});
