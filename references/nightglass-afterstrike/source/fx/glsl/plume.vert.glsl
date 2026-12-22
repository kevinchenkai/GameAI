attribute vec4 seed;
attribute float ribbon;
varying vec2 p;
varying float weight;
void main() {
  float s = uv.x, w = 2. * uv.y - 1., dt = uTime - uHit - .073 * seed.z;
  float r = ease(dt * 2.8), a = seed.w * TAU + s * 1.91 + dt * 1.27;
  float width = (.241 + .67 * seed.x) * (1. - s) * (.43 + .64 * r);
  float extent = .21 + seed.y * (.52 + 2.8 * s) * r;
  vec3 pt =
      vec3(cos(a) * extent, s * max(.0, 5.1 - 3.8 * max(.0, dt)) * r * (.21 + seed.x * 1.1), sin(a) * extent);
  pt += vec3(-sin(a), .14, cos(a)) * width * w;
  weight = gate(-.09, .041, .14, .63 + .41 * seed.z, dt);
  p = vec2(s, w);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pt, 1.);
}
