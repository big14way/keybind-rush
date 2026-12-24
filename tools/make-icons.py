"""Draws the app icons: the amber keycap from the game's header on the game's dark background.

Run with: python3 tools/make-icons.py   (needs Pillow and macOS's Menlo font for the key symbol)
"""
from PIL import Image, ImageDraw, ImageFont

INK, AMBER, SHADE = (12, 14, 19), (255, 184, 41), (168, 115, 10)


def icon(size: int) -> Image.Image:
    scale = 4  # draw large, then shrink, for smooth edges
    s = size * scale
    image = Image.new("RGB", (s, s), INK)
    draw = ImageDraw.Draw(image)
    # The key sits inside the middle 60%, which also keeps it clear of a round or squircle mask.
    left, top, right, bottom = s * 0.20, s * 0.19, s * 0.80, s * 0.76
    radius = s * 0.12
    draw.rounded_rectangle((left, top + s * 0.05, right, bottom + s * 0.05), radius, fill=SHADE)
    draw.rounded_rectangle((left, top, right, bottom), radius, fill=AMBER)
    font = ImageFont.truetype("/System/Library/Fonts/Menlo.ttc", int(s * 0.40))
    draw.text((s / 2, (top + bottom) / 2), "\u2318", font=font, fill=INK, anchor="mm")
    return image.resize((size, size), Image.LANCZOS)


for name, size in (("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)):
    icon(size).save(f"public/{name}", optimize=True)
    print(name)
