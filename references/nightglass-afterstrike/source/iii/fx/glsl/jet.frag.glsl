#include "shade"
varying vec3 worldP;
varying vec2 tex;
varying float turbulence;
uniform float rise,phase,radius,peak,burst;
void main(){
 vec3 N=normalize(cross(dFdx(worldP),dFdy(worldP)));
 vec3 V=normalize(cameraPosition-worldP);
 if(dot(V,N)<0.)N=-N;
 vec3 rp=relativePoint(worldP);
 vec2 uv=rp.xz+vec2(.09,.337)*rp.y;
 vec4 a=grain(uv*.681+vec2(.206,-.55)*(uTime+phase));
 vec4 b=grain(uv*1.637+vec2(.058,.218)*uTime+.126*a.gb);
 float g=.34*a.b+.33*b.y+.33*a.r;
 float dissolve=turbulence*.69+g*.31-.383*burst;
 if(dissolve<.106||rp.y<.0)discard;
 N=normalize(N+vec3(a.xy-.5,b.y-.5)*.49);
 float edge=pow(1.-sat(dot(N,V)),2.);
 float caustic=fall(turbulence-.473,.02)*.43+.84*fall(g-.569,.039);
 vec3 R=reflect(-V,N);
 float gap=pow(sat(.47+.46*R.y),3.);
 vec3 sky=mix(vec3(.083,.019,.027),vec3(.471,.167,.207),turbulence);
 vec3 col=sky*(.41+.72*g)+vec3(.152,.091,.144)*gap;
 col+=vec3(.818,.472,.52)*(edge*(.463+1.171*g)+.221*caustic*caustic);
 col+=vec3(1.75,1.21,1.242)*smoothstep(.629,.791,.59*g+.41*b.w);
 col+=vec3(.914,.611,.541)*(1.14*fall(tex.y,.106)+.44*fall(tex.y-.907,.103))*a.b;
 col+=vec3(2.98,2.338,1.661)*spot(R,uSun,.3);
 col+=vec3(.614,.432,.581)*spot(R,normalize(vec3(-.34,.267,.77)),.35);
 col*=uGain*mix(1.,.263,uReflecting);
 float alpha=sat(.064+.668*edge+.482*caustic+.228*turbulence+.211*gap);
 put(col,alpha*smoothstep(.008,.229,rise));
}
