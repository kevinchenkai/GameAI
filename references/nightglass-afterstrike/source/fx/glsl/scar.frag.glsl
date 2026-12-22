varying vec2 vP;
void main() {
  float t = uTime - uHit;
  vec2 a = turn(-.648) * vec2(vP.x, -vP.y);
  float n = fbm(vec2(a.x, 1.3) * 5.22);
  float d = abs(a.y + .38 * (n - .5) + .046 * sin(a.x * 18.3));
  float f = gate(-.056, .023, .32, 1.72, t) * inv(3.61, 7.21, abs(a.x));
  float e = bell(d * 16.) * 1.73 + bell(d * 4.) * .35 + .0;
  float hot = inv(.27, 1.57, t);
  vec3 c = (vec3(1., .054, .016) * e + vec3(1., .4, .06) * e * e * n) * hot * hot;
  gl_FragColor = vec4(glow(c), f * inv(.08, .83, d));
}
