varying vec3 accent;
void main() {
  float s = accent.x, w = accent.y;
  float v = fbm(vec2(w * 2., s * 8. - 5. * uTime) + fbm(accent.xy * 5.31 - uTime));
  float e = pow(max(.0, v + .087), 2.8) * accent.z * inv(.41, 1., abs(w)) * inv(.18, 1., s);
  gl_FragColor = vec4(glow(gold(e * 3.6)), 1.);
}
