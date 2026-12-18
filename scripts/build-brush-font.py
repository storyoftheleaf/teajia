#!/usr/bin/env python3
"""Build the brush hand for Chinese names (`.font-calligraphy`) so no character is ever missing.

Ma Shan Zheng draws simplified characters only, and most tea names are written in traditional,
so a name like 陳年母樹單丛 used to come out in three different fonts. The Yan brush
(刻石录顏體, GPL-2.0+, (C) Dr. Hann-Tzong Wang and the Ichiten Fonts Project) draws every common
traditional character in a bold brush hand, and Ma Shan Zheng fills the simplified ones it lacks.

Both fonts are cut into small files by `unicode-range`, so a page downloads only the files for
the characters it shows, and a new tea name never falls back to a plain font. The first file of
each font holds the characters the site uses today, so most pages need one file.

Run by hand when a font changes (output is committed):
    pip install fonttools brotli
    python3 scripts/build-brush-font.py
It rewrites public/fonts/brush/ and the block between the BRUSH markers in public/fonts/fonts.css.
After running, bump `fonts.css?v=` in index.html.
"""
import hashlib
import json
import os
import re
import sys
import tempfile
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'fonts', 'brush')
CSS = os.path.join(ROOT, 'public', 'fonts', 'fonts.css')
COMMON = os.path.join(ROOT, 'scripts', 'brush-font-common.txt')
SLICE = 150  # characters per file: about 40 to 60 KB of brush glyphs

SOURCES = {
    'yan': {
        'family': 'Yan Brush',
        'url': 'https://raw.githubusercontent.com/jaywcjlove/free-font/c4e2d854cde9cc0fcf7a864bc594a4aecff3dc84/docs/fonts/'
               '%E5%88%BB%E7%9F%B3%E5%BD%95%E7%B3%BB%E5%88%97/%E5%88%BB%E7%9F%B3%E5%BD%95%E9%A1%8F%E9%AB%94.ttf',
        'sha256': '7aba8f5bb77ea7e0fc37c0e5e709bd8e1d49b44a3c91eb503f426562602f9c2a',
    },
    'msz': {
        'family': 'Ma Shan Zheng',
        'url': 'https://raw.githubusercontent.com/google/fonts/bf1e2201acda91e991bb51400eef56465b7f10e3/ofl/mashanzheng/MaShanZheng-Regular.ttf',
        'sha256': '6d2546bb189c732a8ca29af9e22457b152387d158aa459e4ac2ce1e51788b7fb',
    },
}

BEGIN = '/* BRUSH: built by scripts/build-brush-font.py, do not edit by hand */'
END = '/* END BRUSH */'


def is_han(cp):
    return 0x3400 <= cp <= 0x4DBF or 0x4E00 <= cp <= 0x9FFF or 0xF900 <= cp <= 0xFAFF or 0x20000 <= cp <= 0x2FA1F


def fetch(src):
    path = os.path.join(tempfile.gettempdir(), 'teajia-brush-' + src['sha256'][:12] + '.ttf')
    if not os.path.exists(path):
        with urllib.request.urlopen(src['url']) as r, open(path, 'wb') as f:
            f.write(r.read())
    digest = hashlib.sha256(open(path, 'rb').read()).hexdigest()
    if digest != src['sha256']:
        sys.exit(f'{path}: sha256 {digest} does not match {src["sha256"]}')
    return path


def ranges(cps):
    """Compact unicode-range: U+4e00, U+4e03-4e05."""
    cps = sorted(cps)
    out, start, prev = [], cps[0], cps[0]
    for cp in cps[1:] + [None]:
        if cp is not None and cp == prev + 1:
            prev = cp
            continue
        out.append(f'U+{start:x}' if start == prev else f'U+{start:x}-{prev:x}')
        if cp is not None:
            start = prev = cp
    return ', '.join(out)


def known_characters():
    """Characters the site shows today, which go in each font's first file: the Chinese faces
    fonts.css lists outside this script's block, plus scripts/brush-font-common.txt (tea names
    on the shop and common tea words). Add to that file when new names become common."""
    cps = {ord(c) for c in open(COMMON, encoding='utf8').read() if is_han(ord(c))}
    css = open(CSS, encoding='utf8').read()
    css = css.split(BEGIN)[0] + (css.split(END)[1] if END in css else '')
    for block in re.findall(r'@font-face\s*\{[^}]*\}', css):
        if not re.search(r"'(Noto Serif SC|Ma Shan Zheng)'", block):
            continue
        for part in re.search(r'unicode-range:\s*([^;]+);', block).group(1).split(','):
            a, _, b = part.strip()[2:].partition('-')
            cps.update(range(int(a, 16), int(b or a, 16) + 1))
    return {cp for cp in cps if is_han(cp)}


def cut(path, family, slug, cps, known):
    """Write one woff2 per slice of `cps`, known characters first. Returns the CSS blocks."""
    first = sorted(cps & known)
    rest = sorted(cps - known)
    slices = [first] if first else []
    slices += [rest[i:i + SLICE] for i in range(0, len(rest), SLICE)]
    blocks = []
    for n, chunk in enumerate(slices):
        name = f'{slug}-{n:03d}.woff2'
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['*']
        opts.name_IDs = ['*']
        opts.notdef_outline = False
        font = TTFont(path, recalcTimestamp=False)
        s = subset.Subsetter(opts)
        s.populate(unicodes=chunk)
        s.subset(font)
        font.flavor = 'woff2'
        font.save(os.path.join(OUT, name))
        blocks.append(
            "@font-face {\n"
            f"  font-family: '{family}';\n"
            "  font-style: normal;\n"
            "  font-weight: 400;\n"
            "  font-display: swap;\n"
            f"  src: url(/fonts/brush/{name}) format('woff2');\n"
            f"  unicode-range: {ranges(chunk)};\n"
            "}"
        )
    return blocks


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.woff2'):
            os.remove(os.path.join(OUT, f))
    known = known_characters()
    yan_path, msz_path = fetch(SOURCES['yan']), fetch(SOURCES['msz'])
    yan = {cp for cp in TTFont(yan_path).getBestCmap() if is_han(cp)}
    msz = {cp for cp in TTFont(msz_path).getBestCmap() if is_han(cp)}
    # Digits, Latin and Chinese punctuation ride in the first file, so "1960 六堡團茶" is one hand.
    marks = {cp for cp in TTFont(yan_path).getBestCmap()
             if 0x20 <= cp <= 0x7E or cp == 0xB7 or 0x3000 <= cp <= 0x303F or 0xFF01 <= cp <= 0xFF5E}
    blocks = cut(yan_path, SOURCES['yan']['family'], 'yan-brush', yan | marks, known | marks)
    # Ma Shan Zheng fills only what the Yan brush does not draw.
    blocks += cut(msz_path, SOURCES['msz']['family'] + ' Fill', 'ma-shan-zheng-fill', msz - yan, known)
    css = open(CSS, encoding='utf8').read()
    if BEGIN in css:
        css = css.split(BEGIN)[0].rstrip('\n') + '\n' + css.split(END)[1].lstrip('\n')
    css = css.rstrip('\n') + '\n' + BEGIN + '\n' + '\n'.join(blocks) + '\n' + END + '\n'
    open(CSS, 'w', encoding='utf8').write(css)
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(json.dumps({'files': len(blocks), 'kb': round(total / 1024), 'yan': len(yan), 'fill': len(msz - yan)}))


if __name__ == '__main__':
    main()
