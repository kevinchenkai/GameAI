uniform float uTime, uGain, uHit;
uniform vec3 uTint;
const float TAU = 6.28318530718;
const float PI = 3.14159265359;
float sat(float x) {
  return clamp(x, 0., 1.);
}
float inv(float a, float b, float x) {
  return 1. - smoothstep(a, b, x);
}
float gate(float a, float b, float c, float d, float t) {
  return smoothstep(a, b, t) * inv(c, d, t);
}
float bell(float x) {
  return exp(-x * x);
}
#include "noise"
mat2 turn(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}
vec3 glow(vec3 c) {
  return c * uGain * uTint;
}
vec3 gold(float e) {
  return vec3(1., .126, .009) * e + vec3(1., .73, .32) * e * e * .21;
}

float ridges(vec2 p) {
  return 1. - abs(fbm(p) * 2. - 1.);
}
float ease(float x) {
  return 1. - pow(1. - sat(x), 3.);
}
vec3 safeNorm(vec3 d) {
  return d * inversesqrt(max(dot(d, d), 1.e-8));
}
vec3 around(vec3 v, vec3 axis, float a) {
  float co = cos(a);
  return v * co + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1. - co);
}
vec3 keyLight() {
  return normalize(vec3(-.55, .78, -.33));
}
float sizeOf(mat4 m) {
  return length(m[0].xyz);
}
