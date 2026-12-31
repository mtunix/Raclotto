import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { PersonalRecapDto } from "../../../api/generated/model";
import { personalRecap } from "../../../lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "../../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../../lib/api/transport";
import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { currentPath, renderRoutes } from "../../../testUtils";
import { filledPan } from "../../generation/stage/filledPan";
import { FROM_RECAP } from "./openedFrom";
import type { PersonalImageContent } from "./personalImageLayout";
import { PersonalRecapView } from "./PersonalRecapView";
import { TURN_MS } from "./useStory";

// jsdom has no canvas: neither the ingredients' pictures nor the image can be painted here.
const { hang } = vi.hoisted(() => ({ hang: vi.fn((_place: HTMLCanvasElement, _drawing: Drawing) => () => {}) }));
vi.mock("../../../shared/ingredientArt/pictures", () => ({ hang }));
const { drawImage } = vi.hoisted(() => ({ drawImage: vi.fn<(order: { content: object }) => Promise<{ file: File; complete: boolean }>>() }));
vi.mock("../recapImage", () => ({ drawImage }));

const KEY = personalRecap.session.key;
const [potato, pork] = personalRecap.first_pan!.ingredients;
const recap: PersonalRecapDto = {
    ...personalRecap,
    pan_count: 3,
    pair: { first: potato, second: pork, pan_count: 2 },
    top_ingredients: [{ ingredient: potato, pan_count: 3 }, { ingredient: pork, pan_count: 2 }],
};
let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport();
    previous = setTransport(fake);
    hang.mockClear();
    drawImage.mockReset().mockResolvedValue({ file: new File(["png"], "evening.png", { type: "image/png" }), complete: true });
    URL.createObjectURL = () => "blob:evening";
    URL.revokeObjectURL = () => {};
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    setTransport(previous);
    Reflect.deleteProperty(URL, "createObjectURL");
    Reflect.deleteProperty(URL, "revokeObjectURL");
});

const card = () => document.querySelector<HTMLElement>("[data-kind]");
const shown = () => card()?.dataset.kind;
const button = (name: string) => screen.getByRole("button", { name });
const press = (key: string) => fireEvent.keyDown(window, { key });

async function open(of: PersonalRecapDto = recap) {
    fake.on("GET", "/sessions/recap/me", of);
    const result = renderRoutes([{ path: "/recap/:sessionKey/me", element: <PersonalRecapView /> }], `/recap/${KEY}/me`);
    await waitFor(() => expect(shown()).toBe("opening"));
    return result;
}
/** The story from here on by a clock the test moves. */
async function openWithClock(of?: PersonalRecapDto) {
    await open(of);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    // Starts the card's time anew, by this clock.
    press("ArrowRight");
    press("ArrowLeft");
}
const pass = (ms: number) => {
    act(() => { vi.advanceTimersByTime(ms); });
};
const reduceMotion = () => vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: query.includes("reduce"), media: query, onchange: null, addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
}));

it("asks for the evening of the session in the address", async () => {
    await open();
    expect(fake.last("GET", "/sessions/recap/me")?.query).toEqual({ session_key: KEY });
});

it("goes on by itself until the last card", async () => {
    await openWithClock({ ...recap, pair: null, top_ingredients: [], cheese_pan_count: 0, golden_pan_count: 0, favorite_pan: null });
    pass(TURN_MS - 1);
    expect(shown()).toBe("opening");
    pass(1);
    expect(shown()).toBe("first");
    for (let turn = 0; turn < 12; turn++) pass(TURN_MS);
    expect(shown()).toBe("closing");
});

it("waits while it is paused, and goes on with the time that was left", async () => {
    await openWithClock();
    pass(TURN_MS - 1000);
    fireEvent.click(button("myRecap.pause"));
    pass(TURN_MS * 3);
    expect(shown()).toBe("opening");
    fireEvent.click(button("myRecap.play"));
    pass(999);
    expect(shown()).toBe("opening");
    pass(1);
    expect(shown()).toBe("first");
});

it("gives a card its whole time again after it was scrolled by wheel", async () => {
    await openWithClock();
    pass(TURN_MS - 1000);
    fireEvent.wheel(card()!, { deltaY: 120 });
    pass(TURN_MS - 1);
    expect(shown()).toBe("opening");
    pass(1);
    expect(shown()).toBe("first");
});

it("waits on a page nobody sees", async () => {
    await openWithClock();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    pass(TURN_MS * 3);
    expect(shown()).toBe("opening");
    hidden.mockReturnValue(false);
    fireEvent(document, new Event("visibilitychange"));
    pass(TURN_MS);
    expect(shown()).toBe("first");
});

