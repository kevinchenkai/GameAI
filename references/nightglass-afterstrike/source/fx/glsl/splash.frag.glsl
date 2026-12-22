varying vec4 coord;
varying vec3 W;
void main() {
  float s = coord.x, t = coord.y, h = coord.z;
  if (coord.w <= 0.)
    discard;
  vec2 uv = vec2(s * 79., t * 5.6 - h * 7.);
  float n = fbm(uv + 2.7 * fbm(uv * .82));
  float z = fbm(uv * 3.82 + 1.76 * n);
  float air = 1. - smoothstep(.83, 1.26, t + .63 * (.61 - n));
  vec3 N = safeNorm(cross(dFdx(W), dFdy(W)));
  float fres = pow(1. - abs(dot(normalize(cameraPosition - W), N)), 2.);
  float opacity = smoothstep(.16, .673, n + .16 * z - .62 * t * t) * air;
  float cap = smoothstep(.37, .89, n * .63 + t * .33 + .39 * z - .093);
  float glint = smoothstep(.71, .91, n + .31 * z);
  vec3 c = vec3(.001, .039, .31) * (.41 + n) + vec3(.023, .44, 1.18) * (.47 * fres + .84 * cap);
  c += vec3(.49, 1.23, 1.85) * (glint + pow(t, 4.) * n + .22 * cap * z);
  gl_FragColor = vec4(glow(c), opacity * coord.w);
}
