varying vec3 burst;
void main() {
  float k = burst.z * inv(.0, 1., abs(burst.y)) * inv(.05, .97, burst.x);
  gl_FragColor = vec4(glow(vec3(.64, 1.31, .11) * k), 1.);
}
