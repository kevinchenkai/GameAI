#include "forge"
varying vec3 point;
void main() {
  float t = uTime, h = t - uHit;
  float s = 1.752 + splitting(t) * .31 - .26 * smoothstep(1.31, 1.664, t);
  point = position;
  vec3 P = forge(point * s * inv(.0, .34, h), t) + vec3(.0, ballY(t), .0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
