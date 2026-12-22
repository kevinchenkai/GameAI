attribute vec4 seed;
attribute float ribbon;
uniform float stage;
varying vec4 charge;
vec2 fuzz(float u, float k) {
  vec2 v = vec2(u, k);
  return vec2(fbm(v), fbm(v + 17.9)) - .5;
}
void main() {
  float t = uTime, s = uv.x, w = uv.y * 2. - 1., h = t - uHit;
  float k = floor(t * 26.) * .39 + seed.w * 62.52;
  float rad = .027, l = 1., intensity = 1.;
  vec3 A = vec3(3.38, .0, -2.32), B = vec3(.5658, 0., .8245), P = vec3(0.);
  vec2 n = fuzz(s * 6., k) + fuzz(s * 31., k) * .29;
  float a = seed.x * TAU + sin(t * 4.6 + seed.w * 3.) * .58;
  if (stage == 0.) {
    float side = mod(ribbon, 2.);
    a = (mod(floor(ribbon * .5), 2.) - .5) * 3.14 + sin(t * 3.32 + floor(ribbon * .5) * .019) * .51 + 1.56;
    float minor = floor(ribbon * .25);
    P = (side - 1. + s) * A + B * 2.14 * sin(a) + vec3(.0, 2.62 + 2.14 * cos(a), .0);
    vec2 scatter = n * sin(s * PI) * (.69 + .145 * minor);
    P += B * scatter.x + vec3(.0, scatter.y, .0);
    l = inv(1.47 + .24 * side, 1.61 + .33 * side, t);
    intensity = (minor < 1. ? 2.1 : .58) * (.68 + .39 * sin(seed.x * 34. + t * 37.));
    rad = minor < 1. ? .054 : .013;
  } else if (stage == 1.) {
    float u = mix(-3.72, 3.72, s);
    vec2 off = n * (ribbon < 1. ? .014 : .35 + .6 * seed.x) * (.31 + .77 * smoothstep(2.35, 2.93, t));
    P = u * A + B * off.x + vec3(0., 2.62 + off.y, .0);
    float farEnd = 1. - smoothstep(.0, .097, u - (t - 1.5) * 3. + 1. - smoothstep(2.14, 2.47, t) * 2.11);
    float back = smoothstep(-.21, .04, u + (t - 1.5) * 6. + 1.15);
    l = farEnd * back * gate(1.478, 1.54, 2.44, 2.65 + seed.x * .47, t);
    if (ribbon < .5) {
      rad = .116 + .019 * sin(52. * t);
      intensity = 2.71;
    } else if (ribbon < 1.5) {
      rad = .53;
      intensity = .39;
    } else {
      rad = .022 + .018 * seed.x;
      intensity = .67 * seed.z + .45;
    }
  } else if (stage == 2.) {
    float dt = h - .29 * seed.w, q = sin(s * PI);
    a = ribbon * 2.4 + seed.x * .51;
    vec3 D = vec3(cos(a), 0., sin(a));
    float d = ease(dt * 4.41) * s * (2.23 + seed.z * 4.29);
    vec2 off = n * (1.1 + seed.z) * q;
    P = A + D * d +
        vec3(-D.z * off.x, abs(off.y) + mix(2.61, .14, smoothstep(.0, .31, h + s * .09)), D.x * off.x);
    if (ribbon < 10.)
      P.y += s * (1. + seed.w * 5.57);
    l = gate(-.064, .001, .18, .37 + .43 * seed.z, dt) * inv(.081, .94, s);
    rad = .011 + seed.x * .052;
    intensity = 1.36 + seed.w * 1.73;
  } else {
    a = seed.w * TAU + t * 4.5 + 5.74 * s;
    float extent = .3 + 1.21 * s;
    P = vec3(.0, 2.62, .0) - A + extent * (sin(a) * B + vec3(0., cos(a), .0));
    P += (s - .5) * A * .73;
    l = inv(1.46, 1.61, t) * sin(PI * s) * .73;
    rad = .041;
  }
  vec4 mv = modelViewMatrix * vec4(P, 1.);
  float ang = stage == 2. ? a + .8 : stage == 3. ? a : .42;
  mv.xy += vec2(-sin(ang), cos(ang)) * w * rad * sizeOf(modelMatrix);
  gl_Position = projectionMatrix * mv;
  charge = vec4(w, l, intensity, s);
}
