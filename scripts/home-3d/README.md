# Homepage 3D islands

Source of the homepage hero: a floating archipelago with one islet per game round a
crystal core. Models are Python code for Blender 4.5; light, shadow and material detail
are rendered by Cycles and baked into one texture per islet, so the browser draws them
unlit (no lights, no shadow maps) in `home-3d/stage.js`.

| File | Role |
|---|---|
| `kit.py` | Primitives, materials, placement, animated-part tagging |
| `props.py` | Islets, plinths, foliage, roofs, rocks, clouds |
| `worlds_a.py` / `_b` / `_c` | Core, Star Fighter 2, Soulmate / Tavern, Journey / Garden, StackPop |
| `build.py` | Lighting, preview, hidden-face removal, unwrap, bake, GLB export |
| `bake_all.sh` | Bakes every islet |
| `pack.mjs` | Meshopt geometry pack + WebP textures for the site |
| `poster.mjs` | Photographs the running scene for the static poster and the share image |

```bash
# Look at one islet while modelling (about 10 s)
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build.py -- soul --preview /tmp/soul.png --spp 40
# Final bake of everything, then pack with a NEW version suffix
./bake_all.sh /tmp/islands 2048 192
node pack.mjs /tmp/islands ../../images/promo/home-3d/islands v2
```

- Images are cached for 30 days: never overwrite a published version. Bump the suffix and
  update the `geometry` / `atlas` paths in `index.html`.
- Faces the homepage camera can never see are removed (about ±30° around the front).
  Parts that turn further must be listed in `SPIN` in `worlds.py`.
- `with part("name", pivot):` exports a separate node that `stage.js` animates by name.
- After changing the scene, layout or camera, take new stills into a new directory
  (`node poster.mjs ../../images/promo/home-vN`) and update `index.html`: the poster fades
  straight into the live scene, so the two must match.
- `star` reads `starfighter2/art/blender/swift-v2.blend` (read-only) for the Swift.
- `pack.mjs` needs `starfighter2/node_modules` (meshoptimizer), `cwebp` and macOS `sips`.
