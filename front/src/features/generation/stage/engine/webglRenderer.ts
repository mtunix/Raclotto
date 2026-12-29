import { type Picture, SHADOW } from "../picture";
import type { View } from "../scene";
import type { Sprite } from "../sprite";
import { Atlas } from "./atlas";
import { type Renderer, unitFor } from "./renderer";
import { Scenery } from "./scenery";
import { QUAD_FRAGMENT, QUAD_VERTEX, SCREEN_VERTEX, SET_FRAGMENT } from "./shaders";

/** Paints a `Picture` with WebGL: the set, then all quads in one draw call. */

const QUAD_FLOATS = 5;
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
  private readonly set: Program;
  private readonly programs: readonly Program[];
  private readonly compiler: unknown;
  private readonly buffers: WebGLBuffer[];
  private readonly quadBuffer: WebGLBuffer;
  private readonly cornerBuffer: WebGLBuffer;
  private readonly indexBuffer: WebGLBuffer;
  private readonly floats: Float32Array;
  private readonly bytes: Uint32Array;
  private unit = 1;
  private readonly scenery = new Scenery();
  private readonly setTexture: WebGLTexture;
  private setSteps = 0;

  constructor(gl: WebGLRenderingContext, canvas: HTMLCanvasElement, picture: Picture) {
    this.gl = gl;
    this.canvas = canvas;
    this.quads = new Program(gl, QUAD_VERTEX, QUAD_FRAGMENT);
    this.set = new Program(gl, SCREEN_VERTEX, SET_FRAGMENT);
    this.programs = [this.quads, this.set];
    this.compiler = gl.getExtension("KHR_parallel_shader_compile");
    this.sprites = new Atlas(gl);

    const most = picture.tints.length;
    const memory = new ArrayBuffer(most * 4 * QUAD_FLOATS * 4);
    this.floats = new Float32Array(memory);
    this.bytes = new Uint32Array(memory);
    const buffer = () => gl.createBuffer();
    this.quadBuffer = buffer();
    this.cornerBuffer = buffer();
    this.indexBuffer = buffer();
    this.buffers = [this.quadBuffer, this.cornerBuffer, this.indexBuffer];
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const indices = new Uint16Array(most * 6);
    for (let i = 0; i < most; i++) indices.set([0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner), i * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    this.setTexture = gl.createTexture();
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

  draw(picture: Picture) {
    const { gl, canvas } = this;
    if (gl.isContextLost()) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    this.paintSet();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.paintQuads(this.fillQuads(picture));
  }

  private paintSet() {
    const { gl, scenery } = this;
    gl.useProgram(this.set.handle);
    gl.bindTexture(gl.TEXTURE_2D, this.setTexture);
    if (scenery.steps !== this.setSteps) {
      this.setSteps = scenery.steps;
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scenery.canvas);
      // Its sides may be of any length.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    this.screen(this.set);
  }

  dispose() {
    const { gl } = this;
    this.sprites.dispose();
    for (const buffer of this.buffers) gl.deleteBuffer(buffer);
    for (const { handle } of this.programs) gl.deleteProgram(handle);
    gl.deleteTexture(this.setTexture);
    this.scenery.dispose();
    // Browsers keep only a few contexts and collect them late.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.canvas.width = this.canvas.height = 1;
  }

  /** How many quads there are to paint; sprites still missing in the atlas are left out. */
  private fillQuads({ count, kinds, sprites, geometry, tints }: Picture): number {
    const { floats, bytes, sprites: atlas, unit } = this;
    const middleX = this.canvas.width / 2;
    const middleY = this.canvas.height / 2;
    let painted = 0;
    for (let i = 0; i < count; i++) {
      const g = i * 6;
      const ax = geometry[g + 2] * unit;
      const ay = geometry[g + 3] * unit;
      const bx = geometry[g + 4] * unit;
      const by = geometry[g + 5] * unit;
      const x = middleX + geometry[g] * unit;
      const y = middleY + geometry[g + 1] * unit;
      const reachX = Math.abs(ax) + Math.abs(bx);
      const reachY = Math.abs(ay) + Math.abs(by);
      if (x + reachX < 0 || x - reachX > middleX * 2 || y + reachY < 0 || y - reachY > middleY * 2) continue;
      const sprite = sprites[i]!;
      const patch = kinds[i] === SHADOW ? atlas.shadow(sprite) : atlas.patch(sprite);
      if (!patch) continue;
      const tint = tints[i];
      for (let corner = 0; corner < 4; corner++) {
        const u = CORNERS[corner * 2];
        const v = CORNERS[corner * 2 + 1];
        const at = (painted * 4 + corner) * QUAD_FLOATS;
        floats[at] = x + ax * u + bx * v;
        floats[at + 1] = y + ay * u + by * v;
        floats[at + 2] = u < 0 ? patch.left : patch.right;
        floats[at + 3] = v < 0 ? patch.top : patch.bottom;
        bytes[at + 4] = tint;
      }
      painted++;
    }
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, floats.subarray(0, painted * 4 * QUAD_FLOATS), gl.DYNAMIC_DRAW);
    return painted;
  }

  private paintQuads(count: number) {
    if (count === 0) return;
    const { gl, quads } = this;
    gl.useProgram(quads.handle);
    gl.uniform2f(quads.uniform("u_size"), this.canvas.width, this.canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, this.sprites.texture);
    const stride = QUAD_FLOATS * 4;
    this.point(quads, "a_at", 2, gl.FLOAT, false, stride, 0);
    this.point(quads, "a_place", 2, gl.FLOAT, false, stride, 8);
    this.point(quads, "a_tint", 4, gl.UNSIGNED_BYTE, true, stride, 16);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.drawElements(gl.TRIANGLES, count * 6, gl.UNSIGNED_SHORT, 0);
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
}
