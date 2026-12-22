#include "shade"
varying vec3 localP,worldP,worldN;
varying vec4 meta;
varying vec2 tex;
uniform highp sampler2D mirrorMap;
uniform mat4 mirrorPV;
uniform float wet;
vec3 surface(vec2 uv){
 vec3 a=grain(uv*.063).rgb;
 vec3 b=grain(uv*.412+a.br*.041).rgb;
 vec3 c=grain(uv*1.31).rgb;
 float v=.47*a.x+.28*b.y+.25*c.z;
 float vein=abs(a.y-.48+b.z*.165-.088);
 return vec3(v,vein,.54*a.b+.46*b.g);
}
void main(){
 if(uReflecting>.5&&worldP.y<.002)discard;
 vec3 P=worldP;
 vec3 V=normalize(cameraPosition-P);
 vec3 N=normalize(worldN);
 if(dot(N,V)<0.)N=-N;
 vec2 p=localP.xz+localP.y*vec2(.517,.853);
 float face=meta.z,id=meta.w;
 vec2 map=p+vec2(id*7.31,id*5.3);
 vec3 field=surface(map);
 vec4 fine=grain(map*.751);
 vec4 granite=grain(map*2.43);
 vec3 tide=grain(p*.077).rgb;
 float cavities=smoothstep(.59,.883,.43*fine.g+.46*granite.r+.11*granite.w);
 float seam=(1.-smoothstep(.001,.027,field.y));
 float vein=seam*(.4+.6*smoothstep(.38,.67,fine.r));
 float moss=smoothstep(.56,.778,tide.x*.73+tide.z*.27+(1.-meta.y)*.21);
 float water=smoothstep(.471,.73,tide.z*.72+tide.g*.28);
 float film=sat(wet*max(0.,N.y)*(.67+.39*water-.21*moss));
 float wear=.56*field.x+.31*fine.x+.13*granite.z;
 float bump=.353*field.x+.223*fine.y+.075*granite.w+.12*granite.z+.18*fine.b-.199*cavities-.116*seam;
 vec3 dx=dFdx(P),dy=dFdy(P);
 vec3 a=cross(dy,N),b=cross(N,dx);
 float det=dot(dx,a);
 vec3 grad=sign(det)*(dFdx(bump)*a+dFdy(bump)*b)/max(abs(det),1e-7);
 N=normalize(N-grad*mix(.032,.011,film));
 vec3 R=reflect(-V,N);
 vec3 base=vec3(.059,.069,.078);
 if(uStage==2.){
  base=mix(vec3(.031,.077,.065),vec3(.114,.232,.152),field.z*field.z*1.3);
  base*=mix(.56,1.5,smoothstep(.1,.86,id));
  base+=vec3(.21,.337,.261)*vein*.391;
  base+=vec3(.132,.18,.11)*fall(field.y-.05,.012)*.113;
  if(face>0.)base=vec3(.08,.111,.112);
 }else if(uStage==3.)base=vec3(.131,.136,.137);
 else if(uStage==4.)base=vec3(.105,.081,.098);
 else if(uStage==1.)base=vec3(.72,.668,.598);
 base*=.34+1.28*wear+.19*fine.b;
 base+=.083*max(0.,granite.x-.567);
 base*=mix(1.,1.74,smoothstep(.557,.78,granite.b*.36+fine.g*.64));
 base*=1.-.69*cavities;
 base*=1.-.16*vein;
 if(uStage!=1.)base=mix(base,vec3(.042,.052,.023)*(.51+.72*wear),moss*.847);
 if(face==2.)base*=vec3(.26,.24,.219);
 if(face==3.)base=vec3(.287,.093,.029)*(.52+fine.r);
 if(face==4.)base=vec3(.083,.106,.024)*(.51+fine.b);
 base*=meta.x;
 if(uStage==0.) {
   base*=mix(.35,1.14,smoothstep(.167,.67,tide.x));
   base+=vec3(.006,.008,.007)*tide.y;
 }
 float ao=pow(meta.y,1.8)*(.93+.07*tide.x);
 float r=mix(.681,.147,film)+.117*(fine.g-.5);
 float sun=shadow(P,N);
 vec3 sky=mix(uBounce,uSky,.418+.584*N.y);
 float ndl=sat(dot(N,uSun));
 vec3 I=irradiance(P,N,V,r,.69);
 vec3 col=base*(sky*.57+uKey*ndl*sun*.655+I*3.25)*ao;
 if(uStage==0.&&face==1.)col+=base*vec3(.084,.104,.117)*ao;
 float fres=.034+.643*p5(1.-sat(dot(N,V)));
 vec3 bounce=env(R,r)*(.31+.69*sun);
 if(uStage==0.){
  vec3 L=normalize(vec3(.39,.58,-.743));
  bounce*=vec3(.59,.662,.688)*(.57+tide.r*.58);
  bounce+=vec3(.52,.68,.77)*(spot(R,L,.42)*2.71+spot(R,L,.108)*2.799)*(.23+1.09*tide.y);
  bounce+=vec3(.588,.329,.166)*spot(R,normalize(vec3(-.589,.434,-.81)),.37);
 }
 if(uStage==2.){
  bounce+=vec3(.298,.518,.526)*spot(R,normalize(vec3(-.39,.442,-.88)),.26)*1.75;
  bounce+=vec3(.9,.46,.167)*spot(R,normalize(vec3(.78,.35,-.74)),.211)*1.36;
 }
 if(wet>.0&&N.y>.12&&uReflecting<.5){
  vec4 proj=mirrorPV*vec4(P.x,0.,P.z,1.);
  vec2 uv=proj.xy/proj.w*.5+.5;
  uv+=N.xz*.043+vec2(.019,.032)*(tide.rg-.5);
  vec4 reflected=texture2D(mirrorMap,uv);
  float border=smoothstep(0.,.053,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  bounce*=1.-border*sat(reflected.a)*.93;
  bounce+=border*reflected.rgb*2.34;
 }
 col+=bounce*fres*mix(.18,1.61,film)*ao;
 col+=I*(.016+film*.056)*ao;
 col+=uKey*spec(N,V,uSun,max(.243,r))*sun*ndl*.0061*ao;
 if(uStage==0.){
  float dust=smoothstep(.412,.81,tide.g);
  col*=vec3(.811,.958,.981)*(.627+.329*dust+.125*fine.b);
  col*=1.-.562*smoothstep(5.64,8.97,max(abs(localP.x),abs(localP.z)));
  col+=vec3(.231,.102,.033)*(.32+.53*water)*spot(R,normalize(vec3(-.61,.414,-.718)),.223)*.38;
 }
 if(uStage==2.){
  float edge=length(P.xz*vec2(.91,.825));
  float lens=mix(1.,.231,smoothstep(1.6,10.31,edge));
  col*=lens*(.412+.937*tide.z)*vec3(.492,.684,.561);
  col+=vec3(.018,.039,.021)*vein*lens;
  float lamp=fall(length(P.xz-vec2(-9.973,-14.262)),3.12)+fall(length(P.xz-vec2(7.43,-12.497)),3.06);
  col+=vec3(.422,.167,.046)*lamp*(.29+base)*ao;
  col+=vec3(.052,.093,.116)*fall(length(P.xz-vec2(-5.17,-11.172)),3.514)*ao;
  if(face==0.){
   col+=vec3(.161,.303,.358)*spot(R,normalize(vec3(-.263,.354,-.847)),.125)*film;
   col+=vec3(.175,.089,.028)*spot(R,normalize(vec3(.667,.277,-.74)),.097)*.73;
  }
 }
 if(uStage==3.){
  col*=vec3(.717,.821,.814)*(.399+.881*tide.x);
  col+=vec3(.013,.018,.022)*ao;
  if(face==5.){
   vec2 q=rot(P.xz,-.502);
   float d=abs(abs(q.x)-1.);
   float z=abs(q.y-1.55);
   float crossD=abs(z-1.046);
   float dist=min(d,crossD+max(0.,abs(q.x)-1.));
   float inside=(1.-smoothstep(.311,.504,dist))*(1.-smoothstep(4.62,6.18,abs(q.y)));
   float h=1.-smoothstep(.492,.931,abs(worldN.y));
   float age=uFrame-(q.x<0.?68.:76.)-abs(q.y-1.16)*1.751;
   float power=smoothstep(-.33,5.91,age);
   vec2 well=vec2((q.x+q.y)*.482,P.y*.176);
   vec4 river=grain(well+fine.xy*.017);
   vec4 tint=grain(vec2(well.x*.43+.048*river.r,well.y*.58-uTime*.06));
   float phase=smoothstep(.237,.711,tint.x*.862+river.y*.211);
   vec3 light=mix(vec3(.573,.163,1.472),vec3(.819,1.417,.291),phase);
   light=mix(light,vec3(.823,.97,1.),fall(phase-.53,.261));
   float intensity=(.072+1.38*pow(max(.0,river.g),2.)+.367*tint.b);
   intensity*=.42+.71*smoothstep(.0,.56,.14-P.y);
   col+=light*power*inside*intensity*h*(.94+.42*fall(age-9.,5.82));
   col+=light*power*inside*.078*(1.-h)*fall(dist,.177);
  }
 }
 if(uStage==2.){
   col*=.596+.514*fall(P.x+3.,1.2)*fall(P.z+4.2,5.21);
   col*=vec3(.941,1.,.899);
 }
 vec3 scene=fogged(col,P);
 if(uStage==2.)scene*=.663;
 if(uStage==0.&&P.y<-.08)scene=mix(scene,uHaze*(.819+.22*fb(P.xz*.75+uTime*.016)),.811);
 if(uStage==3.&&P.y<-.823&&length(P.xz)>8.2){
  vec3 clouds=grain((P.xy+P.z*.16)*.038).rgb;
  scene=mix(scene,vec3(.171,.209,.23)*(.541+.88*clouds.y),.73);
 }
 put(scene,1.);
}
