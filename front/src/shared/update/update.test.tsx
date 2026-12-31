import type { MockInstance } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Outlet } from "react-router";
import { useAppStore } from "../../AppSlice";
import { learnBuild } from "../../lib/api/appBuild";
import { FakeTransport } from "../../lib/api/fakeTransport";
import * as transport from "../../lib/api/transport";
import { renderRoutes, settle } from "../../testUtils";
import { UpdateNotice } from "./UpdateNotice";
import { PageFailure } from "../ErrorPage/PageFailure";
import { page, useUpdateAtOnce, useUpdateWithNextPage } from "./update";

const OWN = "/assets/index-own.js";
const learn = (build: string) => act(() => learnBuild(build));

let reload: MockInstance<typeof page.reload>;
let server: FakeTransport;

beforeEach(() => {
    window.sessionStorage.clear();
    reload = vi.spyOn(page, "reload").mockImplementation(() => {});
    const script = document.createElement("script");
    script.type = "module";
    script.setAttribute("src", OWN);
    document.head.append(script);
    learnBuild(OWN);
    server = new FakeTransport().on("GET", "/health", { status: "ok", version: "2026.03" });
    transport.setTransport(server);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "fullscreenElement");
    useAppStore.setState(useAppStore.getInitialState());
    document.head.querySelector(`script[src="${OWN}"]`)?.remove();
});

function Frame() {
    useUpdateWithNextPage();
    return <><UpdateNotice /><Outlet /></>;
}

function Unattended() {
    useUpdateAtOnce();
    return null;
}

function openApp() {
    const children = ["/a", "/b", "/c"].map((path) => ({ path, element: <p>{path}</p> }));
    const { router } = renderRoutes([{ element: <Frame />, children }], "/a");
    return {
        goTo: async (path: string) => {
            await act(() => router.navigate(path));
            await settle();
        },
    };
}

it("says nothing and loads nothing while the server has the page's own build", async () => {
    const { goTo } = openApp();
    learn(OWN);
    await goTo("/b");

    expect(screen.queryByText("update.available")).not.toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
});

it("knows no update where the page has no build, as beside Vite's server", async () => {
    document.head.querySelector(`script[src="${OWN}"]`)?.remove();
    const { goTo } = openApp();
    learn("/assets/index-new.js");
    await goTo("/b");

    expect(screen.queryByText("update.available")).not.toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
});

it("tells whoever stays on the page, who can load it, and loads it by itself with the next page", async () => {
    const { goTo } = openApp();
    learn("/assets/index-new.js");
    expect(reload).not.toHaveBeenCalled();

    await goTo("/b");
    expect(reload).toHaveBeenCalledTimes(1);

    // Whoever asks gets it again, though this tab was loaded for this build already.
    await userEvent.click(screen.getByRole("button", { name: "update.load" }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
});

it("loads a build once, whatever a cache makes of it, and the one after it again", async () => {
    const { goTo } = openApp();
    learn("/assets/index-new.js");
    await goTo("/b");
    await goTo("/c");
    expect(reload).toHaveBeenCalledTimes(1);

    learn("/assets/index-newer.js");
    await goTo("/a");
    expect(reload).toHaveBeenCalledTimes(2);
});

it("cuts off neither a change on its way nor XP being told", async () => {
    const underway = vi.spyOn(transport, "changesUnderway").mockReturnValue(true);
    const { goTo } = openApp();
    learn("/assets/index-new.js");
    await goTo("/b");
    underway.mockReturnValue(false);
    act(() => useAppStore.setState({ xpNotification: { visible: true, reward: null, achievements: [] } }));
    await goTo("/c");
    expect(reload).not.toHaveBeenCalled();

    act(() => useAppStore.getState().hideXpNotification());
    await goTo("/a");
    expect(reload).toHaveBeenCalledTimes(1);
});

it("moves nothing under a pan being drawn", () => {
    openApp();
    act(() => useAppStore.setState({ roll: "drawing" }));
    learn("/assets/index-new.js");
    expect(screen.queryByText("update.available")).not.toBeInTheDocument();

    act(() => useAppStore.setState({ roll: "shown" }));
    expect(screen.getByText("update.available")).toBeInTheDocument();
});

it("leaves the app in place while the server can't be reached, and loads with a later page", async () => {
    server.on("GET", "/health", () => {
        throw new Error("Network Error");
    });
    const { goTo } = openApp();
    learn("/assets/index-new.js");
    await goTo("/b");
    expect(reload).not.toHaveBeenCalled();

    server.on("GET", "/health", { status: "ok", version: "2026.03" });
    await goTo("/c");
    expect(reload).toHaveBeenCalledTimes(1);
});

it("doesn't take a page away on which somebody has been for a while when the answer comes", async () => {
    let answer = () => {};
    server.on("GET", "/health", () => new Promise((resolve) => (answer = () => resolve({ status: "ok", version: "2026.03" }))));
    const { goTo } = openApp();
    learn("/assets/index-new.js");
    const now = vi.spyOn(performance, "now");
    await goTo("/b");
    now.mockReturnValue(performance.now() + 2_500);
    answer();
    await settle();

    expect(reload).not.toHaveBeenCalled();
});

describe("tried again and again", () => {
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    beforeEach(() => void vi.useFakeTimers());

    it("waits for an upload when somebody taps, and then loads once", async () => {
        const underway = vi.spyOn(transport, "changesUnderway").mockReturnValue(true);
        openApp();
        learn("/assets/index-new.js");
        act(() => screen.getByRole("button", { name: "update.load" }).click());
        await pass(3_000);
        expect(reload).not.toHaveBeenCalled();

        underway.mockReturnValue(false);
        await pass(5_000);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("is loaded at once where nobody taps, but only outside fullscreen", async () => {
        renderRoutes([{ path: "/tv", element: <Unattended /> }], "/tv");
        Object.defineProperty(document, "fullscreenElement", { configurable: true, value: document.body });
        learn("/assets/index-new.js");
        await pass(20_000);
        expect(reload).not.toHaveBeenCalled();

        Object.defineProperty(document, "fullscreenElement", { configurable: true, value: null });
        await pass(20_000);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("is loaded at once in place of a page that failed", async () => {
        renderRoutes([{ path: "/a", element: <PageFailure title="Failed" message="" /> }], "/a");
        learn("/assets/index-new.js");
        await pass(100);

        expect(reload).toHaveBeenCalledTimes(1);
    });
});
