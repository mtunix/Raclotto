import type { StrictCanvas } from "./strictCanvas";

/**
 * A WebGL context without a picture. A real one notes an error nobody asks for and shows black, or nothing; this one
 * throws. It keeps the parallelograms of the last picture as the graphics card gets them, for a test to look at.
 */

/** What of the constants the stage uses. */
const NAMES = [
  "VERTEX_SHADER", "FRAGMENT_SHADER", "LINK_STATUS", "ARRAY_BUFFER", "ELEMENT_ARRAY_BUFFER", "STATIC_DRAW", "DYNAMIC_DRAW", "FRAMEBUFFER", "COLOR_BUFFER_BIT",
  "BLEND", "DEPTH_TEST", "ONE", "ONE_MINUS_SRC_ALPHA", "TEXTURE_2D", "TEXTURE_MIN_FILTER", "TEXTURE_MAG_FILTER", "TEXTURE_WRAP_S", "TEXTURE_WRAP_T", "LINEAR",
  "CLAMP_TO_EDGE", "RGBA", "UNSIGNED_BYTE", "UNSIGNED_SHORT", "FLOAT", "TRIANGLES", "TRIANGLE_STRIP", "UNPACK_PREMULTIPLY_ALPHA_WEBGL", "MAX_TEXTURE_SIZE",
] as const;
type Name = (typeof NAMES)[number];
const CODES = Object.fromEntries(NAMES.map((name, i) => [name, i + 1])) as Record<Name, number>;
const COMPLETION_STATUS_KHR = 0x91b1;

type Kind = "program" | "shader" | "buffer" | "texture";
interface Thing {
  kind: Kind;
  deleted: boolean;
}
interface Buffer extends Thing {
  bytes: Uint8Array | null;
}
interface Texture extends Thing {
  width: number;
  height: number;
  settings: Set<number>;
}
interface Program extends Thing {
  source: string;
  linked: boolean;
  uniforms: Set<string>;
}
interface Pointer {
  buffer: Buffer;
  size: number;
  type: number;
  stride: number;
  offset: number;
}

/** One parallelogram on the screen, in pixels, with its part of the texture in texels and its packed tint. */
export interface Quad {
  corners: [x: number, y: number][];
  from: { x: number; y: number; width: number; height: number };
  tint: number;
}

function insist(so: boolean, what: string): asserts so {
  if (!so) throw new Error(`WebGL: ${what}`);
}

class StrictWebgl {
  /** All that was made and not deleted. */
  readonly alive = new Set<Thing>();
  /** The last picture: whether the whole screen was painted first, and then what on it. */
  background = false;
  quads: Quad[] = [];
  /** Rectangles written into a texture, in the order they came. */
  readonly written: { x: number; y: number; width: number; height: number }[] = [];
  lost = false;
  private readonly canvas: () => StrictCanvas;
  private readonly most: number;
  private readonly links: boolean;
  private compiling: number;
  private program: Program | null = null;
  private texture: Texture | null = null;
  private readonly bound = new Map<number, Buffer>();
  private readonly pointers = new Map<number, Pointer>();
  private readonly enabled = new Set<number>();
  private port = [0, 0];

  constructor(canvas: () => StrictCanvas, { most = 4096, links = true, compiling = 0 }: Abilities) {
    this.canvas = canvas;
    this.most = most;
    this.links = links;
    this.compiling = compiling;
    Object.assign(this, CODES);
  }

  isContextLost = () => this.lost;

  getExtension(name: string) {
    if (name === "WEBGL_lose_context") return { loseContext: () => { this.lost = true; } };
    return name === "KHR_parallel_shader_compile" && this.compiling > 0 ? {} : null;
  }

  getParameter(name: number) {
    insist(name === CODES.MAX_TEXTURE_SIZE, `parameter ${name}`);
    return this.most;
  }

  createProgram = () => this.make<Program>({ kind: "program", deleted: false, source: "", linked: false, uniforms: new Set() });
  createShader = () => this.make({ kind: "shader", deleted: false, source: "" });
  createBuffer = () => this.make<Buffer>({ kind: "buffer", deleted: false, bytes: null });
  createTexture = () => this.make<Texture>({ kind: "texture", deleted: false, width: 0, height: 0, settings: new Set() });

