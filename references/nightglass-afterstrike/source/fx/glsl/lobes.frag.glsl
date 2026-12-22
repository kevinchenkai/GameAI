varying vec3 P;
varying vec2 data;
void main() {
  if (P.y < .02)
    discard;
  float x = pow(abs(cos(data.y * TAU)), 8.);
  gl_FragColor = vec4(glow(vec3(.009, .21, .81) * (.29 + 1.3 * pow(abs(sin(data.y * TAU)), 2.)) +
                           vec3(.71, 1.64, 2.56) * (x + pow(data.x, 7.))),
                      .89);
}
