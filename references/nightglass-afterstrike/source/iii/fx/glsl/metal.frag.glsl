#include "shade"
varying vec3 localP,worldP,worldN;
varying vec2 tex;
varying vec4 meta;
uniform vec3 albedo,hot;
uniform float rough,metalness,heat,wear,edgeGlow,cut,filigree;
float medal(vec2 st){
 vec2 uv=fract(st)-.5;
 float q=length(uv);
 float a=atan(uv.y,uv.x);
 float petal=.186+.057*cos(6.*a);
 return fall(q-.418,.034)+.64*fall(q-.34,.018)+.92*fall(q-petal,.033)+.75*fall(q,.066);
}
void main(){
 if(uReflecting>.5&&worldP.y<-.014)discard;
 vec3 V=normalize(cameraPosition-worldP);
 vec3 N=normalize(worldN);
 if(dot(N,V)<0.)N=-N;
 vec3 coordP=localP;
 vec2 p=coordP.xy+coordP.z*vec2(.576,-.821);
 vec4 a=grain(p*.319),b=grain(p*1.47+vec2(.031));
 float patina=smoothstep(.53,.82,a.x*.57+b.b*.43)*wear;
 float grainH=dot(a,vec4(.32,.18,.14,.093))+.16*b.w+.11*b.y;
 float dull=clamp(.51+a.g*.51+b.w*.3,0.,1.6);
 vec3 base=albedo*mix(1.,dull-.16*patina,wear);
 base=mix(base,vec3(.044,.123,.101),patina*.58);
 float r=rough;
 float edge=edgeGlow;
 float ember=0.;
 float occlusion=1.;
 if(filigree>.01){
  float phi=atan(localP.x,localP.z);
  float h=localP.y;
  vec4 bronze=grain(vec2(phi*.324,h*.372));
  float age=smoothstep(.523,.776,.63*bronze.x+.37*a.g);
  base=mix(base,vec3(.056,.121,.098),age*.846);
  base*=.673+.52*b.b+.176*bronze.a;
  r+=age*.081;
  float scroll=medal(vec2(phi*42./TAU,(h-1.407)/.169))*band(1.414,1.425,1.57,1.58,h);
  vec2 key=vec2(fract(phi*63./TAU),fract((h-.421)*7.18));
  vec2 cell=abs(key-.5);
  float lines=fall(max(cell.x,cell.y)-.359,.069)+fall(max(cell.x,cell.y)-.167,.071);
  lines*=band(.43,.455,.684,.708,h);
  float ridge=scroll+lines*.62;
  grainH+=ridge*.72;
  base*=.95+ridge*.47;
  occlusion*=1.-.42*max(band(.382,.425,.71,.766,h),band(1.37,1.405,1.58,1.61,h));
  occlusion*=.31+.69*smoothstep(.08,.27,h);
 }
 vec3 dx=dFdx(worldP),dy=dFdy(worldP);
 vec3 a1=cross(dy,N),a2=cross(N,dx);
 float det=dot(dx,a1);
 vec3 grad=sign(det)*(dFdx(grainH)*a1+dFdy(grainH)*a2);
 N=normalize(N-grad*(.00762*wear*uWorldScale/max(abs(det),1e-7)));
 r=clamp(r+wear*((a.g-.45)*.19+patina*.31),.105,.72);
 vec3 R=reflect(-V,N);
 float facing=sat(dot(V,N));
 float sun=shadow(worldP,N);
 vec3 F=mix(vec3(.047),base,metalness);
 float rim=p5(1.-facing);
 F+=rim*(1.-F);
 float ndl=sat(dot(uSun,N));
 vec3 sky=env(R,r);
 sky+=vec3(.214,.174,.144)*(.52+1.4*spot(R,normalize(vec3(.33,.24,1.)),.614));
 sky*=.66+.34*sun;
 vec3 baseLight=mix(uBounce,uSky,.44+.49*N.y)+uKey*ndl*sun;
 if(uStage==0.||uStage==4.){
  float reflectShade=smoothstep(-.355,.692,R.y-.26*R.z);
  sky*=.135+.92*reflectShade;
  sky+=vec3(.682,.695,.695)*spot(R,normalize(vec3(-.716,.516,.238)),.283)*2.65;
  sky+=vec3(.613,.416,.183)*spot(R,normalize(vec3(.891,.263,.758)),.216)*1.248;
  sky+=vec3(.128,.183,.196)*fall(R.y-.293,.085)*(.44+grainH);
 }
 vec3 c=baseLight*base*(1.-metalness*.944)+F*sky*(1.-.57*r);
 if(uStage==0.)c*=.583;
 c+=spec(N,V,uSun,r)*F*ndl*uKey*sun*.25;
 c+=irradiance(worldP,N,V,r,1.8)*(.091+base*.731);
 c*=occlusion;
 #ifdef SPIKE
 float d=sat(-localP.y/2.05);
 float h=smoothstep(.85-heat*.43,1.01-heat*.091,d+a.r*.091-.046);
 ember=heat*(.009+5.86*h*h+.096*rim);
 #endif
 #ifdef LINK
 ember=meta.x*(.832+rim*1.61+grainH);
 #endif
 #ifdef DISC
 float q=length(localP.xy);
 float sheen=spot(R,normalize(vec3(-.31,.84,.7)),.143);
 c=vec3(.001,.001,.005)+vec3(.003,.001,.002)*(grainH+rim)+vec3(.061,.066,.107)*sheen+
     vec3(.17,.135,.071)*fall(q-.746,.021);
 float ring=fall(q-.746,.012)+fall(q-.679,.0027)*.07;
 ember+=ring*(.82+.26*sin(atan(localP.x,localP.y)*72.));
 #endif
 #ifdef NEEDLE
 float shaft=R.y+.3*R.x;
 c*=.18+.82*smoothstep(-.18,.44,shaft);
 c+=vec3(.41,.47,.57)*(.04+1.7*rim)+vec3(.52,.73,.92)*spot(R,normalize(vec3(-.43,.15,.61)),.313);
 c+=vec3(2.28,2.395,2.64)*fall(shaft-.44,.118);
 c+=vec3(.68,.236,.271)*fall(R.x+.64,.127);
 #endif
 ember+=heat*cut+edge*(.68+.52*rim+.37*grainH);
 c+=hot*ember*vec3(1.,.713,.491)*uGain;
 c+=vec3(.86,.479,.13)*spp(max(0.,ember-2.))*.184*uGain;
 #ifdef BELL
  c+=vec3(1.61,.956,.41)*spot(R,normalize(vec3(.746,.151,.691)),.252)*(.691+.32*grainH);
  c+=vec3(.118,.139,.164)*spot(R,normalize(vec3(-.637,.26,.91)),.142);
  c*=vec3(.749,.843,.837)*(.461+.532*smoothstep(.041,1.57,localP.y));
  c*=mix(1.,.136,uReflecting);
  if(relativePoint(worldP).y<-.026)discard;
 #endif
 put(fogged(c,worldP),1.);
}
