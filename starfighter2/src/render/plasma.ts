import { DataTexture, LinearFilter, RepeatWrapping, RedFormat } from 'three'

// A shared tile interpolated by the GPU. Replay jumps and lower particle counts
// see the same flame contours; creation never consumes the simulation RNG.
export function grain() {
  const pixels = new Uint8Array(64 * 64)
  let seed = 7889
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const map = new DataTexture(pixels, 64, 64, RedFormat)
  map.magFilter = map.minFilter = LinearFilter
  map.wrapS = map.wrapT = RepeatWrapping
  map.needsUpdate = true
  return map
}
export const particleVertex = `
attribute vec4 style;
varying vec4 fx;
varying vec2 local;
varying float side;
varying vec2 screenPt;
void main(){
 fx=style;local=uv*2.-1.;
 side=.36+.64*abs(dot(normalize(mat3(instanceMatrix)*normal),normalize(vec3(-.5,.6,.8))));
 gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 screenPt=(gl_Position.xy/gl_Position.w*vec2(.5,-.5)+.5)*vec2(480.,720.);
}`

export const particleFragment = `
uniform vec2 heart;
uniform sampler2D grain;
varying vec4 fx;
varying vec2 local;
varying float side;
varying vec2 screenPt;

float clouds(vec2 p){
 vec2 a=p*.083+fract(fx.w*.173);
 return texture2D(grain,a).r*.58+texture2D(grain,a*2.1+.4).r*.29+texture2D(grain,a*4.7).r*.13;
}

void main(){
 vec2 p=local;
 float r=length(p),u=fx.y;
 vec3 color;
 float alpha=fx.z;
 if(fx.x<.5){
   color=vec3(.19,.135,.32)*side;
 }else if(fx.x<1.5){
   // A billowing shell expanding away from a short-lived, ice-violet core.
   float n=clouds(p*(1.4-.62*u)+vec2(.17,-.41)*u);
   float d=r+.52*(n-.5);
   float rim=.40+.38*u;
   float front=1.-smoothstep(.012,.11,abs(d-rim));
   float lobe=1.-smoothstep(rim-.22,rim+.14,d);
   float halo=1.-smoothstep(.0,1.,r);
   float heat=1.-smoothstep(.12,.57,d+u*.34);
   float streak=(1.-smoothstep(.0,.06,abs(p.y)))*halo*(1.-u);
   float filaments=1.-smoothstep(.005,.04,abs(d-rim*.78));
   float field=clamp(front*.7+lobe*(.3+n*.85)+heat*.8,0.,1.);
   color=mix(vec3(.078,.016,.33),vec3(.44,.085,.93),field);
   color=mix(color,vec3(.9,.69,1.),clamp(heat+streak*.7+front*n*.82+filaments*.31,0.,1.));
   alpha*=min(1.,halo*.71+lobe*(1.-u)*.67+front*.88+streak+heat)*(1.-smoothstep(.83,1.,r));
 }else if(fx.x<2.5){
   float q=texture2D(grain,p*.093+u*.09).r;
   float d=abs(r-.92+.044*(q-.5));
   color=mix(vec3(.25,.04,.79),vec3(.62,.39,.96),q);
   alpha*=(1.-smoothstep(.001,.037,d))*(.4+q)+.31*(1.-smoothstep(.0,.14,d));
 }else if(fx.x<3.5){
   float n=clouds(p+vec2(u*.43,u*.9));
   float d=r+.57*(n-.5);
   color=mix(vec3(.009,.006,.032),vec3(.18,.076,.28),smoothstep(.18,.85,d)*(1.-u));
   alpha*=(1.-smoothstep(.2,.93,d))*(1.-smoothstep(.8,1.,r));
 }else if(fx.x<4.5){
   float a=atan(p.y,p.x);
   color=vec3(.2,.31,.87);
   float d=abs(r-.77-.06*sin(a*8.+u*8.)-.035*sin(a*17.));
   alpha*=1.-smoothstep(.02,.105,d);
 }else{
   // Thin, tapered plasma filaments. The centre is deliberately never white.
   color=fx.x>5.25?vec3(.3,.79,1.):vec3(.75,.55,1.);
   alpha*=(1.-smoothstep(.14,.97,abs(p.y)))*(1.-smoothstep(.05,1.,abs(p.x)));
 }
 alpha*=smoothstep(25.,43.,distance(screenPt,heart));
 if(alpha<.002)discard;
 gl_FragColor=vec4(color,alpha);
 #include <colorspace_fragment>
}`

export const sparkFragment = `
uniform vec2 heart;
varying vec4 fx;
varying vec2 local;
varying vec2 screenPt;
float stroke(vec2 p,vec2 axis,float t,float lengthScale){
 float d=dot(p,axis);
 float width=abs(dot(p,vec2(axis.y,-axis.x)));
 float a=t*.77;
 return (1.-smoothstep(.031,.125,width)) * smoothstep(a-.1,a+.05,d) *
        (1.-smoothstep(a+.26,a+.48+lengthScale*.35,d));
}
void main(){
 vec2 p=local;
 float t=fx.y;
 float r=length(p);
 float alpha=0.;
 bool muzzle=fx.x>6.;
 if(muzzle){
   alpha=(1.-smoothstep(.0,.38,abs(p.x)))*(1.-smoothstep(.05,.99,abs(p.y)));
   alpha+=.86*(1.-smoothstep(0.,1.,r))+.6*(1.-smoothstep(.04,.29,abs(p.y)));
 }else{
   float flecks=stroke(p,vec2(-.986,.167),t,.92)+stroke(p,vec2(-.52,.854),t,.3)
      +stroke(p,vec2(.93,.368),t,1.)+stroke(p,vec2(.58,-.814),t,.4);
   alpha=flecks+(1.-smoothstep(0.,.61,r))*(1.-t);
 }
 alpha=min(1.,alpha)*fx.z*(1.-smoothstep(.82,1.,r));
 float gap=distance(screenPt,heart);
 alpha*=muzzle?mix(.36,1.,smoothstep(25.,32.,gap)):smoothstep(25.,42.,gap);
 if(alpha<.002)discard;
 gl_FragColor=vec4(mix(vec3(.035,.57,.98),vec3(.31,.85,1.),1.-t),alpha);
 #include <colorspace_fragment>
 gl_FragColor.rgb*=alpha;
}`
