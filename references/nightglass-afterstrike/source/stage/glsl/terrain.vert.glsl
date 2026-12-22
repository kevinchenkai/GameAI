attribute vec3 tint;
attribute float groupID;
varying vec3 surface, pigment;
uniform float kind;
void main() {
  surface = (modelMatrix * vec4(position, 1.)).xyz;
  pigment = tint;
  if ((kind == 5. && groupID == 0.) || (groupID > 0. && groupID != kind + 1.) ||
      (groupID < 0. && (kind == 1. || kind == 3. || kind == 5.))) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(surface, 1.);
}
