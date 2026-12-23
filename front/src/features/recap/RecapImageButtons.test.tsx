import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { SessionRecapDto } from "../../api/generated/model";
import { sessionRecap } from "../../lib/api/__fixtures__/backendResponses";
import { renderRoute, settle } from "../../testUtils";
import { RecapImageButtons } from "./RecapImageButtons";

// jsdom has no canvas, fonts or picture decoding: a canvas that keeps the texts it was asked to draw.
let drawn: string[][];
let saved: string[];
let loadFont: ReturnType<typeof vi.fn<(font: string, text: string) => Promise<unknown>>>;
/** Where painting was limited to when each text was written, and every such limit. */
let textClips: { text: string; clip: number[] }[];
let clips: number[][];
// `t` as `useTranslation` gives it; a new one stands for the user's language arriving.
const translation = vi.hoisted(() => ({ t: (key: string) => key }));
vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: translation.t }),
    initReactI18next: { type: "3rdParty", init: () => {} },
}));
let toBlob: (done: (blob: Blob | null) => void) => void;

beforeEach(() => {
    drawn = [];
    saved = [];
    textClips = [];
    clips = [];
    loadFont = vi.fn(() => Promise.resolve([]));
    toBlob = (done) => done(new Blob(["png"]));
    vi.stubGlobal("Path2D", class { lineTo() {} closePath() {} });
    Object.defineProperty(document, "fonts", { configurable: true, value: { load: (font: string, text: string) => loadFont(font, text) } });
    HTMLImageElement.prototype.decode = () => Promise.resolve();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => {
        const texts: string[] = [];
        drawn.push(texts);
        const ignore = () => {};
        let box: number[] = [];
        let clip: number[] = [];
        return {
            measureText: (text: string) => ({ width: text.length * 20 }),
            fillText: (text: string) => {
                texts.push(text);
                textClips.push({ text, clip });
            },
            rect: (...area: number[]) => { box = area; },
            clip: () => { clip = box; clips.push(box); },
            restore: () => { clip = []; },
            fillRect: ignore, drawImage: ignore, save: ignore, beginPath: ignore, roundRect: ignore, fill: ignore,
        };
    }) as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => toBlob(done));
    URL.createObjectURL = () => "blob:recap";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
        saved.push(this.download);
    });
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, "fonts");
    Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
    Reflect.deleteProperty(URL, "createObjectURL");
    Reflect.deleteProperty(window, "requestIdleCallback");
    Reflect.deleteProperty(window, "cancelIdleCallback");
    Reflect.deleteProperty(navigator, "share");
    Reflect.deleteProperty(navigator, "canShare");
});

function stubShare(share: (data: ShareData) => Promise<void>) {
    const spy = vi.fn(share);
    Object.defineProperty(navigator, "share", { configurable: true, value: spy });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    return spy;
}

const saveButton = () => screen.getByRole("button", { name: /recap\.saveImage/ });
const shareButton = () => screen.getByRole("button", { name: /recap\.shareImage/ });

it("saves the image once for two taps, and draws it only for a tap where nothing can be shared", async () => {
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    await settle();
    expect(drawn).toHaveLength(0);
    expect(screen.queryByText("recap.shareImage")).not.toBeInTheDocument();

    fireEvent.click(saveButton());
    fireEvent.click(saveButton());
    await waitFor(() => expect(saved).toHaveLength(1));
    await settle();
    expect(saved).toEqual([expect.stringMatching(/^raclotto-.+\.png$/)]);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toContain(sessionRecap.best_pan?.name);
});

