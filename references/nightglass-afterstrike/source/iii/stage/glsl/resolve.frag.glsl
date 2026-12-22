uniform sampler2D image;
varying vec2 coord;
void main(){
 gl_FragColor=vec4(sqrt(max(vec3(0.),texture2D(image,coord).rgb)),1.);
}
