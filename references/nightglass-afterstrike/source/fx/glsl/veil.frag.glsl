varying vec2 coord;
varying float height;
void main() {
  if (height < .01)
    discard;
  float n = fbm(coord * vec2(26., 4.) - vec2(.0, uTime * 6.73));
  float mask = smoothstep(.491, .84, n) * inv(.1, .97, coord.y) * sin(PI * coord.x);
  gl_FragColor = vec4(glow(vec3(.43, .88, 1.26) * mask), 1.);
}
