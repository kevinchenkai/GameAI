#include "shade"
varying vec2 tex;
varying vec3 worldP;
uniform float opacity,phase;
void main(){
 float twinkle=.77+.43*sin(14.31*tex.y+uTime*21.414+phase);
 vec3 col=vec3(2.713,1.27,.451)*uGain*(twinkle+.291);
 put(col,opacity*band(0.,.09,.81,1.,tex.y));
}
