float splitting(float t) {
  return gate(.18, 1.03, 1.31, 1.665, t);
}
float ballY(float t) {
  return 3.06 + .105 * sin(t * 3.16) + .27 * splitting(t) - 1.69 * pow(smoothstep(2.193, 2.55, t), 2.);
}
vec3 forge(vec3 q, float t) {
  q.xy = turn(.046 + .074 * sin(t * 1.86)) * q.xy;
  q.zy = turn(.089 * sin(t * 2.71)) * q.zy;
  q.xz = turn(.548 + .132 * t + .056 * splitting(t)) * q.xz;
  return q;
}
vec3 erode(vec3 q, vec4 rnd) {
  vec3 b = clamp(q, -.632, .632);
  vec3 d = q - b;
  float rough = (hash(floor(q.xy * 3.94 + q.z * 2.22) + rnd.xy * 65.3) - .5);
  vec3 p = b + safeNorm(d) * (.415 + .182 * rough);
  return p * (.952 + .105 * noise2(q.zy * 3.11 + q.x * 2.9 + rnd.zw * 11.));
}
