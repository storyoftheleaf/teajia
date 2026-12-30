#!/usr/bin/env python3
"""The land under the Growing Regions map: real heights, cut from the open terrain tiles
(Terrarium, s3.amazonaws.com/elevation-tiles-prod) into one patch of Asia, one per region
and one per place in data/tea-wisdom-source/region-map.json. Writes public/land/*.bin,
read by src/components/shared/landData.ts.

  pip install numpy pillow
  python3 scripts/region-land.py            what is missing
  python3 scripts/region-land.py jingmai    that patch again (a place moved), or: asia, yunnan

A file is gzip of: bounds (4 float64, Web Mercator 0 to 1), width and height (uint16), metres
per step (float32), then each height as its difference from its neighbours, high bytes first.
"""
import concurrent.futures, gzip, http.client, io, json, math, os, struct, sys, urllib.request
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'public', 'land')
MAP = json.load(open(os.path.join(ROOT, 'data', 'tea-wisdom-source', 'region-map.json'), encoding='utf8'))
TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'
across = lambda lon: (lon + 180) / 360
down = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2


def tile(z, x, y):
    for left in (3, 2, 1, 0):
        try:
            with urllib.request.urlopen(f'{TILES}/{z}/{x}/{y}.png', timeout=25) as answer:
                p = np.array(Image.open(io.BytesIO(answer.read())).convert('RGB')).astype(np.float32)
                return p[..., 0] * 256 + p[..., 1] + p[..., 2] / 256 - 32768
        except (OSError, http.client.HTTPException):
            if not left:
                raise


def heights(box, z, width):
    a, b, c, d = [int(v * 2 ** z * 256) for v in box]
    xs, ys = range(a // 256, c // 256 + 1), range(b // 256, d // 256 + 1)
    with concurrent.futures.ThreadPoolExecutor(16) as pool:
        rows = [list(pool.map(lambda x, y=y: tile(z, x, y), xs)) for y in ys]
    whole = np.block(rows)[b % 256:b % 256 + d - b, a % 256:a % 256 + c - a]
    size = (width, round(width * (box[3] - box[1]) / (box[2] - box[0])))
    return np.array(Image.fromarray(whole).resize(size, Image.BOX if whole.shape[1] > width * 1.2 else Image.BICUBIC))


def write(name, box, z, width, step):
    v = np.rint(np.maximum(heights(box, z, width), 0) / step).astype(int)
    p = np.pad(v, ((1, 0), (1, 0)))
    west, north, corner = p[1:, :-1], p[:-1, 1:], p[:-1, :-1]
    guess = np.clip(west + north - corner, np.minimum(west, north), np.maximum(west, north))
    off = np.where(v < guess, 2 * (guess - v) - 1, 2 * (v - guess))
    head = struct.pack('<4d2Hf', *box, v.shape[1], v.shape[0], step)
    packed = gzip.compress(head + (off >> 8).astype('u1').tobytes() + (off & 255).astype('u1').tobytes(), 9, mtime=0)
    with open(os.path.join(OUT, f'{name}.bin'), 'wb') as file:
        file.write(packed)
    print(name, v.shape, len(packed) // 1024, 'KB, highest', int(v.max() * step), 'm', flush=True)


def patches():
    yield 'asia', (across(66), down(47), across(148), down(3)), 6, 1500, 8
    for r in MAP['regions']:
        pad = .12 * (r['east'] - r['west'])
        box = (across(r['west'] - pad), down(r['north'] + pad), across(r['east'] + pad), down(r['south'] - pad))
        yield r['id'], box, min(11, max(7, round(math.log2(1000 / 256 / (box[2] - box[0]))))), 900, 3
    for p in MAP['places']:
        x, y, half = across(p['lon']), down(p['lat']), .21 / 360
        yield p['id'], (x - half, y - half, x + half, y + half), 11, 300, 2


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    asked = sys.argv[1:]
    for patch in patches():
        if patch[0] in asked or not asked and not os.path.exists(os.path.join(OUT, f'{patch[0]}.bin')):
            write(*patch)
