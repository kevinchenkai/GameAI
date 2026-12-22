attribute vec4 seed;
attribute float ribbon;
varying vec4 detail;
varying vec2 p;
uniform float part, layer;
void main() {
  float t = uTime, h = t - uHit, s = uv.x, w = uv.y * 2. - 1.;
  float offset = 0., thickness = .93, offsetY = 0., lag = 0., intensity = 1.;
  if (layer > 0.) {
    float k = seed.x * 7. + seed.z * 22.;
    offset = (seed.y - .5) * 2.25 + .51 * sin(s * 9. + k + 4. * t) + .17 * cos(s * 14. + t * 3. + k);
    offsetY = (seed.z - .5) * 1.56 + .16 * cos(s * 6. + k * .94 + 2. * t);
    lag = .83 * sin(k * .8 + s * 4.7 + 2.4 * t) * (1. - s);
    thickness = .009 + seed.w * seed.w * .047;
    intensity = .22 + .81 * seed.y;
    if (ribbon < 1.5) {
      offset = (.83 - ribbon * 1.55);
      lag = 0.;
      offsetY = 0.;
      thickness = ribbon < .5 ? .073 : .024;
      intensity = 1.38;
    }
  }
  vec3 P;
  float a = -.59 + 10.4 * t - 4.92 * (1. - s + lag * .33), radius = 4.43;
  float tail = pow(max(0., s), .68) * (.76 + .45 * sin(s * PI));
  float fade = inv(.62, .91, t);
  if (part == 1.) {
    fade = gate(1.37, 1.47, 2.013, 2.26, t);
    float d = max(.0, t - 1.385);
    a = -.47 + d * 7.84 - min(d * 8.1, 4.8) * (1. - s + lag * .19);
    radius = 4.16 * (1. - .79 * smoothstep(1.65, 2.36, t - .19 * (1. - s)));
  }
  if (part < 1.5) {
    float wa = (w * thickness + offset) * tail;
    float rad = radius + wa + .33 * sin(2. * a + .98) - .26 * cos(3. * a - 1.3) + .17 * sin(6. * s + 3. * t);
    P = vec3(cos(a) * rad, 1.23 - .71 * sin(a) + offsetY * tail + .35 * wa, sin(a) * .9 * rad);
    if (part > .5)
      P += vec3(-1.32, 1.71, -.12) * smoothstep(1.74, 2.24, t);
    P.y = max(.069, P.y);
    float tip = pow(s, 24.);
    P.xz -= vec2(cos(a), sin(a)) * (.29 + .6 * (1. - w)) * tip;
    P.y += .19 * sin(a * 3. - .9) + tip * .18;
  } else {
    fade = gate(-.125, -.057, .059, .29, h);
    float x = mix(-8., 8., s);
    tail = pow(max(.0, sin(PI * s)), .64);
    float wa = (w * thickness + offset) * tail * (.74 + .24 * sin(13. * h));
    P = vec3(x - .57 * wa, .47 + .3 * wa + .38 * offsetY * tail + .047 * sin(2. * x), x * .757 + .74 * wa);
    fade *= 1. - smoothstep(-.08, .0, s - (h + .124) * 7.36);
  }
  p = vec2(s, w);
  detail = vec4(fade, intensity, seed.w, tail);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
