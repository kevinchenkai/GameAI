varying vec3 p;
varying vec4 screen;
void main() {
  p = (modelMatrix * vec4(position, 1.)).xyz;
  screen = projectionMatrix * viewMatrix * vec4(p, 1.);
  gl_Position = screen;
}
