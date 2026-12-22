attribute vec4 seed, birth, drift, physics;
attribute vec3 pigment;
uniform float mode;
varying vec2 uvP;
varying vec3 vCol, vLocal;
varying vec4 vData;
void main() {
  float t = uTime - birth.w, age = t / physics.x;
  if (t < 0. || age >= 1.) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  float rad = drift.w, drag = physics.z, g = physics.y, fade = inv(.58, 1., age) * smoothstep(0., .009, t);
  vec3 vel = drift.xyz;
  float d = drag > .001 ? (1. - exp(-drag * t)) / drag : t;
  vec3 p = birth.xyz + vel * d;
  p.y = birth.y + vel.y * t - .5 * g * t * t;
  vel.xz *= exp(-drag * t);
  vel.y -= g * t;
  if (g > 0. && p.y < rad * .44) {
    float contact = (drift.y + sqrt(max(.0, drift.y * drift.y + 2. * g * max(.0, birth.y - rad * .44)))) / g;
    float dt = max(0., t - contact), rebound = (g * contact - drift.y) * (.16 + .23 * seed.w);
    float floorTravel = drag > .001 ? (1. - exp(-drag * contact)) / drag : contact;
    p.xz -= drift.xz * max(0., d - floorTravel) * .65;
    p.y = rad * .44 + max(0., dt * (rebound - .5 * dt * g));
    vel.y = max(0., rebound - g * dt);
    if (mode == 6.)
      fade *= inv(.0, .08, dt);
  }
  vec3 c = pigment;
  vec3 dir = normalize(seed.xyz * 2. - 1. + .0001);
  vec4 mv;
  uvP = position.xy;
  if (mode == 3.) {
    vec3 q = position * (.74 + .44 * hash(position.xy + position.z + seed.wx));
    q *= vec3(1.06, .41 + seed.w * .72, .83 + seed.x * .45);
    q = around(q, dir, seed.y * TAU + d * (3. + seed.x * 9.));
    p += q * rad * pow(fade, .4);
    uvP = vec2(position.x + position.y * .71, position.z + position.y * .36);
    mv = modelViewMatrix * vec4(p, 1.);
  } else if (mode == 4. || mode == 5.) {
    p.xz += vec2(sin(6. * t + seed.x * 23.), cos(7.6 * t + seed.z * 24.)) * .22 * smoothstep(.0, .28, t);
    vec3 q = position;
    if (mode == 4.) {
      q.x *= mix(.36, .79, sqrt(max(0., 1. - q.y * q.y)));
      q.z += q.x * q.x * .64 - .32 * q.y * q.y + .1 * sin(t * 9. + seed.y * 33.) * q.y;
    } else
      q.z = abs(q.x * .64 + q.y * .24) * .42;
    q *= vec3(.82 + seed.y * .33, 1., 1.);
    q = around(q, dir, seed.x * TAU + t * (3.2 + seed.w * 7.2));
    p += q * rad * sqrt(fade);
    mv = modelViewMatrix * vec4(p, 1.);
  } else {
    mv = modelViewMatrix * vec4(p, 1.);
    vec2 f = normalize((modelViewMatrix * vec4(vel, 0.)).xy + .0001);
    vec2 side = vec2(-f.y, f.x);
    float streak = 1.;
    if (mode == 1. || mode == 6.)
      streak += min(24., length(vel) * physics.w) * inv(.08, .8, age);
    if (mode == 2.) {
      rad *= .18 + 1.25 * sqrt(age);
      fade *= smoothstep(0., .14, age);
      f = vec2(0, 1);
      side = vec2(1, 0);
    }
    if (mode == 7.) {
      f = vec2(0, 1);
      side = vec2(1, 0);
    }
    mv.xy += (side * position.x + f * position.y * streak) * rad * sizeOf(modelMatrix);
    c *= mode == 2. ? 1. : fade * (.78 + .32 * sin(t * 33. + seed.y * 45.));
  }
  vCol = glow(c);
  vLocal = p;
  vData = vec4(seed.x, seed.z, age, fade);
  gl_Position = projectionMatrix * mv;
}
