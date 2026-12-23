// The backend refuses anything larger (`pan_photos.py`).
export const MAX_PHOTO_BYTES = 200_000;

/** What to try in turn, until the photo is small enough: the longer side in px, and the JPEG's quality. */
export const PHOTO_STEPS = [
    [1280, 0.8],
    [1280, 0.65],
    [1024, 0.65],
    [800, 0.6],
    [640, 0.5],
] as const;

/**
 * The photo in `file` drawn anew as a JPEG the backend takes, a data URL: upright, on white, never larger than
 * it was. Rejects when this browser can't open it, as with an iPhone's HEIC outside Safari.
 */
export function shrinkPhoto(file: Blob): Promise<string> {
    const address = URL.createObjectURL(file);
    // An <img> rather than createImageBitmap: it is turned as the photo says, and Safari opens HEIC in one.
    const image = new Image();
    image.src = address;
    return image
        .decode()
        .then(() => smallestNeeded(image.naturalWidth, image.naturalHeight, (width, height, quality) => encode(image, width, height, quality)))
        .finally(() => URL.revokeObjectURL(address));
}

/** The first step's JPEG that is small enough; `encode` draws it at a size and quality. */
export function smallestNeeded(
    width: number,
    height: number,
    encode: (width: number, height: number, quality: number) => string,
): string {
    for (const [side, quality] of PHOTO_STEPS) {
        const scale = Math.min(1, side / Math.max(width, height));
        const photo = encode(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), quality);
        if (bytesOf(photo) <= MAX_PHOTO_BYTES) return photo;
    }
    throw new Error("The photo stays too large");
}

function encode(image: HTMLImageElement, width: number, height: number, quality: number): string {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas to draw on");
    // A JPEG has no transparency, and would turn it black.
    context.fillStyle = "white";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    const photo = canvas.toDataURL("image/jpeg", quality);
    if (!photo.startsWith("data:image/jpeg;base64,")) throw new Error("The canvas gave no JPEG");
    return photo;
}

function bytesOf(dataUrl: string): number {
    const data = dataUrl.slice(dataUrl.indexOf(",") + 1);
    return (data.length / 4) * 3 - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
}
