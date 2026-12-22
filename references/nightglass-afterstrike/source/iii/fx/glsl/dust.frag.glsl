#include "shade"
varying vec2 tex;
varying vec4 paint;
varying vec3 tags;
varying float alt;
void main(){
 float r2=dot(tex,tex);
 if(r2>1.||paint.a<.0001||alt<-.04)discard;
 float t=tags.z,id=tags.y;
 vec3 c=paint.rgb;
 float alpha=paint.a;
 if(tags.x==1.){
  vec2 q=rot(tex,id*17.+t*.51)+vec2(id);
  float a=grain(q*.224+vec2(t*.036,id)).x;
  float n=grain(q*.521+a*.17).b;
  alpha*=smoothstep(.18,.77,a*.61+n*.41)*pow(1.-r2,1.91);
  c*=.67+n*.53;
 }else if(tags.x==2.){
  float glint=fall(length(tex+vec2(.27,-.38)),.36);
  float rim=smoothstep(.23,.87,r2);
  c*=.19+.31*rim+glint*2.63+.46*smoothstep(.12,.52,tex.y);
  alpha*=(.48+rim*.42+glint*.39)*(1.-smoothstep(.62,1.,r2));
 }else{
  c+=vec3(.65,.41,.19)*max(0.,1.-4.*r2);
  alpha*=(1.-r2)*(1.-.39*t)*(.8+.2*sin(id*131.+t*9.));
  c*=uGain;
 }
 put(c,sat(alpha));
}
