varying vec3 p;
varying vec4 screen;
uniform sampler2D atlas, reflected;
uniform vec3 energy, lights[6];
uniform vec4 anchors[6], contacts[7];
uniform float zones;
uniform vec2 origin, cursor;
uniform float radius, clock, hit, aim, kind, px;
float sat(float a) {
  return clamp(a, 0., 1.);
}
mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}
float stones(vec2 p) {
  return dot(texture2D(atlas, p).rgb, vec3(.32, .54, .14));
}
void main() {
  vec2 x = p.xz, walk = rot(.593) * x;
  vec2 local = (x - origin) / radius;
  float r = length(local);
  vec2 uv = walk / 17.4 + .5;
  vec3 tex = texture2D(atlas, uv).rgb;
  float l = dot(tex, vec3(.36, .46, .18));
  float cloud = noise2(x * .61 + .17) * .55 + noise2(x * 1.67) * .31 + noise2(x * 4.17) * .14;
  float puddle = smoothstep(.38, .645, cloud);
  vec2 dx = vec2(.00065, .0);
  vec2 ridge = rot(-.593) * vec2(stones(uv + dx) - stones(uv - dx), stones(uv + dx.yx) - stones(uv - dx.yx));
  vec2 surf =
      vec2(noise2(walk * vec2(5., 23.) + clock * .51), noise2(walk * vec2(11., 21.) - clock * .85)) - .5;
  vec2 ripples = surf * .42 +
                 .58 * (vec2(noise2(x * vec2(1.9, 5.1) + clock * .52), noise2(x * 3.45 - clock * .34)) - .5);
  float water = kind == 5. ? 1. : smoothstep(5.55, 5.82, abs(walk.y)) * (kind == 1. ? 1. : .33);
  float ledge = abs(abs(walk.y) - 5.15);
  float darkBase = .65 + .76 * cloud;
  vec3 env = vec3(.147, .206, .31);
  if (kind == 2.)
    env = vec3(.174, .149, .275);
  if (kind == 3.)
    env = vec3(.158, .152, .153);
  if (kind == 4.)
    env = vec3(.158, .239, .185);
  vec3 c = tex * env * darkBase;
  if (kind == 3.) {
    float dust = smoothstep(.35, .54, noise2(x * 1.9) + .19 * noise2(x * 11.5));
    c = mix(c, env * .142 * (.42 + 1.12 * noise2(x * 4.) * noise2(x * 13.)), dust * .66);
    puddle *= .18;
    c *= .33 + .67 * (1. - smoothstep(4.6, 6.74, length(x)));
  }
  float falloff = exp(-.49 * r);
  vec2 V = screen.xy / screen.w * .5 + .5;
  V.y = 1. - V.y;
  float wave = exp(-abs(r - 6.9 * (1. - exp(-max(0., hit) * 2.3))) * 1.41) * smoothstep(0., .087, hit) *
               (1. - smoothstep(.18, 1.6, hit));
  vec2 radial = normalize(local + .00001);
  float waviness = (sin(8. * r - clock * 6.1 + ripples.y * .4) + sin(r * 5.51 - clock * 4.4)) * .22;
  vec2 rough =
      mix(surf * .164 + ridge * 1.25, ripples * .69 + waviness * .13 * radial, water) + wave * .16 * radial;
  V += rough * .076;
  vec3 mir = texture2D(reflected, clamp(V, .001, .999)).rgb;
  vec3 n = normalize(vec3(-rough.x, 1., -rough.y));
  vec3 eye = normalize(cameraPosition - p);
  vec3 ref = reflect(-eye, n);
  float shade = 1. - smoothstep(5.1, 10.8, length(x));
  float glint = pow(sat(dot(ref, normalize(vec3(-.24, .72, -.81)))), 18.);
  if (kind == 1.) {
    c = mix(c, env * (.11 + .32 * mod(floor(walk.x * 5.), 2.)),
            1. - smoothstep(.025, .038, abs(ledge - .18)));
    c = mix(c, env * .06 * (.27 + .73 * step(.22, fract(walk.x * 9.))), 1. - smoothstep(.121, .136, ledge));
  }
  c = mix(c, vec3(.001, .005, .017) + c * .198 + .004 * ripples.y, water);
  c += env * (.132 + .145 * water) * glint * (puddle + .45 * water) * (.31 + noise2(x * 4.2) * .84);
  c += env * .012 * cloud;
  c += energy * (.038 + .19 * l) * (falloff + .44 * wave);
  float textureLight = pow(sat(l * 5.), .72) * .62 + .36;
  for (int j = 0; j < 6; j++) {
    vec4 point = anchors[j];
    vec3 L = point.xyz - p;
    float dist2 = dot(L, L), rs = max(.01, point.w * point.w), atten = rs / (rs + dist2);
    vec3 halfV = normalize(normalize(L + .0001) + eye);
    float spec = pow(sat(dot(halfV, n)), mix(31., 93., puddle));
    float diffuse = .5 + .56 * sat(dot(n, normalize(L + .001)));
    c += lights[j] * atten * atten *
         (textureLight * (.18 + 1.24 * l) * diffuse + spec * (.47 + 2.15 * puddle + 2.37 * water)) *
         (1. - .31 * water);
  }
  c += min(mir, vec3(3.4)) * (.036 + puddle * .178 + water * .25) * (.46 + .69 * textureLight);
  float lamp = length(abs(walk) - vec2(5.48, 5.11));
  if (kind != 3. && kind != 5. && kind != 1.)
    c += vec3(1., .426, .104) * exp(-1.84 * lamp) * (.18 + tex * 1.8) * (.94 + .06 * sin(7. * clock + lamp));
  float rim = abs(walk.y) - 5.21;
  float occl = exp(-abs(rim) * 1.88) * .72 * (kind == 3. ? 0. : 1.);
  if (kind != 3. && kind != 1. && kind != 5.)
    occl += .75 * exp(-abs(abs(walk.x) - 7.5) * 2.46);
  c *= mix(.85, 1.12, cloud) * (1. - .88 * sat(occl)) * (.18 + .82 * shade);
  c += vec3(.43, .145, .018) * exp(-1.17 * lamp) * .099 * (kind == 3. || kind == 1. || kind == 5. ? 0. : 1.);
  c += vec3(.005, .011, .022) * smoothstep(9., 20., length(p.xz));
  if (aim > 0. || zones > 0.) {
    vec2 target = (x - (aim > 0. ? cursor : origin)) / radius;
    float mark = .37 * exp(-abs(length(target) - .124) * 57.);
    float activeMark = 0.;
    float width = max(.013, 14. / (px * radius));
    for (int k = 0; k < 7; k++) {
      vec4 evt = contacts[k];
      if (evt.z <= 0.)
        break;
      vec2 d = target - evt.xy;
      float dist = length(d), angle = atan(d.y, d.x), dt = clock - evt.w;
      float circle = exp(-abs(dist - evt.z) / width);
      float ticks = exp(-abs(dist - evt.z + .072) / width) * pow(abs(cos(24. * angle)), 12.);
      float live = zones * exp(-11. * abs(dt));
      mark = max(mark, .19 * circle + .13 * ticks + .012 * (1. - smoothstep(evt.z - .08, evt.z, dist)));
      activeMark = max(activeMark, live * (.92 * circle + .11 * (1. - smoothstep(evt.z - .16, evt.z, dist))));
    }
    c += vec3(.99, .81, .53) * mark + vec3(1., .315, .077) * activeMark;
  }
  gl_FragColor = vec4(max(vec3(0.), c), 1.);
}
