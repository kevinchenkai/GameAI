#include "shade"
varying vec3 localP,worldP,worldN;
varying vec2 tex;
void main(){
 if(worldP.y<0.&&uReflecting>.5)discard;
 vec3 N=normalize(worldN),V=normalize(cameraPosition-worldP);
 if(dot(N,V)<0.)N=-N;
 float d=sat(tex.y);
 vec2 uv=localP.xz+localP.y*vec2(.731,.428);
 vec4 a=grain(vec2(uv.x*.173,uv.y*.814));
 vec4 g=grain(uv*1.049);
 float edge=p5(1.-sat(dot(N,V)));
 float ndl=dot(N,uSun);
 vec3 R=reflect(-V,N);
 float vein=fall(a.y+.192*g.z-.403,.017)*.228;
 float l=.089+.511*sat(d)+.49*sat(ndl)+.164*edge;
 l*=.64+.34*sat((N.y+N.z)*1.36);
 vec3 dark=vec3(.0003,.004,.061);
 vec3 c=mix(dark,vec3(.009,.118,1.539),l*l);
 c*=.416+.87*a.g;
 c+=vec3(.09,.341,1.07)*(.05+.89*d)*pow(sat(R.y),3.8);
 c+=vec3(.14,.207,.26)*fall(dot(N,normalize(vec3(.8,.5,-.5))),.161)*d;
 c+=vec3(.071,.167,.311)*(vein+.43*smoothstep(.671,.85,g.r)*g.a);
 c+=vec3(.318,.609,1.231)*(.085+.432*edge)*d;
 c+=vec3(.233,.427,.841)*sat(R.y)*.382*(1.-d*.42);
 c+=vec3(.44,.516,1.)*.081*smoothstep(.661,.818,g.b+g.a*.18);
 c+=vec3(1.64,2.59,3.41)*spot(R,uSun,.261);
 c+=vec3(.256,.649,1.)*fall(d-.931,.084)*smoothstep(.12,.79,dot(N,V));
 float line=1.-smoothstep(.006,.047,min(1.-tex.x,tex.x));
 c+=line*vec3(.18,.53,1.03)*(.13+.51*d);
 c*=.561+.439*shadow(worldP,N);
 put(c,1.);
}
