import { StrictMode } from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import { mutate } from "swr";
import type { DisplayStateDto, SessionDto } from "../../api/generated/model";
import { getGetStatsKey } from "../../api/generated/endpoints/stats/stats";
import { useAuthStore } from "../../AuthSlice";
import i18n from "../../i18n";
import {
    bingo,
    ingredientOfTheHour,
    loginResult,
    newDisplay,
    pairedDisplay,
    session,
    stats,
    waitingDisplay,
} from "../../lib/api/__fixtures__/backendResponses";
import { report } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport, UnauthorizedError } from "../../lib/api/transport";
import { renderRoute } from "../../testUtils";
import { learnBuild } from "../../lib/api/appBuild";
import { page } from "../../shared/update/update";
import { TvView } from "./TvView";

let previous: Transport;
let fake: FakeTransport;
let codes: string[];

const refused = () => {
    throw new UnauthorizedError();
};
const unreachable = () => {
    throw new Error("Network Error");
};
const pairedWith = (shown: Partial<SessionDto> = {}, language: "de" | "en" | null = null): DisplayStateDto => ({
    waiting: null,
    paired: { language, session: { ...session, ...shown } },
});
const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const opened = () => fake.requests.filter(({ method, path }) => method === "POST" && path === "/displays");
const code = () => document.querySelector(".tv-code")?.textContent ?? null;

beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    codes = ["ACDEFH", "JKMNPR", "TWXY34"];
    fake = new FakeTransport()
        .on("POST", "/displays", () => {
            const next = codes.shift() ?? "none left";
            const waiting = { ...newDisplay.waiting, code: next };
            fake.on("GET", "/displays/me", { ...waitingDisplay, waiting });
            return { token: `rcd_${next}`, waiting };
        })
        .on("GET", "/displays/me", refused)
        .on("GET", "/stats", stats)
        .on("GET", "/bingo", bingo)
        .on("GET", "/events/ingredient-of-the-hour", ingredientOfTheHour);
    previous = setTransport(fake);
});
afterEach(() => {
    vi.useRealTimers();
    setTransport(previous);
});

async function open() {
    const view = renderRoute(<StrictMode><TvView /></StrictMode>);
    await pass(0.1);
    return view;
}

async function pair(state = pairedWith()) {
    fake.on("GET", "/displays/me", state);
    await pass(3.1);
}

it("shows a code and where to type it, asking for one only once", async () => {
    await open();

    expect(code()).toBe("ACD EFH");
    expect(screen.getByText("display.whereToType")).toBeInTheDocument();
    expect(opened()).toHaveLength(1);
    expect(fake.requests.some(({ path }) => path === "/stats")).toBe(false);
});

it("shows a new code once the last has expired", async () => {
    await open();

    fake.on("GET", "/displays/me", refused);
    await pass(3.2);

    expect(code()).toBe("JKM NPR");
    expect(opened()[1].body).toEqual({ replaces: "rcd_ACDEFH" });
});

it("becomes the session's dashboard when it is paired, and stays it after a reload", async () => {
    const { unmount } = await open();
    await pair();

    expect(code()).toBeNull();
    expect(screen.getByRole("heading", { name: session.name })).toBeInTheDocument();
    expect(screen.getByText("bingo.title")).toBeInTheDocument();
    unmount();

    await open();
    expect(screen.getByRole("heading", { name: session.name })).toBeInTheDocument();
    expect(opened()).toHaveLength(1);
});

it("goes back to a new code when it is unpaired or its session deleted", async () => {
    await open();
    await pair();

    for (const path of ["/displays/me", "/stats", "/bingo", "/events/ingredient-of-the-hour"]) fake.on("GET", path, refused);
    await pass(3.2);

    expect(code()).toBe("JKM NPR");
    expect(screen.queryByText("dashboard.tonight")).toBeNull();
});

describe("after a 401, until there is a new code", () => {
    let end = () => {};
    // Or whoever asks next waits for the same one.
    afterEach(() => act(() => Promise.resolve(end())));

    async function refuse(wasPaired: boolean, answer: () => unknown) {
        await open();
        if (wasPaired) await pair();
        fake.on("POST", "/displays", answer);
        for (const path of ["/displays/me", "/stats", "/bingo", "/events/ingredient-of-the-hour"]) fake.on("GET", path, refused);
        await pass(3.2);
    }
    const showsNothingOfBefore = () => {
        expect(code()).toBeNull();
        expect(screen.queryByText("dashboard.tonight")).toBeNull();
    };

    it.each([true, false])("shows nothing of before while one is on its way, paired before: %s", async (wasPaired) => {
        await refuse(wasPaired, () => new Promise((_, reject) => (end = () => reject(new Error("Network Error")))));

        expect(screen.getByText("display.opening")).toBeInTheDocument();
        showsNothingOfBefore();
    });

    it.each([true, false])("shows nothing of before while there is none to be had, paired before: %s", async (wasPaired) => {
        await refuse(wasPaired, unreachable);

        expect(screen.getByText("display.openFailed")).toBeInTheDocument();
        showsNothingOfBefore();
    });
});

