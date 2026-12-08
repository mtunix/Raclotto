import type { CSSProperties } from "react";
import type { FrameChoice } from "../../model/cardFrames";
import { accentBackground } from "./frameTextures";

type FrameStyle = CSSProperties & Record<`--${string}`, string>;

/** How a card wears its frame; the look itself is in PanCard.css. */
export interface PanFrame {
  className: string;
  style: FrameStyle;
  accent: CSSProperties;
}

/** A pan card's frame: a ring in the author's colour and style, an accent strip and an effect. */
export function panFrame(author: FrameChoice | null): PanFrame {
  const effect = author?.border_effect ?? "none";
  const style = author?.border_style ?? "solid";
  return {
    className: effect === "none" ? "pan-frame" : `pan-frame pan-frame-glows pan-frame-${effect}`,
    style: {
      "--frame-color": author?.color || "var(--ant-color-border)",
      "--frame-ring-style": style,
      // CSS draws a double line only from 3px.
      "--frame-ring-width": style === "double" ? "4px" : "2px",
    },
    accent: { background: accentBackground(author?.border_texture ?? null) },
  };
}
