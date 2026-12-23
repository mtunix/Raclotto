// What the backend takes as an uploaded picture.
const MAX_PICTURE_BYTES = 2 * 1024 * 1024;
export const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"];

// Avatars show a picture at most 400 px wide.
const MAX_PICTURE_SIDE = 512;

/** The translation key saying why `picture`, a data URL, can't be a profile picture, or null when it can. */
export function pictureProblem(picture: string): string | null {
  const [, type = "", data = ""] = /^data:([^;,]*);base64,(.*)$/.exec(picture) ?? [];
  if (!PICTURE_TYPES.includes(type)) return "auth.invalidImageType";
  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  if ((data.length / 4) * 3 - padding > MAX_PICTURE_BYTES) return "auth.imageTooLarge";
  return null;
}

/** The size to draw a picture at: its own, or scaled so that its longer side is as long as a picture's may be. */
export function pictureSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_PICTURE_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** `file` as a data URL, scaled down when it is larger than a picture needs to be. */
export async function readPicture(file: Blob): Promise<string> {
  const smaller = PICTURE_TYPES.includes(file.type) ? await scaledDown(file) : null;
  return smaller ?? readAsDataUrl(file);
}

/** Null when it is small enough already, or this browser can't decode it. */
async function scaledDown(file: Blob): Promise<string | null> {
  const image = await decoded(file);
  if (!image) return null;
  const size = pictureSize(image.width, image.height);
  if (size.width === image.width && size.height === image.height) return null;
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(image, 0, 0, size.width, size.height);
  image.close();
  // A browser that writes no WebP answers with a PNG, which keeps transparency too.
  return canvas.toDataURL("image/webp", 0.85);
}

function decoded(file: Blob): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap !== "function") return Promise.resolve(null);
  return createImageBitmap(file).catch(() => null);
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("The picture could not be read as a data URL"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("The picture could not be read"));
    reader.readAsDataURL(file);
  });
}

/** The letter an avatar shows for a user without a picture. */
export const initialOf = (name?: string) => name?.charAt(0).toUpperCase() || "U";
