import { type FrameChoice, wearing, worn } from "./cardFrames";

const frame: FrameChoice = { color: "#ff8800", border_style: "solid", border_texture: "cheese", border_effect: "none" };

it("puts a value on its slot and leaves the others", () => {
  expect(wearing(frame, "style", "dotted")).toEqual({ ...frame, border_style: "dotted" });
  expect(wearing(frame, "effect", "shimmer")).toEqual({ ...frame, border_effect: "shimmer" });
  expect(wearing(frame, "texture", "frost")).toEqual({ ...frame, border_texture: "frost" });
});

it("takes the texture off for none", () => {
  expect(wearing(frame, "texture", null)).toEqual({ ...frame, border_texture: null });
});

it("ignores a value the slot doesn't offer", () => {
  expect(wearing(frame, "style", "glow")).toBe(frame);
  expect(wearing(frame, "effect", null)).toBe(frame);
});

it("reads what a slot wears", () => {
  expect([worn(frame, "style"), worn(frame, "texture"), worn(frame, "effect")]).toEqual(["solid", "cheese", "none"]);
});
