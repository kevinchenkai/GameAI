#include "shade"
varying vec3 worldP;
varying vec2 tex;
void main(){
 vec2 p=vec2(tex.x-.5,tex.y);
 float a=fb(worldP.xy*5.94-vec2(0.,2.41*uTime));
 float b=fb(worldP.xy*13.61-vec2(.73,6.37*uTime));
 float d=length(vec2((p.x-.11*(a-.5))*1.45,p.y));
 float w=1.-smoothstep(.0,.762,d+.341*(b-.5)+.12*(a-.5));
 vec3 c=mix(vec3(1.16,.186,.017),vec3(2.971,2.43,1.),smoothstep(.23,.65,w));
 put(c*w*3.12*band(.0,.053,.81,1.,p.y),1.);
}
