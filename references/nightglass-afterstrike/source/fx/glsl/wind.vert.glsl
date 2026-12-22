#include "vine"
attribute vec4 seed;
attribute float ribbon;
varying vec3 values;
void main() {
  float s = uv.x, w = 2. * uv.y - 1., t = uTime;
  vec3 P, F, U, V;
  frameAt(s, P, F, U, V);
  float ang = 3. * s + seed.w * TAU + t * 3.41;
  float h = min(min(abs(t - .75), abs(t - 1.25)), abs(t - 1.667));
  float d = .34 + .43 * s + .61 * seed.z;
  P += d * (U * cos(ang) + V * sin(ang));
  P.y += bell((h - .121) * 4.) * s * 1.2;
  vec4 mv = modelViewMatrix * vec4(P, 1.);
  mv.xy += vec2(.14, 1.) * (.022 + seed.x * .093) * sizeOf(modelMatrix) * w;
  values = vec3(s, w, retreat(s) * (.103 + .52 * bell(h * 6.)));
  gl_Position = projectionMatrix * mv;
}
