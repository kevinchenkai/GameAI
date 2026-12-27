// Offline sky plates for the H2 trial. Node + cwebp, no external images.
// Each pixel samples the continuous field, so changes of scale retain the same sky.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const { abs, hypot, sin, cos, max, min, exp, floor, atan2, sqrt, pow } = Math
const sat = x => max(0, min(1, x))
let seed = 62314
function rnd() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
const table = Float32Array.from({ length: 65536 }, rnd)
function noise(x, y) {
  const i = floor(x), j = floor(y)
  const a = (i & 255) + ((j & 255) << 8), b = ((i + 1) & 255) + ((j & 255) << 8)
  x -= i; y -= j
  x *= x * (3 - 2 * x); y *= y * (3 - 2 * y)
  return (1 - y) * ((1 - x) * table[a] + x * table[b]) +
    y * ((1 - x) * table[(a + 256) & 65535] + x * table[(b + 256) & 65535])
}
function cloud(x, y, n = 7) {
  let sum = 0, weight = .48
  for (let i = 0; i < n; i++) {
    sum += weight * noise(x, y)
    const u = 1.72 * x + 1.14 * y
    y = 1.72 * y - 1.14 * x + 17; x = u + 42
    weight *= .54
  }
  return sum
}
const bell = x => exp(-x * x)
function sky(x, y, ice) {
  const u = x / 180, v = y / 180
  const f = cloud(u + 4, v)
  const c = cloud(u + 8, v + f * 1.35)
  const w = c + cloud(u + c, 1.6 * v + f + 35) * .34
  const band = bell((y + x * (ice ? .69 : -.55) + f * 155 - (ice ? 290 : 630)) / 160)
  const gas = (pow(w, 3) + .4 * w) * (.26 + band * .72 + .26 * cos(y / 163))
  const dust = pow(sat(c * 1.3 - .2), 4) * band
  const grain = (rnd() - .5) * 3
  let r = 4 + grain, g = 7 + grain, b = 18 + grain
  const light = (t, R, G, B) => { r += R*t; g += G*t; b += B*t }
  if (ice) {
    light(gas, 13, 37, 58)
    light(dust, 30, 52, 63)
    // High-latitude curtains converge on the illuminated limb.
    const k = x + 94 * sin(y / 128) + y * .76 + 42 * f
    const curtain = (.5 + noise(k / 40, v) + .32 * noise(k / 3, v)) * bell((y - 36) / 222)
    light(curtain * (bell((k - 141) / 25) + .6 * bell((k - 185) / 8)), 2, 21, 24)
    const dx = x - 321, dy = y + 49, d = hypot(dx, dy), h = d - 118
    const side = sat((-.88 * dx + .5 * dy) / max(1, d))
    if (h < 0) {
      const nz = sqrt(1 - (d/118)**2)
      const streak = cloud(u * 6.3 + nz, v * 16 + nz * 2 + c * 2)
      const land = cloud(u * 3 + c + nz, v * 5 + nz * 2)
      const shade = (.1 + .88 * side) * (.48 + (1 - nz) * .52)
      r = 5 + grain; g = 11 + grain; b = 26 + grain
      light(shade * (.45 + .9 * streak + land * .72), 24, 51, 78)
      light(sat(streak * 2 - 1) * side, 45, 58, 66)
    }
    light(side * (exp(-abs(h) / 22) + .62 * exp(-abs(h) / 3.8) + .48 * bell(h / 1.2)), 48, 67, 72)
    // A shallow, tilted debris belt disappearing behind the moon.
    const orbit = hypot(dx * .95 - dy * .31, (dy * .95 + dx * .31) * 5.8)
    if (dy + dx * .33 > 0 || h > 0) {
      const grains = noise(orbit * .68, u)
      light((.36 + grains) * (.54 * bell((orbit - 181) / 16) +
        bell((orbit - 163) / 2) + bell((orbit - 207) / 3)), 24, 36, 48)
    }
    // Fine, distant layers at the floor of the rift.
    const a = x - 210 + 82 * sin(.006*y) + 75*(c-.5)
    light((.15 + f) * bell((abs(a) - 157) / 68) * sat((y - 70) / 120), 12, 28, 46)
  } else {
    light(gas, 40, 16, 58)
    light(dust, 55, 42, 74)
    const dx = x - 240, dy = y + 44, d = hypot(dx, dy)
    const h = d - 121, a = atan2(dy, dx)
    const ca = cos(a), sa = sin(a)
    const flare = .64 + .36*sin(3*a-.6) + .15*sin(a*7)
    if (h > 0) {
      const k = cloud(ca * 6 + h/170, sa * 6 + h/320)
      const ray = cloud(40*ca + k, 40*sa + h / 115)
      const length = 22 + 52 * flare + ray * 30
      light((.43 + ray) * exp(-h / length), 65, 29, 95)
      light((.18 + k) * exp(-h / 22), 54, 12, 35)
      light(pow(ray, 3) * exp(-h / 125) * flare, 123, 94, 108)
      // Wispy loops of plasma above the photosphere.
      for (const [cx,cy,sz] of [[120,36,29],[-85,90,23],[-116,-28,39],[65,106,15]]) {
        const arc = hypot(dx-cx,dy-cy) + 18*(k-.5)
        light((.6+ray)*(.46*bell((arc-sz)/3)+.23*bell((arc-sz*.72)/1.6)), 90, 44, 96)
      }
    } else {
      r = 7 + 8*f + grain; g = 6 + 7*c + grain; b = 21 + 14*w + grain
      light(exp(h / 11) * flare, 30, 11, 42)
    }
    light((.61 + .22*flare + .21*noise(12*ca,12*sa)) *
      (exp(-abs(h)/3.6) + .65*bell(h/1.4)), 101, 84, 112)
    light(bell((h-1)/13)*bell((a-.66)/.27), 55, 47, 63)
    // Distant horizon in the lower bleed, dim under the playfield.
    const horizon = hypot(x + 95, y - 1375) - 635
    if (horizon < 0) {r *= .32; g *= .5; b *= .62}
    light(exp(-abs(horizon)/20) * (.25+f), 34, 26, 58)
    light(exp(-abs(horizon)/2) * (.25+f), 44, 34, 60)
  }
  return [r,g,b]
}

