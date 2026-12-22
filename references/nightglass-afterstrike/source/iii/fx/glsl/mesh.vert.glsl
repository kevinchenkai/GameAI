varying vec3 localP,worldP,worldN;
varying vec2 tex;
varying vec4 meta;
#ifdef USE_ATTR
attribute vec4 data;
#endif
void main(){
 tex=uv;
 localP=position;
 vec4 p=vec4(position,1.);
 vec3 n=normal;
 meta=vec4(1.);
 #ifdef USE_ATTR
 meta=data;
 #endif
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;
 n=mat3(instanceMatrix)*n;
 #endif
 worldP=(modelMatrix*p).xyz;
 worldN=normalize(vec3(vec4(normalMatrix*n,0.)*viewMatrix));
 gl_Position=projectionMatrix*viewMatrix*vec4(worldP,1.);
}
