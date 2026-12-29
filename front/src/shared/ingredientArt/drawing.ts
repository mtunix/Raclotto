/**
 * A picture made of paper: pieces cut out along a path, glued on top of each other in this order, and marks by pen on
 * them. It is data, so a test can read it; `paper.ts` paints it, in the lists as on the stage. A food lies on a grid of
 * 100 × 100. Everything else is drawn at the same size, so that paper is as thick, scissors as clumsy and pens as wide
 * throughout.
 */
export interface Shape {
    /** An SVG path of absolute M, L, H, V, C, Q and Z. */
    d: string;
    /** The colour of the paper cut out along the path. Without one the path is a mark. */
    fill?: string;
    paper?: Paper;
    /** What is printed on the paper, if that has a second colour, and the degrees it is turned by. */
    print?: string;
    turn?: number;
    /** How far the piece, or a thread, stands off what is below, and so how far its shadow falls. At 0 it is painted on. */
    lift?: number;
    /** Torn rather than cut, and how raggedly; the white core shows. */
    torn?: number;
    /** What the punch or the scissors took out of it. */
    holes?: string;
    /** How clumsy the scissors were; 0 for what comes from a machine, such as a pencil. */
    stray?: number;
    /** A mark by pen or pencil, or a thread. */
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
}

/** Corrugated cardboard, newsprint nobody can read, squared and checked paper, kitchen foil, a wooden board. */
export type Paper = "plain" | "card" | "news" | "squared" | "check" | "foil" | "wood";

export type Drawing = readonly Shape[];

export const GRID = 100;

/** The brand's outline: the die of the logo has it too. */
export const OUTLINE = { stroke: "#2A1F14", strokeWidth: 4 } as const;
