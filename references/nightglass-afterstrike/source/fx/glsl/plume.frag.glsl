varying vec2 p;
varying float weight;
void main() {
  float f = fbm(p * vec2(2.2, 1.94) - vec2(uTime * 4.6, .0));
  float e = inv(.1, 1., abs(p.y)) * weight * pow(f, 2.) * inv(.2, 1., p.x);
  gl_FragColor = vec4(glow(vec3(.92, .187, 1.69) * e * 2.63), 1.);
}
