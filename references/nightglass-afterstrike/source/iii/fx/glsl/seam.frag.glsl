#include "shade"
varying vec2 tex;
varying vec3 worldP;
uniform float power;
void main(){
 float u=tex.x,v=tex.y;
 float edge=1.-abs(2.*u-1.);
 vec2 uv=vec2(v*7.13,u*.42);
 vec4 wet=grain(uv*.481+vec2(.0,uTime*.071));
 vec4 grain0=grain(vec2(uv.x*.651+wet.b*.019,uv.y*.143+uTime*.032));
 float wave=.62*grain0.g+.25*wet.r+.14*wet.a;
 float line=smoothstep(.66,.92,wave);
 float center=smoothstep(.24,.94,edge);
 float lip=fall(edge-.363,.054);
 vec3 col;
 if(uStage==2.){
   col=mix(vec3(.009,.051,.034),vec3(.074,.733,.541),.25+.64*wave);
   col+=vec3(.475,1.547,1.151)*(line*.63+lip*.62+center);
   col*=(.62+.7*grain0.x)*(.45+.66*smoothstep(.0,.78,edge));
 }else{
   vec3 a=vec3(.618,.183,1.46),b=vec3(.751,1.191,.184);
   float l=smoothstep(.28,.73,.47*wet.z+.52*grain0.b+.183*sin(16.*v+uTime*.821));
   col=mix(a,b,l);
   col=mix(col,vec3(.898,.945,1.),.76*fall(l-.47,.173));
   col*=.084+line*.752+lip*.533+wave*.473+center*1.19;
   col+=vec3(.173,.173,.23)*grain0.x;
 }
 if(uIntegrated<.5){
  float split=abs(u-.5+.048*(grain0.r-.5));
  float wall=fall(split-.329,.068)+.315*fall(split-.236,.119);
  float depth=.159+.89*wall+.27*wave+.144*line;
  col*=depth*(uStage==2.?.97:.84);
 }
 float end=smoothstep(0.,.067,min(v,1.-v));
 put(col*power*uGain*end*mix(.211,1.,smoothstep(.0,.34,edge)),1.);
}
