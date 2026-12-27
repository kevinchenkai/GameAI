// Both layers write directly to the sRGB canvas. The plates contain display
// colours, not linear lighting inputs. No screen copy or bloom pass.
export const skyVertex = /* glsl */ `
varying vec2 field;
void main(){
  field = (position.xy - projectionMatrix[3].xy) /
    vec2(projectionMatrix[0].x, -projectionMatrix[1].y);
  gl_Position = vec4(position.xy, .99, 1.);
}`

export const skyFragment = /* glsl */ `
varying vec2 field;
uniform sampler2D plate;
uniform float tick, middle, exitLight, release, wake, orbit;
uniform vec2 drift;
void main(){
  vec2 p = field - drift;
  vec2 uv = (p + vec2(160.,360.)) / vec2(800.,1440.);
  vec3 base = texture2D(plate,uv).rgb;
  vec2 border = min(uv,1.-uv);
  base = mix(vec3(.014,.024,.057),base,smoothstep(0.,.065,min(border.x,border.y)));
  vec3 c = base;
  float top = 1. - smoothstep(-70.,185.,field.y);
#ifdef RIFT
  c *= mix(vec3(.83,.97,1.), vec3(.40,.33,.56), middle);
  c += exitLight * base * vec3(.71,.82,.51);
  float shaft = abs(p.x + .72 * p.y - 285. + 39. * sin(.0018*tick));
  c += vec3(.02,.059,.075) * (1.-smoothstep(0.,132.,shaft)) * (1.-middle+exitLight);
  // A broad curtain of reflected ice light passes the mouth of the cave.
  float fold = abs(p.x + .42*p.y + 92.*sin(.006*p.y+.0015*tick) - 150.);
  float silk = 1.-smoothstep(0.,109.,fold);
  c += vec3(.024,.121,.104)*exitLight*silk*(.15+.85*top);
  // Broad polar drapes, confined to the upper atmosphere. No moving point lights.
  float waves = .5 + .5*sin(.042*p.x + .018*p.y + 1.2*sin(.015*p.x-.002*tick));
  c += vec3(.014,.15,.105)*exitLight*top*silk*(.28+.72*waves*waves);
  c *= 1. - .24*(middle-exitLight)*top;
  c += (release+.65*wake)*vec3(.10,.17,.21)*top;
#else
  vec2 axis = p - vec2(240.,-44.);
  float d = length(axis);
  c *= 1. - .33 * middle + .18 * exitLight;
  // Twin guide rails sit behind the rotating array. No highlights travel on them.
  float gap = min(abs(d - orbit + 33.), abs(d - orbit - 33.));
  float track = 1. - smoothstep(.1,1.4,gap);
  float rail = 1. - smoothstep(3.,5.,abs(d-orbit));
  float rim = 1. - smoothstep(0.,7.,abs(d-122.));
  c += (.09*track + .048*rail) * vec3(.75,.6,1.) * (1.-release);
  c += rim * vec3(.08,.044,.096) * (.55+.32*sin(tick*.016));
  c += vec3(.18,.12,.12) * release * top * (1.-smoothstep(0.,57.,abs(d-121.)));
#ifndef SIMPLE
  // Broken loops of magnetised plasma rise from the limb. A uniform clock
  // makes both the fibres and their shadow deterministic after a seek.
  if (d>110. && d<210.) {
    float arc = atan(axis.y,axis.x);
    float torch = max(0.,sin(5.*arc+.002*tick+.73*sin(7.*arc)));
    float fingers = sin(31.*arc + .006*tick+2.*sin(11.*arc-.004*tick));
    float plume = max(0., d-121.);
    float loop = abs(plume - (6.+37.*torch*torch)*(.8+.16*fingers));
    float stream = .5+.5*sin(110.*arc+plume*.14+fingers*2.-.013*tick);
    float outer = smoothstep(119.,124.,d)*(1.-smoothstep(163.,204.,d));
    c += outer*(.38+.62*torch)*vec3(.36,.17,.47)*
      (.66*exp(-loop*.25)+(.33+.46*stream)*exp(-plume*.059));
  }
#endif
  // At victory the umbra retreats to expose a pale crescent.
  float cover = length(axis + (release + 1.4*wake) * vec2(38.,-16.));
  float crescent = (1.-smoothstep(118.,122.,d))*smoothstep(120.,123.,cover);
  float limb = smoothstep(76.,122.,d);
  float plasma = .87 + .13*sin(.074*axis.y+.029*axis.x+.003*tick);
  plasma *= .97 + .03*sin(.31*d+.07*axis.x+3.*sin(.14*axis.x+.008*tick));
  c += mix(vec3(.34,.26,.51)*plasma,vec3(.57,.47,.71),limb)*crescent;
  float edge = 1.-smoothstep(0.,19.,abs(cover-121.));
  c += vec3(.18,.12,.22)*release*edge*(1.-smoothstep(118.,131.,d));
#endif
  // Upper bleed can carry the strongest light. Keep the approach below it quiet.
  float peak = max(max(c.r,c.g),c.b);
  // Fixed screen-space sub-LSB dither avoids flicker across static dark gradients.
  float noise = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  c *= min(1.,mix(.275,.87,top)/max(.01,peak));
  gl_FragColor = vec4(max(vec3(0.),c - noise/255.),1.);
}`

