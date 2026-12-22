varying vec3 phase;
void main() {
  float n = fbm(phase.xy * vec2(9., 4.) - 2.34 * uTime);
  float f = abs(phase.y);
  vec3 c = vec3(1., .006, .021) * (.089 + .64 * n * n + .71 * pow(f, 4.));
  c += vec3(.67, .012, .005) * bell((f - .85) * 21.) +
       .19 * vec3(1., .07, .009) * bell((f - .34 + .13 * n) * 42.);
  gl_FragColor = vec4(glow(c), phase.z * inv(.7, 1., f) * smoothstep(.19, .44, n) * sin(phase.x * PI));
}