for (const ice of [true,false]) {
  const width = 1200, height = 2160
  const pixels = new Uint8ClampedArray(width * height * 3)
  for (let j=0;j<height;j++) for (let i=0;i<width;i++) {
    const color = sky(i/1.5 - 160, j/1.5 - 360, ice)
    pixels.set(color, (j*width+i)*3)
  }
  for (let i=0;i<5400;i++) {
    const x = floor(rnd()*width), y = floor(rnd()*height)
    if (hypot(x/1.5-160-(ice?321:240), y/1.5-360+(ice?49:44))<123) continue
    const glow = 14 + 94 * pow(rnd(), 4)
    for (let j=-2;j<=2;j++) for (let k=-2;k<=2;k++) {
      const intensity = glow * bell(hypot(j,k) / (.51 + glow / 235))
      const start = 3*((y+j)*width+x+k)
      for (let s=0;s<3;s++) pixels[start+s] += intensity * (.66+.17*s)
    }
  }
  const path = fileURLToPath(new URL('../../src/assets/'+(ice?'rift':'umbra')+'-sky.webp', import.meta.url))
  execFileSync('cwebp',['-quiet','-q','91','-m','5','-o',path,'--','-'],{
    input: Buffer.concat([Buffer.from('P6\n'+width+' '+height+'\n255\n'),Buffer.from(pixels)]) })
  console.log(path)
}

// Single-channel microfractures, sampled in local space on the rift surfaces.
const size = 512
const grains = new Uint8ClampedArray(size*size*3)
function cracks(x, y) {
  const ix=floor(x), iy=floor(y)
  let first=100, second=100
  for (let i=ix-1;i<=ix+1;i++) for (let j=iy-1;j<=iy+1;j++) {
    const dx = x-i-noise(i,j), dy = y-j-noise(i+143,j)
    const d = dx*dx+dy*dy
    if (d < first) { second=first; first=d }
    else if (d < second) second=d
  }
  return bell(47*(sqrt(second)-sqrt(first)))
}
for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
  const x=i/48, y=j/72
  const v=cloud(x,y), a=x+y*.3+.3*v, b=y+v*.17
  const structure=cloud(4*a,b)
  const seam=cracks(a,b)*v+cracks(a*2.2,b*2.2)*.22
  const n=3*(j*size+i)
  grains.fill(22 + 109*structure + 74*v + 100*seam + 38*noise(19*a,b),n,n+3)
}
execFileSync('cwebp',['-quiet','-q','88','-o',fileURLToPath(new URL('../../src/assets/frost.webp',import.meta.url)),'--','-'],
  {input:Buffer.concat([Buffer.from('P6\n512 512\n255\n'),Buffer.from(grains)])})