it("waits while it is touched or focused by keyboard", async () => {
    await openWithClock();
    fireEvent.pointerDown(card()!, { isPrimary: true, button: 0, clientX: 10, clientY: 10 });
    pass(TURN_MS * 3);
    fireEvent.pointerUp(card()!, { isPrimary: true, clientX: 10, clientY: 10 });
    // Held rather than tapped: it only goes on.
    expect(shown()).toBe("opening");

    act(() => button("myRecap.next").focus());
    pass(TURN_MS * 3);
    expect(shown()).toBe("opening");
    act(() => button("myRecap.next").blur());
    pass(TURN_MS);
    expect(shown()).toBe("first");
});

/** How browsers tell a focus by tap from one by keyboard; jsdom takes every focus for the keyboard's. */
const focusByTap = () => {
    vi.spyOn(HTMLElement.prototype, "matches").mockImplementation(function (this: HTMLElement, selector) {
        return selector !== ":focus-visible" && this.closest(selector) === this;
    });
};

it("goes on after a button was tapped, which has the focus then", async () => {
    await openWithClock();
    focusByTap();
    act(() => button("myRecap.next").focus());
    fireEvent.click(button("myRecap.next"), { detail: 1 });
    expect(shown()).toBe("first");
    pass(TURN_MS);
    expect(shown()).toBe("pans");
});

describe("a finger", () => {
    const at = { isPrimary: true, button: 0, clientX: 200, clientY: 200 };
    const finger = (identifier: number) => ({ identifier, target: card()! }) as unknown as Touch;
    const putDown = (...touches: Touch[]) => {
        if (touches.length === 1) fireEvent.pointerDown(card()!, at);
        fireEvent.touchStart(card()!, { touches });
    };

    it("that scrolls a card keeps it until it is lifted, and gives it its whole time again", async () => {
        await openWithClock();
        pass(TURN_MS - 1000);
        putDown(finger(0));
        // The browser scrolls from here on, with the finger still down.
        fireEvent.pointerCancel(card()!, at);
        pass(TURN_MS * 3);
        expect(shown()).toBe("opening");
        fireEvent.touchEnd(card()!, { touches: [] });
        pass(TURN_MS - 1);
        expect(shown()).toBe("opening");
        pass(1);
        expect(shown()).toBe("first");
    });

    it("that scrolled neither taps nor swipes", async () => {
        await openWithClock();
        press("ArrowRight");
        putDown(finger(0));
        fireEvent.pointerCancel(card()!, at);
        fireEvent.pointerUp(card()!, { ...at, clientX: 20 });
        fireEvent.touchEnd(card()!, { touches: [] });
        expect(shown()).toBe("first");
    });

    it("keeps the card while another one is lifted", async () => {
        await openWithClock();
        const [first, second] = [finger(0), finger(1)];
        putDown(first);
        putDown(first, second);
        pass(1000);
        fireEvent.pointerUp(card()!, at);
        fireEvent.touchEnd(card()!, { touches: [second] });
        pass(TURN_MS * 3);
        expect(shown()).toBe("opening");
        fireEvent.touchEnd(card()!, { touches: [] });
        pass(TURN_MS);
        expect(shown()).toBe("first");
    });

    it("that taps lets the next card go on, though its own card is gone before it is lifted", async () => {
        await openWithClock();
        vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 360, 700));
        const tapped = card()!;
        putDown(finger(0));
        fireEvent.pointerUp(tapped, at);
        expect(shown()).toBe("first");
        expect(tapped).not.toBeInTheDocument();
        fireEvent.touchEnd(tapped, { touches: [] });
        pass(TURN_MS);
        expect(shown()).toBe("pans");
    });
});

it("never turns by itself for whoever asked for less motion", async () => {
    reduceMotion();
    await openWithClock();
    pass(TURN_MS * 3);
    expect(shown()).toBe("opening");
    expect(screen.queryByRole("button", { name: "myRecap.pause" })).not.toBeInTheDocument();
    fireEvent.click(button("myRecap.next"));
    expect(shown()).toBe("first");
});

