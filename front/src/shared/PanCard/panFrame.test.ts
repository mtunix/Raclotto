import type { FrameChoice } from "../../model/cardFrames";
import { accentBackground } from "./frameTextures";
import { panFrame } from "./panFrame";

const ada: FrameChoice = { color: "#ff8800", border_style: "dashed", border_texture: null, border_effect: "none" };

it("rings the card in the author's colour and style, with the accent in that colour", () => {
  expect(panFrame(ada)).toEqual({
    className: "pan-frame",
    style: { "--frame-color": "#ff8800", "--frame-ring-style": "dashed", "--frame-ring-width": "2px" },
    accent: { background: "var(--frame-color)" },
  });
});

it("frames a pan without an author in the theme's border colour", () => {
  expect(panFrame(null).style["--frame-color"]).toBe("var(--ant-color-border)");
});

it("draws a double ring wide enough to show both lines", () => {
  expect(panFrame({ ...ada, border_style: "double" }).style["--frame-ring-width"]).toBe("4px");
});

it("fills the accent with the texture", () => {
  expect(panFrame({ ...ada, border_texture: "grill" }).accent.background).toBe(accentBackground("grill"));
  expect(accentBackground("cheese")).toMatch(/^url\(.+\) center/);
});

it("lets every effect glow, each with its own class", () => {
  expect(panFrame({ ...ada, border_effect: "glow" }).className).toBe("pan-frame pan-frame-glows pan-frame-glow");
  expect(panFrame({ ...ada, border_effect: "aurora" }).className).toBe("pan-frame pan-frame-glows pan-frame-aurora");
});
