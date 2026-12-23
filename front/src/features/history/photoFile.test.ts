import { MAX_PHOTO_BYTES, PHOTO_STEPS, shrinkPhoto, smallestNeeded } from "./photoFile";

const jpeg = (bytes: number) => `data:image/jpeg;base64,${btoa("\0".repeat(bytes))}`;

/** What was tried for a photo of this size, when a try gives `bytes(attempt)` bytes. */
function tries(width: number, height: number, bytes: (attempt: number) => number) {
    const tried: number[][] = [];
    const photo = smallestNeeded(width, height, (...step) => {
        tried.push(step);
        return jpeg(bytes(tried.length));
    });
    return { tried, photo };
}

it("scales the longer side to 1280 px and keeps the first that is small enough", () => {
    const { tried, photo } = tries(3000, 4000, () => MAX_PHOTO_BYTES);
    expect(tried).toEqual([[960, 1280, 0.8]]);
    expect(photo).toBe(jpeg(MAX_PHOTO_BYTES));
});

it("tries smaller and coarser while a photo is one byte too large", () => {
    const { tried, photo } = tries(4000, 3000, (attempt) => (attempt < 4 ? MAX_PHOTO_BYTES + 1 : 1000));
    expect(tried).toEqual([[1280, 960, 0.8], [1280, 960, 0.65], [1024, 768, 0.65], [800, 600, 0.6]]);
    expect(photo).toBe(jpeg(1000));
});

it("never makes a photo larger, nor a side vanish", () => {
    expect(tries(300, 200, () => 1).tried).toEqual([[300, 200, 0.8]]);
    expect(tries(20000, 3, () => 1).tried).toEqual([[1280, 1, 0.8]]);
});

it("gives up on a photo no step makes small enough", () => {
    expect(() => tries(4000, 3000, () => MAX_PHOTO_BYTES + 1)).toThrow();
    expect(PHOTO_STEPS).toHaveLength(5);
});

it("rejects a file this browser can't open, and lets go of it", async () => {
    const revoke = vi.fn();
    URL.createObjectURL = () => "blob:photo";
    URL.revokeObjectURL = revoke;
    HTMLImageElement.prototype.decode = () => Promise.reject(new DOMException("", "EncodingError"));

    await expect(shrinkPhoto(new Blob(["heic"]))).rejects.toThrow();
    expect(revoke).toHaveBeenCalledWith("blob:photo");

    Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
    Reflect.deleteProperty(URL, "createObjectURL");
    Reflect.deleteProperty(URL, "revokeObjectURL");
});
