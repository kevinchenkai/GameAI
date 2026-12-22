uniform highp sampler2D uGrain;
uniform float uFrame,uTime,uGain,uReflecting,uStage,uWorldScale;
uniform mat4 uInverseRoot;
uniform float uIntegrated;
vec3 relativePoint(vec3 p){return (uInverseRoot*vec4(p,1.)).xyz;}
uniform vec3 uSun,uKey,uSky,uBounce,uHaze;
uniform vec4 uLights[12];
uniform vec3 uEnergy[12];
const float TAU=6.28318530718;
const float PI=3.14159265359;
float sat(float x){return clamp(x,0.,1.);}
float spp(float x){return x*x;}
float p5(float x){float t=x*x;return t*t*x;}
float band(float a,float b,float c,float d,float t){return smoothstep(a,b,t)*(1.-smoothstep(c,d,t));}
float fall(float x,float w){return exp(-spp(x/w));}
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
vec2 rot(vec2 p,float a){
 float s=sin(a),c=cos(a);
 return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
}
vec4 grain(vec2 p){return texture2D(uGrain,p);}
float fb(vec2 p){return grain(p*.097).r;}
float grit(vec2 p){return grain(p*.23).a;}
float noise2(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return texture2D(uGrain,(i+f+.5)/512.).a;
}
float warp(vec2 p){return noise2(p)*.56+noise2(p*2.3+7.)*.29+noise2(p*5.2-9.)*.15;}
