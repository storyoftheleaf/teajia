#!/usr/bin/env python3
"""Write the small copy of every shop photo that has none yet.

The shop's rows and squares and a tea page's little photos show a photo at a few
hundred pixels, and the full 1200 px one is about 300 KB. Each photo in
public/photos/shop-teas/ gets a 480 px copy of the same name in its 480/ folder,
which src/lib/smallShopPhoto.ts points to. The large photo stays full size.

    python3 scripts/shop-photo-small.py          # only the missing ones
    python3 scripts/shop-photo-small.py --all    # every one again
"""
import sys
from pathlib import Path

from PIL import Image

PHOTOS = Path(__file__).resolve().parent.parent / "public/photos/shop-teas"
SIZE = 480


def main() -> None:
    small = PHOTOS / str(SIZE)
    small.mkdir(exist_ok=True)
    for photo in sorted(PHOTOS.glob("*.webp")):
        copy = small / photo.name
        if copy.exists() and "--all" not in sys.argv:
            continue
        with Image.open(photo) as image:
            image.thumbnail((SIZE, SIZE), Image.Resampling.LANCZOS)
            image.save(copy, "WEBP", quality=80, method=6)
        print(f"{photo.name}: {photo.stat().st_size // 1024} KB -> {copy.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
