varying vec2 vP;
uniform float power, spike, angle;
uniform vec3 hue;
void main() {
  vec2 p = turn(angle) * vP;
  float d = length(p), f = .33 * exp(-5.5 * d) + 1.44 * exp(-18. * d) + 7. * exp(-83. * d);
  vec2 q = turn(1.16) * p, r = turn(-.49) * p;
  f += spike * (exp(-abs(p.y) * 246. - 5. * abs(p.x)) * 1.64 + .53 * exp(-abs(q.y) * 211. - 10. * abs(q.x)) +
                .39 * exp(-abs(r.y) * 190. - 9. * abs(r.x)));
  gl_FragColor = vec4(glow((hue + .11 * f) * f * power * inv(.64, 1., d)), 1.);
}
