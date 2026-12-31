import type { MockInstance } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Outlet } from "react-router";
import { useAppStore } from "../../AppSlice";
import { learnBuild } from "../../lib/api/appBuild";
import * as transport from "../../lib/api/transport";
import { renderRoutes } from "../../testUtils";
import { UpdateNotice } from "./UpdateNotice";
import { page, useUpdateAtOnce, useUpdateWithNextPage } from "./update";

const OWN = "/assets/index-own.js";
const learn = (build: string) => act(() => learnBuild(build));

let reload: MockInstance<typeof page.reload>;

beforeEach(() => {
    window.sessionStorage.clear();
    reload = vi.spyOn(page, "reload").mockImplementation(() => {});
    const script = document.createElement("script");
    script.type = "module";
    script.setAttribute("src", OWN);
    document.head.append(script);
    learnBuild(OWN);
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
    return { goTo: (path: string) => act(() => router.navigate(path)) };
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

    await userEvent.click(screen.getByRole("button", { name: "update.load" }));
    expect(reload).toHaveBeenCalledTimes(1);

    await goTo("/b");
    expect(reload).toHaveBeenCalledTimes(2);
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

it("is loaded at once where nobody taps, but only outside fullscreen", () => {
    vi.useFakeTimers();
    renderRoutes([{ path: "/tv", element: <Unattended /> }], "/tv");
    Object.defineProperty(document, "fullscreenElement", { configurable: true, value: document.body });
    learn("/assets/index-new.js");
    act(() => void vi.advanceTimersByTime(20_000));
    expect(reload).not.toHaveBeenCalled();

    Object.defineProperty(document, "fullscreenElement", { configurable: true, value: null });
    act(() => void vi.advanceTimersByTime(5_000));
    expect(reload).toHaveBeenCalledTimes(1);
});
