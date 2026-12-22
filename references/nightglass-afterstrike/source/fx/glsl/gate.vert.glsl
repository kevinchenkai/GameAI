attribute vec4 seed;
attribute float part;
attribute vec3 finishID;
varying vec3 P, paint, worldPos;
varying float energy;
void main() {
  float t = uTime, i = floor(part / 8.), j = mod(part, 8.);
  float dt = t - 1.5 - i / 3., h = max(.0, dt);
  float angle =
      .785398 * j + (.14 + i * .475) + (i == 1. ? -1. : 1.) * (t * .74 + min(t, 1.65) * min(t, 1.65) * 1.65);
  float locked = .785398 * j + (.14 + i * .475) +
                 (i == 1. ? -1. : 1.) * ((t - h) * .74 + pow(min(t - h, 1.65), 2.) * 1.65);
  angle = mix(angle, locked, smoothstep(0., .16, h));
  vec3 base = vec3(3.38, 0., -2.32) * (i - 1.) + vec3(.0, 2.62, .0);
  vec3 N = vec3(0., cos(angle + .3927), sin(angle + .3927));
  vec3 C = N * 2.235;
  vec3 q = position;
  q.yz = turn(angle) * q.yz;
  vec3 axis = normalize((seed.xyz - .5) + vec3(.25, .0, .0));
  vec3 local = around(q - C, axis, h * (seed.x - .54) * 6.);
  float life = inv(1.03 + seed.w * .34, 1.81 + seed.y * .5, h);
  vec3 B = C + N * (2.1 + seed.x * 2.48) * h +
           vec3((seed.z - .31) * 6. * h, (1.1 + seed.w * 2.81) * h - 5.79 * h * h, 0.);
  B.y = -2.41 + abs(B.y + 2.41) * (B.y < -2.41 ? .174 : 1.);
  vec3 D = local * pow(life, .45) + B;
  D.xz = turn(-.60155) * D.xz;
  P = D + base;
  paint = finishID;
  worldPos = (modelMatrix * vec4(P, 1.)).xyz;
  energy = .73 + .21 * sin(t * 11. + i) + 3.22 * bell(dt * 6.) + 1.2 * smoothstep(.38, 1.55, t);
  energy *= inv(.31, 1.7, dt);
  if (life < .001) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.);
}
