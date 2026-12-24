import { canShareFiles, saveFile, shareFile } from "./sharedFile";

const file = new File(["picture"], "recap.png", { type: "image/png" });

function stubSharing(share: unknown, canShare: unknown) {
    vi.stubGlobal("navigator", { share, canShare });
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it.each([
    ["shares files", () => {}, () => true, true],
    ["shares only links", () => {}, () => false, false],
    ["can't say what it shares", () => {}, undefined, false],
    ["fails when asked", () => {}, () => { throw new TypeError(); }, false],
    ["shares nothing", undefined, undefined, false],
])("knows a browser that %s", (_, share, canShare, expected) => {
    stubSharing(share, canShare);
    expect(canShareFiles("image/png")).toBe(expected);
});

it("shares the file", async () => {
    const share = vi.fn(() => Promise.resolve());
    stubSharing(share, () => true);
    await expect(shareFile(file)).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ files: [file] });
});

it.each([
    ["AbortError", "cancelled"],
    ["NotAllowedError", "blocked"],
])("takes %s for a share that was %s", async (name, outcome) => {
    stubSharing(() => Promise.reject(new DOMException("", name)), () => true);
    await expect(shareFile(file)).resolves.toBe(outcome);
});

it("passes any other failure on", async () => {
    stubSharing(() => Promise.reject(new DOMException("", "DataError")), () => true);
    await expect(shareFile(file)).rejects.toThrow();
});

it("saves the file under its name and frees its address later", () => {
    vi.useFakeTimers();
    const revoke = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: () => "blob:recap", revokeObjectURL: revoke });
    let saved: [string, string] | undefined;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
        saved = [this.download, this.href];
    });
    saveFile(file);
    expect(saved).toEqual(["recap.png", "blob:recap"]);
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith("blob:recap");
    vi.useRealTimers();
});
