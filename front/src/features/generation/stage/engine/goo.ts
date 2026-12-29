import type { GooLayer, Picture } from "../picture";
import type { View } from "../scene";

/**
 * Blobs that melt into each other, as outlines a 2D canvas can fill. Each blob adds its field to a coarse grid, just as
 * the shaders in `shaders.ts` do it per pixel; the grid then says how deep below the surface each point lies, and
 * `outlines` follows a depth around. In stage units, without a browser.
 */

/** Finer than the thinnest thread of cheese. */
const CELL = 1.4;
/** Cells around the view, so a line closes out of sight. */
const MARGIN = 4;
const EDGE = 0.4;
/** The grid's outermost points and all without a field are this far outside. */
const FAR = -4;
const DEEP = 60;

/** A closed line, x and y in turn, with the goo to the left of its way. */
export type Outline = readonly number[];

export class Goo {
  private columns = 0;
  private rows = 0;
  private left = 0;
  private top = 0;
  private sums = new Float32Array(0);
  private slopesX = new Float32Array(0);
  private slopesY = new Float32Array(0);
  /** How deep each point of the grid lies in the goo, in stage units; negative outside. */
  private depths = new Float32Array(0);
  private flows = new Float32Array(0);
  /** The part of the grid that has goo: first and last column and row. */
  private readonly part = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Where the line goes on from each edge of the grid: 0 for nowhere, else the edge plus one. */
  private next = new Int32Array(0);

  /** Adds up the blobs of one layer. */
  fill({ blobs }: Picture, { from, to }: GooLayer, view: View) {
    this.fit(view);
    const { columns, rows, left, top, sums, slopesX, slopesY, depths, part } = this;
    part.left = columns;
    part.top = rows;
    part.right = part.bottom = 0;
    sums.fill(0);
    slopesX.fill(0);
    slopesY.fill(0);
    for (let i = from; i < to; i++) {
      const b = i * 7;
      const [x, y, ax, ay, bx, by] = [blobs[b], blobs[b + 1], blobs[b + 2], blobs[b + 3], blobs[b + 4], blobs[b + 5]];
      const slab = blobs[b + 6] > 0.5;
      const area = ax * by - ay * bx;
      if (Math.abs(area) < 1e-6) continue;
      const reachX = Math.abs(ax) + Math.abs(bx);
      const reachY = Math.abs(ay) + Math.abs(by);
      const firstColumn = Math.max(0, Math.ceil((x - reachX - left) / CELL));
      const lastColumn = Math.min(columns - 1, Math.floor((x + reachX - left) / CELL));
      const firstRow = Math.max(0, Math.ceil((y - reachY - top) / CELL));
      const lastRow = Math.min(rows - 1, Math.floor((y + reachY - top) / CELL));
      if (firstColumn > lastColumn || firstRow > lastRow) continue;
      part.left = Math.min(part.left, firstColumn);
      part.right = Math.max(part.right, lastColumn);
      part.top = Math.min(part.top, firstRow);
      part.bottom = Math.max(part.bottom, lastRow);
      // The blob's own axes, in which its rim is at 1.
      const [ux, uy, vx, vy] = [by / area, -bx / area, -ay / area, ax / area];
      for (let row = firstRow; row <= lastRow; row++) {
        const dy = top + row * CELL - y;
        for (let column = firstColumn; column <= lastColumn; column++) {
          const dx = left + column * CELL - x;
          const u = dx * ux + dy * uy;
          const v = dx * vx + dy * vy;
          const u2 = u * u;
          const v2 = v * v;
          const u6 = slab ? u2 * u2 * u2 : 1;
          const v6 = slab ? v2 * v2 * v2 : 1;
          const inside = 1 - (u2 * u6 + v2 * v6);
          if (inside <= 0) continue;
          const at = row * columns + column;
          sums[at] += inside * inside;
          const steep = (slab ? -16 : -4) * inside;
          slopesX[at] += steep * (u * u6 * ux + v * v6 * vx);
          slopesY[at] += steep * (u * u6 * uy + v * v6 * vy);
        }
      }
    }
    depths.fill(FAR);
    for (let row = part.top; row <= part.bottom; row++) {
      for (let at = row * columns + part.left; at <= row * columns + part.right; at++) {
        const sum = sums[at];
        if (sum < 0.02) continue;
        // The shaders' field ends at 1 as well.
        if (sum >= 1) depths[at] = DEEP;
        else depths[at] = Math.min(DEEP, Math.max(FAR, (sum - EDGE) / Math.max(1e-3, Math.hypot(slopesX[at], slopesY[at]))));
      }
    }
    this.fence(depths);
  }

