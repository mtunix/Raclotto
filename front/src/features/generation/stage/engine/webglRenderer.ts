import { GLOW, SHADOW, type GooStyle, type Picture } from "../picture";
import type { Backdrop, Pattern, View } from "../scene";
import type { Sprite } from "../sprite";
import { Atlas, type Patch } from "./atlas";
import { type Frame, type Renderer, unitFor } from "./renderer";
import { Scenery } from "./scenery";
import {
  BACKDROP_FRAGMENT,
  BLOB_FRAGMENT,
  BLOB_VERTEX,
  GOO_FRAGMENT,
  QUAD_FRAGMENT,
  QUAD_VERTEX,
  SCREEN_VERTEX,
  SET_FRAGMENT,
} from "./shaders";

/**
 * Paints a `Picture` with WebGL: the backdrop, then all quads in one draw call, split only where goo lies between
 * them. Goo is painted twice, first its blobs' fields into a small texture, then the surface they add up to.
 */

const PATTERNS: readonly Pattern[] = ["plain", "rays", "dots", "gingham", "stripes", "stars"];
const GOO_STYLES: readonly GooStyle[] = ["cheese", "fire", "gold", "snow"];

const QUAD_FLOATS = 10;
const BLOB_FLOATS = 5;
/** The goo's field needs no more than this share of the pixels, each way. */
const FIELD_SHARE = 0.25;
const CORNERS = [-1, -1, 1, -1, 1, 1, -1, 1];

class Program {
  readonly handle: WebGLProgram;
  private readonly gl: WebGLRenderingContext;
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>();
  private readonly attributes = new Map<string, number>();

  constructor(gl: WebGLRenderingContext, vertex: string, fragment: string) {
    this.gl = gl;
    this.handle = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type);
      if (!shader) continue;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.handle, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(this.handle);
  }

  /** Waits for the compiler, so ask late. */
  get linked(): boolean {
    return this.gl.getProgramParameter(this.handle, this.gl.LINK_STATUS) === true;
  }

  uniform(name: string): WebGLUniformLocation | null {
    let at = this.uniforms.get(name);
    if (at === undefined) {
      at = this.gl.getUniformLocation(this.handle, name);
      this.uniforms.set(name, at);
    }
    return at;
  }

  attribute(name: string): number {
    let at = this.attributes.get(name);
    if (at === undefined) {
      at = this.gl.getAttribLocation(this.handle, name);
      this.attributes.set(name, at);
    }
    return at;
  }
}

export class WebglRenderer implements Renderer {
  readonly sprites: Atlas;
  view: View = { halfWidth: 50, halfHeight: 70 };
  private readonly gl: WebGLRenderingContext;
  private readonly canvas: HTMLCanvasElement;
  private readonly quads: Program;
  private readonly backdrop: Program;
  private readonly blobs: Program;
  private readonly surface: Program;
  private readonly set: Program;
  private readonly programs: readonly Program[];
  private readonly compiler: unknown;
  private readonly buffers: WebGLBuffer[];
  private readonly quadBuffer: WebGLBuffer;
  private readonly blobBuffer: WebGLBuffer;
  private readonly cornerBuffer: WebGLBuffer;
  private readonly indexBuffer: WebGLBuffer;
  private readonly field: WebGLTexture;
  private readonly fieldTarget: WebGLFramebuffer;
  private fieldWidth = 0;
  private fieldHeight = 0;
  private readonly floats: Float32Array;
  private readonly bytes: Uint32Array;
  private readonly blobFloats: Float32Array;
  private unit = 1;
  private readonly scenery = new Scenery();
  private readonly setTexture: WebGLTexture;
  private setSteps = 0;

