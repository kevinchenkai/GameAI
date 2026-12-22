varying vec4 charge;
uniform float stage;
void main() {
  float f = inv(.03, 1., abs(charge.x)) * (.8 + 1.65 * bell(charge.x * 4.2));
  float v = charge.y * charge.z * f;
  vec3 c = stage < .5 ? vec3(.11, .34, 1.47) : vec3(.056, .46, 1.37);
  gl_FragColor = vec4(glow(v * (c + v * .117)), 1.);
}
