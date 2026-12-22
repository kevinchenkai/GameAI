uniform vec3 centers[65], sides[65], ups[65];
vec3 along(float d, float x, float y) {
  float q = clamp(16. - d / .1875, 0., 63.999);
  int i = int(q);
  vec3 c = mix(centers[i], centers[i + 1], fract(q));
  vec3 right = mix(sides[i], sides[i + 1], fract(q));
  vec3 up = mix(ups[i], ups[i + 1], fract(q));
  return c + x * right + y * up;
}
float shoulder(float x) {
  return 2.04 - 3.48 * pow(x, 1.27) - .22 * smoothstep(.72, .98, x);
}
float edge(float x) {
  return shoulder(x) - max(.059, 4.49 - 1.96 * sqrt(x) - 2.53 * pow(x, .91));
}
float beat(float x, float d) {
  float phase = 5.17 * uTime - 2.34 * x + d * .66 + 1.99;
  float rise = 1.93 * pow(x, 1.67) * sin(phase) + .26 * x * cos(phase * 2.34 - d);
  return mix(rise, 2.43 * x * x, smoothstep(1.964, 2.44, uTime));
}
vec3 wingPos(float sx, float f) {
  float x = abs(sx), d = mix(shoulder(x), edge(x), f);
  float belly = .69 * exp(-x * 4.73) * pow(max(.0, sin(PI * f)), .73);
  float y = beat(x, d) + belly + .171 * (1. - x) * sin(PI * f);
  return along(d, 5.34 * sx, y);
}
