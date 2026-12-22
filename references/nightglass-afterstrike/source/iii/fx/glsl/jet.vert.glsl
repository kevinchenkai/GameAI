uniform float rise,phase,radius,peak,burst;
varying vec3 worldP;
varying vec2 tex;
varying float turbulence;
void main(){
 tex=uv;
 float phi=uv.x*TAU;
 float t=uv.y,age=uTime+phase;
 vec2 side=vec2(cos(phi),sin(phi));
 float q=grain(side*.104+vec2(age*.201,t*.517-age*.391)).x;
 float j=grain(side*.233+vec2(age*.164,t*1.216-age*.873)).b;
 float k=grain(side*.071+vec2(age*.236,t*.363-age*.271)).g;
 turbulence=.39*q+.37*j+.24*k;
 float current=sin(17.*t-age*13.+phase);
 float cap=sqrt(max(.0,1.-spp(smoothstep(.894,1.,t))));
 float flux=.579+.53*q+.199*j+.092*current;
 flux+=.593*exp(-t*12.)+.371*fall(t-.877,.123);
 flux+=.178*sin(4.*phi+phase+age*3.51+t*12.31)+burst*.317*sin(6.*phi+phase+t*7.);
 flux+=.209*fall(q-.773,.162)*sin(13.*phi+t*17.+phase);
 float r=radius*flux*cap*(.612+.389*rise);
 vec2 p=side*r;
 p+=vec2(sin(13.*t-3.5*age),cos(11.26*t+age*3.14))*.048*t;
 p+=vec2(sin(phase*2.1-age),.744)*t*t*burst*.61;
 float y=peak*t*rise-.031;
 y+=(.23*(q-.42)+.264*(k-.51)+.081*(j-.5))*sat(t*4.)*rise;
 vec3 pos=vec3(p.x,y,p.y);
 worldP=(modelMatrix*vec4(pos,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(worldP,1.);
}