export const cliffVertex = /* glsl */ `
uniform float tick, middle, exitLight, release, wake;
varying vec3 tint;
varying vec2 crystal;
varying vec2 glass;
void main(){
  vec3 p = position;
  crystal = (p.xy + vec2(.56,-.73)*p.z)/vec2(372.,511.);
  float deep = 1. - step(-60.,p.z);
  float splinter = step(60.,p.z);
  float speed = .74 - deep*.43 + splinter*.29;
  float cycle = mod(tick * speed,1540.);
  p.y += 1540.*(float(gl_InstanceID)-1.) - cycle;
  float side = sign(p.x);
  float opening = 1.-smoothstep(0.,330.,tick);
  float cut = 20.*sin(.006*p.y + .002*tick);
  float widen = (smoothstep(0.,1.,release)+.54*wake) * (83.+36.*splinter-29.*deep);
  // Near shards catch light earlier than the wall. They stay outside the central lane.
  p.x += side*splinter*18.;
  p.xy += splinter*vec2((position.x-side*174.)*.36, (position.x-side*174.)*.52);
  p.x += 240. + side*(exitLight*23.-middle*11.+widen-32.*opening) + cut;
  p.z -= 331.;
  float backLight = 1. - smoothstep(-50.,490.,-p.y);
  float glow = .86-.27*middle+.34*exitLight+.32*release;
  float facet = .25 + .29*backLight + .18*abs(normal.x);
  tint = color.rgb * (glow * facet) + vec3(.013,.025,.065);
  tint = mix(tint,vec3(.043,.085,.15),deep*.24);
  tint += vec3(.027,.049,.08)*backLight;
  float cave = middle-exitLight;
  tint *= mix(vec3(1.),vec3(.70,.62,.94),cave);
  float lamp = .54+.46*sin(.0095*p.y+.006*tick+side*1.83);
  float slant = clamp(abs(normal.x)*1.13+normal.y*.46,0.,1.);
  glass.x = (.22+.78*slant*slant)*(.4+.60*lamp)*(1.-.52*deep)*(.92+.24*splinter);
  glass.y = cave;
  tint += vec3(.009,.062,.096)*glass.x;
  float facing = max(0.,normal.y-.38*side*normal.x);
  tint += vec3(.038,.092,.09) * facing * facing * (.28+.72*exitLight) * (.4+.6*backLight);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
}`
export const cliffFragment = /* glsl */ `
varying vec3 tint;
varying vec2 crystal;
varying vec2 glass;
uniform sampler2D frost;
void main(){
#ifdef FROST
  float vein = texture2D(frost,crystal).r;
  float trapped = texture2D(frost,crystal*1.42+vec2(.035,.012)*glass.x).r;
  float crack = smoothstep(.59,.83,vein);
  float frostEdge = smoothstep(.46,.69,trapped);
  vec3 col = tint*(.43+vein) + vec3(.065,.128,.155)*crack;
  vec3 scatter = mix(vec3(.08,.29,.33),vec3(.10,.14,.32),glass.y);
  col += scatter*glass.x*(.43+frostEdge*.42+crack*.72);
  col += vec3(.05,.12,.17)*glass.x*smoothstep(.16,.31,abs(vein-trapped));
#else
  vec3 col = tint;
#endif
  gl_FragColor=vec4(min(col,vec3(.20,.34,.47)),1.);
}`

export const mirrorVertex = /* glsl */ `
uniform float release, tick, middle, exitLight;
uniform vec2 drift;
varying vec3 tint, local;
varying float power;
void main(){
  local = position;
  vec3 p = (instanceMatrix * vec4(position,1.)).xyz;
  // The outage propagates outwards from the middle of the visible arc.
  float delay = .55*abs(instanceMatrix[3].x-240.-drift.x)/440.;
  power = 1.-smoothstep(delay,delay+.42,release);
  float angle = instanceMatrix[1].z;
  float reflection = smoothstep(.20,.51,angle);
  float shade = smoothstep(-120.,120.,instanceMatrix[3].x-235.+125.*sin(.0012*tick));
  float glint = (.68+.32*shade)*(1.-.31*(middle-exitLight));
  tint = (color.rgb*(.36+.21*angle)+vec3(.12,.08,.16)*reflection)*glint*(.38+.62*power);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
}`
export const mirrorFragment = /* glsl */ `
varying vec3 tint, local;
varying float power;
void main(){
  vec3 c = tint;
  if (local.z > 2.15) {
    vec2 pos = local.xy;
    float plane = pos.y + pos.x * .47;
    c *= .4 + .47 * smoothstep(-11.,10.,plane);
    c += vec3(.036,.027,.073) * power * (1.-smoothstep(0.,3.,abs(plane-3.)));
    c *= .58+.42*smoothstep(.12,1.,abs(mod(pos.x+4.,8.)-4.));
    c += vec3(.137,.105,.18) * power * (1.-smoothstep(.2,1.,abs(pos.x+21.)));
    float border = min(abs(abs(pos.x)-19.),abs(abs(pos.y)-12.+.048*pos.x));
    c += vec3(.067,.063,.086) * power * (1.-smoothstep(.08,1.,border));
  }
  gl_FragColor = vec4(min(c,vec3(.27,.23,.37)),1.);
}`