it("draws nothing before the fonts of its texts are there, and draws without one that can't be loaded", async () => {
    const arrivals: (() => void)[] = [];
    loadFont.mockImplementation(() => new Promise((resolve) => { arrivals.push(() => resolve([])); }));
    loadFont.mockImplementationOnce(() => Promise.reject(new Error("offline")));
    renderRoute(<RecapImageButtons recap={sessionRecap} />);

    fireEvent.click(saveButton());
    await settle();
    expect(drawn).toHaveLength(0);
    expect(loadFont.mock.calls[0][0]).toMatch(/84px 'Bricolage Grotesque Variable'/);
    expect(loadFont.mock.calls[0][1]).toContain(sessionRecap.session.name);

    for (const arrive of arrivals) arrive();
    await waitFor(() => expect(saved).toHaveLength(1));
});

it("offers nothing without a pan to name", () => {
    renderRoute(<RecapImageButtons recap={{ ...sessionRecap, best_pan: null, boldest_pan: null, worst_pan: null }} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("says so when the image can't be made, and tries again on the next tap", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    toBlob = (done) => done(null);
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    fireEvent.click(saveButton());
    expect(await screen.findByText("recap.imageFailed")).toBeInTheDocument();
    expect(saved).toEqual([]);

    toBlob = (done) => done(new Blob(["png"]));
    await waitFor(() => expect(saveButton()).toBeEnabled());
    fireEvent.click(saveButton());
    await waitFor(() => expect(saved).toHaveLength(1));
});

it("has the image ready before the tap that shares it", async () => {
    const share = stubShare(() => Promise.resolve());
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    await waitFor(() => expect(drawn).toHaveLength(1));
    await settle();

    fireEvent.click(shareButton());
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0].files?.[0].name).toMatch(/^raclotto-/);
    await settle();
    expect(drawn).toHaveLength(1);
});

it("says nothing when the share sheet is closed", async () => {
    const share = stubShare(() => Promise.reject(new DOMException("", "AbortError")));
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    fireEvent.click(shareButton());
    await waitFor(() => expect(share).toHaveBeenCalled());
    await waitFor(() => expect(shareButton()).toBeEnabled());
    // A toast shows a moment after it is asked for.
    await expect(screen.findByText(/recap\.image/)).rejects.toThrow();
});

it("asks for another tap when the browser no longer counts the first", async () => {
    stubShare(() => Promise.reject(new DOMException("", "NotAllowedError")));
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    fireEvent.click(shareButton());
    expect(await screen.findByText("recap.imageReady")).toBeInTheDocument();
});

it("draws the recap anew once it changed, as after the session was reopened and closed again", async () => {
    stubShare(() => Promise.resolve());
    const later: SessionRecapDto = { ...sessionRecap, best_pan: { ...sessionRecap.best_pan!, name: "Zugabe" } };
    function Evening() {
        const [recap, setRecap] = useState(sessionRecap);
        return (
            <>
                <button onClick={() => setRecap(later)}>refetch</button>
                <RecapImageButtons recap={recap} />
            </>
        );
    }
    renderRoute(<Evening />);
    await waitFor(() => expect(drawn).toHaveLength(1));
    fireEvent.click(screen.getByText("refetch"));
    await waitFor(() => expect(drawn).toHaveLength(2));
    await settle();
    fireEvent.click(saveButton());
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(drawn).toHaveLength(2);
    expect(drawn[1]).toContain("Zugabe");
});

const never = () => new Promise<never>(() => {});
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

it("waits three seconds for a font that never comes, then draws without it", async () => {
    vi.useFakeTimers();
    loadFont.mockImplementation(never);
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    fireEvent.click(saveButton());
    await pass(2900);
    expect(drawn).toHaveLength(0);
    await pass(200);
    expect(saved).toHaveLength(1);
});

it("neither opens the share sheet nor says anything once the page was left", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const share = stubShare(() => Promise.resolve());
    loadFont.mockImplementation(never);
    for (const result of [new Blob(["png"]), null]) {
        toBlob = (done) => done(result);
        const { unmount } = renderRoute(<RecapImageButtons recap={sessionRecap} />);
        fireEvent.click(shareButton());
        await pass(1000);
        unmount();
        await pass(3000);
    }
    expect(drawn).toHaveLength(2);
    expect(share).not.toHaveBeenCalled();
    expect(screen.queryByText(/recap\./)).not.toBeInTheDocument();
});

