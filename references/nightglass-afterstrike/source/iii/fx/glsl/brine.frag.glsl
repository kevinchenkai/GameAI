#include "shade"
varying vec3 localP,worldP,worldN;
varying vec2 tex;
varying vec4 meta;
void main(){
 float age=uFrame-mix(meta.x,meta.y,tex.y);
 if(age<-.5)discard;
 vec2 uv=localP.xz;
 vec4 grain0=grain(uv*.281);
 vec4 grain1=grain(uv*1.623);
 float w=2.*tex.x-1.;
 float front=smoothstep(-.5,.02,age);
 float raise=smoothstep(-1.,3.5,uFrame-mix(meta.z,meta.w,tex.y));
 float d=abs(w+(grain0.r-.5)*.311+(grain1.g-.5)*.275);
 float wet=d/(.058+.327*grain0.b+.113*grain1.a+.283*raise+.114*fall(age,2.));
 float edge=1.-smoothstep(.439,1.241,wet);
 float dotty=smoothstep(.529,.762,.611*grain1.x+.223*grain1.a+.166*grain0.g)*(1.-smoothstep(.23,1.,d));
 float mask=sat(edge+.7*dotty+.29*(1.-smoothstep(.07,.9,d)));
 float streak=grain(vec2(w*1.132+grain1.g*.025,tex.y*.21)).g;
 vec3 c=mix(vec3(.002,.006,.068),vec3(.015,.071,.661),.7*grain0.g+.162*streak);
 c+=vec3(.031,.092,.392)*streak*streak;
 c+=vec3(.47,.613,.992)*spp(smoothstep(.56,.86,grain1.b*.6+.4*grain1.w));
 c+=vec3(.21,.48,.96)*fall(1.-wet,.111)*streak;
 c*=.68+.32*shadow(worldP,vec3(0.,1.,0.));
 put(c,mask*front);
}
