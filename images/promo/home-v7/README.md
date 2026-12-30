# Homepage v7: AVIF set and process art

Created on 2026-12-29 to cut the homepage download without a visible loss.
Encoded by `scripts/build-home-avif.py`; qualities and sources are listed there.

| Files | Source | Fallback |
| --- | --- | --- |
| `<game>-{480,768}.avif` | cover masters in `../home-v2/`, `../home-v4/` | their WebP files |
| `key-art-*.avif` | masters in `../home-v6/` | `../home-v6/*.webp` |
| `android-*.avif` | `../home-android/` | `../home-android/*.webp` |
| `process-<step>-720.{avif,webp}` | `process-sheet.jpg`, 2304 x 1152, six 4:3 cells | WebP next to it |

The process art has no text, so both languages share it and the page sets the words.
Images are cached for 30 days: put new versions in a new directory.

## Process sheet

OpenAI Images API, `gpt-image-2.6-sunburst`, high quality. References: the previous
`../home-v3/creation-flow-en.jpg`, `../home-v6/key-art.jpg` and four covers.

```text
Create a sprite sheet of SIX separate illustrations for the "how we make our games" section of a dark game studio website. Exact grid: 3 columns by 2 rows, six equal cells of 4:3, no gutters, no frames, no borders. The sheet will be cut along the grid lines, so nothing may cross from one cell into another.

Every cell: one richly detailed miniature 3D diorama, centered, filling about 78 percent of the cell, with clear margin on all four sides. Same three-quarter camera height, same scale, same soft studio key light from the upper left in all cells. Background in every cell is the same smooth dark charcoal, hex 15181A, with one soft pool of coloured light behind the diorama and a soft contact shadow. Premium tactile toy-like materials, cinematic, vivid colour, crisp, readable at 180 pixels wide. Bold simple silhouettes, few tiny props.

Image 1 shows the old infographic whose subjects this replaces. Images 2 to 6 are the studio's games; reuse their look.

Top row, left to right:
1. Idea, warm yellow light: an open sketchbook with a pencil drawing of a small starfighter, the drawing lifting off the page and turning into a real glowing little ship, a lit bulb and pencils beside it.
2. World, amber light: a cutaway wuxia tavern on a small rocky island with curved tiled roof, red lanterns, a tiny swordsman at the table, a blossoming tree.
3. Prototype, mint light: a simple playable board of plain rounded wooden blocks and coloured tokens on a table, a hand placing one block, a rough grey ship model made of plain cubes.
Bottom row, left to right:
4. Art and code, cyan light: a small desk with a monitor showing abstract coloured code lines without letters, a pen tablet, paint swatches, a finished silver teal starfighter model half painted.
5. Playtest, coral light: two hands holding a phone showing a bright match-three garden board with flowers and leaves, the golden puppy peeking excitedly over the top edge of the phone.
6. Launch and grow, green light: a silver teal rocket ship lifting off from a flowering garden planter with a bright flame and soft smoke, sprouts and pink flowers growing around it.

Absolutely no text, letters, numbers, Chinese characters, logos, arrows, labels, interface or watermark anywhere, including on signs, screens, books and mugs.
```
