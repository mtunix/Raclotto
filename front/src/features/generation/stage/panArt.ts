import { type Drawing, OUTLINE } from "../../../shared/ingredientArt/drawing";

/** The empty pan's drawing, apart from the scenes: the still shows it without loading them. */

/** One line width for all props, so they look drawn by the same hand; an ingredient's outline is as wide. */
export const LINE = 0.8;
export const ink = { stroke: OUTLINE.stroke, strokeWidth: LINE } as const;

const RIM = "M15 1.5H57Q61 1.5 61.8 5.5L66.6 31Q67.4 35.5 63 35.5H9Q4.6 35.5 5.4 31L10.2 5.5Q11 1.5 15 1.5Z";
const INSIDE = "M17.2 5H54.8Q57.8 5 58.4 8L62.4 29.4Q63 32.6 59.6 32.6H12.4Q9 32.6 9.6 29.4L13.6 8Q14.2 5 17.2 5Z";

/** From above at a slant, 72 wide: what is behind the ingredients, and from `frontAt` down what is before them. */
export const PAN_ART: { back: Drawing; front: Drawing; frontAt: number } = {
  back: [
    { d: RIM, fill: "#D8CDBB", ...ink },
    { d: INSIDE, fill: "#51443A", ...ink },
    { d: "M17.6 6.6H54.4Q56.4 6.6 56.9 8.8L57.5 12H14.5L15.1 8.8Q15.6 6.6 17.6 6.6Z", fill: "#3A2F27" },
    { d: "M14.4 14 12.2 27", stroke: "#6E5F52", strokeWidth: 1 },
  ],
  front: [
    { d: "M32.4 9H39.6L40.2 17H31.8Z", fill: "#A89B88", ...ink },
    { d: "M31 16H41Q42.6 16 42.7 17.6L43.4 34Q43.4 39 36 39T28.6 34L29.3 17.6Q29.4 16 31 16Z", fill: "#C2410C", ...ink },
    { d: "M32.2 19 31.6 33", stroke: "#F0803C", strokeWidth: 1.4 },
    { d: "M36 33.4a1.5 1.5 0 1 0 0.01 0Z", fill: "#7C2D08" },
    { d: "M5.4 1Q5 9.5 9.4 9.5H62.6Q67 9.5 66.6 1Q65.4 3.6 62.2 3.6H9.8Q6.6 3.6 5.4 1Z", fill: "#BDB09C", ...ink },
    { d: "M10 6.4H40", stroke: "#EFE7DA", strokeWidth: 1.2 },
  ],
  frontAt: 30,
};
