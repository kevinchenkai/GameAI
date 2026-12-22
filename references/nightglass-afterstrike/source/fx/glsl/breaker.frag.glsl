varying vec3 zone, W;
void main() {
  vec2 p = vec2(zone.x * 136., zone.y * 4. - uTime * 3.61);
  float n = fbm(p + .68 * fbm(p * 1.89));
  float f = bell((zone.y + .1 + .27 * (n - .52)) * 2.42);
  float foam = smoothstep(.41, .92, n + .46 * f);
  float shine = pow(abs(dot(normalize(cross(dFdx(W), dFdy(W))), normalize(cameraPosition - W))), 3.);
  vec3 c = mix(vec3(.014, .172, .352), vec3(.45, 1.05, 1.57), foam * (n + .14));
  c += vec3(.22, .57, .831) * shine * pow(n, 2.);
  gl_FragColor = vec4(glow(c), sat((.26 + 1.23 * foam) * zone.z * sqrt(f)));
}
