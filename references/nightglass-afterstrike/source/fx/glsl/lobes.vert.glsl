#include "swim"
attribute float ribbon;
varying vec3 P;
varying vec2 data;
void main() {
  float s = uv.x, a = uv.y * TAU, k = 2. * ribbon - 1.;
  float d = 1.46 + 1.43 * s - .33 * s * s;
  float w = .291 * (1. - .74 * s);
  float x = k * (.469 + .381 * sin(s * 3.34) + .529 * pow(s, 5.));
  P = along(d, x + w * cos(a), .19 + .235 * sin(3.31 * s) + w * sin(a) * .66);
  data = vec2(s, uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
