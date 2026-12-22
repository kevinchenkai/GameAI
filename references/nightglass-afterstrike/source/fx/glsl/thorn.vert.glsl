#include "vine"
attribute vec4 seed;
attribute float ribbon;
varying vec3 P, skin;
varying float role;
void main() {
  float s = .019 + .955 * (ribbon + seed.y) / 152., q = uv.x, w = uv.y * TAU;
  vec3 center, F, U, V;
  frameAt(s, center, F, U, V);
  float d = diameter(s) * retreat(s), a = floor(seed.z * 5.) * 1.256637 + twist(s);
  vec3 normalD = cos(a) * U + sin(a) * V, side = cross(normalD, F);
  float size = .29 + .76 * seed.x * seed.x;
  float len = size * d;
  float radius = .272 * len * (1. - q) * (1. - .26 * sin(PI * q));
  P = center + normalD * (.61 * d + len * (q - .175 * q * q)) + F * len * q * q * .55;
  P += radius * (F * cos(w) + side * sin(w));
  skin = vec3(q, w / TAU, seed.x);
  role = 1.;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
