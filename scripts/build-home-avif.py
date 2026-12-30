#!/usr/bin/env python3
"""Encode the AVIF versions of the homepage art. Needs Pillow 11.3+.

    python3 scripts/build-home-avif.py                    covers, key art, Android banner, process art
    python3 scripts/build-home-avif.py --atlas DIR vN     3D island atlases from DIR/<world>.{png,webp}

The server uplink is about 2 Mbit/s, so 250 KB costs a visitor about a second. AVIF is
served first and the older WebP files stay as the fallback. Qualities were picked by
comparing crops at twice the display size; the pictures are shown at 2x density or more.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image

PROMO = Path(__file__).resolve().parent.parent / "images/promo"
OUT = PROMO / "home-v7"
COVERS = {"star-fighter-2": "home-v4", "soulmate": "home-v2", "wulin-tavern": "home-v2",
          "journey-ludo": "home-v2", "garden-match": "home-v2", "stackpop": "home-v2"}
STEPS = ("idea", "world", "prototype", "art-code", "playtest", "launch")
WORLDS = ("core", "star", "soul", "tavern", "journey", "garden", "stack")


def jobs():
    # source, target without extension, (width, height), AVIF quality, optional crop box, WebP too
    for name, folder in COVERS.items():
        for width, quality in ((480, 60), (768, 56)):
            yield PROMO / folder / f"{name}.jpg", OUT / f"{name}-{width}", (width, width * 2 // 3), quality, None, False
    for width, quality in ((800, 60), (1200, 58), (1600, 52)):
        yield PROMO / "home-v6/key-art.jpg", OUT / f"key-art-{width}", (width, width * 21 // 40), quality, None, False
    for width, quality in ((720, 58), (960, 54)):
        yield PROMO / "home-v6/key-art-square.jpg", OUT / f"key-art-square-{width}", (width, width), quality, None, False
    yield PROMO / "home-android/orbit-1600.webp", OUT / "android-orbit-1600", (1600, 500), 54, None, False
    yield PROMO / "home-android/phone-sf2-320.webp", OUT / "android-phone-320", (320, 694), 58, None, False
    sheet = OUT / "process-sheet.jpg"
    if sheet.exists():
        width, height = Image.open(sheet).size
        w, h = width // 3, height // 2
        for i, step in enumerate(STEPS):
            box = (i % 3 * w, i // 3 * h, i % 3 * w + w, i // 3 * h + h)
            yield sheet, OUT / f"process-{step}-720", (720, 540), 56, box, True


def atlas_jobs(folder, version):
    for world in WORLDS:
        source = next(p for p in (Path(folder) / f"{world}.png", Path(folder) / f"{world}.webp") if p.exists())
        for size, quality in ((1600, 52), (1024, 54)):
            yield source, PROMO / "home-3d/islands" / f"{world}-{version}-{size}", (size, size), quality, None, False


def encode(job):
    source, target, size, quality, box, webp = job
    image = Image.open(source).convert("RGB")
    if box:
        image = image.crop(box)
    image = image.resize(size, Image.LANCZOS)
    path = target.with_name(target.name + ".avif")
    image.save(path, quality=quality, speed=3)
    if webp:
        image.save(target.with_name(target.name + ".webp"), quality=78, method=6)
    return path.name, path.stat().st_size


def main():
    if len(sys.argv) == 4 and sys.argv[1] == "--atlas":
        todo = list(atlas_jobs(sys.argv[2], sys.argv[3]))
    elif len(sys.argv) == 1:
        todo = list(jobs())
    else:
        sys.exit(__doc__)
    OUT.mkdir(exist_ok=True)
    with ProcessPoolExecutor(4) as pool:
        for name, size in pool.map(encode, todo):
            print(f"{size / 1024:7.0f} KB  {name}")


if __name__ == "__main__":
    main()
