#include "swim"
attribute float ribbon;
varying vec2 coord;
varying float height;
void main() {
  float s = uv.x, t = uv.y, dt = uTime;
  vec3 P = wingPos((.65 + .344 * s) * (ribbon * 2. - 1.), .83);
  P.x += (ribbon * 2. - 1.) * (.37 + .5 * sin(s * 9. + dt * 4.)) * t;
  P.y -= (.26 + .74 * s) * 2.49 * t;
  P.z += t * (.41 + .61 * s);
  height = P.y;
  coord = vec2(s, t);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