it("turns by keys, buttons, taps on either half and swipes", async () => {
    await open();
    press("ArrowRight");
    expect(shown()).toBe("first");
    press("ArrowLeft");
    expect(shown()).toBe("opening");
    // Nothing comes before it.
    press("ArrowLeft");
    expect(shown()).toBe("opening");

    fireEvent.click(button("myRecap.next"));
    fireEvent.click(button("myRecap.next"));
    fireEvent.click(button("myRecap.previous"));
    expect(shown()).toBe("first");

    const move = (from: [number, number], to: [number, number]) => {
        fireEvent.pointerDown(card()!, { isPrimary: true, button: 0, clientX: from[0], clientY: from[1] });
        fireEvent.pointerUp(card()!, { isPrimary: true, clientX: to[0], clientY: to[1] });
    };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 360, 700));
    move([300, 300], [302, 301]);
    expect(shown()).toBe("pans");
    move([60, 300], [60, 300]);
    expect(shown()).toBe("first");
    move([200, 300], [90, 310]);
    expect(shown()).toBe("pans");
    move([90, 300], [200, 310]);
    expect(shown()).toBe("first");
    // Scrolled, and neither a tap nor a swipe.
    move([200, 300], [230, 150]);
    expect(shown()).toBe("first");
});

it.each(["button", "Escape", "end"])("leads back to the recap by %s", async (way) => {
    await open();
    if (way === "Escape") press("Escape");
    else if (way === "button") fireEvent.click(button("myRecap.close"));
    else {
        for (let turn = 0; turn < 12; turn++) press("ArrowRight");
        expect(shown()).toBe("closing");
        fireEvent.click(screen.getAllByRole("button", { name: "myRecap.close" }).at(-1)!);
    }
    await waitFor(() => expect(currentPath()).toBe(`/recap/${KEY}`));
});

describe("closing", () => {
    const routes = [{ path: "/recap/:sessionKey/me", element: <PersonalRecapView /> }];
    const settleAt = (path: string) => waitFor(() => expect(currentPath()).toBe(path));
    const openAfter = async (path: string, state?: object) => {
        fake.on("GET", "/sessions/recap/me", recap);
        const { router } = renderRoutes(routes, "/start");
        if (path !== "/start") await act(() => router.navigate(path));
        await act(() => router.navigate(`/recap/${KEY}/me`, { state }));
        await waitFor(() => expect(shown()).toBe("opening"));
        return router;
    };

    it.each(["story", "text"])("goes back to the recap the %s was opened from, which is in the history once", async (way) => {
        const router = await openAfter(`/recap/${KEY}`, FROM_RECAP);
        if (way === "story") {
            // Twice before the page is gone, as impatient fingers do.
            act(() => {
                press("Escape");
                press("Escape");
            });
        } else {
            fireEvent.click(button("myRecap.showAll"));
            fireEvent.click(button("arrow-left myRecap.close"));
        }
        await settleAt(`/recap/${KEY}`);
        await act(() => router.navigate(-1));
        await settleAt("/start");
    });

    it("leads to the recap in place of a story opened by its address", async () => {
        const router = await openAfter("/start");
        press("Escape");
        await settleAt(`/recap/${KEY}`);
        await act(() => router.navigate(-1));
        await settleAt("/start");
    });
});

it.each([true, false])("draws a golden pan as one: %s", async (golden) => {
    const pan = { ...personalRecap.first_pan!, highlights: golden ? ["golden_pan" as const] : [] };
    await open({ ...recap, first_pan: pan, favorite_pan: { pan, stars: 4 } });
    const drawn = () => hang.mock.calls.map(([, drawing]) => drawing);
    press("ArrowRight");
    expect(shown()).toBe("first");
    expect(drawn()).toEqual([filledPan(pan.ingredients, golden)]);
    hang.mockClear();
    while (shown() !== "favorite") press("ArrowRight");
    expect(drawn().at(-1)).toEqual(filledPan(pan.ingredients, golden));
});

it.each([
    ["tapped", 1, "first"],
    ["pressed by keyboard", 0, "opening"],
])("starts again and goes on by itself only if that was not by keyboard: %s", async (_, detail, then) => {
    await openWithClock();
    for (let turn = 0; turn < 12; turn++) press("ArrowRight");
    fireEvent.click(button("myRecap.again"), { detail });
    expect(button("myRecap.next")).toHaveFocus();
    pass(TURN_MS);
    expect(shown()).toBe(then);
});

it.each([
    ["tapped", 1, "first"],
    ["pressed by keyboard", 0, "opening"],
])("takes the focus back from the text, and waits only for the keyboard: %s", async (_, detail, then) => {
    await openWithClock();
    fireEvent.click(button("myRecap.showAll"));
    fireEvent.click(button("play-circle myRecap.showStory"), { detail });
    expect(button("myRecap.showAll")).toHaveFocus();
    pass(TURN_MS);
    expect(shown()).toBe(then);
});

