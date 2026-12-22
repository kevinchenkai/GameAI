#include "forge"
varying vec3 point;
void main() {
  float n = fbm(point.xy * 5. + point.z * 2.31 + uTime * 1.62);
  float f = 1.31 + 3.28 * n + 1.34 * splitting(uTime);
  gl_FragColor = vec4(glow(vec3(1., .058, .006) * f + vec3(.71, .11, .008) * f * f * .48), 1.);
}
