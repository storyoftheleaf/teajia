"""Draws public/photos/wisdom/yixing-clays/<place>.webp: one fired surface for each
place on the wheel, large enough to look at closely. Same numbers and same hand as
the wheel (draw.py), so the two always agree; no photograph is in them.

Run: python3 scripts/yixing-wheel/surfaces.py   (needs numpy, scipy, Pillow)
"""
import json
from pathlib import Path

import draw

HERE = Path(__file__).parent
OUT = HERE.parents[1] / 'public/photos/wisdom/yixing-clays'

if __name__ == '__main__':
    draw.W, draw.H = 480, 320
    OUT.mkdir(parents=True, exist_ok=True)
    for i, m in enumerate(json.loads((HERE / 'measured.json').read_text())):
        draw.paint(m, 100 + i).save(OUT / f'{i}.webp', quality=80, method=6)
