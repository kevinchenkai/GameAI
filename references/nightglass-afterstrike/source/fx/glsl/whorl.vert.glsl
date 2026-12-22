attribute vec4 seed;
attribute float ribbon;
varying vec2 p;
varying float strength;
void main() {
  float t = uTime, s = uv.x, w = 2. * uv.y - 1.,
        a = seed.x * TAU + t * (.6 + seed.z * .7) + s * (.61 + seed.w * 2.);
  float r = 2.77 + .7 * seed.w + .16 * sin(a * 5. + seed.z) + w * (.056 + .21 * seed.z);
  vec3 q = vec3(cos(a) * r, .072 + .34 * seed.y + pow(s, 2.) * seed.z, sin(a) * r);
  q.y += sin(PI * s) * w * .18;
  p = vec2(s, w);
  strength = (.41 + .56 * seed.x) * inv(1.625, 1.9 + seed.x * .54, t);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.);
}
