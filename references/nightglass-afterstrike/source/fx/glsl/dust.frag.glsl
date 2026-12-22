varying vec3 vGlow;
varying vec2 coord;
void main() {
  gl_FragColor = vec4(vGlow * inv(.0, .97, length(coord)), 1.);
}
