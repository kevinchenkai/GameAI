#include "shade"
varying vec3 localP,worldP,worldN;
varying vec2 tex;
uniform highp sampler2D mirrorMap;
uniform mat4 mirrorPV;
uniform float shelf;
float plates(vec2 p){
 vec2 g=floor(p),f=fract(p);
 float a=7.,b=7.;
 for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
  vec2 q=vec2(float(j),float(k));
  vec2 r=q+.1+.8*vec2(hash(g+q),hash(g+q+47.))-f;
  float d=dot(r,r);
  b=min(b,max(d,a));a=min(d,a);
 }
 return sqrt(b)-sqrt(a);
}
void main(){
 vec3 P=worldP,N=normalize(worldN),V=normalize(cameraPosition-P);
 if(dot(N,V)<0.)N=-N;
 vec2 p=P.xz+P.y*vec2(.13,.52);
 vec4 clay=grain(p*.031);
 vec4 clump=grain(p*.231+clay.xz*.03);
 vec4 rock=grain(p*1.61);
 vec4 sand=grain(p*3.03);
 float edge=plates(p*1.089+.19*clump.xz+.053*rock.yz+.313*clay.xy);
 float groove=1.-smoothstep(.01,.056,edge);
 float ridge=fall(edge-.04,.051);
 float stream=smoothstep(-.68,.036,.026*(-p.y+4.3)-.059*abs(p.x)+.667*(clay.r-.51)+.081*(clump.b-.35)-.426);
 stream*=1.-shelf;
 float wet=stream*stream;
 float grains=.54*clump.r+.22*rock.g+.142*sand.a+.097*rock.x;
 float pits=smoothstep(.546,.851,clump.g*.55+rock.x*.25+sand.b*.2);
 float h=grains-.201*pits-.244*groove+.119*ridge;
 h=mix(h,.32*clump.b+.075*clay.y+.052*rock.g+.089*fb(p*vec2(.4,2.1)+uTime*.049),wet);
 vec3 dx=dFdx(P),dy=dFdy(P);
 vec3 a=cross(dy,N),b=cross(N,dx);
 float det=dot(dx,a);
 vec3 grad=sign(det)*(dFdx(h)*a+dFdy(h)*b)/max(abs(det),1e-7);
 N=normalize(N-grad*mix(.021,.006,wet));
 vec3 R=reflect(-V,N);
 float sun=shadow(P,N),diff=sat(dot(N,uSun));
 float ripple=1.-smoothstep(.16,.74,clay.y);
 float ao=(1.-.49*pits)*(1.-groove*.691+.26*ridge);
 vec3 base=mix(vec3(.856,.824,.823),vec3(.517,.476,.395),sat(.39*ripple+wet*.79));
 base*=mix(ao,1.,wet*.761);
 base*=.427+.918*grains+.219*clay.g;
 if(shelf>.5){
  float strata=.62+.3*clump.x+.142*rock.g+.092*cos(P.y*64.+clump.x);
  strata*=.71+.32*smoothstep(.12,.84,P.y);
  base*=mix(strata*.72,1.02,sat(N.y));
 }
 vec3 c=base*((.127+.206*N.y)*uSky+uKey*(.25+.934*diff)*sun);
 c+=vec3(.128,.139,.142)*sun;
 c*=.924+.087*clump.x;
 c*=1.-.246*groove*(1.-wet*.77);
 c*=1.-.47*smoothstep(.677,.874,.41*rock.b+.23*clump.g+.36*sand.g)*(1.-.91*stream);
 float fres=.12+.84*pow(1.-sat(dot(N,V)),2.2);
 if(wet>.006&&uReflecting<.5){
  vec4 proj=mirrorPV*vec4(P.x,0.,P.z,1.);
  vec2 uv=proj.xy/proj.w*.5+.5+N.xz*.125;
  vec4 mirror=texture2D(mirrorMap,uv);
  vec3 sky=vec3(.862,1.311,1.942)*(.826+.31*clay.r);
  vec3 reflected=sky*(1.-sat(mirror.a))+mirror.rgb*.73;
  c=mix(c,reflected,sat((fres+.262)*wet));
 }
 c+=min(vec3(2.8),uKey*spec(N,V,uSun,.112+.149*grains)*sun*diff*.0081);
 c+=vec3(2.712)*smoothstep(.861,.937,.61*rock.w+.39*sand.x)*ripple*(1.-wet)*sun;
 put(fogged(c,P),1.);
}
