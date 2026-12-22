#include "foldpath"
attribute vec4 seed;
attribute float ribbon;
varying vec4 trail;
void main() {
  float i = floor(ribbon / 8.), j = mod(ribbon, 8.);
  float s = uv.x, w = 2. * uv.y - 1., h = landing(i), t = uTime - (1. - s) * (.29 + .171 * seed.w);
  vec3 P = glide(i, t), D = glide(i, t + .006) - glide(i, t - .006);
  float a = seed.z * TAU + s * 5.5 + t * 4.7;
  if (j > .1)
    P += vec3(.43 * cos(a), .42 * sin(a + .34), .46 * sin(a));
  vec4 mv = modelViewMatrix * vec4(P, 1.);
  vec2 f = normalize((modelViewMatrix * vec4(D, .0)).xy + .0001);
  float radius = j < .5 ? .136 : j < 2.5 ? .059 : .013 + .017 * seed.x;
  mv.xy += vec2(-f.y, f.x) * radius * w * sizeOf(modelMatrix) * (.4 + .6 * s);
  trail = vec4(s, w, inv(h - .034, h + .014, t) * inv(h + .057, h + .36, uTime), j);
  gl_Position = projectionMatrix * mv;
}
