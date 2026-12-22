#include "shade"
varying vec3 localP,worldP,worldN;
varying vec2 tex;
uniform float twist,fade,whisker;
void main(){
 if(worldP.y<0.&&uReflecting>.5)discard;
 vec3 V=normalize(cameraPosition-worldP);
 vec3 N=normalize(worldN);
 float x=tex.x,y=tex.y;
 float spin=(x*3.-y*twist-uTime*1.32);
 float thread=.5+.5*cos(TAU*spin);
 float line=pow(.5+.5*cos(TAU*(x*11.-y*twist*3.-uTime*.33)),6.);
 float grain0=grain(vec2(x,spin*.033)).g;
 float sheen=1.-sat(abs(dot(V,N)));
 vec3 c=mix(vec3(.381,.003,.026),vec3(2.69,.081,.237),.35+.65*thread);
 c+=vec3(1.97,.343,.459)*(sheen*.71+line*.262+thread*.19+grain0*.219);
 c+=vec3(1.32,.466,.499)*spp(thread)*grain0;
 c*=1.-.326*whisker;
 put(c*uGain,fade);
}
