varying vec3 P, W;
varying vec2 coord;
vec2 atlas(vec2 p) {
  return vec2(hash(p), hash(p + 37.));
}
float constellations(vec2 c) {
  vec2 cell = floor(c), st = fract(c);
  float s = .0;
  for (int i = -1; i <= 1; i++)
    for (int j = -1; j <= 1; j++) {
      vec2 off = vec2(float(i), float(j)), uv = cell + off;
      vec2 A = off + .18 + .64 * atlas(uv), a = st - A;
      float w = hash(uv * 2.1);
      float twinkle = .61 + .39 * cos(w * TAU + uTime * 4.2);
      float r = length(a);
      float starlight = bell(r * 46.) + twinkle * bell(r * 11.) * .62;
      starlight += twinkle * .73 * exp(-abs(a.x) * 127. - abs(a.y) * 13.) +
                   twinkle * .59 * exp(-abs(a.y) * 136. - abs(a.x) * 14.);
      s += w * starlight * 4.1;
      if (w > .39) {
        vec2 neighbor = w > .72 ? vec2(1, 0) : vec2(0, 1);
        vec2 D = off + neighbor + .18 + .64 * atlas(uv + neighbor) - A;
        float b = length(a - sat(dot(a, D) / dot(D, D)) * D);
        s += .27 * bell(b * 72.) * (.43 + .48 * twinkle);
      }
    }
  return s;
}
void main() {
  if (P.y < .02)
    discard;
  vec3 N = safeNorm(cross(dFdx(W), dFdy(W)));
  float fres = pow(1. - abs(dot(N, normalize(cameraPosition - W))), 2.);
  float x = abs(coord.x), f = coord.y, t = uTime;
  vec2 u = vec2(coord.x * 5.34, f * (4.5 - 3.39 * x) + x * 2.65);
  vec2 warp = vec2(fbm(u * .84 + .21 * t), fbm(u * 1.63 - .37 * t));
  float n = fbm(u * 2.13 + warp * 1.91 - vec2(.19, t * .53));
  float caustic = pow(ridges(u * 3.36 + warp * 3.7 - vec2(t * .21, t * .72)), 7.);
  float st = constellations(u * 1.22);
  float dust = hash(floor(u * 26.78));
  vec2 d = fract(u * 26.78) - .5;
  st += step(.958, dust) * inv(.0, .48, length(d)) * 1.62;
  vec3 deep = vec3(.001, .009, .106), blue = vec3(.008, .172, .702), pearl = vec3(.59, 1.76, 2.4);
  float bands = min(f, 1. - f) * max(.13, 1. - .94 * x);
  float rim = 1.47 * exp(-124. * bands) + .47 * exp(-34. * bands);
  float muscle = sin(x * 24. + f * 2.1 + n) * .34 + .59;
  float seam = x - (.128 + .072 * sin(3.1 * f) + .053 * f);
  float vein = bell(seam * 133.) + .15 * bell(seam * 61.);
  float foil = bell((seam - .026) * 244.);
  float quill = fract(17. * pow(x, 1.14) + sin(x * 2.14 - f * 1.09) * .81);
  float rays = exp(-min(quill, 1. - quill) * 13.) * smoothstep(.28, .98, x) * smoothstep(.042, .85, f);
  float center = bell(x * 8.);
  vec3 c = mix(deep, blue, smoothstep(.3, .91, n) * (.49 + .39 * muscle));
  c += blue * (caustic * .33 + .27 * center * muscle);
  c += pearl * (.086 * fres + rim + st * .78 + .22 * rays);
  c += vec3(2.7, 1.26, .136) * (vein + .54 * foil) * (.33 + .79 * sin(PI * f));
  c += vec3(.88, 1.89, 2.24) * bell((P.y - .086) * 7.);
  gl_FragColor = vec4(glow(c), sat(.78 + .31 * rim + .11 * n + .21 * fres));
}
