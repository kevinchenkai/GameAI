#include "shade"
varying vec3 worldP,worldN;
uniform float bandIndex;
void main(){
 vec3 v=worldP;
 float n=fb(v.xz*.67+v.y*.043);
 float light=max(dot(normalize(worldN),uSun),0.);
 float ridge=smoothstep(.14,3.7,abs(v.y));
 vec3 distant=mix(vec3(.122,.078,.103),vec3(.28,.171,.211),bandIndex);
 distant*=.72+.38*n+.17*light;
 float density=(.42+.14*bandIndex)+(.44-.1*bandIndex)*(1.-smoothstep(.03,1.1+2.61*bandIndex,v.y+.415*(n-.45)));
 vec3 hills=mix(distant,uHaze,density);
 put(hills+ridge*light*vec3(.038,.021,.017),1.);
}
