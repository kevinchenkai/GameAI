varying vec3 P, skin;
varying float role;
void main() {
  vec3 n = safeNorm(cross(dFdx(P), dFdy(P)));
  float lighting = sat(dot(n, keyLight()));
  float spec = pow(sat(dot(n, normalize(vec3(-.297, .926, .248)))), 17.);
  vec2 uv = skin.xy;
  float line = sin(uv.y * TAU * 8. + 4.1 * fbm(uv * 19. + skin.z));
  float grain = fbm(uv * vec2(53., 21.) + skin.z);
  float dull = .59 + .42 * line + .86 * grain;
  vec3 c = mix(vec3(.009, .015, .004), vec3(.094, .241, .022), lighting) * dull;
  c += vec3(.341, .453, .199) * spec * (.48 + .59 * grain);
  c += vec3(.27, .824, .006) * smoothstep(.798, .966, grain + .18 * line) * .61;
  if (role > .5) {
    float l = pow(uv.x, 1.4);
    c = mix(c, vec3(.39, .713, .051) * (.49 + lighting * .67) + vec3(1.24, 1.93, .39) * l,
            smoothstep(.0, .62, uv.x));
  }
  gl_FragColor = vec4(glow(c), 1.);
}
