/** Packs rectangles into a sheet as they come, each where it ends highest up on what is already there. */
export class Skyline {
  private readonly side: number;
  private readonly height: number;
  private readonly gap: number;
  /** From left to right: where each step begins and how far down it is taken. */
  private steps: { x: number; y: number }[] = [];

  constructor(side: number, gap: number, height = side) {
    this.side = side;
    this.height = height;
    this.gap = gap;
    this.clear();
  }

  clear() {
    this.steps = [{ x: this.gap, y: this.gap }];
  }

  /** The top left corner of its place, or nothing if there is no room. */
  place(width: number, height: number): { x: number; y: number } | null {
    const { side, gap, steps } = this;
    let best: { x: number; y: number } | null = null;
    for (const { x } of steps) {
      const right = x + width + gap;
      if (right > side) break;
      const y = Math.max(...steps.filter((step, i) => step.x < right && (steps[i + 1]?.x ?? side) > x).map((step) => step.y));
      if (y + height + gap <= this.height && (!best || y < best.y)) best = { x, y };
    }
    if (best) this.raise(best.x, best.x + width + gap, best.y + height + gap);
    return best;
  }

  private raise(from: number, to: number, y: number) {
    const after = this.steps.filter((step) => step.x <= to).at(-1);
    this.steps = [
      ...this.steps.filter((step) => step.x < from),
      { x: from, y },
      ...(after && to < this.side ? [{ x: to, y: after.y }] : []),
      ...this.steps.filter((step) => step.x > to),
    ];
  }
}
