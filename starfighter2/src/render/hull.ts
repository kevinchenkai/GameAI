import { CanvasTexture, MeshStandardMaterial, Vector4 } from 'three'

// Linear grey values multiply baked vertex colours. A single mipmapped tile carries
// the bevels and service hatches down to phone size, including on instanced rails.
export function hullFinish() {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 128
  const ctx = sheet.getContext('2d')!
  const rect = (x: number, y: number, w: number, h: number, grey: number) => {
    ctx.fillStyle = 'rgb(' + grey + ',' + grey + ',' + grey + ')'
    ctx.fillRect(x, y, w, h)
  }
  rect(0, 0, 128, 128, 52)
  function plate(x: number, y: number, w: number, h: number, base: number) {
    rect(x, y, w, h, 97)
    rect(x, y, w - 2, h - 2, 252)
    rect(x + 2, y + 2, w - 4, h - 4, base)
    rect(x + 3, y + 4, w - 6, 2, base - 26)
    rect(x + 4, y + 9, 2, h - 16, base + 30)
  }
  plate(1, 1, 126, 126, 206)
  plate(10, 8, 75, 78, 178)
  plate(10, 87, 75, 34, 220)
  plate(86, 8, 33, 113, 160)
  rect(92, 18, 19, 89, 59)
  for (let i = 0; i < 10; i++) rect(93, 20 + i * 9, 17, 4, 188)
  for (const y of [17, 69]) for (const x of [17, 70]) rect(x, y, 6, 6, 87)
  rect(22, 33, 53, 32, 162)
  rect(24, 36, 49, 26, 195)
  rect(28, 43, 18, 5, 103)
  for (let i = 0; i < 4; i++) rect(31 + i * 11, 95, 6, 16, 119)
  // Scored metal at the panel seams. Mipmaps filter out small marks at distance.
  for (let i = 0; i < 42; i++) rect(4 + (i*37)%114, 2 + (i*17)%124, 1 + i%6, 1, i%3 ? 142 : 231)
  const map = new CanvasTexture(sheet)
  const flash = { value: new Vector4() }
  function coat(m: MeshStandardMaterial) {
    m.map = map
    m.roughness = 0.56
    m.metalness = 0.3
    m.onBeforeCompile = (shader) => {
      shader.uniforms.deckFlash = flash
      shader.vertexShader =
        'uniform vec4 deckFlash; varying vec2 reflection;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
        vec3 df=(mvPosition.xyz-deckFlash.xyz)/490.;
        float weight=max(0.,1.-dot(df,df));
        float incidence=max(0.,dot(transformedNormal,normalize(-df+vec3(.001))));
        reflection.x=deckFlash.w*weight*weight*(.34+incidence);
        reflection.y=clamp(.35+.65*dot(transformedNormal,vec3(-.68,.38,.63)),0.,1.);`,
        )
      shader.fragmentShader =
        'varying vec2 reflection;\n' +
        shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + .19 - .36*texture2D(map, vMapUv).r, .22, .88);`,
        ).replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
        // Cool skylight on the rim of the deck, local reflected light from a breakup.
        totalEmissiveRadiance+=vec3(.22,.56,.78)*diffuseColor.rgb*reflection.y;
        totalEmissiveRadiance+=vec3(.122,.105,.37)*reflection.x*(.24+diffuseColor.rgb*2.);`,
        )
    }
  }
  return { coat, flash }
}
