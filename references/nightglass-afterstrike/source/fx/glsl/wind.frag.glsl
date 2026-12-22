varying vec3 values;
void main() {
  float s = values.x, w = values.y;
  float n = fbm(values.xy * vec2(11., 2.1) - uTime * 4.);
  gl_FragColor =
      vec4(glow(vec3(.49, .862, .036) * n * n * sin(PI * s) * values.z * inv(.08, 1., abs(w))), 1.);
}
