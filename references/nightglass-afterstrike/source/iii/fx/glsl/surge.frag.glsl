#include "shade"
varying vec3 worldP;
varying vec2 tex;
varying vec4 tint;
varying vec3 tags;
void main(){
 vec3 N=normalize(cross(dFdx(worldP),dFdy(worldP)));
 vec3 V=normalize(cameraPosition-worldP);
 float t=tags.x;
 vec2 uv=vec2(tex.x,tex.y*.63-.2*t)+tags.y;
 vec3 rp=relativePoint(worldP);
 vec4 g=grain(uv*.29+rp.xz*.059);
 vec4 foam=grain(uv*.711+g.xz*.078);
 float x=abs(tex.x*2.-1.);
 float f=.47*g.r+.18*foam.a+.24*foam.z+.11*g.y;
 float d=f-.181*x*x-.22*tex.y*tex.y-.381*t;
 if(d<.019||rp.y<.003)discard;
 float edge=1.-smoothstep(.024,.129,d);
 float a=(.49+.51*edge)*smoothstep(.016,.081,d)*(1.-smoothstep(.55,.99,t));
 float gloss=p5(1.-abs(dot(V,N)));
 float light=(.23+.55*g.y+.31*foam.r+.19*edge);
 vec3 c=tint.rgb*light;
 c+=vec3(.94,.99,1.37)*(gloss*.09+edge*.22+pow(sat(foam.b),6.)*2.32)*tags.z;
 c+=vec3(2.77,3.11,3.64)*spot(reflect(-V,N),uSun,.29);
 put(c,tint.a*a);
}
