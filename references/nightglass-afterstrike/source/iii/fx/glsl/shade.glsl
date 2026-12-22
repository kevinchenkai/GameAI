uniform mat4 uShadowPV;
uniform highp sampler2D uShadowMap;
uniform float uShadow,uShadowPixel;
uniform vec2 uFog;
float shadow(vec3 P,vec3 N){
 if(uShadow<.01)return 1.;
 vec4 clip=uShadowPV*vec4(P+N*.012,1.);
 vec3 s=clip.xyz/clip.w*.5+.5;
 vec2 off=abs(s.xy-.5);
 float edge=1.-smoothstep(.43,.5,max(off.x,off.y));
 if(edge<=0.||s.z<.0||s.z>1.)return 1.;
 float z=s.z-(.00019+.0005*(1.-sat(dot(N,uSun))));
 float acc=0.;
 float a=hash(gl_FragCoord.xy)*6.28;
 vec2 o=vec2(sin(a),cos(a))*uShadowPixel*.48;
 for(int i=0;i<12;i++){
  acc+=step(z,texture2D(uShadowMap,s.xy+o*sqrt(float(i)+.65)).r);
  o=mat2(-.7374,-.6755,.6755,-.7374)*o;
 }
 return 1.-(1.-acc/12.)*edge*uShadow;
}
vec3 fogged(vec3 c,vec3 P){
 if(uIntegrated<.5)return c;
 float v=length(cameraPosition-P);
 float fog=smoothstep(uFog.x,uFog.y,v);
 fog=mix(fog,1.,.87*smoothstep(1.,16.,-P.y));
 return mix(c,uHaze,fog);
}
float spot(vec3 R,vec3 L,float radius){
 vec3 v=R-L;
 return 1./spp(1.+dot(v,v)/spp(radius));
}
vec3 env(vec3 R, float r){
 vec3 sky=mix(uBounce,uSky,smoothstep(-.125,.51,R.y));
 vec3 l=normalize(vec3(uSun.x,.33,uSun.z));
 vec3 rim=normalize(vec3(-1.,.41,-.2));
 sky+=uKey*(.52*spot(R,l,.82+r*.3)+.8*spot(R,uSun,.4+r*.7));
 sky+=uKey*spot(R,uSun,.047+.29*r)*(3.7/(r+.16));
 sky+=uSky*(.16+1.8*spot(R,rim,.56)+.27*fall(R.y-.08,.095+r*.14));
 sky+=vec3(.159,.119,.083)*spot(R,normalize(vec3(.83,.5,.32)),.36+r*.45);
 return sky;
}
float spec(vec3 N,vec3 V,vec3 L,float rough){
 vec3 H=normalize(L+V);
 float NoH=sat(dot(N,H));
 float a2=spp(rough*rough);
 float d=NoH*NoH*(a2-1.)+1.;
 return a2/(d*d+.000006);
}
vec3 irradiance(vec3 P,vec3 N,vec3 V,float rough,float shine){
 vec3 sum=vec3(0);
 for(int i=0;i<12;i++){
  vec4 s=uLights[i];
  if(s.w<=0.)continue;
  vec3 l=s.xyz-P;
  float d2=dot(l,l);
  float size=s.w*s.w;
  vec3 L=l*inversesqrt(d2+.00001);
  float att=size/(size+7.*d2)*sat(1.-d2/(size*5.));
  float light=.22+.78*sat(dot(N,L));
  light+=shine*sat(dot(N,L)+.13)*spec(N,V,L,max(.248,rough))*.21;
  sum+=uEnergy[i]*(att*light);
 }
 return sum*uGain;
}
void put(vec3 col,float alpha){
 gl_FragColor=vec4(max(col,vec3(0.)),alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
