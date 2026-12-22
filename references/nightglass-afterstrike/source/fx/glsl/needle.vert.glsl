attribute vec4 seed;
uniform vec3 from;
uniform float start;
varying vec3 burst;
void main() {
  float s = uv.x, w = 2. * uv.y - 1., h = uTime - start;
  float a = seed.z * TAU;
  float r = (.61 + seed.x * 1.41) * ease(h * 7.) * s;
  vec3 P = from + vec3(r * cos(a), s * (2.3 + seed.y * 5.76) * ease((h + .031) * 10.), r * sin(a));
  vec4 mv = modelViewMatrix * vec4(P, 1.);
  mv.x += w * (.08 + .41 * seed.y) * (1. - s * .93) * sizeOf(modelMatrix);
  burst = vec3(s, w, gate(-.03, .014, .061, .234 + seed.x * .06, h));
  gl_Position = projectionMatrix * mv;
}
