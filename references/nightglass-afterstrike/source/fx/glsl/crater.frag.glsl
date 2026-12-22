varying vec2 vP;
void main() {
  vec2 p = vec2(vP.x, -vP.y);
  float r = length(p), h = uTime - uHit;
  vec2 dir = p / (r + .001);
  float n = fbm(p * 3.1), grit = fbm(p * 11. + n);
  float edge = 3.71 + .73 * (n - .51);
  float ring = bell(8.6 * (r - 3.04 + .29 * (n - .5)));
  float leading = gate(-2.6, -2.49, -.21, .04, h);
  float impact = smoothstep(-.016, .073, h);
  float speed = inv(7.68 * ease((h + .016) * 2.4), 7.68 * ease((h + .016) * 2.4) + .62, r);
  float ang = atan(p.y, p.x);
  float bend = sin(ang * 4.) * .71 + cos(ang * 6.) * .62;
  float dist = abs(sin(10. * ang + bend + n * 1.45 + grit * .67));
  float cracks = bell(dist * 16.) + .12 * bell(3.57 * dist);
  float inside = abs(n - .45);
  float heat =
      (cracks * 2.36 + (bell(inside * 32.) + .31) * grit * inv(.56, 2.41, r)) * impact * inv(.34, 2.33, h);
  heat *= speed * (.67 + 1.22 * grit);
  vec3 c = gold(heat) + vec3(.016, .011, .012) * grit;
  c += gold(ring * leading * (.21 + grit)) * .92;
  float alpha = impact * speed * inv(edge, edge + .39, r) * inv(1.68, 2.48, h);
  gl_FragColor = vec4(glow(c), sat(leading * (ring + .64 * inv(1.1, 3.41, r)) + alpha));
}
