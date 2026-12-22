#include "vine"
attribute vec4 seed, corolla;
attribute vec2 ids;
attribute float phase;
varying vec3 P, pig;
varying vec2 face;
void main() {
  float j = ids.y, s = uv.x, w = 2. * uv.y - 1.;
  float t = uTime, opening = smoothstep(2.27 + ids.x * .036, 2.67 + ids.x * .037, t);
  float life = opening * inv(3.26 + .013 * ids.x, 3.44 + .012 * ids.x, t);
  vec3 center = corolla.xyz;
  if (ids.x > 7.5) {
    float u = .16 + .048 * (ids.x - 8.);
    vec3 F, U, V;
    frameAt(u, center, F, U, V);
    float ang = twist(u) + seed.x * .1 + floor(phase) * 1.2566;
    center += diameter(u) * (.31 * U + .42 * V + .21 * vec3(.0, 1., .0));
    opening = .82 + .18 * sin(t * 4. + phase);
    life = inv(3.07, 3.46, t);
  }
  float radius = corolla.w * life;
  vec3 view = normalize(vec3(.62 * sin(phase), .746 + .41 * cos(phase * 1.37), .73 + .39 * cos(phase)));
  vec3 right = safeNorm(cross(view, vec3(0., 1., 0.)));
  vec3 up = cross(view, right);
  float a = j * .897598 + phase + floor(j / 7.) * .451 + .09 * sin(t * 3. + phase);
  vec3 N = cos(a) * right + sin(a) * up, S = cross(view, N);
  float tier = floor(j / 7.);
  float v = sqrt(max(0., sin(PI * s))) * (.184 + .28 * s) * w;
  float d = mix(.34, 1., opening) * s * (.84 + .31 * seed.y);
  float ripples = .044 * cos(13. * w + phase) * s * s;
  vec3 petal =
      N * (d - .046 * w * w * s) + S * v +
      view * (s * .49 - .57 * s * s + .36 * w * w * s + .29 * s * tier + ripples + .47 * s * (1. - opening));
  P = center + radius * petal * (1. - .239 * tier);
  if (j > 20.5)
    P = center +
        radius * (view * (.28 + .081 * sin(s * PI)) + s * .152 * (up * cos(w * PI) + right * sin(w * PI)));
  face = vec2(s, w);
  pig = vec3(tier, seed.w, j);
  if (life < .001) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
