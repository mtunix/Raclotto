/**
 * The two programs, in the GLSL of WebGL 1, which every phone still in use has. Quads reach them in pixels from the top
 * left. All colours leave them premultiplied.
 */

const PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

export const QUAD_VERTEX = `
attribute vec2 a_at;
attribute vec2 a_place;
attribute vec4 a_tint;
uniform vec2 u_size;
varying vec2 v_place;
varying vec4 v_tint;
void main() {
  v_place = a_place;
  v_tint = a_tint;
  gl_Position = vec4(a_at.x / u_size.x * 2.0 - 1.0, 1.0 - a_at.y / u_size.y * 2.0, 0.0, 1.0);
}`;

export const QUAD_FRAGMENT = `${PRECISION}
uniform sampler2D u_atlas;
varying vec2 v_place;
varying vec4 v_tint;
void main() {
  vec4 texel = texture2D(u_atlas, v_place);
  gl_FragColor = vec4(texel.rgb * v_tint.rgb, texel.a) * v_tint.a;
}`;

export const SCREEN_VERTEX = `
attribute vec2 a_corner;
varying vec2 v_uv;
void main() {
  v_uv = a_corner;
  gl_Position = vec4(a_corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/** The set, a picture of the whole screen. */
export const SET_FRAGMENT = `${PRECISION}
uniform sampler2D u_picture;
varying vec2 v_uv;
void main() { gl_FragColor = texture2D(u_picture, vec2(v_uv.x, 1.0 - v_uv.y)); }`;
