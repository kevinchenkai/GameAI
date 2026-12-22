varying vec2 vP;
uniform float at, size, duration, style, amp;
uniform vec3 paint;
void main() {
  float t = (uTime - at) / duration;
  if (t < 0. || t >= 1.)
    discard;
  vec2 p = vP / size;
  float r = length(p), k = 1. - pow(1. - t, 2.27);
  vec2 dir = p / (r + .001);
  float n = fbm(5. * p + dir * 1.5 - .52 * uTime);
  float q = fbm(p * 18. + vec2(t, 3.4 * t) + 3.4 * n);
  float z = r - k + .145 * (n - .54) * (.3 + .7 * k) + .047 * (q - .5);
  float fade = smoothstep(0., .041, t) * inv(.09, 1., t);
  float lace = pow(max(.001, q * .71 + n * .88), 2.6);
  float edge = bell(z * 57.) + bell((z + .053) * 126.) * .46;
  float body = bell((z + .044) * 12.) * .54 + .19 * bell((z + .12) * 5.);
  float light = (edge * .72 + body) * lace * fade;
  if (style == 1.)
    light = fade * (edge * .57 + body + .51 * bell((z + .14) * 24.)) *
            smoothstep(.29, .76, n * .53 + .71 * q) * mix(.41, 2.06, lace);
  if (style == 2.)
    light = fade * (bell((z + .02) * 12.) * lace + edge * .32) * .54;
  gl_FragColor = vec4(glow((paint + .41 * light) * light * amp), 1.);
}
