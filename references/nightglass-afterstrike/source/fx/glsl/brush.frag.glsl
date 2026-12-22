varying vec4 detail;
varying vec2 p;
uniform float layer, part;
void main() {
  float s = p.x, z = p.y, t = uTime, d = detail.x;
  if (d < .001)
    discard;
  float edge = inv(.0, 1., abs(z));
  vec2 q = p * vec2(9., 4.) + vec2(-t * 8., .14 * t);
  float n = fbm(q * vec2(1.15, 1.62) + .91 * noise2(q));
  float wave = sin(z * 42. + 6.4 * n + 6.1 * s - 3.8 * t);
  float blade = bell((s - .993) * 138.) * edge;
  float a = 1.;
  vec3 c;
  if (layer == 0.) {
    float f = n + .079 * wave + .21 * sin(PI * s);
    float vel = pow(max(0., f), 4.) * .6 + .044;
    c = vec3(1.24, .001, .011) * vel + vec3(.66, .012, .009) * pow(max(0., f + .51 * abs(z)), 5.) * .29;
    c += vec3(1., .293, .079) * (3.68 * blade + 2.47 * bell((z - .87) * 12.) * detail.w);
    a = d * inv(.85, 1., abs(z)) * smoothstep(.14, .76, n + detail.w * .72) * detail.w * 1.23;
    if (part > 1.5) {
      c += vec3(1., .3, .126) * 4.84 * edge * edge * detail.w * d * d;
    }
  } else {
    float e = edge * detail.y * d * detail.w * (.16 + .95 * smoothstep(.21, .66, n + .17 * wave));
    c = (vec3(1., .009, .005) * e * 1.71 + vec3(1., .37, .16) * pow(e, 3.) * 1.46);
    if (part > 1.5)
      c *= 1.07;
  }
  gl_FragColor = vec4(glow(c), sat(a));
}
