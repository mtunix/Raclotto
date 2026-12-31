import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { PersonalRecapDto } from "../../../api/generated/model";
import { personalRecap } from "../../../lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "../../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../../lib/api/transport";
import { currentPath, renderRoutes } from "../../../testUtils";
import type { PersonalImageContent } from "./personalImageLayout";
import { PersonalRecapView } from "./PersonalRecapView";
import { TURN_MS } from "./useStory";

// jsdom has no canvas: neither the ingredients' pictures nor the image can be painted here.
vi.mock("../../../shared/ingredientArt/pictures", () => ({ hang: () => () => {} }));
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
