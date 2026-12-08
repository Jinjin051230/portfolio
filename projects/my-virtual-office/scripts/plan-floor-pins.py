"""Draw floor-colored map pins on each floor image and write per-floor pin SVGs.
usage: python annotate.py <repo_root>
"""
import json, math, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(sys.argv[1])
OUT = ROOT / "docs/plan"
FONT = "/System/Library/Fonts/AppleSDGothicNeo.ttc"
SS = 3  # supersample

FLOORS = json.loads((OUT / "floors.json").read_text())


def hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def shade(rgb, f):
    return tuple(max(0, min(255, int(c * f))) for c in rgb)


def lum(rgb):
    def ch(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def font(size, bold=True):
    # AppleSDGothicNeo.ttc: try to find a bold face
    for idx in range(0, 20):
        try:
            f = ImageFont.truetype(FONT, size, index=idx)
        except Exception:
            break
        name = " ".join(f.getname())
        if bold and "Bold" in name and "Extra" not in name and "Semi" not in name:
            return f
        if not bold and "Regular" in name:
            return f
    return ImageFont.truetype(FONT, size, index=0)


def pin_geometry(R):
    d = 1.6 * R  # center -> tip
    phi = math.acos(R / d)
    return d, phi


def draw_pin(layer, tip, R, main, accent, num, fnt):
    """Draw pin with its tip at `tip` (supersampled coordinates)."""
    x, y = tip
    d, phi = pin_geometry(R)
    cx, cy = x, y - d
    w, h = layer.size
    shape = Image.new("L", (w, h), 0)
    sd = ImageDraw.Draw(shape)
    sd.ellipse([cx - R, cy - R, cx + R, cy + R], fill=255)
    px = R * math.sin(phi)
    py = R * math.cos(phi)
    sd.polygon([(cx - px, cy + py), (x, y), (cx + px, cy + py)], fill=255)

    # shadow
    shadow = Image.new("L", (w, h), 0)
    ImageDraw.Draw(shadow).ellipse([x - R * 0.7, y - R * 0.18, x + R * 0.7, y + R * 0.18], fill=120)
    shadow = shadow.filter(ImageFilter.GaussianBlur(R * 0.25))
    layer.paste((0, 0, 0, 255), (0, 0), shadow)

    # body: left = main, right half = darker (flat two-tone like the reference icon)
    layer.paste(main + (255,), (0, 0), shape)
    right = Image.new("L", (w, h), 0)
    ImageDraw.Draw(right).rectangle([cx, 0, w, h], fill=255)
    from PIL import ImageChops
    layer.paste(shade(main, 0.78) + (255,), (0, 0), ImageChops.multiply(shape, right))

    dr = ImageDraw.Draw(layer)
    # accent ring + white hole
    ra, rh = R * 0.56, R * 0.46
    dr.ellipse([cx - ra, cy - ra, cx + ra, cy + ra], fill=accent + (255,))
    dr.ellipse([cx - rh, cy - rh, cx + rh, cy + rh], fill=(255, 255, 255, 255))
    if num is not None:
        dr.text((cx, cy + R * 0.02), str(num), font=fnt, fill=main + (255,), anchor="mm")
    return cx, cy


def rounded(dr, box, r, fill, outline=None, width=0):
    dr.rounded_rectangle(box, r, fill=fill, outline=outline, width=width)


def annotate(fl):
    src = OUT / "floors/original" / f"{fl['id']}.webp"
    base = Image.open(src).convert("RGBA")
    W, H = base.size
    big = base.resize((W * SS, H * SS), Image.LANCZOS)
    layer = Image.new("RGBA", big.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(layer)
    main, accent = hex2rgb(fl["main"]), hex2rgb(fl["accent"])
    R = 22 * SS
    fnum = font(int(R * 0.9))
    flab = font(19 * SS)
    fbadge = font(26 * SS)
    fsmall = font(13 * SS)

    for i, s in enumerate(fl["sections"], 1):
        tip = (s["x"] * SS, s["y"] * SS)
        cx, cy = draw_pin(layer, tip, R, main, accent, i, fnum)
        label = s["name"]
        tw = dr.textlength(label, font=flab)
        pad, bar = 12 * SS, 6 * SS
        lh = 36 * SS
        left = s.get("side", "right") == "left"
        if left:
            x1 = cx - R - 8 * SS
            x0 = x1 - tw - pad * 2 - bar
        else:
            x0 = cx + R + 8 * SS
            x1 = x0 + tw + pad * 2 + bar
        y0, y1 = cy - lh / 2, cy + lh / 2
        rounded(dr, [x0, y0, x1, y1], 10 * SS, fill=(255, 255, 255, 236))
        dr.rounded_rectangle([x0, y0, x0 + bar + 8 * SS, y1], 10 * SS, fill=main + (255,))
        dr.rectangle([x0 + bar, y0, x0 + bar + 8 * SS, y1], fill=(255, 255, 255, 236))
        dr.text((x0 + bar + pad, cy), label, font=flab, fill=(34, 34, 34, 255), anchor="lm")

    # floor badge (top-left)
    title = f"{fl['id']}  {fl['name']}"
    tw = dr.textlength(title, font=fbadge)
    bx0, by0 = 24 * SS, 22 * SS
    txt = (255, 255, 255) if lum(main) < 0.35 else (25, 25, 25)
    rounded(dr, [bx0, by0, bx0 + tw + 40 * SS, by0 + 54 * SS], 14 * SS, fill=main + (240,))
    dr.text((bx0 + 20 * SS, by0 + 27 * SS), title, font=fbadge, fill=txt + (255,), anchor="lm")

    # floor switcher preview (bottom-right): 8F ... 1F
    ids = [f["id"] for f in FLOORS][::-1]
    bw, bh, gap = 50 * SS, 30 * SS, 5 * SS
    total = len(ids) * bh + (len(ids) - 1) * gap + 16 * SS
    px1, py1 = W * SS - 22 * SS, H * SS - 22 * SS
    px0, py0 = px1 - bw - 16 * SS, py1 - total
    rounded(dr, [px0, py0, px1, py1], 14 * SS, fill=(255, 255, 255, 215))
    for k, fid in enumerate(ids):
        yy = py0 + 8 * SS + k * (bh + gap)
        box = [px0 + 8 * SS, yy, px0 + 8 * SS + bw, yy + bh]
        if fid == fl["id"]:
            rounded(dr, box, 8 * SS, fill=main + (255,))
            dr.text(((box[0] + box[2]) / 2, yy + bh / 2), fid, font=fsmall, fill=txt + (255,), anchor="mm")
        else:
            dr.text(((box[0] + box[2]) / 2, yy + bh / 2), fid, font=fsmall, fill=(90, 90, 90, 255), anchor="mm")

    out = Image.alpha_composite(big, layer).resize((W, H), Image.LANCZOS).convert("RGB")
    dst = OUT / "floors" / f"{fl['id']}.jpg"
    out.save(dst, quality=88)
    print("wrote", dst)


def pin_svg(fl):
    R, pad = 40, 6
    d, phi = pin_geometry(R)
    cx, cy = R + pad, R + pad
    tipy = cy + d
    px, py = R * math.sin(phi), R * math.cos(phi)
    w, h = 2 * (R + pad), tipy + pad
    main = hex2rgb(fl["main"])
    dark = "#%02X%02X%02X" % shade(main, 0.78)
    path = (f"M{cx - px:.2f},{cy + py:.2f} L{cx:.2f},{tipy:.2f} L{cx + px:.2f},{cy + py:.2f} "
            f"A{R},{R} 0 1 0 {cx - px:.2f},{cy + py:.2f} Z")
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}">
  <title>{fl['id']} {fl['name']} pin</title>
  <defs><clipPath id="r"><rect x="{cx}" y="0" width="{w}" height="{h}"/></clipPath></defs>
  <path d="{path}" fill="{fl['main']}"/>
  <path d="{path}" fill="{dark}" clip-path="url(#r)"/>
  <circle cx="{cx}" cy="{cy}" r="{R * 0.56:.2f}" fill="{fl['accent']}"/>
  <circle cx="{cx}" cy="{cy}" r="{R * 0.46:.2f}" fill="#FFFFFF"/>
</svg>
'''
    dst = OUT / "pins" / f"pin-{fl['id']}.svg"
    dst.write_text(svg)
    print("wrote", dst)


for fl in FLOORS:
    annotate(fl)
    pin_svg(fl)
