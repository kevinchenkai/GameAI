varying vec2 vP;
void main() {
  vP = position.xy;
  vec4 pos = modelViewMatrix * vec4(0, 0, 0, 1);
  pos.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  gl_Position = projectionMatrix * pos;
}
