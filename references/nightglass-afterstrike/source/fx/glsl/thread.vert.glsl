attribute vec4 seed;
attribute float ribbon;
varying vec3 phase;
void main() {
  float t = uTime - uHit - seed.x * .074, s = uv.x, w = uv.y * 2. - 1.,
        a = floor(ribbon / 3.) * .69813 + seed.z * .27;
  float l = ease((t + .015) / (.65 + seed.z * .44));
  float rad = l * (.36 + s * (5.2 + 4.1 * seed.w));
  float b = sin(4.84 * rad / 3. - t * 2. + seed.x * TAU);
  float theta = a + b * .062 + .1 * cos(seed.z * 5. + t);
  float width = (.036 + seed.y * .233) * sin(s * PI) * w;
  vec3 P = vec3(cos(theta) * rad, .19 + .43 * s + abs(sin(rad * 1.23 + seed.w * 4. - t)) * (.23 + 1.42 * s),
                sin(theta) * rad);
  P += width * vec3(-sin(theta), sin(t * 5.6 + rad * 2.1), cos(theta));
  phase = vec3(s, w, gate(-.035, .13, .48 + seed.x * .2, 1.14 + seed.z * .67, t));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
