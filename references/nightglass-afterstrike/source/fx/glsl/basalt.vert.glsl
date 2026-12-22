#include "forge"
attribute vec4 block, seed;
varying vec3 Q, P;
varying vec4 args;
void main() {
  float t = uTime, h = t - uHit, dt = max(.0, h), co = min(uHit, t);
  float lift = splitting(co), sep = 1.149 + lift * .218 - .231 * smoothstep(1.31, 1.664, co);
  vec3 q = erode(position, seed);
  Q = q + seed.xyz * 23.;
  vec3 C = block.xyz;
  vec3 axis = normalize(seed.xyz * 2. - 1.);
  vec3 a = forge(C * sep + (seed.xyz - .5) * (.132 + .165 * lift), co);
  float air = .0, rad = .472 + .064 * seed.z;
  vec3 center = a + vec3(0., ballY(co), 0.);
  float heat = .67 + lift * .71 - .44 * smoothstep(1.31, 1.67, t);
  float inward = dot(normalize(C), q);
  if (block.w > .5) {
    float ang = block.x + t * .617;
    float d = block.z + lift * .35;
    center = vec3(cos(ang) * d, block.y + .27 * sin(t * 3.8 + seed.x * 47.), sin(ang) * d);
    rad = .052 + seed.w * seed.w * .274;
    heat = .22;
    inward = 0.;
    air = co;
    center.y -= 1.33 * smoothstep(1.596, 2.07, t);
    rad *= inv(1.51, 2.09, t);
  }
  if (h > 0.) {
    vec2 direction = normalize(a.xz + seed.yw - .5);
    float speed = 2.28 + seed.z * 6.4;
    float vy = 3.28 + seed.y * 5.14;
    float d = (1. - exp(-1.31 * dt)) * .763;
    float touch = (vy + sqrt(max(0., vy * vy + 34. * (center.y - .18)))) / 17.;
    center.xz += direction * speed * d;
    float age = max(.0, h - touch);
    center.y = max(.15, center.y + dt * vy - 8.5 * dt * dt) + max(.0, age * (2.3 - 8.51 * age));
    heat = .92 * inv(.29, 1.54, h);
    air = min(dt, touch) + .36 * age;
    rad *= inv(1.28 + seed.y * .29, 2.09 + seed.x * .36, h);
  }
  q = around(q, axis, air * (4. + 2.1 * seed.w) + (.21 + lift * .38) * (seed.x - .5));
  P = center + forge(q * rad, co);
  vec3 aQ = abs(position);
  float bevel = min(max(aQ.x, aQ.y), min(max(aQ.y, aQ.z), max(aQ.x, aQ.z)));
  args = vec4(heat, inward, block.w, bevel);
  if (rad < .002) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
