import type { UserSummaryDtoBorderTexture } from "../../api/generated/model";
import bread from "../../assets/textures/bread.webp";
import cheese from "../../assets/textures/cheese.webp";
import herbs01 from "../../assets/textures/herbs-01.webp";
import herbs02 from "../../assets/textures/herbs-02.webp";
import sauce01 from "../../assets/textures/sauce-01.webp";
import sauce02 from "../../assets/textures/sauce-02.webp";

export type FrameTexture = NonNullable<UserSummaryDtoBorderTexture>;

// The accent strip is a few pixels high: photos are scaled so their middle shows, patterns repeat at that height.
const photo = (url: string) => `url(${url}) center / 180px auto repeat-x`;

const BACKGROUNDS: Record<FrameTexture, string> = {
  cheese: photo(cheese),
  bread: photo(bread),
  "sauce-01": photo(sauce01),
  "sauce-02": photo(sauce02),
  "herbs-01": photo(herbs01),
  "herbs-02": photo(herbs02),
  "two-tone": "linear-gradient(90deg, var(--frame-color), oklch(from var(--frame-color) l c calc(h + 70)))",
  sparkle:
    "radial-gradient(circle, #fff 0 1px, transparent 1.5px) 0 0 / 12px 8px, " +
    "radial-gradient(circle, rgb(255 255 255 / 70%) 0 0.8px, transparent 1.3px) 6px 4px / 12px 8px, " +
    "linear-gradient(90deg, #c9961a, #f6d36b, #c9961a)",
  stack: "linear-gradient(180deg, #f5c542 0 34%, #d1493a 34% 67%, #6aa84f 67%)",
  grill: "repeating-linear-gradient(135deg, #3a2a20 0 3px, #9a6a3c 3px 10px)",
  leaf: "repeating-linear-gradient(45deg, #2f7d32 0 4px, #6cbf6f 4px 8px)",
  confetti:
    "radial-gradient(circle at 20% 50%, #e74c3c 0 1.5px, transparent 2px) 0 0 / 18px 8px, " +
    "radial-gradient(circle at 55% 30%, #3498db 0 1.5px, transparent 2px) 0 0 / 18px 8px, " +
    "radial-gradient(circle at 85% 70%, #f1c40f 0 1.5px, transparent 2px) 0 0 / 18px 8px, " +
    "var(--frame-color)",
  frost:
    "repeating-linear-gradient(60deg, rgb(255 255 255 / 85%) 0 1px, transparent 1px 6px), " +
    "repeating-linear-gradient(-60deg, rgb(255 255 255 / 85%) 0 1px, transparent 1px 6px), " +
    "linear-gradient(90deg, #9fd3ee, #e2f4fc, #9fd3ee)",
  fireworks:
    "radial-gradient(circle at 15% 50%, #ffd700 0 1.5px, transparent 2.5px) 0 0 / 26px 8px, " +
    "radial-gradient(circle at 55% 35%, #ff5fa8 0 1.5px, transparent 2.5px) 0 0 / 26px 8px, " +
    "radial-gradient(circle at 82% 65%, #5fd6ff 0 1.5px, transparent 2.5px) 0 0 / 26px 8px, " +
    "#1b1f3a",
};

/** The accent strip's CSS background: the texture, or the frame's colour without one. */
export function accentBackground(texture: FrameTexture | null): string {
  return texture ? BACKGROUNDS[texture] : "var(--frame-color)";
}