it("names what the card is scrolled in, where the keyboard may stop", async () => {
    await open();
    expect(screen.getByRole("group", { name: "myRecap.card" })).toContainElement(card());
});

it("starts again from the last card", async () => {
    await open();
    for (let turn = 0; turn < 12; turn++) press("ArrowRight");
    fireEvent.click(button("myRecap.again"));
    expect(shown()).toBe("opening");
    expect(button("myRecap.next")).toHaveFocus();
});

it("gives screen readers the whole evening as text beside the story, and shows it to whoever asks", async () => {
    await open();
    const article = screen.getByRole("article");
    expect(within(article).getByRole("heading", { level: 1 })).toHaveTextContent("myRecap.title");
    expect(within(article).getByText(/Potato, Pork/)).toBeInTheDocument();
    expect(within(article).getByText(/myRecap\.pairTogether/)).toBeInTheDocument();
    // The cards say the same, and are only looked at.
    expect(card()).toHaveAttribute("aria-hidden", "true");
    expect(card()!.querySelector("a, button, input, [tabindex]")).toBeNull();

    fireEvent.click(button("myRecap.showAll"));
    expect(card()).toBeNull();
    expect(screen.getByRole("article")).toHaveTextContent(article.textContent);
    expect(button("play-circle myRecap.showStory")).toHaveFocus();
    fireEvent.click(button("play-circle myRecap.showStory"));
    expect(shown()).toBe("opening");
});

it("says so to somebody without a pan, and when there is no such session", async () => {
    fake.on("GET", "/sessions/recap/me", { ...personalRecap, pan_count: 0, first_pan: null, largest_pan: null });
    const { unmount } = renderRoutes([{ path: "/recap/:sessionKey/me", element: <PersonalRecapView /> }], `/recap/${KEY}/me`);
    expect(await screen.findByText("myRecap.nothing")).toBeInTheDocument();
    fireEvent.click(button("arrow-left myRecap.close"));
    await waitFor(() => expect(currentPath()).toBe(`/recap/${KEY}`));
    unmount();

    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("GET", "/sessions/recap/me", () => { throw Object.assign(new Error("not found"), { response: { status: 404 } }); });
    renderRoutes([{ path: "/recap/:sessionKey/me", element: <PersonalRecapView /> }], "/recap/gone/me");
    expect(await screen.findByText("session.sessionNotFound")).toBeInTheDocument();
});

describe("the image", () => {
    const openImage = async () => {
        await open();
        for (let turn = 0; turn < 12; turn++) press("ArrowRight");
        fireEvent.click(button("myRecap.image"));
        return screen.findByRole("img", { name: "myRecap.preview" });
    };
    const contents = () => drawImage.mock.calls.map(([{ content }]) => content as PersonalImageContent);

    it("is previewed without ingredients, and with them once they are switched on", async () => {
        expect(await openImage()).toHaveAttribute("src", "blob:evening");
        expect(contents().map(({ ingredients }) => ingredients)).toEqual([null]);

        fireEvent.click(screen.getByRole("switch", { name: "myRecap.showIngredients" }));
        await waitFor(() => expect(contents()).toHaveLength(2));
        expect(contents()[1].ingredients?.top[0].name).toBe("Potato");
        expect(await screen.findByRole("img", { name: "myRecap.preview" })).toBeInTheDocument();
    });

    it("saves the very image of the preview", async () => {
        const saved: string[] = [];
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
        await openImage();
        fireEvent.click(button("download recap.saveImage"));
        await waitFor(() => expect(saved).toEqual(["evening.png"]));
        expect(drawImage).toHaveBeenCalledTimes(1);
    });

    it("keeps the story below still, and its keys to itself", async () => {
        await openImage();
        press("ArrowLeft");
        press("Escape");
        expect(shown()).toBe("closing");
    });

    it("says so when it can't be drawn, and draws it anew for the next tap", async () => {
        drawImage.mockRejectedValueOnce(new Error("no canvas"));
        await open();
        for (let turn = 0; turn < 12; turn++) press("ArrowRight");
        fireEvent.click(button("myRecap.image"));
        expect(await screen.findByRole("alert")).toHaveTextContent("recap.imageFailed");
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
        fireEvent.click(button("download recap.saveImage"));
        await waitFor(() => expect(drawImage).toHaveBeenCalledTimes(2));
    });
});
