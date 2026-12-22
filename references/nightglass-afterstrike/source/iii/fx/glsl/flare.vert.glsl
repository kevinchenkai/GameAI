varying vec2 tex;
varying vec3 worldP;
void main(){
 vec4 pos=modelMatrix*vec4(0.,0.,0.,1.);
 worldP=pos.xyz;
 vec4 p=viewMatrix*pos;
 p.xy+=position.xy*length(modelMatrix[0].xyz);
 gl_Position=projectionMatrix*p;
 tex=position.xy;
}
