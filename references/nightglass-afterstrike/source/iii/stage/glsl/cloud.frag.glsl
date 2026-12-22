#include "shade"
varying vec3 worldP;
varying vec2 tex;
uniform float fogBank,drift;
void main(){
 vec2 p=worldP.xy+worldP.z*vec2(.64,.352);
 vec4 coarse=grain(p*.0032+vec2(.00227,-.00361)*uTime+drift);
 vec4 a=grain(p*.029+coarse.rb*.098+vec2(.000862,-.00234)*uTime);
 vec4 b=grain(p*.078+a.rb*.106+vec2(.00053,-.0084)*uTime);
 float clouds=.707*coarse.x+.213*a.b+.08*b.x;
 vec3 shadow=vec3(.10,.163,.209);
 vec3 sun=vec3(.671,.751,.804);
 float light=smoothstep(.05,.94,clouds+.215*smoothstep(-21.,7.,worldP.x)-.117);
 vec3 c=mix(shadow,sun,light);
 if(fogBank<.5){
  float y=smoothstep(-24.,18.,worldP.y+worldP.x*.34);
  put(c*(.524+.49*y),1.);
 }else{
  float d=length(tex*2.-1.);
  float a=(1.-smoothstep(.082,1.,d))*smoothstep(.13,.733,clouds);
  put(c,fogBank*a);
 }
}
