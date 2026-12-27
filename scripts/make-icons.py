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


# A "T" with a dot, designed on a 64-unit integer grid so edges land on whole pixels at 1024/512/96 px (crisp, not blurry):
# a stem, a bar that extends only to the left, and a round dot top right. Bounding box x 14..50, y 14..51, i.e. centred in
# 64 (slightly low, because the glyph is top-heavy).
G = 64
BAR = [(14, 14), (35, 14), (35, 23), (14, 23)]
STEM = [(26, 14), (35, 14), (35, 51), (26, 51)]
POLYS = [BAR, STEM]
DOT = (44.5, 19.5, 5.5)  # cx, cy, r


def mark(size, color, scale=1.0, bg=CLEAR, tile=None):
    """Mark in `color` on a size x size canvas. `scale` should make size*scale a multiple of 64 so every unit is whole px.
    `tile` = fill colour of a full-bleed SHARP square drawn first."""
    big = size * SS
    img = Image.new('RGBA', (big, big), bg)
    d = ImageDraw.Draw(img)
    if tile:
        d.rectangle([0, 0, big, big], fill=tile)
    s = big * scale / G
    off = big * (1 - scale) / 2
    for poly in POLYS:
        d.polygon([(off + x * s, off + y * s) for x, y in poly], fill=color)
    cx, cy, r = DOT
    d.ellipse([off + (cx - r) * s, off + (cy - r) * s, off + (cx + r) * s, off + (cy + r) * s], fill=color)
    return img.resize((size, size), Image.LANCZOS)


def save(name, img):
    img.save(os.path.join(OUT, name))
    print('wrote', name, img.size)


# Store / legacy launcher icon: full-bleed white square, black mark (14 px per unit at 1024).
save('icon.png', mark(1024, BLACK, 0.875, bg=WHITE))
# Android adaptive: white background; the mark must sit inside the 66 % safe circle the launcher masks to
# (12 px per unit => the mark is ~42 % of the canvas, well inside).
save('android-icon-background.png', Image.new('RGBA', (1024, 1024), WHITE))
save('android-icon-foreground.png', mark(1024, BLACK, 0.75))
save('android-icon-monochrome.png', mark(1024, BLACK, 0.75))
# Splash: light = white tile with black mark; dark = black tile with white mark (7 px per unit at 512).
save('splash-icon.png', mark(512, BLACK, 0.875, tile=WHITE))
save('splash-icon-dark.png', mark(512, WHITE, 0.875, tile=BLACK))
save('favicon.png', mark(128, WHITE, 1.0, tile=BLACK))  # 2 px per unit


def d(poly):
    return 'M' + 'L'.join(f'{x:g} {y:g}' for x, y in poly) + 'Z'


PATHS = [d(p) for p in POLYS]
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512" role="img" aria-label="Turnin">
  <rect width="64" height="64" fill="#0A0A0A"/>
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
