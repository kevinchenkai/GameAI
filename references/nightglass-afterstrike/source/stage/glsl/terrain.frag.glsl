varying vec3 surface, pigment;
uniform vec3 energy, lights[6];
uniform vec4 anchors[6];
uniform float clock, kind;
uniform sampler2D atlas;
void main() {
  vec3 N = normalize(cross(dFdx(surface), dFdy(surface)));
  vec3 E = normalize(cameraPosition - surface);
  vec2 uv = (surface.xz + vec2(.72, 1.) * surface.y) / 9.;
  vec3 tex = texture2D(atlas, uv).rgb;
  vec3 base = pigment * (.43 + tex * 3.9);
  if (kind == 3.)
    base *= vec3(.61, .53, .41) * (.27 + 6.1 * texture2D(atlas, uv * 4.63).r);
  vec3 c = base * vec3(.13, .17, .29) * (.52 + 1.12 * max(0., dot(N, normalize(vec3(-.6, 1., -.46)))));
  for (int i = 0; i < 6; i++) {
    vec3 l = anchors[i].xyz - surface;
    float d = length(l), r = anchors[i].w;
    c += base * lights[i] * max(.0, dot(N, normalize(l))) * r * r / (.1 + r * r + d * d) * .69;
  }
  float spec = pow(max(.0, dot(reflect(-E, N), normalize(vec3(-.4, .89, -.43)))), 7.);
  c += base * .18 * spec;
  vec2 local = mat2(.8293, .5589, -.5589, .8293) * surface.xz;
  float stair = abs(local.x) - 7.425;
  if (stair >= 0. && abs(local.y) < 4.22 && kind != 5. && kind != 3. && kind != 1.) {
    c *= .49 + .22 * fract(stair / .51);
    float trim = 1. - smoothstep(.0, .104, fract(stair / .51));
    float joint = 1. - smoothstep(.0, .023, abs(fract(local.y * .87 + floor(stair / .51) * .52) - .5));
    c *= 1. - joint * .84;
    c += .27 * trim * base;
  }
  c *= .41 + .59 * smoothstep(0., .42, surface.y);
  float lantern = length(abs(local) - vec2(5.48, 5.11));
  float lm = lantern + abs(1.74 - surface.y) * .74;
  if (kind != 5. && kind != 3. && kind != 1.)
    c += vec3(1., .43, .12) * base * exp(-1.88 * lm) * 1.55;
  c *= 1. - .66 * smoothstep(7., 10.4, length(surface.xz));
  if (pigment.x > 2.)
    c = pigment * (.87 + .16 * sin(7. * clock + surface.z * 2.3));
  gl_FragColor = vec4(c, 1.);
}
