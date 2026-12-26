# Homepage v4 artwork

Created on 2026-12-25 when Star Fighter 2 replaced Star Fighter on the hub.
Promotional illustrations, not gameplay screenshots. New URLs avoid the
production server's 30-day image cache.

| Master | Size | Derived files |
| --- | --- | --- |
| `star-fighter-2.jpg` | 1536 x 1024 | 480 and 960 WebP |
| `studio-hero.jpg` | 1600 x 840 | 600, 1200 and 1600 WebP, `studio-share.jpg` (1200 x 630) |

The `studio-*` files were replaced on the same day by `../home-v5/`. They stay so that
links already shared keep their preview.

Rebuild the cover with `node scripts/build-home-images.cjs` (requires Sharp).

`studio-hero.jpg` is the v3 collage with only the top-left panel replaced. The new
panel art was masked in locally; the other five panels were not regenerated.

## Generation

OpenAI Images API, `gpt-image-2.6-sunburst`, high quality. References were cropped
from the game: the Swift (`starfighter2/docs/tech/swift-v2/hangar.png`), the gunship
(`gunship-v2/hangar-B.png`) and a combat frame (`m0-6/guide-2207.png`).

### Star Fighter 2 cover

```text
Create polished landscape 3:2 key art for a browser arcade space shooter card, matching the finish of premium painted game covers. It is a promotional illustration, not a screenshot.

References: image 1 is the hero fighter "Swift"; image 2 is the enemy gunship with its power core on an arm; image 3 is the in-game environment and scale. Ignore any circles, arrows, reticles and interface elements in the references.

Hero: preserve the Swift's design exactly. Compact silver-white swept delta fighter, long sharp center nose, long dark teal glass canopy, two upright angular engine nacelles with dark louvre vents, teal panels on the wings, exactly two round thrusters with turquoise flame. No blue armor, no extra side boosters, no central round reactor. Large, seen from behind and slightly above in a dynamic three-quarter bank, flying up toward the upper right, placed left of center, fully inside the frame with safe margins, about 50 percent of the image width.

Enemy: the violet armored gunship from image 2, upper right, smaller than the hero, with swept grey-lilac wing blades and its glowing magenta-violet octahedral power core held out on a side arm.

Action: three thin turquoise lock-on salvo beams leave the Swift and curve to hit the power core, which bursts in violet light and crystal shards. A few widely separated small orange-red enemy bullets. 

Setting: the ship races along a huge broken orbital ring station, dark slate-blue dock segments with small teal lights receding in perspective, one segment snapped with drifting debris. A blue Earth-like planet limb glows behind. Deep navy space, sparse stars.

Style: crisp stylized 3D render with painterly detail, clean faceted surfaces, strong rim light, cinematic contrast, turquoise and silver against navy with violet accents. Clear silhouettes, readable at 380 pixels wide.

No text, letters, numbers, logos, HUD, reticle circles, borders, watermark or people.
```

### Collage panel

References: the finished cover and the Swift.

```text
Recompose image 1 into a square 1:1 key art panel with the same ship, enemy, world, lighting and rendering style. It will be cropped into a comic-style collage panel.

Keep the silver-white Swift fighter exactly as designed in images 1 and 2: long sharp nose, dark teal glass canopy, two angular nacelles with dark louvres, teal wing panels, exactly two turquoise thrusters. It flies up toward the upper right. Its whole body sits in the left and center: ship center at about 38 percent from the left and 54 percent from the top, ship width about 68 percent of the image, nothing cut off.

The violet gunship is small, at the right edge area, centered about 84 percent from the left and 40 percent from the top. Its glowing violet octahedral core is on the arm just left of it, about 70 percent from the left and 38 percent from the top, bursting into crystal shards where three thin turquoise beams from the Swift hit it.

The top 28 percent of the right half must be plain near-black space with only a few faint stars, no objects. The bottom right corner is only planet and dark space. The broken orbital ring station arcs across the upper left and behind the ship, and the blue planet limb glows in the lower right.

No text, letters, logos, HUD, reticles, borders or watermark.
```