  deleteProgram = (it: Thing) => this.unmake(it, "program");
  deleteShader = (it: Thing) => this.unmake(it, "shader");
  deleteBuffer = (it: Thing) => this.unmake(it, "buffer");
  deleteTexture = (it: Thing) => this.unmake(it, "texture");

  shaderSource(shader: { source: string }, source: string) {
    shader.source = source;
  }

  compileShader() {}

  attachShader(program: Program, { source }: { source: string }) {
    program.source += source;
  }

  linkProgram(program: Program) {
    program.linked = this.links;
  }

  getProgramParameter(program: Program, name: number) {
    if (name === COMPLETION_STATUS_KHR) return --this.compiling < 0;
    insist(name === CODES.LINK_STATUS, `program parameter ${name}`);
    return program.linked;
  }

  getUniformLocation(program: Program, name: string) {
    insist(new RegExp(`uniform \\w+ ${name};`).test(program.source), `no uniform ${name}`);
    return { program, name };
  }

  getAttribLocation(program: Program, name: string) {
    const at = attributesOf(program).indexOf(name);
    insist(at >= 0, `no attribute ${name}`);
    return at;
  }

  uniform2f({ program, name }: { program: Program; name: string }, x: number, y: number) {
    insist(program === this.program, `${name} of a program not in use`);
    insist(x > 0 && y > 0, `${name} ${x}, ${y}`);
    program.uniforms.add(name);
  }

  // eslint-disable-next-line @eslint-react/no-unnecessary-use-prefix -- WebGL named it.
  useProgram(program: Program) {
    insist(!program.deleted && program.linked, "a program that can't be used");
    this.program = program;
  }

  bindBuffer(target: number, buffer: Buffer) {
    insist(!buffer.deleted, "a deleted buffer");
    this.bound.set(target, buffer);
  }

  bufferData(target: number, data: ArrayBufferView) {
    const buffer = this.bound.get(target);
    insist(!!buffer, "data for no buffer");
    buffer.bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice();
  }

  bindTexture(_: number, texture: Texture) {
    insist(!texture.deleted, "a deleted texture");
    this.texture = texture;
  }

  pixelStorei() {}

  texParameteri(_: number, name: number, value: number) {
    insist(value === CODES.LINEAR || value === CODES.CLAMP_TO_EDGE, "a setting that needs sides of a power of two");
    this.texture!.settings.add(name);
  }

  /** With an empty texture's sizes, or with a picture. */
  texImage2D(...of: [number, number, number, ...unknown[]]) {
    const { texture } = this;
    insist(!!texture, "no texture bound");
    const { width, height } = (of.length === 6 ? of[5] : { width: of[3], height: of[4] }) as { width: number; height: number };
    insist(width > 0 && height > 0 && width <= this.most && height <= this.most, `a texture of ${width} by ${height}`);
    texture.width = width;
    texture.height = height;
  }

  texSubImage2D(_: number, __: number, x: number, y: number, ___: number, ____: number, { width, height }: { width: number; height: number }) {
    const { texture } = this;
    insist(!!texture && !texture.deleted, "no texture bound");
    insist(width > 0 && height > 0, "a picture without a size");
    insist(x >= 0 && y >= 0 && x + width <= texture.width && y + height <= texture.height, `${width} by ${height} at ${x}, ${y} is outside the texture`);
    this.written.push({ x, y, width, height });
  }

  enableVertexAttribArray(at: number) {
    this.enabled.add(at);
  }

  vertexAttribPointer(at: number, size: number, type: number, _: boolean, stride: number, offset: number) {
    const buffer = this.bound.get(CODES.ARRAY_BUFFER);
    insist(!!buffer, "no buffer to read from");
    this.pointers.set(at, { buffer, size, type, stride, offset });
  }

  bindFramebuffer(_: number, target: unknown) {
    insist(target === null, "a framebuffer");
  }

  viewport(x: number, y: number, width: number, height: number) {
    insist(x === 0 && y === 0, "a part of the canvas");
    this.port = [width, height];
  }

  clearColor() {}

  clear() {
    this.background = false;
    this.quads = [];
  }

