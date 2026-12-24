import { initialOf, pictureProblem, pictureSize, readPicture } from "./pictureFile";

const MB = 1024 * 1024;
const dataUrl = (type: string, bytes: number) => `data:${type};base64,${btoa("\0".repeat(bytes))}`;

describe("pictureProblem", () => {
  it("accepts a PNG, JPEG or WebP", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp"]) expect(pictureProblem(dataUrl(type, 10))).toBeNull();
  });

  it("measures the decoded size of a data URL", () => {
    expect(pictureProblem(dataUrl("image/jpeg", 2 * MB))).toBeNull();
    expect(pictureProblem(dataUrl("image/jpeg", 2 * MB - 1))).toBeNull();
    expect(pictureProblem(dataUrl("image/jpeg", 2 * MB + 1))).toBe("auth.imageTooLarge");
  });

  it("refuses another type or anything but a base64 data URL", () => {
    for (const picture of [dataUrl("image/svg+xml", 4), dataUrl("image/gif", 4), dataUrl("application/pdf", 4), "https://example.com/me.png", "data:image/png,abc"]) {
      expect(pictureProblem(picture)).toBe("auth.invalidImageType");
    }
  });
});

describe("pictureSize", () => {
  it("scales the longer side down to 512 px and never up", () => {
    expect(pictureSize(4032, 3024)).toEqual({ width: 512, height: 384 });
    expect(pictureSize(1080, 1920)).toEqual({ width: 288, height: 512 });
    expect(pictureSize(200, 100)).toEqual({ width: 200, height: 100 });
  });
});

it("reads a picture this browser can't scale as it is", async () => {
  await expect(readPicture(new File(["hi"], "a.png", { type: "image/png" }))).resolves.toBe("data:image/png;base64,aGk=");
});

it("an avatar without a picture shows the name's initial, or U without a name", () => {
  expect([initialOf("ada"), initialOf(""), initialOf(undefined)]).toEqual(["A", "U", "U"]);
});
