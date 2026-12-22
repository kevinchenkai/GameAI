uniform sampler2D image;
uniform vec2 pixel;
uniform float threshold;
varying vec2 coord;
vec3 tap(float x,float y){return min(vec3(18.),texture2D(image,coord+vec2(x,y)*pixel).rgb);}
void main(){
 vec3 s=tap(0.,0.)*.2+(tap(-1.,-1.)+tap(1.,-1.)+tap(-1.,1.)+tap(1.,1.))*.12;
 s+=(tap(0.,-1.8)+tap(0.,1.8)+tap(-1.8,0.)+tap(1.8,0.))*.08;
 float b=max(s.x,max(s.y,s.z));
 s*=threshold==0.?1.:smoothstep(.33*threshold,1.83*threshold,b);
 gl_FragColor=vec4(s,1.);
}
