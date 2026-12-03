# Teajia photo grade

**The look now (2026-12-03): the porcelain article.** Adrian: the porcelain article's look and photos are the mood for the whole site. Every site photo is graded to match it with `photo-grade-porcelain.py`, kept next to this file:

1. Match each photo's brightness to the pooled brightness of the porcelain article's photos (`public/read/porcelain-and-tea/*.jpg`), at strength 0.55, so blacks go deep and the frame sits low-key.
2. Roll off highlights softly above 0.82, so nothing blows.
3. Scale red, green and blue together, so colours keep their hue.
4. Saturation ×1.08.
5. Crop to the slot's exact size around a focus point, then WebP quality 78, method 6.

Photos come from Adrian's Teajia albums in Apple Photos (his rated keepers first). Which photo sits in which slot, with its focus point: `photo-slots.csv`.

The older recipe below is kept for reference only.


One look for every photo on the site. The script is `grade.py`, kept next to this file, so later photos come out the same.

## The recipe, in order

1. **Rotate** using the camera's EXIF orientation, then throw the EXIF away.
2. **White balance, neutral-warm.** Average the colour of the mid-tones (ignore blown sky and deep shadow), then take away 60% of any colour cast. No channel moves by more than 12%. Then warm it slightly: red ×1.03, blue ×0.965.
   - Candle or sunset light (red well above blue, and a dark frame): take away only 25% of the cast, so the warmth stays.
3. **Gentle S-curve** at strength 0.30. Blacks are lifted to 10/255 and whites held at 250/255, so nothing goes pure black or pure white.
4. **Saturation 0.90.**
5. **Crop** to the slot's exact shape around the subject. The crop goes in 3–4% past the edges to cut edge clutter.
6. **Export** as WebP, quality 78, method 6, with no metadata.

No filters, vignettes or film looks. Horizons are straightened by hand only when one is visibly tilted. The script doesn't guess.

## Sizes in use

- Start here: same sizes as the files they replace. Covers are 1800 on the long edge, rows 900.
- Home doors: 640 square. Featured fallback: 1400×1050.
- Lessons and Advise covers: 1800×1013 (16:9). Their "soon" bands: 1600×533 (3:1).
- About: hero 2000×875 (16:7), pairs 1200×900 (4:3), founder 960×1200 (4:5), practice-wide 2000×667 (3:1).

## Use it

```bash
python3 -c "import sys; sys.path.insert(0,'.'); from grade import *; save(fit(grade(load('in.jpg')),1800,1013,0.5,0.5,0.04),'out.webp')"
```
