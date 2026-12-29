"""Draws public/photos/wisdom/yixing-wheel.webp, the slices of the Yixing clay wheel.

Fourteen slices are Adrian's own photographs of fired pieces at the China Yixing
Ceramics Museum (museum.webp, side by side in wheel order; public with his yes,
2026-12-29). They are the ones marked `photo` in YIXING_WHEEL.

Every other slice is drawn from numbers only (measured.json: the clay's color from top to
bottom, the size of its grain, its light and dark specks), measured once from
photographs of fired pots. Those photographs belong to other people and are not
in this repository; no part of one is in the picture.

Order: YIXING_WHEEL in src/wisdom/yixingClays.ts.
Run: python3 scripts/yixing-wheel/draw.py   (needs numpy, scipy, Pillow)
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G

W, H, S = 80, 176, 2
MUSEUM = [0, 3, 4, 7, 10, 11, 13, 14, 15, 17, 22, 24, 25, 27]  # places on the wheel, clockwise from the top
HERE = Path(__file__).parent


def paint(m,seed):
    g=np.random.default_rng(seed);h,w=H*S,W*S
    ys=np.linspace(0,3,h);base=np.stack([np.interp(ys,range(4),[s[k] for s in m['shade']]) for k in range(3)],-1)[:,None,:].repeat(w,1)
    n=G(g.standard_normal((h,w)),m['size']);n/=n.std();c=G(g.standard_normal((h,w)),14);c/=c.std()
    base+= (n*m['grain'])[...,None]+(c*1.4)[...,None]
    for frac,area,col in m['specks'].values():
        k=int(frac*h*w/area);mask=np.zeros((h,w))
        yy,xx=np.mgrid[-9:10,-9:10]
        for _ in range(k):
            r=max(.7,(area/3.14)**.5*g.lognormal(0,.45));r=min(r,6);e=g.uniform(.65,1);t=g.uniform(0,3.14);y,x=g.integers(10,h-10),g.integers(0,w)
            u=(xx*np.cos(t)+yy*np.sin(t))/r;v=(-xx*np.sin(t)+yy*np.cos(t))/(r*e);b=np.clip(1.4-np.hypot(u,v),0,1)*g.uniform(.6,1.2)
            X=(np.arange(-9,10)+x)%w;mask[np.ix_(np.arange(y-9,y+10),X)]=np.maximum(mask[np.ix_(np.arange(y-9,y+10),X)],b)
        base+=mask[...,None]*np.array(col)*1.15
    return Image.fromarray(np.clip(base,0,255).astype('uint8')).resize((W,H),Image.LANCZOS)

if __name__ == '__main__':
    slices = json.loads((HERE / 'measured.json').read_text())
    sheet = Image.new('RGB', (W * len(slices), H))
    photos = Image.open(HERE / 'museum.webp').convert('RGB')
    for i, m in enumerate(slices):
        if i in MUSEUM:
            n = MUSEUM.index(i)
            sheet.paste(photos.crop((n * W, 0, (n + 1) * W, H)), (i * W, 0))
        else:
            sheet.paste(paint(m, i + 7), (i * W, 0))
    sheet.save(HERE.parents[1] / 'public/photos/wisdom/yixing-wheel.webp', quality=84, method=6)
