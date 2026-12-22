#include "shade"
varying vec2 tex;
varying vec3 worldP;
uniform vec3 tint;
uniform float strength,rays,spin;
void main(){
 if(worldP.y<-.02&&uReflecting>.5)discard;
 vec2 p=rot(tex,spin);
 float d=length(p);
 float line=.12*fall(p.y,.012)*fall(p.x,.484)+.09*fall(p.x,.017)*fall(p.y,.245);
 float flare=(.02/(.019+254.*d*d)+.039*fall(d,.354)+.293*fall(d,.093))*strength;
 flare+=rays*line*strength;
 put(uGain*(tint*flare+max(0.,flare-1.)*vec3(.178,.185,.183))*(1.-smoothstep(.67,1.,d)),1.);
}
