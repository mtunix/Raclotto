import { scatter } from "../../../../shared/ingredientArt/cut";
import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { round } from "../../../../shared/ingredientArt/path";

/** The papers the bandit is made of, and what the evening makes of them. */
export const KRAFT = "#CB935A";
/** The inside of the box, which the light has never bleached, and a cut through it. */
export const INSIDE = "#DDB079";
export const PLY = "#A9723E";
export const FLAP = "#B97F47";
export const HOLLOW = "#4B3322";
export const SLIT = "#35220F";
export const STICK = "#E3C595";
export const CHEESE = "#F6BE34";
export const BRICK = "#C24E2A";
export const NIGHT = "#2F3E55";
export const CREAM = "#F4E9D3";
export const PINK = "#EBA596";
export const SAGE = "#A8B797";
export const BLUE = "#7FA3AC";
export const GREEN = "#5F7F45";
export const GINGER = "#D9843A";
export const CHOC = "#4B2E21";
export const FOIL = "#DFA936";
export const FOIL_INSIDE = "#F2CC68";
export const PRINT = "#7E4214";

/** Red, green and blue as the light leaves them. */
export type Light = readonly [red: number, green: number, blue: number];
/** The lamp's, and what is out of its cone. */
export const LAMP: Light = [0.955, 0.835, 0.66];
export const DUSK: Light = [0.665, 0.565, 0.51];

const HEX = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i;

function lit(color: string, light: Light): string {
    return color.replace(HEX, (_, ...channels: string[]) =>
        `#${light.map((share, i) => Math.round(parseInt(channels[i], 16) * share).toString(16).padStart(2, "0")).join("")}`);
}

/** The drawing as it looks in this light. The colours change rather than the picture, so nothing gets a dark seam. */
export const inLight = (drawing: Drawing, light: Light | undefined, instead: Record<string, string> = {}): Drawing =>
    drawing.map(({ fill, stroke, ...shape }) => ({
        ...shape,
        ...(fill && { fill: instead[fill] ?? (light ? lit(fill, light) : fill) }),
        ...(stroke && { stroke: instead[stroke] ?? (light ? lit(stroke, light) : stroke) }),
    }));

/** A rectangle by eye: its corners are off by up to `off`. */
export function crooked(x: number, y: number, width: number, height: number, off = 1, seed = 1): string {
    const by = (key: number) => scatter(seed, key, 3) * off;
    const corners = [[x + by(1), y + by(2)], [x + width + by(3), y + by(4)], [x + width + by(5), y + height + by(6)], [x + by(7), y + height + by(8)]];
    return `M${corners.map((corner) => corner.map(round).join(" ")).join("L")}Z`;
}
