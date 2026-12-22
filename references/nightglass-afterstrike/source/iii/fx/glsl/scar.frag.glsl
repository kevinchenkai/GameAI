#include "shade"
varying vec2 tex;
varying vec3 worldP;
varying vec4 meta;
uniform vec3 tint;
uniform float intensity;
void main(){
 float front=(uFrame-meta.x)/max(meta.y,.01);
 float t=tex.y,edge=abs(tex.x*2.-1.);
 float extra=meta.z;
 vec2 p=vec2(t*6.,tex.x);
 vec4 ash=grain(relativePoint(worldP).xz*.44+meta.w);
 float w=mix(.12,.98,pow(1.-t,.72))*(.62+ash.x*.83);
 float f=(1.-smoothstep(front-.059,front+.014,t));
 float core=1.-smoothstep(.097,.287,edge/max(.036,w*extra));
 float lip=1.-smoothstep(.256,.521,edge/max(.036,w*extra));
 float thin=fall(edge,.093*extra*w+.006);
 float fringe=(1.-smoothstep(.0,.93,edge))*(.32+.68*ash.y);
 float heat=max(0.,intensity*(.14+1.16*ash.r+.33*ash.a)*(.33+.67*smoothstep(.063,.38,ash.g)));
 float coal=(.09+.91*smoothstep(.256,.71,ash.z))*(.79+.52*ash.a);
 vec3 c=vec3(.006,.004,.005)+uGain*tint*(heat*(core*coal+thin*1.714+.161*fringe));
 c+=max(0.,heat*thin-1.32)*vec3(1.,1.,.714)*uGain;
 float alpha=sat(lip*1.51+fringe*min(1.,heat)*.31)*f;
 put(c,alpha);
}
