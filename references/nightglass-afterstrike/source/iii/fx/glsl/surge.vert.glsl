attribute vec4 spring,jet,shape,liquid;
varying vec3 worldP;
varying vec2 tex;
varying vec4 tint;
varying vec3 tags;
void main(){
 float id=shape.w;
 float t=(uFrame-spring.w)/24.;
 float age=t*shape.x;
 if(age<0.||age>1.){
  gl_Position=vec4(-2.,-2.,-2.,1.);
  return;
 }
 float x=uv.x*2.-1.,y=uv.y;
 float phase=11.28*id+3.*age;
 float flow=noise2(vec2(x*5.4+17.*id,age*2.21+y*.87));
 float crest=y*(.76+.14*sin(phase+x*7.)+.274*flow-.17*x*x);
 float radius=t*(.843+.157*flow)*(.197+.803*crest);
 float elevation=jet.y*4.*age*(1.-age)*crest;
 vec2 dir=normalize(jet.xz+vec2(.0001));
 vec2 side=vec2(-dir.y,dir.x);
 vec2 lon=jet.xz*radius+side*(x*shape.y*(.43+.79*y+.27*age));
 lon+=dir*shape.z*(flow-.46)*(.221+y);
 vec3 p=spring.xyz+vec3(lon.x,elevation-.037,lon.y);
 if(uStage==4.){
  p.y-=spring.y*age*age*2.87;
  p.y+=.187*jet.y*(flow-.47)*y;
  p.xz+=.164*side*flow*sin(y*10.21+phase)*y;
 }
 worldP=(modelMatrix*vec4(p,1.)).xyz;
 tex=uv;
 tint=liquid;
 tags=vec3(age,id,jet.w);
 gl_Position=projectionMatrix*viewMatrix*vec4(worldP,1.);
}
