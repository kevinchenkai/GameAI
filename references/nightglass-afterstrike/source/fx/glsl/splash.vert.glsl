attribute float ribbon;
attribute vec4 seed;
varying vec4 coord;
varying vec3 W;
void main() {
  float j = ribbon, dt = uTime - 2.293 - j * .086;
  float s = uv.x, t = uv.y, a = s * TAU + .86 * j;
  vec2 D = vec2(cos(a), sin(a));
  float surge = gate(.0, .337, .378, .873, dt);
  float n = fbm(D * 5.71 + j * 7.3), detail = fbm(D * 23.2 + j * 4.3 + t * 1.03);
  float fins = pow(max(.0, sin(8. * a + 6.46 * n)), 4.);
  float top = (.34 + .86 * n + 1.39 * fins + 1.48 * detail * detail) * (.85 + .21 * j);
  float e = ease(dt * .987);
  float radius = (.36 + j * .15 + e * (3.83 - .98 * j)) * t + e * 1.36;
  radius += surge * (.22 * n + .69 * detail) + .21 * sin(9. * t - 4. * dt) * t;
  float H = max(0., (2.47 * t - .98 * t * t) * top * surge + .46 * surge * (detail - .33) - .3 * dt);
  vec3 p = vec3(D.x * radius, .025 + H, D.y * radius);
  W = (modelMatrix * vec4(p, 1.)).xyz;
  coord = vec4(s, t, dt, surge);
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.);
}
