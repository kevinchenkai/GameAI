varying vec3 Q, P;
varying vec4 args;
void main() {
  vec3 n = safeNorm(cross(dFdx(P), dFdy(P)));
  vec2 st = Q.xz + Q.y * vec2(.43, .62);
  float mottled = fbm(st * 8.42);
  float fleck = noise2(st * 24.87);
  float glint = pow(sat(dot(n, normalize(vec3(-.48, .88, -.19)))), 8.);
  float l = sat(dot(n, keyLight()));
  float grit = pow(max(.01, .88 * mottled + fleck * .51), 2.67);
  vec3 c = (vec3(.06, .072, .088) * (.084 + .92 * l) + vec3(.043, .056, .077) * glint) * grit;
  float noiseMix = fbm(st * 7.83 + uTime * .22);
  float edge = abs(noiseMix - .483);
  float fissure = (1. - smoothstep(.005, .038, edge)) * smoothstep(.41, .75, mottled);
  float heat = args.x;
  float back = sat(-args.y * .81 + .29);
  float base = sat(-n.y + .07);
  float fire = (.009 + .58 * fissure + back * back * (.33 + 1.02 * fleck) + .81 * pow(base, 3.)) * heat;
  if (args.z < .5) {
    float seam = smoothstep(.72, 1.019, args.w + .33 * (noiseMix - .51));
    float flame = smoothstep(.31, .86, noiseMix + .214 * fleck);
    fire += heat * (.34 + flame * 1.34) * seam * (.43 + .57 * back);
    c += vec3(.09, .013, .004) * heat * heat * seam;
  }
  if (args.z > 1.5)
    fire = (.093 + 1.72 * smoothstep(.48, .926, -args.y) + .58 * fissure) * args.x * inv(.072, .88, P.y);
  if (args.z > .5 && args.z < 1.5)
    fire *= .39;
  c += gold(fire * 1.03) * vec3(1., .62, .33) * (.14 + .91 * noiseMix);
  gl_FragColor = vec4(glow(c), 1.);
}
