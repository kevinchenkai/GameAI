float hash(vec2 p) {
  uvec2 k = uvec2(ivec2(floor(p * 4096.0)));
  uint h = k.x * 0xf2b31569u + k.y * 0x83d7b945u + 0x8fa37421u;
  h = (h ^ (h >> 13u)) * 0xd4c1a2c7u;
  h = (h ^ (h >> 17u)) * 0x97eb652du;
  return float((h ^ (h >> 16u)) & 0xffffffu) / 16777216.0;
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = smoothstep(0.0, 1.0, fract(p));
  float a = mix(hash(i), hash(i + vec2(1, 0)), f.x);
  float b = mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x);
  return mix(a, b, f.y);
}

float fbm(vec2 p) {
  const mat2 twist = mat2(1.62, 1.24, -1.24, 1.62);
  float v = 0.52 * noise2(p);
  p = twist * p + 15.4;
  v += 0.26 * noise2(p);
  p = twist * p + 19.3;
  v += 0.14 * noise2(p);
  return v + 0.08 * noise2(twist * p + 75.4);
}