  enable() {}
  disable() {}
  blendFunc() {}

  drawArrays(_: number, first: number, count: number) {
    this.ready(first + count);
    this.background = true;
    this.quads = [];
  }

  drawElements(_: number, count: number, __: number, offset: number) {
    const bytes = this.bound.get(CODES.ELEMENT_ARRAY_BUFFER)?.bytes;
    insist(!!bytes && !this.bound.get(CODES.ELEMENT_ARRAY_BUFFER)!.deleted && offset + count * 2 <= bytes.length, "more corners than there are");
    const order = new Uint16Array(bytes.buffer, offset, count);
    this.ready(Math.max(...order) + 1);
    const { width, height } = this.texture!;
    const read = (name: string, i: number) => this.read(name, i);
    for (let i = 0; i < count; i += 6) {
      const four = [order[i], order[i + 1], order[i + 2], order[i + 5]];
      const [left, top] = read("a_place", four[0]);
      const [right, bottom] = read("a_place", four[2]);
      this.quads.push({
        corners: four.map((corner) => read("a_at", corner) as [number, number]),
        from: { x: left * width, y: top * height, width: (right - left) * width, height: (bottom - top) * height },
        tint: read("a_tint", four[0]).reduce((packed, byte, k) => packed + byte * 256 ** k, 0),
      });
    }
  }

  /** The context is gone, as when a phone needs its memory for something else. */
  lose() {
    this.lost = true;
    this.canvas().dispatch("webglcontextlost");
  }

  private make<Made extends Thing>(it: Made | (Thing & { source: string })): Made {
    this.alive.add(it);
    return it as Made;
  }

  private unmake(it: Thing, kind: Kind) {
    insist(it.kind === kind && !it.deleted, `${kind} deleted twice`);
    it.deleted = true;
    this.alive.delete(it);
  }

  private read(name: string, i: number): number[] {
    const { buffer, size, type, stride, offset } = this.pointers.get(attributesOf(this.program!).indexOf(name))!;
    const wide = type === CODES.FLOAT ? 4 : 1;
    const at = offset + i * (stride || size * wide);
    const view = new DataView(buffer.bytes!.buffer);
    return Array.from({ length: size }, (_, k) => (wide === 4 ? view.getFloat32(at + k * 4, true) : view.getUint8(at + k)));
  }

  /** Whether so many corners can be drawn now. */
  private ready(corners: number) {
    const { program, texture } = this;
    const canvas = this.canvas();
    insist(!this.lost, "drawing on a lost context");
    insist(!!program && !program.deleted, "drawing without a program");
    insist(!!texture && !texture.deleted && texture.width > 0, "drawing without a texture");
    insist(texture.settings.size === 4, "a texture that is not told how to be read stays black");
    insist(this.port[0] === canvas.width && this.port[1] === canvas.height, "a viewport of another size than the canvas");
    for (const [, name] of program.source.matchAll(/uniform vec2 (\w+);/g)) insist(program.uniforms.has(name), `${name} is not set`);
    attributesOf(program).forEach((name, at) => {
      const pointer = this.pointers.get(at);
      insist(this.enabled.has(at) && !!pointer && !pointer.buffer.deleted, `${name} reads nothing`);
      const { buffer, size, type, stride, offset } = pointer;
      const long = size * (type === CODES.FLOAT ? 4 : 1);
      insist(offset + (corners - 1) * (stride || long) + long <= (buffer.bytes?.length ?? 0), `${name} reads beyond its buffer`);
    });
  }
}

const attributesOf = ({ source }: Program) => [...source.matchAll(/attribute \w+ (\w+);/g)].map(([, name]) => name);

interface Abilities {
  /** How long a texture's side may be. */
  most?: number;
  /** Whether it can compile the shaders at all. */
  links?: boolean;
  /** How often it says that it is still compiling, if it can tell. */
  compiling?: number;
}

export type { StrictWebgl };

/** The next canvas asked for WebGL gets this one. */
export function webglFor(Canvas: typeof StrictCanvas, abilities: Abilities = {}): StrictWebgl {
  const gl: StrictWebgl = new StrictWebgl(() => Canvas.withWebgl!, abilities);
  Canvas.webgl = gl;
  return gl;
}