  depthAt(x: number, y: number): number {
    const column = (x - this.left) / CELL;
    const row = (y - this.top) / CELL;
    const c = Math.min(this.columns - 2, Math.max(0, Math.floor(column)));
    const r = Math.min(this.rows - 2, Math.max(0, Math.floor(row)));
    const { depths } = this;
    const at = r * this.columns + c;
    const u = Math.min(1, Math.max(0, column - c));
    const v = Math.min(1, Math.max(0, row - r));
    return (depths[at] * (1 - u) + depths[at + 1] * u) * (1 - v) + (depths[at + this.columns] * (1 - u) + depths[at + this.columns + 1] * u) * v;
  }

  /** What lies deeper than `depth`. */
  outlines(depth: number): Outline[] {
    return this.follow(this.depths, depth);
  }

  /** Lazy patches deep in the goo, `side` 1 or -1 for the brighter and the darker ones. */
  patches(seconds: number, side: number): Outline[] {
    const { columns, flows, depths, part } = this;
    flows.fill(FAR);
    for (let row = part.top; row <= part.bottom; row++) {
      const y = -row * CELL;
      for (let column = part.left; column <= part.right; column++) {
        const at = row * columns + column;
        if (depths[at] < 5) continue;
        const x = column * CELL;
        const flow = Math.sin(x * 0.13 + 1.7 * Math.sin(y * 0.05 + seconds * 0.7)) + Math.sin(y * 0.09 + seconds * 1.1 + 1.3 * Math.sin(x * 0.07));
        flows[at] = Math.min(flow * side - 1, (depths[at] - 7) / 4);
      }
    }
    this.fence(flows);
    return this.follow(flows, 0);
  }

  private fit({ halfWidth, halfHeight }: View) {
    const columns = Math.ceil((halfWidth * 2) / CELL) + 1 + 2 * MARGIN;
    const rows = Math.ceil((halfHeight * 2) / CELL) + 1 + 2 * MARGIN;
    this.left = -halfWidth - MARGIN * CELL;
    this.top = -halfHeight - MARGIN * CELL;
    if (columns === this.columns && rows === this.rows) return;
    this.columns = columns;
    this.rows = rows;
    const points = columns * rows;
    this.sums = new Float32Array(points);
    this.slopesX = new Float32Array(points);
    this.slopesY = new Float32Array(points);
    this.depths = new Float32Array(points);
    this.flows = new Float32Array(points);
    this.next = new Int32Array(points * 2);
  }

  /** Nothing at the grid's own edge, so every line closes. */
  private fence(values: Float32Array) {
    const { columns, rows } = this;
    values.fill(FAR, 0, columns);
    values.fill(FAR, (rows - 1) * columns);
    for (let row = 0; row < rows; row++) values[row * columns] = values[(row + 1) * columns - 1] = FAR;
  }

  /**
   * Marching squares. Each edge of the grid between a point inside and one outside has one crossing, named after the
   * edge: twice its first point, plus one if it goes down. Every square links its crossings; then the links are walked.
   */
  private follow(values: Float32Array, level: number): Outline[] {
    const { columns, rows, next, part } = this;
    const crossings: number[] = [];
    const link = (from: number, to: number) => {
      next[from] = to + 1;
      crossings.push(from);
    };
    // From one before the goo, whose first crossing lies on that side.
    for (let row = Math.max(0, part.top - 1); row <= Math.min(rows - 2, part.bottom); row++) {
      for (let column = Math.max(0, part.left - 1); column <= Math.min(columns - 2, part.right); column++) {
        const at = row * columns + column;
        const kind = (values[at] > level ? 1 : 0) | (values[at + 1] > level ? 2 : 0) | (values[at + columns + 1] > level ? 4 : 0) | (values[at + columns] > level ? 8 : 0);
        if (kind === 0 || kind === 15) continue;
        const north = at * 2;
        const west = north + 1;
        const east = west + 2;
        const south = (at + columns) * 2;
        switch (kind) {
          case 1: link(west, north); break;
          case 2: link(north, east); break;
          case 3: link(west, east); break;
          case 4: link(east, south); break;
          case 5: link(west, north); link(east, south); break;
          case 6: link(north, south); break;
          case 7: link(west, south); break;
          case 8: link(south, west); break;
          case 9: link(south, north); break;
          case 10: link(north, east); link(south, west); break;
          case 11: link(south, east); break;
          case 12: link(east, west); break;
          case 13: link(east, north); break;
          case 14: link(north, west); break;
        }
      }
    }
    const found: Outline[] = [];
    for (const start of crossings) {
      if (next[start] === 0) continue;
      const line: number[] = [];
      for (let edge = start; next[edge] !== 0; ) {
        const point = edge >> 1;
        const down = (edge & 1) === 1;
        const other = point + (down ? columns : 1);
        const share = (level - values[point]) / (values[other] - values[point]);
        line.push(this.left + ((point % columns) + (down ? 0 : share)) * CELL, this.top + (Math.floor(point / columns) + (down ? share : 0)) * CELL);
        const to = next[edge] - 1;
        next[edge] = 0;
        edge = to;
      }
      if (line.length >= 6) found.push(line);
    }
    return found;
  }
}
