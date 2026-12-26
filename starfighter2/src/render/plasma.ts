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
uniform vec4 frame;
attribute vec4 style;
varying vec4 fx;
varying vec2 local;
varying float side;
varying vec2 screenPt;
void main(){
 fx=style;local=uv*2.-1.;
 side=.36+.64*abs(dot(normalize(mat3(instanceMatrix)*normal),normalize(vec3(-.5,.6,.8))));
 gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 screenPt=frame.xy+(gl_Position.xy/gl_Position.w*vec2(.5,-.5)+.5)*frame.zw;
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
   // Advect two scales of plasma outwards. Bright torn edges separate
   // the initial ice-blue flash from the slower violet envelope.
   vec2 flow=p/(.57+.54*u);
   float n=clouds(flow);
   float turbulence=clouds(flow*1.9+vec2(-.64,.36)*u+n*.22);
   float d=r+.56*(n-.5)+.22*(turbulence-.5);
   float rim=.32+.44*u;
   float front=1.-smoothstep(.008,.104,abs(d-rim));
   float lobe=1.-smoothstep(rim-.24,rim+.12,d);
   float halo=1.-smoothstep(.0,1.,r);
   float heat=1.-smoothstep(.07,.61,d+u*.38);
   float streak=(1.-smoothstep(.0,.055,abs(p.y)))*halo*(1.-u);
   float filament=(1.-smoothstep(.015,.098,abs(d-.72*rim)))*smoothstep(.25,.66,turbulence);
   float field=clamp(front*.81+lobe*(.14+n*.72)+heat*.85,0.,1.);
   color=mix(vec3(.039,.008,.18),vec3(.39,.054,.89),field);
   color=mix(color,vec3(.42,.36,1.),front*clamp(.05+1.35*turbulence,0.,1.));
   color=mix(color,vec3(.77,.74,1.),clamp(heat+streak*.77+filament*.76,0.,1.));
   alpha*=min(1.,halo*.51+lobe*(1.-u)*.8+front*.96+streak+heat)*(1.-smoothstep(.81,1.,r));
 }else if(fx.x<2.5){
   // The two thin pressure fronts break apart as they cool.
   float q=texture2D(grain,p*.093+u*.09).r;
   float d=r-.92+.044*(q-.5);
   float wave=1.-smoothstep(.001,.035,abs(d));
   float echo=1.-smoothstep(.001,.025,abs(d+.06+u*.1));
   color=mix(vec3(.17,.044,.72),vec3(.36,.56,1.),q);
   alpha*=clamp((wave+.48*echo)*(.48+q-.4*u)+.26*(1.-smoothstep(.0,.14,abs(d))),0.,1.);
 }else if(fx.x<3.5){
   float n=clouds(p+vec2(u*.43,u*.9));
   float d=r+.57*(n-.5);
   color=mix(vec3(.006,.009,.027),vec3(.22,.116,.42),smoothstep(.3,.87,d)*(1.-u)*(1.-u));
   alpha*=(1.-smoothstep(.2,.93,d))*(1.-smoothstep(.8,1.,r));
 }else if(fx.x<4.5){
   float a=atan(p.y,p.x);
   color=mix(vec3(.13,.08,.56),vec3(.32,.42,1.),.5+.5*cos(a*6.-u*6.));
   float d=abs(r-.77-.06*sin(a*8.+u*8.)-.035*sin(a*17.));
   alpha*=1.-smoothstep(.02,.105,d);
 }else{
   // Thin, tapered plasma filaments. The centre is deliberately never white.
   color=fx.x>5.25?vec3(.3,.79,1.):vec3(.75,.55,1.);
   alpha*=(1.-smoothstep(.14,.97,abs(p.y)))*(1.-smoothstep(.05,1.,abs(p.x)));
 }
 alpha*=smoothstep(34.,58.,distance(screenPt,heart));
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
 bool flare=fx.x>7.5;
 bool muzzle=fx.x>6.&&!flare;
 if(flare){
   // One screen-blended streak, confined to the hull and the shock front.
   float glow=max(0.,1.-length(p*vec2(1.7,1.1)));
   float line=1.-smoothstep(.0,.065,abs(p.y));
   alpha=.55*glow*glow+line*(1.-abs(p.x))*.69;
 }else if(muzzle){
   alpha=(1.-smoothstep(.0,.38,abs(p.x)))*(1.-smoothstep(.05,.99,abs(p.y)));
   alpha+=.86*(1.-smoothstep(0.,1.,r))+.6*(1.-smoothstep(.04,.29,abs(p.y)));
 }else{
   float flecks=stroke(p,vec2(-.986,.167),t,.92)+stroke(p,vec2(-.52,.854),t,.3)
      +stroke(p,vec2(.93,.368),t,1.)+stroke(p,vec2(.58,-.814),t,.4);
   alpha=flecks+(1.-smoothstep(0.,.61,r))*(1.-t);
 }
 alpha=min(1.,alpha)*fx.z*(1.-smoothstep(.82,1.,r));
 float gap=distance(screenPt,heart);
 alpha*=muzzle?mix(.36,1.,smoothstep(25.,32.,gap)):smoothstep(34.,58.,gap);
 if(alpha<.002)discard;
 vec3 light=flare?vec3(.45,.21,.96):mix(vec3(.035,.57,.98),vec3(.31,.85,1.),1.-t);
 gl_FragColor=vec4(light,alpha);
 #include <colorspace_fragment>
 gl_FragColor.rgb*=alpha;
}`
