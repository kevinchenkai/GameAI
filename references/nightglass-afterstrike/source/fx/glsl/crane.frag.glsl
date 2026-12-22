varying vec3 B, pos, W;
varying float face;
void main() {
  vec3 n = safeNorm(cross(dFdx(W), dFdy(W)));
  float f = dot(n, keyLight());
  vec3 width = max(fwidth(B), vec3(.00001));
  vec3 line = B / width;
  float edge = 1. - smoothstep(.06, .89, min(min(line.x, line.y), line.z));
  float k = face * (.93 + .13 * fbm(pos.xy * 54. + pos.z * 17.));
  vec3 c = mix(vec3(.056, .031, .103), vec3(.96, .856, .761), sat(.36 + .62 * f)) * k * k * k *
           (.73 + .22 * abs(n.y));
  c += vec3(.133, .048, .134) * pow(sat(1. - abs(dot(n, normalize(cameraPosition - W)))), 2.);
  c = mix(c, vec3(1.49, .523, .082) * (.52 + k * .46), edge * .76);
  gl_FragColor = vec4(glow(c), 1.);
}
