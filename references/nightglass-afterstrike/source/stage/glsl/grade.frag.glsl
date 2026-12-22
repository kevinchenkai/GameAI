uniform sampler2D base, blur0, blur1, blur2, blur3, blur4, blur5;
uniform float bloom;
uniform vec2 epicenter, ratio;
uniform float elapsed, impulse;
varying vec2 vUv;
void main() {
  vec2 p = vUv;
  vec2 rad = (p - epicenter) * ratio;
  float d = length(rad), dt = max(elapsed, 0.);
  float s = d - .64 * (1. - exp(-2.44 * dt));
  float wave = exp(-1400. * s * s) * smoothstep(.0, .06, dt) * (1. - smoothstep(.22, .8, dt));
  p += normalize(rad + .00001) * .012 * wave / ratio * impulse;
  vec3 glow = texture2D(blur0, p).rgb * .105 + texture2D(blur1, p).rgb * .161 +
              texture2D(blur2, p).rgb * .234 + texture2D(blur3, p).rgb * .32 + texture2D(blur4, p).rgb * .41 +
              texture2D(blur5, p).rgb * .55;
  vec3 raw = texture2D(base, p).rgb;
  float veil = .022 + .978 * smoothstep(.001, .021, dot(raw, vec3(.333)));
  vec3 c = raw + glow * bloom * veil;
  vec2 q = p * 2. - 1.;
  c *= 1. - .54 * smoothstep(.44, 1.59, length(q));
  c = max(vec3(0.), c - .0013);
  c = (c * (1.65 * c + .30)) / (c * (1.59 * c + .91) + .31);
  c = pow(max(c, vec3(0.)), vec3(.465));
  c += (hash(gl_FragCoord.xy) - .5) * .012;
  gl_FragColor = vec4(c, 1.);
}
