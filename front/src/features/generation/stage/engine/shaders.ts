/**
 * The four programs, in the GLSL of WebGL 1, which every phone still in use has. Positions reach them in pixels from
 * the top left. All colours leave them premultiplied, so light (`GLOW`) and paint share one blend mode and one draw call.
 */

const PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

// The opening: everything shows through a circle that grows from where the finger was.
const IRIS = `
uniform vec3 u_iris;
float iris(vec2 at) { return clamp(u_iris.z - distance(at, u_iris.xy) + 0.5, 0.0, 1.0); }
`;

export const QUAD_VERTEX = `
attribute vec2 a_at;
attribute vec2 a_local;
attribute vec4 a_fill;
attribute vec4 a_line;
attribute vec4 a_shape;
uniform vec2 u_size;
varying vec2 v_at;
varying vec2 v_local;
varying vec4 v_fill;
varying vec4 v_line;
varying vec4 v_shape;
void main() {
  v_at = a_at;
  v_local = a_local;
  v_fill = a_fill;
  v_line = a_line;
  v_shape = a_shape;
  gl_Position = vec4(a_at.x / u_size.x * 2.0 - 1.0, 1.0 - a_at.y / u_size.y * 2.0, 0.0, 1.0);
}`;

/** `v_shape` is half width, half height, radius and line width in pixels; its first is 0 for a sprite, negative for light. */
export const QUAD_FRAGMENT = `${PRECISION}
uniform sampler2D u_atlas;
varying vec2 v_at;
varying vec2 v_local;
varying vec4 v_fill;
varying vec4 v_line;
varying vec4 v_shape;
${IRIS}
void main() {
  vec4 color;
  if (v_shape.x > 0.25) {
    float d;
    if (v_shape.z < 0.0) {
      vec2 n = v_local / v_shape.xy;
      float k = length(n);
      vec2 slope = n / v_shape.xy;
      d = k < 0.001 ? -min(v_shape.x, v_shape.y) : k * (k - 1.0) / max(length(slope), 0.00001);
    } else {
      vec2 q = abs(v_local) - v_shape.xy + v_shape.z;
      d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - v_shape.z;
    }
    float outside = clamp(0.5 - d, 0.0, 1.0);
    float inside = v_shape.w > 0.0 ? clamp(0.5 - d - v_shape.w, 0.0, 1.0) : 1.0;
    color = mix(vec4(v_line.rgb * v_line.a, v_line.a), vec4(v_fill.rgb * v_fill.a, v_fill.a), inside) * outside;
  } else if (v_shape.x < -0.25) {
    float k = max(0.0, 1.0 - dot(v_local, v_local));
    color = vec4(v_fill.rgb * v_fill.a * k * k, 0.0);
  } else {
    vec4 texel = texture2D(u_atlas, v_local);
    color = vec4(mix(texel.rgb * v_fill.rgb, v_line.rgb * texel.a, v_line.a), texel.a) * v_fill.a;
  }
  gl_FragColor = color * iris(v_at);
}`;

export const SCREEN_VERTEX = `
attribute vec2 a_corner;
varying vec2 v_uv;
void main() {
  v_uv = a_corner;
  gl_Position = vec4(a_corner * 2.0 - 1.0, 0.0, 1.0);
}`;

export const BACKDROP_FRAGMENT = `${PRECISION}
uniform vec2 u_size;
uniform float u_unit;
uniform vec3 u_middle;
uniform vec3 u_edge;
uniform vec3 u_mark;
uniform float u_pattern;
uniform float u_strength;
uniform float u_time;
uniform float u_heat;
varying vec2 v_uv;
${IRIS}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 at = vec2(v_uv.x, 1.0 - v_uv.y) * u_size;
  vec2 p = (at - u_size * 0.5) / u_unit;
  if (u_heat > 0.0) p += u_heat * vec2(sin(p.y * 0.32 + u_time * 7.0) + sin(p.y * 0.13 - u_time * 4.3), 0.0);
  float far = length(p * vec2(1.0, 0.85));
  vec3 color = mix(u_middle, u_edge, smoothstep(8.0, 118.0, far));
  float mark = 0.0;
  float soft = 1.0 / u_unit;
  if (u_pattern < 0.5) {
  } else if (u_pattern < 1.5) {
    float turn = fract(atan(p.y, p.x) / 6.2831853 * 14.0 + u_time * 0.12);
    float edge = 14.0 / 6.2831853 * soft / max(far, 1.0);
    mark = (smoothstep(0.0, edge, turn) - smoothstep(0.5, 0.5 + edge, turn)) * smoothstep(4.0, 60.0, far);
  } else if (u_pattern < 2.5) {
    vec2 cell = fract(vec2(p.x + p.y, p.x - p.y) * 0.09 + u_time * 0.03) - 0.5;
    float size = 0.08 + 0.26 * smoothstep(15.0, 110.0, far);
    mark = 1.0 - smoothstep(size - soft * 0.09, size + soft * 0.09, length(cell));
  } else if (u_pattern < 3.5) {
    vec2 weave = smoothstep(0.25 - soft * 0.05, 0.25 + soft * 0.05, abs(fract(p / 22.0) - 0.5));
    mark = 0.5 * (weave.x + weave.y);
  } else if (u_pattern < 4.5) {
    mark = smoothstep(0.25 - soft * 0.05, 0.25 + soft * 0.05, abs(fract((p.x + p.y) / 20.0 - u_time * 0.1) - 0.5));
  } else {
    vec2 cell = floor(p / 11.0);
    float luck = hash(cell);
    vec2 star = (fract(p / 11.0) - vec2(0.2 + 0.6 * luck, 0.2 + 0.6 * hash(cell + 7.0))) * 11.0;
    float size = 0.25 + 0.55 * fract(luck * 17.0);
    mark = step(0.45, luck) * (1.0 - smoothstep(size - soft, size + soft, length(star)))
      * (0.55 + 0.45 * sin(u_time * (1.0 + 3.0 * luck) + luck * 40.0));
  }
  color = mix(color, u_mark, mark * u_strength * (u_pattern > 4.5 ? 0.9 : 0.75));
  float seen = iris(at);
  float rim = u_iris.z - distance(at, u_iris.xy);
  color = mix(vec3(0.165, 0.122, 0.078), color, clamp(rim - 1.2 * u_unit, 0.0, 1.0));
  gl_FragColor = vec4(color * seen, seen);
}`;

