/**
 * A 2D canvas without a picture, stricter than the browsers' own: they throw at some wrong values and pass over others
 * in silence, this one throws at all of them. It counts what is drawn.
 */

const COLOR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

class StrictGradient {
  addColorStop(at: number, color: string) {
    if (!(at >= 0 && at <= 1)) throw new RangeError(`Colour stop at ${at}`);
    if (!COLOR.test(color)) throw new SyntaxError(`Colour ${color}`);
  }
}

class StrictPattern {
  setTransform(matrix: Record<string, number>) {
    finite("setTransform", Object.values(matrix));
  }
}

function finite(name: string, numbers: number[]) {
  if (!numbers.every(Number.isFinite)) throw new TypeError(`${name}(${numbers.join()})`);
}

export class StrictBrush {
  /** Images, fills and strokes so far. */
  drawn = 0;
  /** Each fill as it was asked for, for a test to compare. */
  readonly fills: string[] = [];
  depth = 0;
  /** Each image as it was put there: its transform and opacity. */
  readonly images: { image: StrictCanvas; transform: number[]; alpha: number }[] = [];
  lineCap = "butt";
  lineJoin = "miter";
  globalCompositeOperation = "source-over";
  imageSmoothingEnabled = true;
  transform = "";
  shadowBlur = 0;
  shadowOffsetX = 0;
  shadowOffsetY = 0;
  private color = "";
  private alpha = 1;
  private readonly canvas: StrictCanvas;

  constructor(canvas: StrictCanvas) {
    this.canvas = canvas;
  }

  get globalAlpha() {
    return this.alpha;
  }

  set globalAlpha(alpha: number) {
    if (!(alpha >= 0 && alpha <= 1)) throw new RangeError(`globalAlpha ${alpha}`);
    this.alpha = alpha;
  }

  set lineWidth(width: number) {
    if (!(width > 0)) throw new RangeError(`lineWidth ${width}`);
  }

  set fillStyle(style: string | StrictGradient | StrictPattern) {
    if (typeof style === "string" && !COLOR.test(style)) throw new SyntaxError(`Colour ${style}`);
    this.color = typeof style === "string" ? style : style.constructor.name;
  }

  set shadowColor(color: string) {
    if (!COLOR.test(color)) throw new SyntaxError(`Colour ${color}`);
  }

  set strokeStyle(style: string) {
    if (!COLOR.test(style)) throw new SyntaxError(`Colour ${style}`);
  }

  save() {
    this.depth++;
  }

  restore() {
    if (this.depth === 0) throw new Error("Restored more often than saved");
    this.depth--;
  }

  beginPath() {}
  closePath() {}
  clip() {}

  fill(path?: { d?: string } | string) {
    this.drawn++;
    this.fills.push([typeof path === "object" ? path.d : "", this.color, this.transform, this.globalCompositeOperation].join(" | "));
  }

  createPattern(image: StrictCanvas) {
    if (!(image.width > 0 && image.height > 0)) throw new RangeError("A pattern without a size");
    return new StrictPattern();
  }

  createImageData(width: number, height: number) {
    if (!Number.isInteger(width) || !Number.isInteger(height)) throw new RangeError(`An image of ${width} by ${height}`);
    return this.getImageData(0, 0, width, height);
  }

  stroke() {
    this.drawn++;
  }

  setTransform(...of: number[]) {
    finite("setTransform", of);
    this.transform = of.join(" ");
  }

  scale(...of: number[]) {
    finite("scale", of);
  }

  moveTo(...of: number[]) {
    finite("moveTo", of);
  }

  lineTo(...of: number[]) {
    finite("lineTo", of);
  }

  quadraticCurveTo(...of: number[]) {
    finite("quadraticCurveTo", of);
  }

  clearRect(...of: number[]) {
    finite("clearRect", of);
  }

  fillRect(...of: number[]) {
    finite("fillRect", of);
    this.drawn++;
  }

  arc(x: number, y: number, radius: number, from: number, to: number) {
    finite("arc", [x, y, radius, from, to]);
    if (radius < 0) throw new RangeError(`arc of ${radius}`);
  }

  ellipse(x: number, y: number, rx: number, ry: number, ...of: number[]) {
    finite("ellipse", [x, y, rx, ry, ...of]);
    if (rx < 0 || ry < 0) throw new RangeError(`ellipse of ${rx} and ${ry}`);
  }

  roundRect(x: number, y: number, width: number, height: number, radius: number) {
    finite("roundRect", [x, y, width, height, radius]);
    if (radius < 0) throw new RangeError(`roundRect with corners of ${radius}`);
  }

  createRadialGradient(...of: number[]) {
    finite("createRadialGradient", of);
    if (of[2] < 0 || of[5] < 0) throw new RangeError("A gradient's radius below 0");
    return new StrictGradient();
  }

  drawImage(image: StrictCanvas, ...of: number[]) {
    finite("drawImage", of);
    if (!(image.width > 0 && image.height > 0)) throw new RangeError("An image without a size");
    if (image === this.canvas) throw new Error("A canvas drawn onto itself");
    this.drawn++;
    this.images.push({ image, transform: this.transform.split(" ").map(Number), alpha: this.alpha });
  }

  getImageData(_x: number, _y: number, width: number, height: number) {
    return { data: new Uint8ClampedArray(width * height * 4) };
  }

  putImageData() {}
}

export class StrictCanvas {
  width = 300;
  height = 150;
  readonly style: Record<string, string> = {};
  /** What it was first asked for; it has no other from then on, as in a browser. */
  kind: string | null = null;
  /** What `webgl` gives; no canvas has it unless a test says so. */
  static webgl: object | null = null;
  /** The canvas that got it. */
  static withWebgl: StrictCanvas | null = null;
  private readonly listeners = new Map<string, Set<() => void>>();
  private brush: StrictBrush | null = null;

  getContext(kind: string): object | null {
    if (kind === "webgl" && !StrictCanvas.webgl) return null;
    this.kind ??= kind;
    if (kind !== this.kind) return null;
    if (kind === "webgl") {
      StrictCanvas.withWebgl = this;
      return StrictCanvas.webgl;
    }
    this.brush ??= new StrictBrush(this);
    return this.brush;
  }

  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, (this.listeners.get(type) ?? new Set()).add(listener));
  }

  removeEventListener(type: string, listener: () => void) {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string) {
    this.listeners.get(type)?.forEach((listener) => listener());
  }

  remove() {}

  getBoundingClientRect() {
    return { left: 0, top: 0 };
  }
}

/** Puts them where a browser has its own; `vi.unstubAllGlobals` takes them away. */
export function stubCanvas() {
  StrictCanvas.webgl = StrictCanvas.withWebgl = null;
  vi.stubGlobal("document", { createElement: () => new StrictCanvas() });
  vi.stubGlobal("CanvasRenderingContext2D", StrictBrush);
  vi.stubGlobal("Path2D", class {
    readonly d: string;
    constructor(d = "") {
      this.d = d;
    }
  });
}
