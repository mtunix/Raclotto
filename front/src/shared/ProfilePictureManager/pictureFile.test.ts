import { initialOf, pictureFileProblem, pictureProblem, readAsDataUrl } from "./pictureFile";

const MB = 1024 * 1024;
const dataUrl = (type: string, bytes: number) => `data:${type};base64,${btoa("\0".repeat(bytes))}`;

describe("pictureFileProblem", () => {
  it("accepts a PNG, JPEG or WebP picture up to 2 MB", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp"]) {
      expect(pictureFileProblem({ type, size: 2 * MB })).toBeNull();
    }
  });

  it("refuses any other type", () => {
    for (const type of ["application/pdf", "image/svg+xml", "image/gif", ""]) {
      expect(pictureFileProblem({ type, size: 10 })).toBe("auth.invalidImageType");
    }
  });

  it("refuses an image over 2 MB", () => {
    expect(pictureFileProblem({ type: "image/png", size: 2 * 1024 * 1024 + 1 })).toBe("auth.imageTooLarge");
  });
});

describe("pictureProblem", () => {
  it("measures the decoded size of a data URL", () => {
    expect(pictureProblem(dataUrl("image/jpeg", 2 * MB))).toBeNull();
    expect(pictureProblem(dataUrl("image/jpeg", 2 * MB - 1))).toBeNull();
    expect(pictureProblem(dataUrl("image/jpeg", 2 * MB + 1))).toBe("auth.imageTooLarge");
  });

  it("refuses another type or anything but a base64 data URL", () => {
    for (const picture of [dataUrl("image/svg+xml", 4), "https://example.com/me.png", "data:image/png,abc"]) {
      expect(pictureProblem(picture)).toBe("auth.invalidImageType");
    }
  });
});

it("reads a file as a data URL", async () => {
  await expect(readAsDataUrl(new File(["hi"], "a.png", { type: "image/png" }))).resolves.toBe("data:image/png;base64,aGk=");
});

it("an avatar without a picture shows the name's initial, or U without a name", () => {
  expect([initialOf("ada"), initialOf(""), initialOf(undefined)]).toEqual(["A", "U", "U"]);
});
