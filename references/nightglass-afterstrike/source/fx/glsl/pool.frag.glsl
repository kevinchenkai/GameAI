varying vec2 vP;
void main() {
  float t = uTime, h = t - uHit, r = length(vP);
  vec2 p = vec2(vP.x, -vP.y);
  float n = fbm(2.04 * p - t * .69);
  float ripples = fbm(p * 6.81 + 4. * n - t);
  float a = r + .54 * (n - .5);
  float pre = gate(-.41, .0, .63, 1.74, t);
  float entering = gate(-.42, -.19, .67, 1.99, h);
  float outer = 1.69 + 5.47 * (1. - pow(1. - sat(h / 1.76), 2.14));
  float ring = a - outer;
  float crest = bell(2.9 * (ring + .31));
  float froth = smoothstep(.39, .82, ripples + .18 * n);
  float pool = entering * inv(.0, .38, ring);
  float lobe = pow(.5 + .5 * cos(11. * a - 13. * t + 3. * n), 3.);
  vec3 c = vec3(.003, .044, .19) * pool * (.22 + .79 * pow(ripples, 2.));
  c += vec3(.037, .26, .86) * (pool * .41 + .06 * pre * inv(3.1, 6.7, r)) * froth * (.3 + .71 * lobe);
  c += vec3(.23, .82, 1.49) * froth * crest * entering;
  float back = length(p - vec2(-.67, .71)) + n * .31;
  float early = bell((back - 3.36 - 1.16 * t) * 2.39) + .37 * bell((back - 2.73 - 1.3 * t) * 4.);
  c += vec3(.37, .76, 1.21) * pre * early * pow(n + .6 * ripples, 4.) * .67;
  c += vec3(.004, .1, .76) * inv(.0, 3.03, r) * gate(-.49, -.276, .11, 1.24, h) * (.69 + n);
  gl_FragColor = vec4(glow(c), 1.);
}
