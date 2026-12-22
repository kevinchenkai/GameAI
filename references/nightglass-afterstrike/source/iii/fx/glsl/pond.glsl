uniform vec4 pools[7];
const vec2 crash=vec2(2.111,-.689);
const vec2 first=vec2(-.381,.147);
const vec2 second=vec2(1.25,-.24);
vec3 wake(vec2 d,float f,float speed,float amplitude,float freq,float damp){
 float r=length(d);
 float t=max(.0,f/24.);
 float x=r-t*speed;
 float width=.47+t*.817;
 float k=smoothstep(.0,.051,t)*exp(-damp*t)*amplitude*fall(x+.36*width,width);
 float wave=cos(x*freq);
 float slope=-sin(x*freq)*freq;
 return k*vec3(d/max(.118,r)*slope,wave);
}
vec3 disturb(vec2 p){
 vec3 a=wake(p-first,uFrame-13.,6.22,.036,11.,1.97);
 a+=wake(p-second,uFrame-42.,4.73,.029,14.,1.814);
 a+=wake(p-crash,uFrame-96.1,3.81,.199,6.41,2.053);
 a+=wake(p-crash,uFrame-106.,2.799,.151,8.73,2.563);
 a+=wake(p-crash,uFrame-121.,1.894,.058,13.446,2.42);
 a+=wake(p-vec2(.42,.718),uFrame+3.,1.793,.016,23.,2.845);
 a+=wake(p-vec2(-.37,.996),uFrame+.72,1.593,.02,26.,3.16);
 for(int i=0;i<7;i++){
  vec2 d=p-pools[i].xy;
  float t=uFrame-pools[i].z;
  float r=uFrame-pools[i].w;
  a+=wake(d,t,1.873,.044,15.217,2.973);
  a+=wake(d,r,2.147,.086,9.13,2.667);
 }
 return a;
}
