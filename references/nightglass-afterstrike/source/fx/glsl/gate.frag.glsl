varying vec3 P, paint, worldPos;
varying float energy;
void main() {
  vec3 q = worldPos;
  vec3 n = safeNorm(cross(dFdx(q), dFdy(q)));
  vec3 e = normalize(cameraPosition - q), v = reflect(-e, n);
  vec3 sky = vec3(.16, .32, .58) * smoothstep(.1, .78, v.y);
  float k = pow(max(0., dot(v, normalize(vec3(-.43, .8, -.14)))), 14.);
  float occl = .51 + .55 * max(0., dot(n, keyLight()));
  float scratch = fbm(P.xy * 31. + P.z * 15.);
  vec3 metal = mix(vec3(.042, .061, .084), vec3(.43, .222, .058), smoothstep(.45, 1., paint.x));
  vec3 c = metal * (sky * .47 + .078 + 3.8 * k + .042 * abs(n.z)) * occl * (.27 + .99 * scratch);
  c += vec3(.006, .032, .051) * energy * (.25 + .71 * abs(n.y)) * .51;
  c += vec3(.148, .25, .451) * pow(1. - abs(dot(n, e)), 3.);
  if (paint.x > 1.5)
    c = vec3(.046, .43, 1.1) * energy * (.77 + .29 * cos(13. * paint.y + uTime * 14.));
  gl_FragColor = vec4(glow(c), 1.);
}
