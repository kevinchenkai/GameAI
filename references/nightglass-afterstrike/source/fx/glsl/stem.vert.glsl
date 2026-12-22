#include "vine"
attribute vec4 seed;
uniform vec3 blooms[8];
attribute float ribbon;
varying vec3 P, skin;
varying float role;
void main() {
  float s = uv.x, angle = uv.y * TAU, j = ribbon;
  vec3 center, F, U, V;
  frameAt(s, center, F, U, V);
  float d = diameter(s) * retreat(s);
  float a = twist(s) + j * 1.256637;
  float k = .296 * d;
  float coil = .43 * d;
  vec3 dir = cos(angle) * U + sin(angle) * V;
  float activity = regrow(), a1 = (j - 5.) * .785398;
  if (j >= 5. && j < 13.) {
    float growth = smoothstep(.58, 1., s);
    k = .136 * d + .089 * growth * activity;
    coil = .72 * d * (1. - growth);
    a = -a + s * 12.21 + seed.y * TAU;
    vec3 target = blooms[int(j) - 5] - tip;
    center += activity * growth *
              (target + vec3(.4 * sin(s * 21. + a1), .12 * cos(s * 24. + a1), .14 * sin(s * 13. + a1)) *
                            (1. - growth));
  } else if (j >= 13.) {
    float q = s;
    s = .053 + .116 * (j - 13.) + .224 * q;
    frameAt(s, center, F, U, V);
    float w = seed.x * TAU;
    d = diameter(s) * retreat(s);
    k = .062 * d * (1. - q * q);
    coil = .43 * d;
    a = w + 2.4 * q;
    float theta = 2.19 * PI * q;
    center += d * ((U * cos(w) + V * sin(w)) * (1.24 * q + .72 * sin(theta)) - .63 * (1. - cos(theta)) * F);
    dir = cos(angle) * U + sin(angle) * V;
  }
  float corrugate = 1. + .071 * sin(angle * 5. + s * 21.) + .063 * cos(angle * 2. + s * 43.);
  P = center + coil * (cos(a) * U + sin(a) * V) + dir * k * corrugate;
  skin = vec3(s, angle / TAU, seed.y);
  role = 0.;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
