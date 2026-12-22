varying vec2 p;
varying float strength;
void main() {
  float f = sin(PI * p.x) * strength * inv(.0, 1., abs(p.y));
  float n = fbm(4.3 * p + uTime);
  gl_FragColor = vec4(glow(vec3(.78, .283, .087) * pow(n, 2.) * f), 1.);
}
