attribute float ribbon;
varying vec3 zone;
varying vec3 W;
void main() {
  float h = uTime - uHit;
  float s = uv.x, v = uv.y * 2. - 1., a = TAU * s;
  vec2 D = vec2(cos(a), sin(a));
  float n = fbm(D * 23. + v * .38 + h * .82);
  float rough = fbm(D * 72. + v * 3.1);
  float u = sat(h / 1.76);
  float radius = 1.69 + 5.47 * (1. - pow(1. - u, 2.14)) + .51 * (n - .5) + v * .91;
  float fade = gate(-.17, .041, .22, 1.99, h);
  float cap = bell(2.72 * (v + .13));
  float height = (.26 + n * .76 + .64 * rough) * cap * fade;
  vec3 P = vec3(D.x * radius, .033 + height, D.y * radius);
  W = (modelMatrix * vec4(P, 1.)).xyz;
  zone = vec3(s, v, fade);
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.);
}
