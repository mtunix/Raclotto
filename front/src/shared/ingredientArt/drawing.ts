/** A flat picture on a 100 × 100 grid: shapes painted in order. Data, so React draws it as SVG and the stage paints it on a canvas. */
export interface Shape {
    /** An SVG path. */
    d: string;
    fill?: string;
    stroke?: string;
    /** In grid units; round caps and joins. */
    strokeWidth?: number;
    opacity?: number;
}

export type Drawing = readonly Shape[];

export const GRID = 100;

/** The brand's outline: the die of the logo has it too. */
export const OUTLINE = { stroke: "#2A1F14", strokeWidth: 4 } as const;
