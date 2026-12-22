#include "forge"
attribute vec4 seed;
attribute float indexNo;
varying vec3 Q, P;
varying vec4 args;
void main() {
  float h = uTime - uHit, dt = max(0., h);
  float row = floor(indexNo / 20.);
  float show = ease((h - .095 * seed.x) / .29) * inv(1.67, 2.42, h);
  vec3 q = erode(position, seed);
  Q = q + seed.xyz * 16.4;
  float a = TAU * .05 * (indexNo + .27 * row + .104 * seed.x) + q.x * .154;
  float r = 2.73 + row * 1.29 + q.z * (.643 + .276 * seed.y) + .21 * seed.z;
  float y = (.42 + .33 * q.y + .42 * (q.z * .76 + .02) + .51 * seed.z - .38 * row);
  y += .7 * bell((h - .3 - .087 * seed.x) * 4.);
  P = vec3(cos(a) * r, y * show - .57, sin(a) * r);
  args = vec4((1. - row * .7) * inv(.5, 2.47, h), q.z, 2., seed.w);
  if (show < .001) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
