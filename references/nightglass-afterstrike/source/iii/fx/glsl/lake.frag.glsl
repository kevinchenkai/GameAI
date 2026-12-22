#include "shade"
#include "pond"
uniform highp sampler2D mirrorMap;
uniform mat4 mirrorPV;
varying vec3 worldP,localP,waves;
float ring(vec2 p,float n,float speed,float noise){
 float age=max(0.,n)/24.;
 float radius=speed*age;
 float d=length(p)-radius+noise*(.014+.039*age);
 float glint=fall(d,.014+.032*age)+fall(d,.036+.058*age)*.358+fall(d,.157)*.163;
 return glint*band(.0,.031,.337,1.233,age)*max(.04,1.-.467*age);
}
float foam(vec2 p,float age,float size,float n){
 float d=length(p);
 float dt=max(.0,age)/24.;
 float r=size*(.42+1.61*dt);
 float edge=fall(d-r+n*.179,.076+size*.093+.081*dt);
 return edge*band(.0,.041,.11,1.172,dt);
}
void main(){
 vec3 P=worldP,V=normalize(cameraPosition-P);
 vec2 p=localP.xz;
 float t=uTime;
 vec4 a=grain(p*vec2(.059,.227)+t*vec2(.009,.011));
 vec4 b=grain(p*vec2(.26,.631)+vec2(-.032,.041)*t+.031*a.rb);
 vec4 c=grain(p*vec2(.413,1.781)+vec2(.028,-.079)*t);
 float h=.544*a.r+.32*b.b+.136*c.y;
 vec2 w=vec2(a.b-.48,b.r-.5)+.63*(c.gb-.5)+.53*(b.gb-.5);
 vec3 ripple=disturb(p);
 vec3 N=normalize(vec3(.097*w.x-ripple.x*.543,1.,.193*w.y-ripple.y*.426));
 vec3 R=reflect(-V,N);
 float x=sat(dot(V,N));
 float fres=.094+.906*pow(1.-x,4.6);
 float dusk=1.-smoothstep(-15.27,4.36,localP.z+.731*(h-.5));
 float back=sat(.513+p.x*.030);
 vec3 high=mix(vec3(.146,.113,.211),vec3(.313,.211,.248),back);
 vec3 low=mix(vec3(.005,.004,.013),vec3(.012,.007,.018),back);
 vec3 col=mix(low,high,pow(dusk,1.41));
 col*=.634+.561*h+.526*w.y;
 col+=vec3(.039,.028,.058)*fres*(.511+.74*h);
 col+=vec3(.221,.138,.092)*spot(R,normalize(vec3(.661,.384,-.78)),.31)*(.433+.468*w.y);
 col+=vec3(.251,.147,.087)*spot(R,uSun,.22);
 vec4 proj=mirrorPV*vec4(P.x,0.,P.z,1.);
 vec2 uv=proj.xy/max(.001,proj.w)*.5+.5;
 uv+=N.xz*vec2(.159,.088)+.0081*(c.br-.5);
 vec4 refl=texture2D(mirrorMap,uv);
 float border=smoothstep(.0,.023,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 float mirror=sat(refl.a)*border*uIntegrated;
 col=col*(1.-.954*mirror)+refl.rgb*border*(.293+.964*fres);
 float turbulence=2.*a.r+.75*b.z+.45*c.g-1.52;
 float sonar=ring(p-first,uFrame-13.,6.22,turbulence)+ring(p-second,uFrame-42.,4.73,turbulence);
 float residue=0.,punch=0.;
 for(int i=0;i<7;i++){
  vec2 d=p-pools[i].xy;
  float age=uFrame-pools[i].z;
  float end=uFrame-pools[i].w;
  float pulse=band(.0,2.284,-pools[i].z+pools[i].w,pools[i].w-pools[i].z+7.,age);
  float base=fall(length(d)-.267-.055*turbulence,.158);
  residue+=pulse*(base*.573+.159*fall(length(d)-.517,.081))*smoothstep(.211,.887,h);
  residue+=foam(d,age,.491,turbulence)+foam(d,end,.782,turbulence);
  punch+=pulse*fall(length(d),.641);
 }
 float shock=foam(p-crash,uFrame-96.,1.977,turbulence);
 shock+=.78*foam(p-crash,uFrame-101.,1.483,turbulence);
 shock+=.41*foam(p-crash,uFrame-115.,1.14,turbulence);
 float froth=(residue+.89*shock)*smoothstep(.441,.793,.311*b.x+.141*c.w+.309*a.g+.237*c.b);
 vec3 glint=vec3(1.84,.946,.414)*(2.651*sonar*(.883+.288*turbulence)+.128*fall(abs(ripple.z),.021)*sonar);
 glint+=vec3(1.737,.881,.932)*froth*.779;
 glint+=vec3(.551,.143,.097)*(.123*punch+.076*shock);
 glint+=vec3(1.092,.831,.893)*pow(sat(dot(N,normalize(vec3(.041,.961,.337)))),39.)*min(.24,.439*abs(ripple.y));
 glint+=irradiance(P,N,V,.261,1.66)*.123;
 if(uIntegrated<.5){
  float alpha=sat(length(glint)*2.414+fres*length(ripple)*3.814);
  if(alpha<.011)discard;
  put(glint/max(.018,alpha)*uGain,alpha);
 }else put(mix(col+glint*uGain,uHaze,smoothstep(31.,51.5,length(p))),1.);
}
