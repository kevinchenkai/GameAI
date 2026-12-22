uniform sampler2D image;
uniform vec2 pixel;
uniform float highPass;
varying vec2 vUv;
vec3 sampleAt(vec2 off) {
  return texture2D(image, vUv + off * pixel).rgb;
}
void main() {
  vec3 c = (sampleAt(vec2(-1., -1.)) + sampleAt(vec2(1., -1.)) + sampleAt(vec2(1., 1.)) +
            sampleAt(vec2(-1., 1.))) *
           .0625;
  c += (sampleAt(vec2(-1., 0.)) + sampleAt(vec2(1., 0.)) + sampleAt(vec2(0., -1.)) + sampleAt(vec2(0., 1.))) *
       .125;
  c += sampleAt(vec2(0.)) * .25;
  float lum = max(c.r, max(c.g, c.b));
  c *= mix(1., smoothstep(.38, 1.95, lum), highPass);
  gl_FragColor = vec4(min(vec3(3.5), c), 1.);
}
