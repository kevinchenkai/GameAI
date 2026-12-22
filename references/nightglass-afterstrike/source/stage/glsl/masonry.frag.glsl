varying vec2 vUv;

void main() {
  vec2 p = (vUv - 0.5) * 16.0;
  float grain = hash(gl_FragCoord.xy);
  float chip = fbm(p * 36.0);
  float strata = fbm(p * vec2(5.2, 11.6) + 0.95 * chip);
  float rough = fbm(p * 8.3 + strata);
  float warp = 0.037 * (rough - 0.5) + 0.041 * (chip - 0.5) + 0.006 * (grain - 0.5);
  vec2 q = p + vec2(warp, -warp);
  float row = floor(q.y);
  q.x += mod(row, 2.0) + 0.18 * noise2(vec2(row, 7));
  vec2 tile = floor(q * vec2(0.5, 1));
  vec2 at = mod(q, vec2(2, 1)) - vec2(1, 0.5);
  float variation = hash(tile);
  float roundness = 0.046 + 0.109 * variation;
  vec2 b = abs(at) - vec2(0.978, 0.479) + roundness;
  float d = roundness - length(max(b, 0.0)) - min(max(b.x, b.y), 0.0);
  d += 0.057 * (chip - 0.52) - 0.09 * smoothstep(0.54, 0.89, strata);
  float face = smoothstep(-0.007, 0.014, d);
  float bevel = smoothstep(0.0, 0.054, d);
  float peak = smoothstep(0.0, 0.025, d) * (1.0 - smoothstep(0.027, 0.061, d));
  float hairline = abs(fbm(p * 2.9 + 0.38 * chip) - 0.53);
  float crack = (1.0 - smoothstep(0.002, 0.019, hairline)) * smoothstep(0.61, 0.79, rough);
  float luma = 0.053 + 0.067 * variation + 0.11 * (strata - 0.5);
  luma += 0.099 * (rough - 0.5) + 0.103 * (chip - 0.5) + 0.035 * (grain - 0.5);
  luma *= (0.42 + 0.58 * bevel) * (1.0 - 0.83 * crack);
  luma += 0.073 * peak * max(0.0, at.y - at.x) * chip;
  vec3 stone = max(luma, 0.006) * mix(vec3(0.80, 0.94, 1.13), vec3(1.05, 1.01, 0.86), variation);
  float moss = smoothstep(0.57, 0.85, strata * 0.5 + chip * 0.5 + 0.15 * grain);
  vec3 grout = vec3(0.006, 0.006, 0.007) + vec3(0.09, 0.087, 0.021) * moss;
  gl_FragColor = vec4(mix(grout, stone, face), 1.0);
}
