uniform sampler2D image,blur0,blur1,blur2,blur3,blur4,blur5;
uniform vec2 pixel;
uniform float weight,bloom,exposure,stage,vignette,sharpen;
varying vec2 coord;
float rand(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float luma709(vec3 c){return dot(c,vec3(.22,.69,.09));}
vec3 tone(vec3 v){
 v=max(vec3(0.),v-.0013);
 vec3 t=v*(v*1.12+.23)/(v*(v+1.)+.218);
 return pow(max(t,vec3(0.)),vec3(.454545));
}
void main(){
 vec2 p=coord;
 vec3 glow=texture2D(blur0,p).rgb*.114+texture2D(blur1,p).rgb*.165+texture2D(blur2,p).rgb*.201+
  texture2D(blur3,p).rgb*.232+texture2D(blur4,p).rgb*.289+texture2D(blur5,p).rgb*.327;
 vec3 raw=texture2D(image,p).rgb;
 vec3 m=tone(raw*exposure);
 vec3 a=tone(texture2D(image,p-vec2(pixel.x,0.)).rgb*exposure);
 vec3 b=tone(texture2D(image,p+vec2(pixel.x,0.)).rgb*exposure);
 vec3 c=tone(texture2D(image,p-vec2(0.,pixel.y)).rgb*exposure);
 vec3 d=tone(texture2D(image,p+vec2(0.,pixel.y)).rgb*exposure);
 vec3 avg=(a+b+c+d)*.25;
 vec3 detail=m-avg;
 vec2 e=vec2(luma709(a-b),luma709(c-d));
 vec2 tangent=normalize(vec2(-e.y,e.x)+.00001)*pixel*.44;
 vec3 aa=.5*(tone(texture2D(image,p+tangent).rgb*exposure)+tone(texture2D(image,p-tangent).rgb*exposure));
 float edge=smoothstep(.135,.53,length(e));
 vec3 h=mix(m+clamp(detail,-.063,.063)*sharpen,aa,edge*.74);
 vec3 color=h+tone((raw+glow*bloom)*exposure)-m;
 float r=length((p-.5)*vec2(1.93,1.67));
 color*=1.-vignette*smoothstep(.36,1.36,r);
 color=mix(vec3(luma709(color)),color,1.052);
 color+=.011*(rand(gl_FragCoord.xy)-.5);
 color=clamp(color,0.,1.);
 gl_FragColor=vec4(weight<.999?color*color*weight:color,1.);
}
