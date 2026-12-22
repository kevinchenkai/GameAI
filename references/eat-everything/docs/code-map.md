# Where to change the game

| File | Purpose |
| --- | --- |
| `src/adventure.js`, `src/expansion.js` | Characters, powers, maps, chase paths and item layout |
| `src/progress.js` | XP, ranks, achievements, character and island unlocks and save migration |
| `src/island.js` | Gameplay, town layout, collisions, movement, growth and XP |
| `src/world.js`, `src/terrain.js`, `src/expansion-terrain.js`, `src/coast.js` | Camera, islands, lighting, particles and finale |
| `src/creature.js` | Monster geometry, costumes, gaze, legs and bite poses |
| `src/models.js`, `src/wild-models.js`, `src/expansion-models.js`, `src/mesh.js` | Procedural food, buildings, cars, scenery and model batching |
| `src/game.js` | Controls, interface, saves and game clock |
| `src/choices.js`, `src/gallery.js` | Level and character menus, portraits and rewards |
| `src/index.html`, `src/game.css`, `src/title.js` | Layout, illustrations and lettering |
| `src/effects.js` | Original tap, bite, movement and reward sounds generated offline in memory |
| `src/sound.js` | Web Audio playback, sample caching, mute and combo volume control |

| `src/harbor.js`, `src/christmas-models.js` | Boats, seasonal scenery and props |
| `src/analytics.js`, `receiver/catalog.js`, `receiver/api/counts.js` | Optional counts, allowed labels and server handling |
| `src/legal.js`, `web-pages.mjs` | Offline policies and static website pages |
| `ios/EatEverything/` | Native app lifecycle, save bridge, haptics and WebKit container |

For a first change, edit the timer for Snack City in `src/adventure.js`, reload the development server and play a round. If the change is intentional, check the timer tests and update the [player guide](playing.md). Rebuild the offline HTML before sending a patch.
