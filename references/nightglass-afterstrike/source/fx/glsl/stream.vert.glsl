#include "swim"
attribute float ribbon;
attribute vec4 seed;
varying vec3 data;
varying float depth;
void main() {
  float s = uv.x, w = 2. * uv.y - 1., j = ribbon;
  float d = -1.71 - 6.87 * s;
  float width = (.43 * exp(-6. * s) + .092) * (1. - .91 * s);
  float x = 0., y = .11 + sin(7. * s + uTime * 7.3) * .069;
  if (j > .5) {
    float side = mod(j, 2.) < 1. ? 1. : -1.;
    bool goldThread = j < 2.5;
    float reach = goldThread ? 5.78 : 4.21 + seed.y * 2.89;
    d = .88 - s * reach;
    width = (goldThread ? .043 : .021) * (1. - s * s);
    x = side * (.97 + .42 * s + .18 * sin(s * 5.41 + uTime * 3.6 + seed.y)) * (goldThread ? 1. : .19);
    y = goldThread ? .34 + .54 * sin(uTime * 4.31 - 3. * s) * s : .34 * sin(s * 4.21 + seed.x + uTime * 3.77);
  }
  vec3 pt = along(d, x + width * w, y + .059 * (1. - w * w) * (1. - s));
  depth = pt.y;
  data = vec3(s, w, j);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pt, 1.);
}
