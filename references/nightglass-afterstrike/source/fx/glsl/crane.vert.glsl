#include "foldpath"
attribute float which, wing, paper;
attribute vec3 bary;
attribute vec4 seed;
varying vec3 B, pos, W;
varying float face;
void main() {
  float d = uTime - landing(which), t = min(uTime, landing(which) - .007);
  vec3 center = glide(which, t);
  vec3 F = safeNorm(glide(which, t + .006) - glide(which, t - .006));
  vec3 side = safeNorm(cross(F, vec3(0., 1., 0.)));
  vec3 up = cross(side, F);
  float bank =
      .14 * sin(5. * t + seed.y * 3.) - .58 * gate(.32, .87, -.34 + landing(which), landing(which) + .03, t);
  up = around(up, F, bank);
  side = around(side, F, bank);
  vec3 q = position;
  if (wing > .5) {
    float s = sign(q.z);
    q.yz -= vec2(.045, .128 * s);
    float flap = .53 * sin(t * 12. + which * .81 + .58 * q.x) - .14 + .49 * smoothstep(-.57, -.26, d);
    q.yz = turn(-s * flap) * q.yz;
    q.yz += vec2(.045, .128 * s);
  }
  float scale = (which == 0. ? 1.19 : .791 + .13 * seed.z) * (1. - smoothstep(-.21, .009, d));
  vec3 p = center + scale * (F * q.x + side * q.z + up * q.y);
  B = bary;
  pos = q;
  face = paper;
  W = (modelMatrix * vec4(p, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.);
}
