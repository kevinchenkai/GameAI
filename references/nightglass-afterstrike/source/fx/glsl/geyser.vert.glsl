attribute vec4 seed;
attribute float ribbon;
varying vec3 accent;
void main() {
  float dt = uTime - uHit - seed.z * .31, a = ribbon * 2.44 + seed.x, s = uv.x, w = 2. * uv.y - 1.;
  float life = gate(-.042, .041, .13, .47 + .61 * seed.w, dt);
  float k = ease(dt * 2.16);
  float r = .16 + seed.z + .74 * seed.w + s * k * (.12 + 3.79 * seed.x);
  float y = .07 + s * (2.57 + 3.73 * seed.y) * k - s * dt * dt * 6.4;
  vec3 q = vec3(cos(a) * r, y, sin(a) * r);
  vec4 mv = modelViewMatrix * vec4(q, 1.);
  mv.x += w * (.14 + .71 * seed.z) * sizeOf(modelMatrix) * (1. - .83 * s);
  accent = vec3(s, w, life);
  gl_Position = projectionMatrix * mv;
}
