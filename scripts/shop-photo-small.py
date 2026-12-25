#!/usr/bin/env python3
"""Write the small copies of the site's own photos that have none yet.

A row, a square or a disc shows a photo at a few hundred pixels or fewer, and
the full one is 100 to 400 KB. Each folder below gets copies of the same name in
a folder named for their longest side (for a tea space, their width, which is
what a srcSet names), which src/lib/smallShopPhoto.ts points to. The large photo
stays full size.

    python3 scripts/shop-photo-small.py          # only the missing ones
    python3 scripts/shop-photo-small.py --all    # every one again
"""
import sys
from pathlib import Path

from PIL import Image

PHOTOS = Path(__file__).resolve().parent.parent / "public/photos"
COPIES = {
    "shop-teas": (640, 240),
    "pour-leaves": (240,),
    "tea-spaces": (1000, 640),
}
BY_WIDTH = {"tea-spaces"}


def write_copy(photo: Path, size: int) -> None:
    copy = photo.parent / str(size) / photo.name
    if copy.exists() and "--all" not in sys.argv:
        return
    copy.parent.mkdir(exist_ok=True)
    with Image.open(photo) as image:
        by_width = photo.parent.name in BY_WIDTH
        small = (image.width if by_width else max(image.size)) > size
        if small:
            image.thumbnail((size, image.height if by_width else size), Image.Resampling.LANCZOS)
            image.save(copy, quality=80, icc_profile=image.info.get("icc_profile"), **({"method": 6} if copy.suffix == ".webp" else {}))
    if not small or copy.stat().st_size > photo.stat().st_size:
        copy.write_bytes(photo.read_bytes())
    print(f"{photo.parent.name}/{photo.name} at {size}: {photo.stat().st_size // 1024} KB -> {copy.stat().st_size // 1024} KB")


def main() -> None:
    for folder, sizes in COPIES.items():
        for photo in sorted((PHOTOS / folder).iterdir()):
            # A tea space photo's name-sm.webp is already its own small copy.
            if photo.suffix not in (".webp", ".jpg") or photo.stem.endswith("-sm"):
                continue
            for size in sizes:
                write_copy(photo, size)


if __name__ == "__main__":
    main()