export const BLOB_VERTEX = `
attribute vec2 a_at;
attribute vec3 a_local;
uniform vec2 u_size;
varying vec3 v_local;
void main() {
  v_local = a_local;
  gl_Position = vec4(a_at.x / u_size.x * 2.0 - 1.0, 1.0 - a_at.y / u_size.y * 2.0, 0.0, 1.0);
}`;

/** Each blob adds its own field; where the sum passes `EDGE` below there is goo. */
export const BLOB_FRAGMENT = `${PRECISION}
varying vec3 v_local;
void main() {
  vec2 q = v_local.xy * v_local.xy;
  float d = v_local.z > 0.5 ? q.x * q.x * q.x * q.x + q.y * q.y * q.y * q.y : q.x + q.y;
  float field = max(0.0, 1.0 - d);
  gl_FragColor = vec4(field * field);
}`;

/** The goo's surface: its distance to the edge comes from the field's slope, so the outline is even everywhere. */
export const GOO_FRAGMENT = `${PRECISION}
uniform sampler2D u_field;
uniform vec2 u_size;
uniform vec2 u_step;
uniform float u_unit;
uniform float u_style;
uniform float u_time;
varying vec2 v_uv;
${IRIS}
const float EDGE = 0.4;
float field(vec2 at) { return texture2D(u_field, at).r; }
void main() {
  float here = field(v_uv);
  if (here < 0.02) discard;
  vec2 slope = vec2(
    field(v_uv + vec2(u_step.x, 0.0)) - field(v_uv - vec2(u_step.x, 0.0)),
    field(v_uv + vec2(0.0, u_step.y)) - field(v_uv - vec2(0.0, u_step.y))
  ) / (2.0 * u_step * u_size);
  float steep = length(slope);
  float d = (here - EDGE) / max(steep, 0.0012);
  float seen = clamp(d + 0.5, 0.0, 1.0);
  float units = d / u_unit;
  vec3 color;
  if (u_style > 0.5 && u_style < 1.5) {
    color = mix(vec3(0.76, 0.16, 0.04), vec3(0.96, 0.42, 0.04), smoothstep(0.9, 1.2, units));
    color = mix(color, vec3(0.99, 0.74, 0.16), smoothstep(2.6, 3.0, units));
    color = mix(color, vec3(1.0, 0.94, 0.66), smoothstep(5.0, 5.5, units));
  } else {
    vec3 base = vec3(0.984, 0.749, 0.141);
    vec3 shade = vec3(0.945, 0.588, 0.043);
    vec3 shine = vec3(1.0, 0.93, 0.62);
    if (u_style > 2.5) {
      base = vec3(0.95, 0.98, 1.0);
      shade = vec3(0.70, 0.84, 0.93);
      shine = vec3(1.0);
    } else if (u_style > 1.5) {
      base = vec3(1.0, 0.80, 0.18);
      shade = vec3(0.80, 0.50, 0.03);
      shine = vec3(1.0, 0.98, 0.80);
    }
    vec2 up = steep > 0.0004 ? slope / steep : vec2(0.0);
    float light = dot(up, normalize(vec2(0.55, -0.83)));
    float rim = 1.0 - smoothstep(2.0, 2.6, units);
    float gleam = smoothstep(1.7, 2.0, units) * (1.0 - smoothstep(3.0, 3.4, units));
    vec2 p = v_uv * u_size / u_unit;
    float flow = sin(p.x * 0.13 + 1.7 * sin(p.y * 0.05 + u_time * 0.7)) + sin(p.y * 0.09 + u_time * 1.1 + 1.3 * sin(p.x * 0.07));
    base = mix(base, mix(base, shine, 0.4), smoothstep(0.95, 1.05, flow) * smoothstep(5.0, 9.0, units));
    base = mix(base, mix(base, shade, 0.45), smoothstep(0.95, 1.05, -flow) * smoothstep(5.0, 9.0, units));
    color = mix(base, shade, rim * smoothstep(-0.1, 0.25, -light));
    color = mix(color, shine, gleam * smoothstep(0.62, 0.8, light));
    color = mix(vec3(0.165, 0.122, 0.078), color, clamp(d - 0.9 * u_unit + 0.5, 0.0, 1.0));
  }
  seen *= iris(vec2(v_uv.x, 1.0 - v_uv.y) * u_size);
  gl_FragColor = vec4(color * seen, seen);
}`;
