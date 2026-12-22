# Nightglass · Afterstrike

Eleven characterless attacks for Three.js and WebGL 2, with editable GLSL, synthesized stereo sound and 90 timed hit markers. Cast an attack in your own game or pause the offline viewer mid-strike and orbit the scene.

[Run the viewer](#run-the-viewer) · [Afterstrike III](#afterstrike-iii) · [Afterstrike II](#afterstrike-ii) · [Use an attack in a game](#use-an-attack-in-a-game) · [Build outputs](#build-outputs)

Select an attack name to open its source. The silent loops below come from the real-time renderer and contain bright flashes and camera movement.

## Afterstrike III

Five stages, 26 seconds and 69 gameplay markers. [Integration guide](docs/Afterstrike-III.md) · [GLSL](source/iii/fx/glsl) · [Sound](source/iii/fx/synth.mjs)

| Preview | Attack |
| :---: | --- |
| ![A bronze crown drops and splits wet stone](docs/previews/crownfall.webp) | **[Crownfall](source/iii/fx/crown.mjs)** · 5 s<br>Four chains pull the crown together. Its teeth punch into the rain court and cracks race out across the stone. |
| ![Three discs leave a zigzag trail of cobalt spikes](docs/previews/razor-noon.webp) | **[Razor Noon](source/iii/fx/razor.mjs)** · 5 s<br>Three discs skip across a salt flat. Cobalt spikes erupt along the trail of ink they leave behind. |
| ![A silver needle pulls a pink seam tight before it tears open](docs/previews/slipstitch.webp) | **[Slipstitch](source/iii/fx/slip.mjs)** · 4.25 s<br>A needle darts between tiles, pulling a pink thread taut. A green fracture runs back down the seam. |
| ![Crescent blades shear a stone bridge](docs/previews/split-second.webp) | **[Split Second](source/iii/fx/split.mjs)** · 5 s<br>Four crescent blades cross above a bridge. Each cut lifts a different section of the deck before the stone falls back. |
| ![A bronze bell rings twice, raises seven jets and sinks into the lake](docs/previews/afterbell.webp) | **[Afterbell](source/iii/fx/afterbell.mjs)** · 6.75 s<br>Two tolls send waves across the lake. Seven jets rise in sequence, then the bell plunges and the ripples settle. |

## Afterstrike II

The original six attacks share a courtyard and expose 21 gameplay markers. [Integration guide](docs/Integration.md) · [GLSL](source/fx/glsl) · [Sound](source/fx/synth.mjs)

| [Silk Reaver](source/fx/silk.mjs) | [Choir Rail](source/fx/rail.mjs) | [Paper Tempest](source/fx/paper.mjs) |
| :---: | :---: | :---: |
| ![Two red sweeps followed by a diagonal cleave](docs/previews/silk-reaver.webp) | ![A blue beam breaks through three gates](docs/previews/choir-rail.webp) | ![Folded cranes spiral inward and burst into violet sparks](docs/previews/paper-tempest.webp) |
| **[Fault Engine](source/fx/fault.mjs)** | **[Thorn Rush](source/fx/thorn.mjs)** | **[Star Manta](source/fx/manta.mjs)** |
| ![A molten cube locks together and slams into the floor](docs/previews/fault-engine.webp) | ![A thorn whip strikes three times and scatters red petals](docs/previews/thorn-rush.webp) | ![A manta made of stars dives into a breaking wave](docs/previews/star-manta.webp) |

## Run the viewer

Use Node.js 22.12 or newer and a WebGL 2 browser with hardware acceleration.

```sh
git clone https://github.com/kevintngo/nightglass-afterstrike.git
cd nightglass-afterstrike
npm ci
npm run build
```

Open **`dist/index.html`** directly in your browser. It works offline. Press **A** to play all five new attacks with sound, or use **II / III** in the top left to switch collections.

<details>
<summary>Viewer controls</summary>

| Action | Afterstrike III | Afterstrike II |
| --- | --- | --- |
| Select and cast | `1`–`5` or a thumbnail | `1`–`6` or a thumbnail |
| Recast | Click the scene or `Enter` | Click to aim or `Space` to center |
| Pause or resume | `Space` | `K` |
| Play the collection | `A` | `L` cycles through loop modes, including Play all |
| Step a frame at 24 fps | `,` and `.` | `,` and `.` |
| Jump through the timeline | `[` and `]` for accents | `[` and `]` for hits |
| Hide the level | `I` or **Isolate** | **Isolate** |

In both sets, drag to orbit, scroll to zoom and press `R` to recenter. Use `C` for scene controls, `M` for sound, `H` to hide the interface and `F` for full screen. In **II**, press `D` to toggle camera motion or choose **Compare** to see the gameplay and free cameras side by side.

</details>

## Use an attack in a game

Copy `dist/afterstrike-iii.mjs` into a project with `three@0.187.0`. Each module embeds its shaders and sound generator. Your game supplies the scene, camera and render loop.

```js
import { createPlayer } from './afterstrike-iii.mjs'

const attacks = createPlayer(scene, {
  onHit({ kind, position, radius }) {
    if (kind === 'plunge') applyHit(position, radius)
  }
})

attacks.warm('afterbell')
attacks.cast('afterbell', target, { scale: 0.8, yaw: Math.PI / 4 })
```

Pass a Three.js scene, a target vector and your hit handler. Call `attacks.update(deltaSeconds)` each tick and `attacks.dispose()` when unloading. This example runs silently. The [sound bank example](docs/Afterstrike-III.md#a-game-loop-with-sound) adds Web Audio.

| Collection | Standalone module | Local package import | Hit callback |
| --- | --- | --- | --- |
| [III](docs/Afterstrike-III.md) | `dist/afterstrike-iii.mjs` | `nightglass-afterstrike/iii` | `onHit` in world space |
| [II](docs/Integration.md) | `dist/afterstrike-ii.mjs` | `nightglass-afterstrike` | `onStrike` in parent space |

For a local package, run `npm pack` here and install the resulting `.tgz` in your project. The existing `/player`, `/synth` and `/glsl/*` imports still point to collection II.

## Build outputs

| Command | Result |
| --- | --- |
| `npm run build` | Repack the GLSL, build the offline viewer and both modules, and export `dist/contacts.json` (II) and `dist/contacts-iii.json` (III). |
| `npm run audio` | Write eleven individual 48 kHz stereo WAVs and the continuous `afterstrike-iii.wav` mix to `dist/sounds/`. |
| `npm test` | Build both collections and check shader packing, geometry, seeking, hit timing, pooling, disposal and sound. |

## License and media

[MIT](LICENSE) © 2026 Kevin Ngo. Keep the [Three.js MIT notice](docs/Three-LICENSE.txt) when distributing the viewer. Both notices are embedded in the HTML.

The kit runs without API keys, model calls or recorded audio. The Muse reference clips and the alternate ElevenLabs soundtrack used in the comparison video are separate from this repository.
