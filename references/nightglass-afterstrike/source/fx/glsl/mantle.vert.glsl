#include "swim"
varying vec3 P, W;
varying vec2 coord;
void main() {
  float x = 2. * uv.x - 1., s = uv.y;
  P = wingPos(x, s);
  W = (modelMatrix * vec4(P, 1.)).xyz;
  coord = vec2(x, s);
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.);
}