it("still saves what was asked for before the page was left", async () => {
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    fireEvent.click(saveButton());
    cleanup();
    await waitFor(() => expect(saved).toHaveLength(1));
});

it("draws again after a font was missing, and keeps the image once it has them all", async () => {
    loadFont.mockImplementationOnce(() => Promise.reject(new Error("offline")));
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    for (const [taps, drawings] of [[1, 1], [2, 2], [3, 2]]) {
        await waitFor(() => expect(saveButton()).toBeEnabled());
        fireEvent.click(saveButton());
        await waitFor(() => expect(saved).toHaveLength(taps));
        await settle();
        expect(drawn).toHaveLength(drawings);
    }
});

it("shares what it drew without a font on the tap it asked for, or a slow font would block every tap", async () => {
    loadFont.mockImplementation(() => Promise.reject(new Error("offline")));
    const share = stubShare(() => Promise.reject(new DOMException("", "NotAllowedError")));
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    fireEvent.click(shareButton());
    expect(await screen.findByText("recap.imageReady")).toBeInTheDocument();
    const before = drawn.length;
    fireEvent.click(shareButton());
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    expect(drawn).toHaveLength(before);
});

it("draws ahead only when the browser is idle, and once though the texts are looked up anew", async () => {
    stubShare(() => Promise.resolve());
    const waiting = new Map<number, () => void>();
    let id = 0;
    window.requestIdleCallback = (callback) => {
        waiting.set(++id, callback as () => void);
        return id;
    };
    window.cancelIdleCallback = (handle) => void waiting.delete(handle);
    const idle = () => act(async () => {
        for (const callback of waiting.values()) callback();
        waiting.clear();
        await Promise.resolve();
    });
    function Evening() {
        const [recap, setRecap] = useState(sessionRecap);
        return (
            <>
                <button onClick={() => setRecap({ ...sessionRecap })}>refetch</button>
                <RecapImageButtons recap={recap} />
            </>
        );
    }
    const { unmount } = renderRoute(<Evening />);
    await settle();
    expect(drawn).toHaveLength(0);
    await idle();
    await waitFor(() => expect(drawn).toHaveLength(1));

    translation.t = (key: string) => key;
    fireEvent.click(screen.getByText("refetch"));
    await settle();
    await idle();
    await settle();
    expect(drawn).toHaveLength(1);

    unmount();
    renderRoute(<RecapImageButtons recap={sessionRecap} />).unmount();
    expect(waiting.size).toBe(0);
});

it("says that sharing failed, not drawing, and leaves saving open meanwhile", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fail = () => {};
    const share = stubShare(() => new Promise((_, reject) => { fail = () => reject(new DOMException("", "DataError")); }));
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    fireEvent.click(shareButton());
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(saveButton()).toBeEnabled();
    fireEvent.click(saveButton());
    await waitFor(() => expect(saved).toHaveLength(1));

    fail();
    expect(await screen.findByText("recap.shareFailed")).toBeInTheDocument();
    expect(screen.queryByText("recap.imageFailed")).not.toBeInTheDocument();
});

it("keeps each text to its own line and half a star as a half", async () => {
    renderRoute(<RecapImageButtons recap={sessionRecap} />);
    fireEvent.click(saveButton());
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(textClips.length).toBeGreaterThan(5);
    for (const { clip } of textClips) {
        expect(clip).toHaveLength(4);
        // The title's line, the tallest, and what may spill over it.
        expect(clip[3]).toBeLessThanOrEqual(145);
    }
    // 4.5 stars: four whole ones and a half, 46px wide.
    const stars = clips.filter(([, , , height]) => height === 46).map(([, , width]) => width);
    expect(stars.slice(0, 5)).toEqual([46, 46, 46, 46, 23]);
});
