import { act, screen, waitFor } from "@testing-library/react";
import { getMe } from "../../api/generated/endpoints/auth/auth";
import { useAuthStore } from "../../AuthSlice";
import { loginResult, newDisplay, pairedDisplay, stats, ingredientOfTheHour } from "../../lib/api/__fixtures__/backendResponses";
import { axiosTransport, setTransport, type Transport } from "../../lib/api/transport";
import { renderRoute, settle } from "../../testUtils";
import { openAnew } from "./displayToken";
import { TvView } from "./TvView";

interface Asked {
    method: string;
    url: string;
    headers: Record<string, string>;
    data?: unknown;
}

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("axios", () => ({
    __esModule: true,
    default: {
        request,
        isAxiosError: (error: unknown) => typeof error === "object" && error !== null && "isAxiosError" in error,
    },
}));

const answers = (data: unknown) => Promise.resolve({ data, headers: {} });
const refuses = () =>
    Promise.reject(Object.assign(new Error("401"), { isAxiosError: true, response: { status: 401, data: { errors: [] } } }));
const USERS = `Bearer ${loginResult.token}`;
const DISPLAYS = `Bearer ${newDisplay.token}`;

let previous: Transport;
let paired: boolean;

beforeEach(() => {
    localStorage.clear();
    paired = true;
    previous = setTransport(axiosTransport);
    request.mockReset();
    request.mockImplementation(({ method, url, headers }: Asked) => {
        const asDisplay = headers.Authorization === DISPLAYS;
        if (url === "/api/auth/me") return headers.Authorization === USERS ? answers(loginResult.user) : refuses();
        if (method === "POST" && url === "/api/displays") return answers(newDisplay);
        if (!asDisplay || !paired) return refuses();
        if (url === "/api/displays/me") return answers(pairedDisplay);
        if (url === "/api/stats") return answers(stats);
        if (url === "/api/events/ingredient-of-the-hour") return answers(ingredientOfTheHour);
        return answers({ game: null, card: null });
    });
    useAuthStore.getState().login(loginResult.token, loginResult.user);
});

afterEach(() => {
    setTransport(previous);
    act(() => useAuthStore.getState().logout());
});

const asked = () => request.mock.calls.map(([config]) => config as Asked);

it("asks for everything with the display's token, in a browser where somebody is signed in", async () => {
    renderRoute(<TvView />);

    expect(await screen.findByText("dashboard.tonight")).toBeInTheDocument();
    await settle();
    await waitFor(() => expect(asked().map(({ url }) => url)).toEqual(expect.arrayContaining(["/api/stats", "/api/bingo"])));

    const [opening, ...polls] = asked();
    expect(opening).toMatchObject({ method: "POST", url: "/api/displays" });
    expect(opening.headers).not.toHaveProperty("Authorization");
    expect(new Set(polls.map(({ headers }) => headers.Authorization))).toEqual(new Set([DISPLAYS]));
    expect(localStorage.getItem("display_token")).toBe(newDisplay.token);
});

it("leaves the user signed in when the display's token is refused, and their requests their own token", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    localStorage.setItem("display_token", newDisplay.token);
    paired = false;
    renderRoute(<TvView />);
    await waitFor(() => expect(asked().some(({ method }) => method === "POST")).toBe(true));

    await act(() => getMe());

    expect(asked().filter(({ url }) => url === "/api/auth/me").map(({ headers }) => headers.Authorization)).toEqual([USERS]);
    expect(useAuthStore.getState()).toMatchObject({ token: loginResult.token, isAuthenticated: true });
    expect(localStorage.getItem("auth_token")).toBe(loginResult.token);
});

it("gives up what it was when it gets a new code", async () => {
    localStorage.setItem("display_token", "rcd_former");
    renderRoute(<TvView />);

    await screen.findByText("dashboard.tonight");
    await settle();

    const opening = asked().find(({ method }) => method === "POST");
    expect(opening).toMatchObject({ data: { replaces: "rcd_former" } });
    expect(localStorage.getItem("display_token")).toBe(newDisplay.token);
});

it("gets one code for everybody who asks meanwhile, and another afterwards", async () => {
    const [one, other] = await Promise.all([openAnew(), openAnew()]);

    expect(other).toBe(one);
    expect(asked()).toHaveLength(1);

    await openAnew();
    expect(asked()).toHaveLength(2);
});

describe("a browser that keeps nothing", () => {
    const refuse = () => {
        throw new DOMException("full", "QuotaExceededError");
    };

    // The module remembers the token it could not store, which no other test should find.
    async function freshly() {
        vi.resetModules();
        const [{ displayToken, openAnew }, transport] = await Promise.all([
            import("./displayToken"),
            import("../../lib/api/transport"),
        ]);
        transport.setTransport(transport.axiosTransport);
        return { displayToken, openAnew };
    }

    it.each([
        ["without a storage", ["getItem", "setItem"]],
        ["with a full one that still has the last token", ["setItem"]],
    ] as const)("asks with its newest token until the page is closed, %s", async (_, refused) => {
        localStorage.setItem("display_token", "rcd_dead");
        const { displayToken, openAnew } = await freshly();
        const storage = refused.map((method) => vi.spyOn(Storage.prototype, method).mockImplementation(refuse));

        await openAnew();

        expect(displayToken()).toBe(newDisplay.token);
        for (const method of storage) method.mockRestore();
    });

    it("goes by the storage again once that takes a token, which another tab may replace", async () => {
        const { displayToken, openAnew } = await freshly();
        const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
        await openAnew();
        full.mockRestore();
        await openAnew();

        localStorage.setItem("display_token", "rcd_of_another_tab");

        expect(displayToken()).toBe("rcd_of_another_tab");
    });
});
