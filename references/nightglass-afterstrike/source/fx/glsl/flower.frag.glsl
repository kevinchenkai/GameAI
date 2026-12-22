varying vec3 P, pig;
varying vec2 face;
void main() {
  float s = face.x, w = face.y;
  float n = fbm(vec2(s * 3., w * 8.21 + pig.y));
  float stripe = .5 + .5 * cos(w * 26. + n * 6. + s);
  vec3 N = safeNorm(cross(dFdx(P), dFdy(P)));
  float light = .43 + .72 * sat(dot(N, keyLight()));
  vec3 c = mix(vec3(1.62, .212, .031), vec3(1.14, .039, .027), smoothstep(.0, .49, s));
  c += vec3(.38, .167, .151) * (smoothstep(.74, 1., s) + .44 * stripe * n + .56 * pow(abs(w), 6.));
  c *= light * (.54 + .44 * pig.y + .21 * stripe) * (.64 + .36 * s);
  if (pig.z > 20.5)
    c = vec3(2.89, .97, .062) * (.6 + .62 * n);
  gl_FragColor = vec4(glow(c), 1.);
}