it("keeps the dashboard while the server is out of reach, and says so", async () => {
    await open();
    await pair();

    for (const path of ["/displays/me", "/stats", "/bingo", "/events/ingredient-of-the-hour"]) fake.on("GET", path, unreachable);
    await pass(30);

    expect(screen.getByText("dashboard.tonight")).toBeInTheDocument();
    expect(screen.getByText("connection.lostSince")).toBeInTheDocument();
    expect(opened()).toHaveLength(1);

    fake.on("GET", "/displays/me", pairedWith()).on("GET", "/stats", stats);
    await pass(5.1);
    expect(screen.queryByText("connection.lostSince")).toBeNull();
});

it("says while it waits, too, that the server is out of reach", async () => {
    await open();

    fake.on("GET", "/displays/me", unreachable);
    await pass(25);

    expect(screen.getByText("connection.lostSince")).toBeInTheDocument();
    expect(code()).toBe("ACD EFH");
});

it("tries again by itself when there is no code to be had", async () => {
    const answer = fake;
    const working = () => {
        fake.on("GET", "/displays/me", waitingDisplay);
        return newDisplay;
    };
    answer.on("POST", "/displays", unreachable);
    await open();
    expect(screen.getByText("display.openFailed")).toBeInTheDocument();

    answer.on("POST", "/displays", working);
    await pass(15.1);

    expect(code()?.replace(" ", "")).toBe(newDisplay.waiting.code);
});

it.each([true, false])("gives up a session, active %s, for a new code when somebody at the screen asks", async (active) => {
    await open();
    await pair(pairedWith({ active }));
    expect(screen.getByText("dashboard.tonight")).toBeInTheDocument();
    expect(screen.queryByText("display.ended") === null).toBe(active);

    fireEvent.click(screen.getByRole("button", { name: "display.newCode" }));
    await pass(0.1);

    expect(code()).toBe("JKM NPR");
    expect(opened()[1].body).toEqual({ replaces: "rcd_ACDEFH" });
});

it("speaks the language of whoever paired it, and afterwards its own again", async () => {
    await i18n.changeLanguage("de");
    const { unmount } = await open();
    await pair(pairedWith({}, "en"));
    expect(i18n.language).toBe("en");

    unmount();
    expect(i18n.language).toBe("de");
});

it("shows what the backend answers for a paired one", async () => {
    await open();
    await pair(pairedDisplay);

    expect(screen.getByText("dashboard.party")).toBeInTheDocument();
});

it("keeps the screen on while it shows a session", async () => {
    const release = vi.fn(() => Promise.resolve());
    const lock = vi.fn(() => Promise.resolve({ release }));
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: lock } });
    try {
        await open();
        expect(lock).not.toHaveBeenCalled();
        await pair();
        expect(lock).toHaveBeenCalledWith("screen");
    } finally {
        Reflect.deleteProperty(navigator, "wakeLock");
    }
});

it("says inside what fills the screen in fullscreen that the session is over", async () => {
    await open();
    await pair(pairedWith({ active: false }));

    expect(document.querySelector(".dashboard")).toContainElement(screen.getByText("display.ended"));
});

it("shows nothing that whoever is signed in to this browser was answered", async () => {
    // The same address as the screen's own request.
    await mutate(getGetStatsKey({ session_key: session.key }), { ...stats, counters: { ...stats.counters, pan_count: 4711 } }, { revalidate: false });
    fake.on("GET", "/stats", () => new Promise(() => {}));
    const { unmount } = renderRoute(<TvView />, { sharedCache: true });
    await pass(0.1);
    await pair();

    expect(screen.getByRole("heading", { name: session.name })).toBeInTheDocument();
    expect(screen.queryByText(/4[.,]?711/)).toBeNull();
    unmount();
    await mutate(() => true, undefined, { revalidate: false });
});

it("asks for the feed at once when a poll brings a win at bingo", async () => {
    await open();
    await pair();
    const asked = () => fake.requests.filter(({ path }) => path === "/stats").length;
    const before = asked();

    await act(() => report({ type: "bingoWon", sessionKey: session.key }));
    await pass(0.1);

    expect(asked()).toBe(before + 1);
});

it("asks for nothing but what a display may, also where somebody is signed in", async () => {
    useAuthStore.setState({ token: loginResult.token, user: loginResult.user, userId: loginResult.user.id, isAuthenticated: true });
    await open();
    await pair(pairedDisplay);
    await pass(31);

    expect(new Set(fake.requests.map(({ path }) => path))).toEqual(
        new Set(["/displays", "/displays/me", "/stats", "/bingo", "/events/ingredient-of-the-hour"]),
    );
    act(() => useAuthStore.getState().logout());
});

it("loads an update by itself, as nobody may stand near", async () => {
    const reload = vi.spyOn(page, "reload").mockImplementation(() => {});
    const script = document.createElement("script");
    script.type = "module";
    script.setAttribute("src", "/assets/index-own.js");
    document.head.append(script);
    fake.on("GET", "/health", { status: "ok", version: "2026.03" });
    renderRoute(<TvView />);
    act(() => learnBuild("/assets/index-new.js"));
    await pass(1);

    expect(reload).toHaveBeenCalledTimes(1);
    script.remove();
    reload.mockRestore();
});
