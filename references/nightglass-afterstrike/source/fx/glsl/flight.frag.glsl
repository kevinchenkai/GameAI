varying vec4 trail;
void main() {
  float s = trail.x, w = trail.y, k = trail.w;
  float f = inv(.02, 1., abs(w)) * trail.z * pow(s, .73);
  float n = fbm(vec2(7. * s - uTime * 6., w * 2.3));
  vec3 c = mix(vec3(1.63, .72, .152), vec3(.36, .037, 1.42), step(.5, k));
  if (k < .5)
    f *= .96 + .54 * n;
  if (k > 2.5)
    f *= .18 + .82 * n;
  gl_FragColor = vec4(glow(c * f + vec3(1., .84, .62) * f * f * .25), 1.);
}
