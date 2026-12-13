import sys
from PIL import Image, ImageDraw
out = sys.argv[1]
BG = (91, 76, 240, 255)
W = (255, 255, 255, 255)

def glyph(d, s, scale):
    # Three nodes joined by edges: trigger -> two branches. Drawn in a box of size s*scale, centred.
    g = s * scale
    o = (s - g) / 2
    r = g * 0.13
    pts = [(o + g * 0.22, o + g * 0.50), (o + g * 0.78, o + g * 0.26), (o + g * 0.78, o + g * 0.74)]
    lw = max(2, int(g * 0.075))
    for p in pts[1:]:
        mx = (pts[0][0] + p[0]) / 2
        d.line([pts[0], (mx, pts[0][1]), (mx, p[1]), p], fill=W, width=lw, joint="curve")
    for (x, y) in pts:
        d.rounded_rectangle([x - r, y - r, x + r, y + r], radius=r * 0.45, fill=W)

def icon(size, maskable=False, rounded=True):
    ss = 4
    s = size * ss
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if maskable or not rounded:
        d.rectangle([0, 0, s, s], fill=BG)
    else:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 0.22, fill=BG)
    glyph(d, s, 0.56 if maskable else 0.72)
    return im.resize((size, size), Image.LANCZOS)

icon(192).save(f"{out}/public/icons/icon-192.png")
icon(512).save(f"{out}/public/icons/icon-512.png")
icon(512, maskable=True).save(f"{out}/public/icons/maskable-512.png")
icon(192, maskable=True).save(f"{out}/public/icons/maskable-192.png")
icon(180, rounded=False).convert("RGB").save(f"{out}/app/apple-icon.png")
icon(64).save(f"{out}/app/icon.png")
