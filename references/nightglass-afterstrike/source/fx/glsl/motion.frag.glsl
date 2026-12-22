varying vec2 uvP;
varying vec3 vCol, vLocal;
varying vec4 vData;
uniform float mode;
void main() {
  vec2 p = uvP;
  float d = length(p), age = vData.z, alpha = 1.;
  vec3 c = vCol;
  if (mode == 2.) {
    float n = fbm(p * 1.5 + vData.xy * 71. + vec2(-age * .58, age * .94));
    float w = inv(.05, .89, d + .59 * (n - .5));
    alpha = pow(w, 1.4) * (.13 + .3 * n) * vData.w * inv(.06, .97, age) * min(1., uGain);
    c *= .43 + 1.1 * n;
  } else if (mode == 3.) {
    vec3 n = safeNorm(cross(dFdx(vLocal), dFdy(vLocal)));
    float tint = fbm(p * 3. + vData.xy * 6.);
    float a = max(.0, dot(n, keyLight()));
    c = (vec3(.017, .021, .031) + c * (.021 + .45 * inv(.02, .5, age))) * (.51 + a * 1.81) *
        (.3 + 1.28 * tint);
    c += vCol * pow(max(.0, dot(n, normalize(vec3(-.65, -.65, .05)))), 3.) * .76;
    c *= uGain * vData.w;
  } else if (mode == 4. || mode == 5.) {
    vec3 n = safeNorm(cross(dFdx(vLocal), dFdy(vLocal)));
    if (mode == 4.) {
      if (length(vec2(p.x, p.y * .91 + .06 * (1. - p.x * p.x))) > 1.)
        discard;
      c *= .48 + .79 * smoothstep(-.82, .97, p.y) + .16 * sin(p.x * 9.);
    }
    c *= (.46 + .58 * abs(dot(n, keyLight())) + .39 * abs(n.z)) * vData.w;
    c += vCol * .51 * inv(.21, .53, age);
  } else if (mode == 1.)
    c *= inv(.0, .97, abs(p.x)) * inv(.25, 1., abs(p.y)) * 2.63;
  else if (mode == 6.)
    c *= (.45 * inv(.58, .95, d) + 2.61 * inv(.03, .65, length(p + vec2(.16, -.25))));
  else if (mode == 7.) {
    c *= exp(-4. * d) + 1.49 * exp(-abs(p.x) * 39. - 4.7 * abs(p.y)) +
         1.1 * exp(-abs(p.y) * 44. - 4. * abs(p.x));
  } else
    c *= inv(.04, .92, d) * 1.9;
  gl_FragColor = vec4(c, alpha);
}
