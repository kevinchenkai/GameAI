attribute vec4 origin,startV,style,hue;
attribute vec3 dynamics;
varying vec2 tex;
varying vec4 paint;
varying vec3 tags;
varying float alt;
void main(){
 float age=(uFrame-origin.w)/24.;
 float t=age/startV.w;
 if(t<0.||t>=1.){
  gl_Position=vec4(-2.,-2.,-2.,1.);
  return;
 }
 vec3 v=startV.xyz;
 float g=dynamics.x;
 float d=dynamics.y;
 float T=d<.002?age:(1.-exp(-d*age))/d;
 float y=origin.y+v.y*age-g*.5*age*age;
 float speedY=v.y-g*age;
 if(y<.0&&dynamics.z>.0){
  float speed=sqrt(max(.0,v.y*v.y+2.*g*max(origin.y,0.)));
  float dt=max(0.,age-(v.y+speed)/max(.00001,g));
  speed*=dynamics.z;
  y=speed*dt-.5*g*dt*dt;
  speedY=speed-g*dt;
 }
 vec3 p=vec3(origin.x+v.x*T,y,origin.z+v.z*T);
 vec4 world=modelMatrix*vec4(p,1.);
 alt=p.y;
 vec4 center=viewMatrix*world;
 vec3 vel=(modelViewMatrix*vec4(v.x*exp(-age*d),speedY,v.z*exp(-age*d),0.)).xyz;
 vec2 dir=normalize(vel.xy+vec2(.0001));
 float r=style.x;
 float stretch=min(r*11.,length(vel.xy)*style.y);
 float fade=1.-smoothstep(.49,1.,t);
 float mode=style.z;
 if(mode==1.){
  fade=smoothstep(.0,.121,t)*(1.-smoothstep(.11,1.,t));
  dir=vec2(1.,0.);
  r*=.43+t*.93;
 }else if(mode==2.){
  r*=1.-.38*t;
 }else{
  r*=.65+.35*fade;
 }
 if(mode!=1.&&y<0.)fade=0.;
 center.xy+=position.xy.x*dir*(r*uWorldScale+stretch)+position.y*vec2(-dir.y,dir.x)*r*uWorldScale;
 gl_Position=projectionMatrix*center;
 tex=position.xy;
 paint=vec4(hue.rgb,hue.w*fade);
 tags=vec3(mode,style.w,t);
}
