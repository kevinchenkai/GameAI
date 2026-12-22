uniform vec3 base, tip, hump, bend, lift, elbow;
vec3 spine(float s) {
  if (s < .5) {
    float t = 2. * s, q = 1. - t;
    return base * q * q * q + lift * 3. * t * q * q + hump * 3. * t * t * q + bend * t * t * t;
  }
  float t = 2. * s - 1., q = 1. - t;
  vec3 bridge = bend + (bend - hump) * .53;
  vec3 control = elbow + smoothstep(1.71, 2.43, uTime) * vec3(2.41, .01, .0);
  return bend * q * q * q + bridge * 3. * t * q * q + control * 3. * t * t * q + tip * t * t * t;
}
void frameAt(float s, out vec3 P, out vec3 F, out vec3 U, out vec3 V) {
  P = spine(s);
  F = safeNorm(spine(s + .002) - spine(s - .002));
  U = safeNorm(cross(vec3(.0, .0, 1.), F));
  V = cross(F, U);
}
float twist(float s) {
  return s * 18.51 - uTime * 4.24 + sin(5.16 * s + uTime * 3.28) * .7;
}
float diameter(float s) {
  return (.91 - .49 * s) * (1. - .84 * smoothstep(.81, 1., s));
}
float regrow() {
  return gate(1.76, 2.39, 3.32, 4.21, uTime);
}
float retreat(float s) {
  return 1. - smoothstep(1.1, 1.37, s + 1.51 * smoothstep(3.35, 4.75, uTime));
}
