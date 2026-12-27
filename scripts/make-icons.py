#!/usr/bin/env python3
"""Generates the Turnin brand assets (design v3, ElevenLabs spirit): a solid black SQUARE (sharp corners) with a white
block mark (a T built from two separated blocks = "turned in"). Needs Pillow:  python3 scripts/make-icons.py

Writes apps/mobile/assets/images/{icon,android-icon-foreground,android-icon-background,android-icon-monochrome,
splash-icon,splash-icon-dark,favicon}.png and logo.svg. The geometry is the same as src/components/brand/logo.tsx.
"""
import math
import os

from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'apps', 'mobile', 'assets', 'images')
os.makedirs(OUT, exist_ok=True)

BLACK = (10, 10, 10, 255)
WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)
SS = 4  # supersampling
STROKE = 7.0  # in the 100 design box

# Mark geometry in a 100 x 100 box: a sharp check mark over a flat base line ("turned in"). Only straight edges, no rounding.
# Keep in sync with MARK in src/components/brand/logo.tsx (the SVG path strings are printed at the end).
T = 11.0  # check thickness


# A "T" with a dot: a stem, a bar that extends only to the left, and a round dot top right (reference supplied by the user).
BAR = [(22, 20), (55, 20), (55, 35), (22, 35)]
STEM = [(40, 20), (55, 20), (55, 78), (40, 78)]
POLYS = [BAR, STEM]
DOT = (69.3, 28.1, 8.9)  # cx, cy, r


def mark(size, color, scale=1.0, bg=CLEAR, tile=None):
    """Mark in `color` on a size x size canvas. `tile` = fill colour of a full-bleed SHARP square drawn first."""
    big = size * SS
    img = Image.new('RGBA', (big, big), bg)
    d = ImageDraw.Draw(img)
    k = big / 100
    if tile:
        d.rectangle([0, 0, big, big], fill=tile)
    s = k * scale
    off = big * (1 - scale) / 2
    for poly in POLYS:
        d.polygon([(off + x * s, off + y * s) for x, y in poly], fill=color)
    cx, cy, r = DOT
    d.ellipse([off + (cx - r) * s, off + (cy - r) * s, off + (cx + r) * s, off + (cy + r) * s], fill=color)
    return img.resize((size, size), Image.LANCZOS)


def save(name, img):
    img.save(os.path.join(OUT, name))
    print('wrote', name, img.size)


# Store / launcher icon: full-bleed white square, black mark. Android adaptive: white background, black mark in the safe zone.
save('icon.png', mark(1024, BLACK, 1.0, bg=WHITE))
save('android-icon-background.png', Image.new('RGBA', (1024, 1024), WHITE))
save('android-icon-foreground.png', mark(1024, BLACK, 0.86))
save('android-icon-monochrome.png', mark(1024, BLACK, 0.86))
# Splash: light = white tile with black mark; dark = black tile with white mark.
save('splash-icon.png', mark(512, BLACK, 1.0, tile=WHITE))
save('splash-icon-dark.png', mark(512, WHITE, 1.0, tile=BLACK))
save('favicon.png', mark(96, WHITE, 1.0, tile=BLACK))


def d(poly):
    return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in poly) + 'Z'


PATHS = [d(p) for p in POLYS]
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512" role="img" aria-label="Turnin">
  <rect width="100" height="100" fill="#0A0A0A"/>
  <path fill="#FFFFFF" d="{PATHS[0]}"/>
  <path fill="#FFFFFF" d="{PATHS[1]}"/>
  <circle fill="#FFFFFF" cx="{DOT[0]}" cy="{DOT[1]}" r="{DOT[2]}"/>
</svg>
'''
with open(os.path.join(OUT, 'logo.svg'), 'w') as f:
    f.write(svg)
print('wrote logo.svg')
print('MARK.bar   =', PATHS[0])
print('MARK.stem  =', PATHS[1])
print('DOT =', DOT)
