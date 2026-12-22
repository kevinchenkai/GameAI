# Afterstrike II integration

This guide covers the six original attacks from Silk Reaver to Star Manta. For the five newer attacks, see [Afterstrike III](Afterstrike-III.md).

Use Three.js `0.187.0` with a Y-up scene and a local XZ ground plane. One unit means the same distance in the meshes and hit radii. The viewer uses WebGL 2 and linear HDR rendering.

## Bring in the effects

Run `npm ci` at the repository root to generate `source/fx/shaders.mjs`. Your host project needs `three@0.187.0`. Choose one of these ways to bring in the effects.

- **Single module.** Run `npm run build` and copy `dist/afterstrike-ii.mjs` into your game. Import `catalog`, `createAttack`, `createPlayer` and `synth` from that single file.
- **Editable source.** Copy the full [`source/fx` directory](../source/fx), including the generated `shaders.mjs`. The examples below use this layout.
- **Local package.** Run `npm pack` here, install the resulting `.tgz` in your project and import from `nightglass-afterstrike`. The original `nightglass-afterstrike/player`, `nightglass-afterstrike/synth` and `nightglass-afterstrike/glsl/*` paths are also available.

| ID | Contacts | Final hit at normal speed | Final offset (X, Z) |
| --- | ---: | ---: | ---: |
| `silk-reaver` | 3 | 2.833 s | (0, 0) |
| `choir-rail` | 4 | 2.542 s | (3.38, −2.32) |
| `paper-tempest` | 7 | 3.167 s | (0, 0) |
| `fault-engine` | 1 | 2.500 s | (0, 0) |
| `thorn-rush` | 4 | 3.333 s | (2.66, −0.39) |
| `star-manta` | 2 | 2.750 s | (0, 0) |

## Game loop

The player pools effect instances and supports simultaneous casts. This example places the **last** hit of Choir Rail at a target in the parent group's coordinate space.

```js
import { Vector3 } from 'three'
import { catalog } from './source/fx/index.mjs'
import { createPlayer } from './source/fx/player.mjs'

export function installRail(parent, applyHit, audioContext = null) {
  const player = createPlayer(parent, { audioContext, voices: 4 })
  const id = 'choir-rail'
  const last = catalog.find(attack => attack.id === id).hits.at(-1)
  const up = new Vector3(0, 1, 0)
  player.warm(id)

  function fire(target, yaw = 0, scale = 0.8) {
    const offset = new Vector3(last.x, 0, last.z)
      .multiplyScalar(scale)
      .applyAxisAngle(up, yaw)

    return player.cast(id, target.clone().sub(offset), {
      yaw,
      scale,
      duration: 2.5,
      intensity: 1,
      volume: 0.65,
      onStrike: applyHit
    })
  }

  return {
    fire,
    update: deltaSeconds => player.update(deltaSeconds),
    dispose: () => player.dispose()
  }
}
```

- Warm effects during loading. `warm(id)` allocates one instance and, if audio is enabled, synthesizes its sound synchronously. The oldest active cast stops when the voice limit is reached.
- `cast(id, origin, options)` places the attack at its origin. Yaw is in radians around +Y. Scale is uniform. The optional `tint` accepts a Three.js color value. The handle exposes `playing`, `impactAfter` in seconds and `stop()`.
- Call `update(deltaSeconds)` once per simulation tick. A five-second cast shortened to 2.5 seconds reaches every hit twice as fast and doubles the audio playback rate.
- `onStrike` fires for each crossed marker in order, even if several fall in a single tick. It receives `id`, zero-based `index`, `kind`, `final`, elapsed `time`, `position` and `radius`. `onImpact(position, id)` runs once on the final hit.
- Positions and radii include the cast transform. Convert them from the parent's space if your collision system uses world coordinates. The host decides targeting, collision and damage.
- Pass an optional Web Audio context and resume it from a user gesture. To route effects to a mixer, pass `destination` alongside `audioContext`. Web Audio keeps running if the simulation pauses. For time scrubbing or variable game speed, use the direct API and your own audio clock.

See [the catalog](../source/fx/catalog.mjs) for the original timings. `npm run build` writes `dist/contacts.json` with local positions, radii, seconds and frame numbers at 24 fps.

## Direct control

```js
import { createAttack } from './source/fx/index.mjs'

const fx = createAttack('star-manta', {
  seed: 42,
  scale: 0.8,
  intensity: 1,
  tint: 0xffffff
})
scene.add(fx.root)
fx.root.position.set(3, 0, -1)
fx.seek(0.25)
```

Drive the effect with `fx.seek(elapsedSeconds)` or `fx.update(deltaSeconds)`. The root is hidden at 0 and 5 seconds. A fixed seed and time reproduce the same pose, so you can scrub backward. `fx.dispose()` removes the group and releases its materials and geometry.

## Rendering and porting

The attack shaders use procedural meshes, instanced attributes and uniforms. The courtyard, reflections and postprocessing live separately in [the viewer stage](../source/stage).

1. Render linear HDR colors to a floating-point target with depth. Apply bloom, highlight rolloff and output color conversion once. [The viewer pipeline](../source/stage/pipeline.mjs) shows the complete pass order.
2. For local lighting, read the six `fx.lights` entries. Each `p.xyz` gives a local position, `p.w` is the radius and `c` is linear RGB intensity. Transform the positions and scale the radii for your lighting system. Zero intensity disables a light.
3. Edit [the GLSL files](../source/fx/glsl) and run `npm run build`. The packer embeds the source strings for use without a shader loader. [The material factory](../source/fx/core.mjs) prepends `shared.glsl` and expands quoted includes.
4. For other engines, reproduce the mesh attributes, uniforms, transform conventions, blending and depth modes. Start with the material factory and [particle emitter](../source/fx/emitter.mjs). The local ground and water line both sit at Y = 0.

## Sound

`synth(spec, 48000)` in [synth.mjs](../source/fx/synth.mjs) takes a catalog entry and returns two `Float32Array` channels of 240,000 samples each. The generator uses oscillators, filtered noise, grains, delays and feedback. `npm run audio` exports the same sounds as signed 16-bit stereo PCM in `dist/sounds/` alongside the other collection’s audio. For overlapping casts, set gain and limiting on your game's audio bus.

## Redistribution

Keep the [MIT notice](../LICENSE) with copies or substantial portions of the kit. The standalone viewer embeds both that notice and the [Three.js notice](Three-LICENSE.txt).
