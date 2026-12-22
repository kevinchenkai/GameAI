#include "pond"
varying vec3 worldP,localP;
varying vec3 waves;
void main(){
 localP=position;
 waves=disturb(position.xz);
 localP.y=waves.z*uIntegrated+.007;
 worldP=(modelMatrix*vec4(localP,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(worldP,1.);
}