  constructor(gl: WebGLRenderingContext, canvas: HTMLCanvasElement, picture: Picture) {
    this.gl = gl;
    this.canvas = canvas;
    this.quads = new Program(gl, QUAD_VERTEX, QUAD_FRAGMENT);
    this.backdrop = new Program(gl, SCREEN_VERTEX, BACKDROP_FRAGMENT);
    this.blobs = new Program(gl, BLOB_VERTEX, BLOB_FRAGMENT);
    this.surface = new Program(gl, SCREEN_VERTEX, GOO_FRAGMENT);
    this.set = new Program(gl, SCREEN_VERTEX, SET_FRAGMENT);
    this.programs = [this.quads, this.backdrop, this.blobs, this.surface, this.set];
    this.compiler = gl.getExtension("KHR_parallel_shader_compile");
    this.sprites = new Atlas(gl);

    const most = Math.max(picture.fills.length, picture.blobs.length / 7);
    const memory = new ArrayBuffer(picture.fills.length * 4 * QUAD_FLOATS * 4);
    this.floats = new Float32Array(memory);
    this.bytes = new Uint32Array(memory);
    this.blobFloats = new Float32Array((picture.blobs.length / 7) * 4 * BLOB_FLOATS);
    const buffer = () => gl.createBuffer();
    this.quadBuffer = buffer();
    this.blobBuffer = buffer();
    this.cornerBuffer = buffer();
    this.indexBuffer = buffer();
    this.buffers = [this.quadBuffer, this.blobBuffer, this.cornerBuffer, this.indexBuffer];
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const indices = new Uint16Array(most * 6);
    for (let i = 0; i < most; i++) indices.set([0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner), i * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    this.setTexture = gl.createTexture();
    this.field = gl.createTexture();
    this.fieldTarget = gl.createFramebuffer();
    gl.disable(gl.DEPTH_TEST);
  }

  /** Whether the browser is still compiling the shaders beside us; one that can't say so waits in `works`. */
  get compiling(): boolean {
    if (!this.compiler) return false;
    return this.programs.some(({ handle }) => this.gl.getProgramParameter(handle, 0x91b1) === false);
  }

  /** Whether the shaders work here. Waits for them. */
  get works(): boolean {
    return this.programs.every((program) => program.linked);
  }

  sharpest() {
    return 2;
  }

  coarsest() {
    return 0.75;
  }

  resize(width: number, height: number, ratio: number) {
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.unit = unitFor(w, h);
    this.view = { halfWidth: w / this.unit / 2, halfHeight: h / this.unit / 2 };
  }

  build(set: Sprite, dark: boolean, until: number) {
    return this.scenery.build(set, dark, this.view, this.unit, until);
  }

  clear() {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  draw({ picture, backdrop, onSet, seconds }: Frame) {
    const { gl, canvas } = this;
    if (gl.isContextLost()) return;
    const { width, height } = canvas;

    // The fields first, so the screen's framebuffer is bound only once.
    if (picture.goo.length > 0) this.fillBlobs(picture);
    const ownField = picture.goo.length === 1;
    if (ownField) this.paintField(picture, 0);
    else gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    if (onSet) this.paintSet();
    else this.paintBackdrop(backdrop, seconds);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const quads = this.fillQuads(picture);
    let from = 0;
    for (let i = 0; i < picture.goo.length; i++) {
      const until = this.quadsBefore[i];
      this.paintQuads(from, until);
      if (!ownField) {
        this.paintField(picture, i);
        gl.viewport(0, 0, width, height);
      }
      this.paintSurface(picture.goo[i].style, i, seconds);
      from = until;
    }
    this.paintQuads(from, quads);
  }

  private paintBackdrop({ colors, pattern, strength, heat }: Backdrop, seconds: number) {
    const { gl, backdrop } = this;
    gl.useProgram(backdrop.handle);
    gl.uniform2f(backdrop.uniform("u_size"), this.canvas.width, this.canvas.height);
    gl.uniform1f(backdrop.uniform("u_unit"), this.unit);
    this.color(backdrop, "u_middle", colors[0]);
    this.color(backdrop, "u_edge", colors[1]);
    this.color(backdrop, "u_mark", colors[2]);
    gl.uniform1f(backdrop.uniform("u_pattern"), PATTERNS.indexOf(pattern));
    gl.uniform1f(backdrop.uniform("u_strength"), strength);
    gl.uniform1f(backdrop.uniform("u_time"), seconds);
    gl.uniform1f(backdrop.uniform("u_heat"), heat * 0.9);
    this.screen(backdrop);
  }

  private paintSet() {
    const { gl, scenery } = this;
    gl.useProgram(this.set.handle);
    gl.bindTexture(gl.TEXTURE_2D, this.setTexture);
    if (scenery.steps !== this.setSteps) {
      this.setSteps = scenery.steps;
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scenery.canvas);
      this.smooth();
    }
    this.screen(this.set);
  }

  /** How the texture bound now is stretched; its sides may be of any length. */
  private smooth() {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  dispose() {
    const { gl } = this;
    this.sprites.dispose();
    for (const buffer of this.buffers) gl.deleteBuffer(buffer);
    for (const { handle } of this.programs) gl.deleteProgram(handle);
    gl.deleteTexture(this.field);
    gl.deleteTexture(this.setTexture);
    this.scenery.dispose();
    gl.deleteFramebuffer(this.fieldTarget);
    // Browsers keep only a few contexts and collect them late.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.canvas.width = this.canvas.height = 1;
  }

  /** How many painted quads come before each layer of goo; sprites still missing in the atlas are left out. */
  private readonly quadsBefore: number[] = [];

  private fillQuads(picture: Picture): number {
    const { floats, bytes, sprites: atlas, unit, quadsBefore } = this;
    const { kinds, sprites, geometry, fills, lines, edges, goo } = picture;
    const middleX = this.canvas.width / 2;
    const middleY = this.canvas.height / 2;
    let painted = 0;
    let layer = 0;
    let patch: Patch | undefined;
    for (let i = 0; i < picture.count; i++) {
      while (layer < goo.length && goo[layer].at <= i) quadsBefore[layer++] = painted;
      const kind = kinds[i];
      const g = i * 6;
      let ax = geometry[g + 2] * unit;
      let ay = geometry[g + 3] * unit;
      let bx = geometry[g + 4] * unit;
      let by = geometry[g + 5] * unit;
      const x = middleX + geometry[g] * unit;
      const y = middleY + geometry[g + 1] * unit;
      const reachX = Math.abs(ax) + Math.abs(bx);
      const reachY = Math.abs(ay) + Math.abs(by);
      if (x + reachX < 0 || x - reachX > middleX * 2 || y + reachY < 0 || y - reachY > middleY * 2) continue;
      let halfWidth = 0;
      let halfHeight = 0;
      let radius = 0;
      let lineWidth = 0;
      let localX = 1;
      let localY = 1;
      const sprite = sprites[i];
      if (sprite) {
        patch = kind === SHADOW ? atlas.shadow(sprite) : atlas.patch(sprite);
        if (!patch) continue;
      } else if (kind === GLOW) {
        halfWidth = -1;
      } else {
        halfWidth = Math.max(0.3, Math.hypot(ax, ay));
        halfHeight = Math.max(0.3, Math.hypot(bx, by));
        lineWidth = edges[i * 2 + 1] * unit;
        radius = edges[i * 2] < 0 ? -1 : Math.min(edges[i * 2] * unit, halfWidth, halfHeight);
        // A pixel around it for the soft edge.
        localX = halfWidth + 1;
        localY = halfHeight + 1;
        ax *= localX / halfWidth;
        ay *= localX / halfWidth;
        bx *= localY / halfHeight;
        by *= localY / halfHeight;
      }
      const fill = fills[i];
      const line = lines[i];
      for (let corner = 0; corner < 4; corner++) {
        const u = CORNERS[corner * 2];
        const v = CORNERS[corner * 2 + 1];
        const at = (painted * 4 + corner) * QUAD_FLOATS;
        floats[at] = x + ax * u + bx * v;
        floats[at + 1] = y + ay * u + by * v;
        if (sprite && patch) {
          floats[at + 2] = u < 0 ? patch.left : patch.right;
          floats[at + 3] = v < 0 ? patch.top : patch.bottom;
        } else {
          floats[at + 2] = u * localX;
          floats[at + 3] = v * localY;
        }
        bytes[at + 4] = fill;
        bytes[at + 5] = line;
        floats[at + 6] = halfWidth;
        floats[at + 7] = halfHeight;
        floats[at + 8] = radius;
        floats[at + 9] = lineWidth;
      }
      painted++;
    }
    while (layer < goo.length) quadsBefore[layer++] = painted;
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, floats.subarray(0, painted * 4 * QUAD_FLOATS), gl.DYNAMIC_DRAW);
    return painted;
  }

  private paintQuads(from: number, until: number) {
    if (until <= from) return;
    const { gl, quads } = this;
    gl.useProgram(quads.handle);
    gl.uniform2f(quads.uniform("u_size"), this.canvas.width, this.canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, this.sprites.texture);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    const stride = QUAD_FLOATS * 4;
    this.point(quads, "a_at", 2, gl.FLOAT, false, stride, 0);
    this.point(quads, "a_local", 2, gl.FLOAT, false, stride, 8);
    this.point(quads, "a_fill", 4, gl.UNSIGNED_BYTE, true, stride, 16);
    this.point(quads, "a_line", 4, gl.UNSIGNED_BYTE, true, stride, 20);
    this.point(quads, "a_shape", 4, gl.FLOAT, false, stride, 24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.drawElements(gl.TRIANGLES, (until - from) * 6, gl.UNSIGNED_SHORT, from * 12);
  }

  /** What each layer of goo covers, in pixels: its surface is worked out for no more. */
  private readonly bounds: { left: number; top: number; right: number; bottom: number }[] = [];

  private fillBlobs(picture: Picture) {
    const { gl, unit, blobFloats } = this;
    const { blobs, blobCount, goo } = picture;
    const middleX = this.canvas.width / 2;
    const middleY = this.canvas.height / 2;
    this.bounds.length = 0;
    for (const { from, to } of goo) {
      const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      for (let i = from; i < to; i++) {
        const b = i * 7;
        const reachX = Math.abs(blobs[b + 2]) + Math.abs(blobs[b + 4]);
        const reachY = Math.abs(blobs[b + 3]) + Math.abs(blobs[b + 5]);
        box.left = Math.min(box.left, middleX + (blobs[b] - reachX) * unit);
        box.right = Math.max(box.right, middleX + (blobs[b] + reachX) * unit);
        box.top = Math.min(box.top, middleY + (blobs[b + 1] - reachY) * unit);
        box.bottom = Math.max(box.bottom, middleY + (blobs[b + 1] + reachY) * unit);
      }
      this.bounds.push(box);
    }
    for (let i = 0; i < blobCount; i++) {
      const b = i * 7;
      for (let corner = 0; corner < 4; corner++) {
        const u = CORNERS[corner * 2];
        const v = CORNERS[corner * 2 + 1];
        const at = (i * 4 + corner) * BLOB_FLOATS;
        blobFloats[at] = middleX + (blobs[b] + blobs[b + 2] * u + blobs[b + 4] * v) * unit;
        blobFloats[at + 1] = middleY + (blobs[b + 1] + blobs[b + 3] * u + blobs[b + 5] * v) * unit;
        blobFloats[at + 2] = u;
        blobFloats[at + 3] = v;
        blobFloats[at + 4] = blobs[b + 6];
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.blobBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, blobFloats.subarray(0, blobCount * 4 * BLOB_FLOATS), gl.DYNAMIC_DRAW);
  }

  /** Leaves the screen's framebuffer bound. */
  private paintField(picture: Picture, layer: number) {
    const { gl, blobs, canvas } = this;
    const width = Math.max(1, Math.ceil(canvas.width * FIELD_SHARE));
    const height = Math.max(1, Math.ceil(canvas.height * FIELD_SHARE));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldTarget);
    if (width !== this.fieldWidth || height !== this.fieldHeight) {
      this.fieldWidth = width;
      this.fieldHeight = height;
      gl.bindTexture(gl.TEXTURE_2D, this.field);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      this.smooth();
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.field, 0);
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(blobs.handle);
    gl.uniform2f(blobs.uniform("u_size"), canvas.width, canvas.height);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.blobBuffer);
    const stride = BLOB_FLOATS * 4;
    this.point(blobs, "a_at", 2, gl.FLOAT, false, stride, 0);
    this.point(blobs, "a_local", 3, gl.FLOAT, false, stride, 8);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    const { from, to } = picture.goo[layer];
    gl.drawElements(gl.TRIANGLES, (to - from) * 6, gl.UNSIGNED_SHORT, from * 12);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private paintSurface(style: GooStyle, layer: number, seconds: number) {
    const { gl, surface } = this;
    gl.useProgram(surface.handle);
    gl.bindTexture(gl.TEXTURE_2D, this.field);
    gl.uniform2f(surface.uniform("u_size"), this.canvas.width, this.canvas.height);
    gl.uniform2f(surface.uniform("u_step"), 1 / this.fieldWidth, 1 / this.fieldHeight);
    gl.uniform1f(surface.uniform("u_unit"), this.unit);
    gl.uniform1f(surface.uniform("u_time"), seconds);
    gl.uniform1f(surface.uniform("u_style"), GOO_STYLES.indexOf(style));
    const { left, top, right, bottom } = this.bounds[layer];
    const height = this.canvas.height;
    const x = Math.max(0, Math.floor(left));
    const y = Math.max(0, Math.floor(height - bottom));
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x, y, Math.max(0, Math.ceil(right) - x), Math.max(0, Math.ceil(height - top) - y));
    this.screen(surface);
    gl.disable(gl.SCISSOR_TEST);
  }

  private screen(program: Program) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
    this.point(program, "a_corner", 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private point(program: Program, name: string, size: number, type: number, normalized: boolean, stride: number, offset: number) {
    const at = program.attribute(name);
    this.gl.enableVertexAttribArray(at);
    this.gl.vertexAttribPointer(at, size, type, normalized, stride, offset);
  }

  private color(program: Program, name: string, color: number) {
    this.gl.uniform3f(program.uniform(name), (color >> 16) / 255, ((color >> 8) & 0xff) / 255, (color & 0xff) / 255);
  }
}
