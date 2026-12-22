float landing(float i) {
  if (i < 3.5)
    return (38. + i * 7.) / 24.;
  return i < 4.5 ? 65. / 24. : i < 5.5 ? 71. / 24. : 76. / 24.;
}
vec3 opening(float i) {
  if (i < .5)
    return vec3(-3.14, 2., 2.25);
  if (i < 1.5)
    return vec3(-1.62, 1.61, -.74);
  if (i < 2.5)
    return vec3(.38, 1.83, -2.2);
  if (i < 3.5)
    return vec3(2.98, 1.71, -3.68);
  if (i < 4.5)
    return vec3(4.13, 1.73, -.21);
  if (i < 5.5)
    return vec3(3.82, 1.68, 2.83);
  return vec3(1.04, 1.78, 3.01);
}
vec3 glide(float i, float s) {
  float h = landing(i), dive = smoothstep(h - .58, h, s);
  float a = 1.47 + .899 * i - 3.84 * (s - .91) - dive * .89;
  float dist = (4.69 - .65 * max(.0, s - .93)) * (1. - dive);
  vec3 arc = vec3(cos(a) * dist, (1.54 + .31 * sin(2.32 * s + .91 * i) + .52 * dive) * (1. - dive) + .11,
                  sin(a) * dist);
  vec3 start = opening(i);
  vec3 end = vec3(cos(1.47 + .899 * i) * 4.69, 1.65, sin(1.47 + .899 * i) * 4.69);
  vec3 ctrl = start + vec3(-3.27, .81, 2.21);
  if (i > 3.5)
    ctrl = start + vec3(-1.43, .39, 1.47);
  vec3 back = end + vec3(-sin(1.47 + .899 * i) * 2.3, .17, cos(1.47 + .899 * i) * 2.3);
  float b = s / .91, c = 1. - b;
  vec3 first = start * c * c * c + 3. * ctrl * b * c * c + 3. * back * b * b * c + end * b * b * b;
  vec3 approach = start + vec3(-6.63, .33, 4.26) * s;
  first = mix(approach, first, smoothstep(-.07, .13, s));
  return mix(first, arc, smoothstep(.754, 1.03, s));
}
