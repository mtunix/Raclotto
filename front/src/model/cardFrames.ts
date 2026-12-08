import {
  type FrameOptionDto,
  type FrameOptionDtoSlot,
  UserSummaryDtoBorderEffect,
  UserSummaryDtoBorderStyle,
  UserSummaryDtoBorderTexture,
  type UserSummaryDto,
} from "../api/generated/model";

/** What of a user frames their pan cards; the settings preview passes unsaved choices. */
export type FrameChoice = Pick<UserSummaryDto, "color" | "border_style" | "border_texture" | "border_effect">;

type Style = FrameChoice["border_style"];
type Texture = NonNullable<FrameChoice["border_texture"]>;
type Effect = FrameChoice["border_effect"];

const isStyle = (value: string): value is Style => Object.values<string>(UserSummaryDtoBorderStyle).includes(value);
const isTexture = (value: string): value is Texture => Object.values<string>(UserSummaryDtoBorderTexture).includes(value);
const isEffect = (value: string): value is Effect => Object.values<string>(UserSummaryDtoBorderEffect).includes(value);

/** One choice of a slot: a catalog option, or, for the texture, none. */
export type FrameValue = FrameOptionDto["value"] | null;

/** `frame` wearing `value` in `slot`; a value the slot doesn't offer leaves it as it is. */
export function wearing(frame: FrameChoice, slot: FrameOptionDtoSlot, value: FrameValue): FrameChoice {
  switch (slot) {
    case "style":
      return value !== null && isStyle(value) ? { ...frame, border_style: value } : frame;
    case "texture":
      return value === null || isTexture(value) ? { ...frame, border_texture: value } : frame;
    case "effect":
      return value !== null && isEffect(value) ? { ...frame, border_effect: value } : frame;
  }
}

/** What `frame` wears in `slot`. */
export function worn(frame: FrameChoice, slot: FrameOptionDtoSlot): FrameValue {
  switch (slot) {
    case "style":
      return frame.border_style;
    case "texture":
      return frame.border_texture;
    case "effect":
      return frame.border_effect;
  }
}
