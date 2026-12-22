varying vec3 data;
varying float depth;
void main() {
  if (depth < .02)
    discard;
  float w = abs(data.y), s = data.x;
  vec3 c = vec3(.029, .346, .967) + vec3(.59, 1.52, 1.76) * pow(w, 5.);
  float alpha = .91;
  if (data.z > .5) {
    if (data.z < 2.5)
      c = vec3(3.01, 1.63, .393);
    else
      c = vec3(.34, 1.64, 3.81);
    alpha = inv(.0, 1., w) * inv(.53, 1., s) * smoothstep(.0, .069, s);
  }
  gl_FragColor = vec4(glow(c), alpha);
}
