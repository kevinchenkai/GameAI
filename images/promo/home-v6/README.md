# Homepage v6 key art

Created on 2026-12-29: the six-game collage redrawn for more impact, with heroes breaking
out of their panels. Promotional illustrations, not gameplay screenshots.

| Master | Size | Derived files |
| --- | --- | --- |
| `key-art.jpg` | 1920 x 1008 | `key-art-{1200,1800}.webp` (600 px and wider), `studio-share.jpg` (1200 x 630) |
| `key-art-square.jpg` | 1440 x 1440 | `key-art-square-{720,1080}.webp` (below 600 px) |

Both carry their own title, so the page shows its text title only over the live 3D scene.
In the square version the top right corner stays black for the 3D switch.
Images are cached for 30 days: put new versions in a new directory.

## Generation

OpenAI Images API, `gpt-image-2.6-sunburst`, high quality. References: the six covers
(`../home-v4/star-fighter-2.jpg` and the other five in `../home-v2/`); the square version
also used the finished wide one. Resized locally with Pillow, nothing retouched.

### Wide

```text
Create blockbuster key art for the homepage banner of "Codex Games", an independent browser game studio with six games. It must hit hard at first glance: extreme depth, dramatic foreshortening, characters lunging out of their frames toward the viewer, cinematic rim light, saturated color, high contrast. Premium AAA mobile game splash quality, crisp finish, not flat, not a neat grid.

The six reference images are the six game covers. Keep each game's characters, designs, colors and rendering style recognisable, but redraw them in new, far more dynamic poses:
1. Space shooter: the silver-white swept fighter with teal panels, dark teal canopy and exactly two turquoise thrusters, blasting straight out toward the viewer with its sharp nose huge in the foreground, turquoise beams and violet crystal explosion behind, dark navy space.
2. AI companion: the photorealistic dark-haired adult woman from the reference, same face, wearing a modest black sequined halter top, warm evening room light. She leans toward the viewer with a captivating warm smile and one hand reaching out, wind in her hair.
3. Wuxia tavern: the chibi swordsman with high black ponytail leaping out with sword drawn, the red-bearded brawler roaring with laughter and raising a wine cup, wine splashing, red lanterns, sparks.
4. Journey board game: the monkey king with golden headband diving at the viewer, swinging his red and gold staff in extreme perspective, a giant white die tumbling beside him; the cheerful pig companion and the serene monk behind on clouds.
5. Garden match-3: the golden puppy with floppy ears jumping at the viewer, paws forward, joyful open mouth, glossy pink flowers, a blue water drop and green leaves bursting around it, sunlit garden.
6. Tile puzzle: glossy white mahjong-like tiles with pink paw, yellow bell, blue watering can and green grass icons exploding outward toward the viewer, sky blue and pink background.

Panels are separated by thick clean black diagonal borders like an action comic page. Every hero breaks over its own border, overlapping the black line in front, but no hero covers another game's face or main subject. All six games are clearly separate and similarly important. Each face is complete, well drawn and unobstructed, with correct hands.

Text: exactly two lines and nothing else. "Codex Games" in huge heavy white bold sans-serif letters, perfectly spelled, and directly beneath it "AI NATIVE GAME STUDIO" in small, clean, widely spaced white capitals. Text sits on a solid black shape, fully legible, with no character covering any letter. No other letters or words anywhere, no logos, no interface, no watermark, no outer border.

Composition, wide 40:21 banner: the title sits at the top centre on a slanted black banner, about 45 percent of the image width. Below it two rows of steeply slanted panels: top row fighter, woman, tavern; bottom row monkey king (widest), puppy, tiles. Heroes are very large and cropped close, their fists, paws, weapons and the fighter nose thrust far beyond the panel borders toward the viewer.
```

### Square

```text
Reference image 1 is the finished wide key art. Recompose it as a square 1:1 key art for phones, same six heroes, same poses, faces, costumes, rendering, lighting, saturated color and explosive energy. Images 2 to 7 are the original game covers for character accuracy.

Layout: a black band across the top 14 percent holds the title, placed at the left: "Codex Games" in the same huge heavy white bold sans-serif letters, about 66 percent of the image width, starting near the left edge, with "AI NATIVE GAME STUDIO" in small widely spaced white capitals directly beneath it. The top right corner, the last 24 percent of the width inside that band, stays plain black and empty.

Below it, six equally important panels in three rows of two, separated by thick clean black steeply slanted borders like an action comic page: row 1 the silver-white teal fighter with its huge sharp nose thrusting at the viewer, and the smiling dark-haired woman reaching out one hand; row 2 the monkey king thrusting his red and gold staff at the viewer with a big die, pig and monk small behind, and the ponytailed swordsman lunging with his blade, red-bearded brawler laughing behind; row 3 the golden puppy leaping paws first among glossy pink flowers and a blue drop, and the white tiles with pink paw, yellow bell and green grass flying at the viewer.

Heroes are large, cropped close, readable at 358 pixels wide, and break over their own panel borders toward the viewer. No hero covers another hero's face. Every face complete and unobstructed, hands anatomically correct with five fingers.

No text other than those two title lines, no logos, no interface, no watermark, no outer border.
```
