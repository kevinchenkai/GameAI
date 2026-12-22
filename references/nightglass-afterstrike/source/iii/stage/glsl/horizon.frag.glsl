#include "shade"
varying vec3 worldP;
float crag(vec2 v,float n){
 vec2 p=v*vec2(.87,.52)+n;
 vec4 a=grain(p*.426);
 vec4 b=grain(p*2.14);
 return .084*(a.x-.5)+.046*(a.z-.5)+.031*(b.x-.5)+.012*(b.z-.5);
}
float city(float phi){
 float s=phi*138.;
 float k=floor(s);
 vec2 m=vec2(k,4.2);
 float width=.13+.28*hash(m);
 float x=abs(fract(s)-.5);
 float tower=(.038+.178*pow(hash(m+vec2(9.7)),3.2));
 float top=tower+.099*max(0.,1.-x/width)*smoothstep(.442,.822,hash(m-.63));
 return top*(1.-smoothstep(width,width+.006,x));
}
void main(){
 vec3 d=normalize(worldP-cameraPosition);
 float h=d.y;
 float a=atan(d.x,d.z)/TAU+.5;
 float hSun=sat(.5+.5*dot(normalize(vec3(d.x,.06,d.z)),normalize(vec3(uSun.x,.06,uSun.z))));
 vec3 result=uHaze;
 vec2 v=normalize(d.xz+.00001);
 float wisps=grain(v*.215+vec2(h*1.91,.001*uTime)+.36).z;
 float feather=grain((v+h*vec2(.61,1.6))*.81+.0014*uTime).r;
 float atmosphere=.5*wisps+.5*feather;
 if(uStage==0.){
  vec3 sky=uHaze*(.94+.226*atmosphere+.296*hSun);
  sky+=vec3(.16,.116,.087)*pow(hSun,6.)*fall(h-.044,.117);
  sky*=1.-.58*smoothstep(.0,.72,h);
  float stone=crag(v,.32)+.064+.032*sin(a*TAU*11.);
  float height=stone+city(a);
  sky=mix(uHaze*(.63+.46*atmosphere),sky,smoothstep(height-.002,height+.002,h));
  result=mix(uHaze,sky,smoothstep(-.062,.128,h));
  result*=.9+.19*atmosphere;
 }else if(uStage==1.){
  float ridges=.016+crag(v,2.93);
  vec3 sky=mix(uHaze,vec3(.39,.76,1.36),smoothstep(.013,.442,h));
  sky+=.38*hSun*vec3(1.,.74,.44)*fall(h-.075,.174);
  sky+=vec3(.31)*smoothstep(.37,.69,atmosphere);
  result=mix(uHaze,sky,smoothstep(-.047,.071,h)*smoothstep(ridges-.009,ridges+.009,h));
 }else if(uStage==2.){
  result*=.51+.165*atmosphere;
  result*=1.-.663*smoothstep(.0,.459,h);
 }else{
  vec3 dusk=mix(vec3(.68,.451,.383),vec3(.166,.123,.284),smoothstep(-.03,.49,h));
  dusk=mix(dusk,vec3(1.46,.54,.278),.34*pow(hSun,12.)*fall(h-.074,.115));
  dusk*=.81+.38*atmosphere;
  float ridge1=.073+.051*cos(a*TAU*7.)+crag(v,3.21)*1.19;
  float ridge2=.031+.035*sin(a*TAU*11.)+crag(v,1.13)*.76;
  vec3 hills=mix(vec3(.291,.196,.247),dusk,smoothstep(ridge1-.003,ridge1+.003,h));
  hills=mix(vec3(.184,.129,.189)*(.84+.32*atmosphere),hills,smoothstep(ridge2-.001,ridge2+.001,h));
  result=mix(uHaze,hills,smoothstep(-.018,.059,h));
 }
 put(result,1.);
}
