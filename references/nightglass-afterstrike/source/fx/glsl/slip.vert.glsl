#include "foldpath"
attribute vec4 seed;
attribute float ribbon;
varying vec2 coord;
varying vec3 vGlow;
void main() {
  float i = floor(ribbon / 117.), phase = fract(uTime * 1.47 + seed.x), t = uTime - phase * .68;
  vec3 P = glide(i, t);
  P += (seed.yzw - .5) * (.27 + phase * 1.01);
  P.y -= .72 * phase * phase;
  float w = sin(PI * phase) * inv(.0, .47, uTime - landing(i));
  vec4 mv = modelViewMatrix * vec4(P, 1.);
  mv.xy += position.xy * (.018 + .071 * pow(seed.z, 4.)) * sizeOf(modelMatrix);
  coord = position.xy * 2.;
  vGlow = glow(w * vec3(2.84, 1.63, .46));
  gl_Position = projectionMatrix * mv;
}
