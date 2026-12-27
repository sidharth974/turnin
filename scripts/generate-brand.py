#!/usr/bin/env python3
"""Generates Turnin brand assets (icon, adaptive layers, splash, favicon, logo.svg).

Usage: python3 scripts/generate-brand.py   (needs Pillow)
Mark: a sheet of paper with a folded corner and a check mark ("turned in").
"""
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'apps', 'mobile', 'assets', 'images')
os.makedirs(OUT, exist_ok=True)

INDIGO = (63, 75, 216, 255)
INDIGO_DARK = (44, 54, 170, 255)
PAPER = (250, 248, 244, 255)
WHITE = (255, 255, 255, 255)
SS = 4  # supersampling

# Glyph geometry in a 100x100 design box.
SHEET = [(27, 15), (59, 15), (75, 31), (75, 85), (27, 85)]
FOLD = [(59, 15), (59, 31), (75, 31)]
CHECK = [(39, 54), (48, 63), (64, 42)]


def glyph(size, sheet_color, check_color, fold_color, scale=1.0, canvas=None, cut_check=False):
    """Draw the mark centred on a size x size RGBA image; `scale` shrinks it (adaptive safe zone)."""
    big = size * SS
    img = canvas.resize((big, big)) if canvas else Image.new('RGBA', (big, big), (0, 0, 0, 0))
    k = big / 100 * scale
    off = big * (1 - scale) / 2

    def p(pt):
        return (off + pt[0] * k, off + pt[1] * k)

    # Sheet with rounded corners via a mask.
    mask = Image.new('L', (big, big), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([p((27, 15)), p((75, 85))], radius=7 * k, fill=255)
    md.polygon([p((59, 15)), p((76, 15)), p((76, 32)), p((75, 31))], fill=0)  # notch for the fold
    md.polygon([p((58.5, 14)), p((77, 14)), p((77, 32.5))], fill=0)
    sheet = Image.new('RGBA', (big, big), sheet_color)
    img.paste(sheet, (0, 0), mask)
    d = ImageDraw.Draw(img)
    d.polygon([p(q) for q in FOLD], fill=fold_color)
    w = 7.5 * k
    pts = [p(q) for q in CHECK]
    if cut_check:
        cm = Image.new('L', (big, big), 255)
        cd = ImageDraw.Draw(cm)
        cd.line(pts, fill=0, width=int(w), joint='curve')
        for q in pts:
            cd.ellipse([q[0] - w / 2, q[1] - w / 2, q[0] + w / 2, q[1] + w / 2], fill=0)
        a = img.getchannel('A')
        from PIL import ImageChops
        img.putalpha(ImageChops.multiply(a, cm))
    else:
        d.line(pts, fill=check_color, width=int(w), joint='curve')
        for q in pts:
            d.ellipse([q[0] - w / 2, q[1] - w / 2, q[0] + w / 2, q[1] + w / 2], fill=check_color)
    return img.resize((size, size), Image.LANCZOS)


def save(img, name, flatten=None):
    if flatten:
        bg = Image.new('RGBA', img.size, flatten)
        bg.alpha_composite(img)
        img = bg.convert('RGB')
    img.save(os.path.join(OUT, name))
    print('wrote', name)


# App icon: indigo full bleed, white sheet, indigo check.
base = Image.new('RGBA', (1024 * SS, 1024 * SS), INDIGO)
icon = glyph(1024, WHITE, INDIGO, (205, 210, 250, 255), scale=0.82, canvas=base)
save(icon, 'icon.png', flatten=INDIGO)

# Adaptive icon (Android): glyph inside the 66% safe zone.
save(glyph(1024, WHITE, INDIGO, (205, 210, 250, 255), scale=0.66), 'android-icon-foreground.png')
save(Image.new('RGBA', (1024, 1024), INDIGO), 'android-icon-background.png')
save(glyph(432, WHITE, WHITE, WHITE, scale=0.66, cut_check=True), 'android-icon-monochrome.png')

# Splash glyph: indigo sheet on the app's paper background.
save(glyph(1024, INDIGO, WHITE, INDIGO_DARK, scale=0.9), 'splash-icon.png')

# Favicon: rounded indigo tile.
fav = Image.new('RGBA', (48 * SS, 48 * SS), (0, 0, 0, 0))
ImageDraw.Draw(fav).rounded_rectangle([0, 0, 48 * SS - 1, 48 * SS - 1], radius=11 * SS, fill=INDIGO)
fav = glyph(48, WHITE, INDIGO, (205, 210, 250, 255), scale=0.8, canvas=fav)
save(fav, 'favicon.png')

# Open Graph / marketing image (1200x630) is owned by the site; skipped here.

svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512" role="img" aria-label="Turnin">
  <rect width="100" height="100" rx="22" fill="#3F4BD8"/>
  <path d="M34 20h25l16 16v43a7 7 0 0 1-7 7H34a7 7 0 0 1-7-7V27a7 7 0 0 1 7-7z" fill="#FFFFFF"/>
  <path d="M59 20v16h16z" fill="#CDD2FA"/>
  <path d="M39 54l9 9 16-21" fill="none" stroke="#3F4BD8" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
'''
with open(os.path.join(OUT, 'logo.svg'), 'w') as f:
    f.write(svg)
print('wrote logo.svg')
