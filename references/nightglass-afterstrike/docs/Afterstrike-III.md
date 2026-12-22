# Afterstrike III integration

This guide covers the five attacks from Crownfall to Afterbell. For the six original attacks, see [Afterstrike II](Integration.md).

Run `npm ci` and `npm run build` at the repository root. Copy **`dist/afterstrike-iii.mjs`** beside your game source. It embeds the shaders and sound generator and imports only `three`. Supply `three@0.187.0` through your bundler or an import map.

For a local package, run `npm pack` at the repository root, install the resulting `.tgz` in the host project and replace `'./afterstrike-iii.mjs'` in the examples with `'nightglass-afterstrike/iii'`. The raw shaders are available under `nightglass-afterstrike/iii/glsl/*`.

The five effects are Three.js object hierarchies. The ground is the XZ plane, Y points up, angles are radians and playback uses seconds. The intended viewing angle is roughly 24 to 36 degrees above the ground. A span of about 15 scene units fits the default framing.

## One effect

```js
import { createAttack } from './afterstrike-iii.mjs'

const fx = createAttack('afterbell', { scale: 0.8, intensity: 1 })
scene.add(fx.root)
fx.root.position.set(3, 0, -1)
fx.root.rotation.y = Math.PI / 6
fx.seek(0)

function animateAttack(deltaSeconds) {
  fx.update(deltaSeconds)
  return fx.time < fx.spec.duration
}
```

Call `animateAttack` before rendering. Remove the effect with `fx.dispose()` when it finishes, or use `fx.seek(0)` to replay. `fx.seek(fx.spec.hero)` jumps to the featured pose. Both `seek` and `update` clamp to the clip. They return the same effect and never start audio. Update after moving the root so local lights and the waterline follow the transform.

Use a positive uniform scale. Place the root at the surface height. The supplied materials light themselves. For the showcase look, render to an HDR target and add bloom. The viewer also includes a separate art-directed environment, a camera track, a reflection pass, contact shadows and a display transform. An attack imported on its own leaves those choices to the host. Tiles in the showcase move with the strike. The portable version draws the cut over the host surface and leaves host meshes intact.

## A game loop with sound

This example assumes a Three.js scene and an existing render loop. Call `castBell` from a click or input event and `tick` once per simulation step.

```js
import { createPlayer, soundBank } from './afterstrike-iii.mjs'

const context = new AudioContext()
const bank = soundBank(context)
const events = []
const player = createPlayer(scene, {
  bank,
  maxActive: 4,
  poolLimit: 5,
  onHit(event) {
    events.push(event)
  }
})

const ready = player.warm('afterbell')

async function castBell(position) {
  await Promise.all([context.resume(), ready])
  return player.cast('afterbell', position, {
    yaw: Math.PI / 4,
    scale: 0.9,
    rate: 1,
    volume: 0.7
  })
}

function tick(deltaSeconds) {
  player.update(deltaSeconds)
  return events.splice(0)
}

function unload() {
  player.dispose()
  bank.dispose()
  return context.close()
}
```

A visual-only player is just `createPlayer(scene)`. You can also silence one cast with `{ sound: false }`. The bank accepts an existing audio context. For positional mixing pass an audio node from that context as the cast's `destination`. Reduce `volume` or route through a master bus for overlapping attacks. Keep game time and the audio clock running together. If your game pauses, suspend the context or resynchronize an active voice with `handle.seek(handle.time)` when resuming.

## Cast lifetime

- `player.warm(id, count = 1)` prepares geometry in the idle pool. With a bank attached, await it to finish preparing that sound. GPU programs compile on first render. Prime them in your loading scene if first-use latency matters.
- `player.cast(id, position, options)` places an attack in the parent’s local coordinates. Use a `Vector3` or an object with finite `x`, `y` and `z`. The default position is the parent origin. Options include `yaw`, `scale`, `rate`, `intensity`, `sound`, `volume`, `destination` and `onHit`. Playback speed affects both animation and audio pitch.
- The returned handle exposes `root`, `spec`, `time`, `active`, `seek(seconds)` and `stop()`. Seeking is silent for gameplay events and resynchronizes an attached sound. A stopped or completed root may be reused by another cast. Keep the handle only while active.
- `player.update(dt)` advances the active casts and dispatches every crossed marker, even when a long frame skips several. Use a finite, non-negative delta. `player.size` counts active casts. The default maximum is eight. Starting another cast at the limit replaces the oldest.
- `player.stopAll()` releases active casts back into the pool. `player.dispose()` frees the active and cached effects as well as their shared noise texture. The host owns its scene, renderer, audio bank and context.

## Timing and hits

`catalog` holds the five IDs, zero-based indices, durations, hero times, level names and timing accents. IDs and indices both work. The viewer's tick marks represent timing accents in the choreography. Use the separate gameplay markers below for hit detection.

| ID | Seconds | Marker count | Kinds |
| --- | ---: | ---: | --- |
| `crownfall` | 5 | 2 | impact, fracture |
| `razor-noon` | 5 | 30 | skip, tooth, break |
| `slipstitch` | 4.25 | 19 | feint, stitch, split |
| `split-second` | 5 | 7 | sever, collapse |
| `afterbell` | 6.75 | 11 | resonance, geyser, plunge, cleave |

`onHit(event, handle)` receives an ID, kind, local clip time, world-space `position` and scaled `radius`. A resonance event also carries `waveSpeed` in world units per clip second. Multiply it by `handle.time - event.time` to get the wavefront distance. Markers describe visual contacts. Your game decides which contacts deal damage and how to query collisions. A direct `createAttack` exposes `fx.markers` in local coordinates for custom simulation.

The build exports [the attack catalog](../source/iii/fx/catalog.mjs) and marker data to `dist/contacts-iii.json`. Each attack has an `id`, title, duration in `seconds` and an ordered `contacts` array. Each contact includes its nearest 24 fps frame and exact clip time in seconds, kind, local XYZ position and radius. Resonance contacts also include `waveSpeed`. Apply your own cast transform when using the JSON directly.

## Source and audio

Run `npm run build` after editing the [GLSL files](../source/iii/fx/glsl). The pack step expands the shader source tables. The [effect builder](../source/iii/fx/core.mjs) resolves quoted shader includes and supplies Three.js uniforms, attributes and instancing data. A port to another renderer must supply those bindings and replace the Three.js shader chunks.

The [synthesizer](../source/iii/fx/synth.mjs) exposes `synth(spec, sampleRate = 48000, seed = 2620921)`. It returns left and right `Float32Array` channels, including a 0.44-second effects tail. The browser bank prepares them in a worker where available. It fades each voice at the clip boundary. For software without Web Audio, `npm run audio` produces ready-to-use WAVs in `dist/sounds/`. Each attack has its own fade. The continuous `afterstrike-iii.wav` mix overlaps the tails between attacks.
