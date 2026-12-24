#!/usr/bin/env python3
"""Crop a tea photo for the shop the way every shop photo is cropped.

Adrian (2026-12-23): the Bingdao red's photos were "cropped in too much" and
"the circle is not exactly in the center". A crop judged by eye drifts, so the
bowl or cup is found by the machine and the square is laid around it:

- bowl / cup: the rim circle is found, the square is centred on it and is
  1 / FILL of its diameter, so the rim fills the same share of the frame as
  Wild Bulang 1990 (public/photos/shop-teas/wild-bulang-1990-bowl.webp).
- leaf: a close-up has no rim, so the largest centred square is kept.

The rim finder can pick the wrong circle (2026-12-24: it set the Bingdao cup and
side bowl off centre). So every crop also writes OUT.proof.png with a red cross at
the frame's centre: look at it. If the rim is not on the cross, measure the rim's
box by eye on the original and pass it, `--rim CX,CY,DIAMETER` in original pixels.
A side-angle bowl shows the table behind it; pass `--top Y` (the first row below the
cloth's far edge) and the square starts there, so only the bowl and cloth show
(Adrian, 2026-12-24: "it's an extra strip rather than just the bowl").

Colour is never touched (true colour exactly as shot, Adrian 2026-12-16).
Output: a 1200 px square webp, quality 82.

    python3 scripts/shop-photo-crop.py bowl IN.jpg OUT.webp
    python3 scripts/shop-photo-crop.py bowl IN.jpg OUT.webp --rim 764,1332,1152
    python3 scripts/shop-photo-crop.py bowl IN.jpg OUT.webp --rim 1400,830,1055 --top 320
    python3 scripts/shop-photo-crop.py --measure public/photos/shop-teas/wild-bulang-1990-bowl.webp

Needs Pillow and opencv-python-headless.
"""
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageOps

FILL = 0.80  # rim diameter / frame side, as this script measures Wild Bulang 1990's bowl
MAX_FILL = 0.90  # the most the rim may fill when the square shrinks to stay centred
SIDE = 1200


def find_rim(img: Image.Image):
    """The clearest circle in the photo: (cx, cy, r) in full-size pixels."""
    scale = 800 / max(img.size)
    small = img.resize((round(img.width * scale), round(img.height * scale)))
    grey = cv2.cvtColor(np.asarray(small), cv2.COLOR_RGB2GRAY)
    grey = cv2.medianBlur(grey, 5)
    short = min(grey.shape)
    found = cv2.HoughCircles(grey, cv2.HOUGH_GRADIENT, dp=1.2, minDist=short,
                             param1=120, param2=40,
                             minRadius=int(short * 0.2), maxRadius=int(short * 0.5))
    if found is None:
        raise SystemExit('No bowl or cup rim found; crop this one as leaf or by hand.')
    cx, cy, r = found[0][0]  # the circle with the most votes: the rim, not a cloth fold
    return cx / scale, cy / scale, r / scale


def crop(kind: str, src: str, out: str, rim=None, top_limit=None):
    img = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
    w, h = img.size
    if kind == 'leaf':
        side = min(w, h)
        left, top = (w - side) / 2, (h - side) / 2
    else:
        cx, cy, r = rim if rim else find_rim(img)
        if top_limit is not None and not 0 <= top_limit < h:
            raise SystemExit(f'--top must be between 0 and {h - 1}')
        side = min(2 * r / FILL, w, h - (top_limit or 0))
        # Near an edge, a slightly smaller square keeps the rim centred, while the rim still has room.
        centred = 2 * min(cx, w - cx, cy - (top_limit or 0), h - cy)
        if centred >= 2 * r / MAX_FILL:
            side = min(side, centred)
        left = min(max(cx - side / 2, 0), w - side)
        top = min(max(cy - side / 2, top_limit or 0), h - side)
        if side < 2 * r / FILL:
            print(f'note: the photo is too tight for the full margin; rim fills {2 * r / side:.0%}')
        if abs(left + side / 2 - cx) > 1 or abs(top + side / 2 - cy) > 1:
            print(f'note: rim is off centre by {(cx - left) / side - 0.5:+.1%} across, '
                  f'{(cy - top) / side - 0.5:+.1%} down (the photo edge or --top holds the square)')
    box = tuple(round(v) for v in (left, top, left + side, top + side))
    square = img.crop(box).resize((SIDE, SIDE), Image.LANCZOS)
    square.save(out, 'WEBP', quality=82)
    proof = square.resize((600, 600))
    draw = ImageDraw.Draw(proof)
    draw.line((300, 0, 300, 600), fill='red')
    draw.line((0, 300, 600, 300), fill='red')
    proof.save(out + '.proof.png')
    print(f'{out}: {kind}, crop {box}; look at {out}.proof.png before using it')


def measure(path: str):
    img = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    cx, cy, r = find_rim(img)
    print(f'{path}: rim fills {2 * r / img.width:.0%}, centre off by '
          f'{(cx / img.width - 0.5):+.1%} across, {(cy / img.height - 0.5):+.1%} down')


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--measure':
        measure(sys.argv[2])
    elif len(sys.argv) >= 4 and sys.argv[1] in ('bowl', 'cup', 'leaf'):
        args = sys.argv[4:]
        rim = top_limit = None
        if len(args) % 2 or (args and sys.argv[1] == 'leaf'):  # a leaf crop takes no options
            raise SystemExit(__doc__)
        while args:
            flag, value = args.pop(0), args.pop(0)
            if flag == '--rim':
                x, y, d = (float(v) for v in value.split(','))
                rim = (x, y, d / 2)
            elif flag == '--top':
                top_limit = float(value)
            else:
                raise SystemExit(__doc__)
        crop(*sys.argv[1:4], rim=rim, top_limit=top_limit)
    else:
        raise SystemExit(__doc__)
