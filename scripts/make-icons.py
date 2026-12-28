"""Draw the Topic Autoplay icon (lime tile, two rings, play mark) at every size."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

LIME = (198, 244, 50, 255)
INK = (20, 26, 0, 255)
INK_SOFT = (20, 26, 0, 110)

def draw(size=1024):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    s = size / 32
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=9 * s, fill=LIME)
    ring = max(1, round(1.8 * s))
    d.ellipse([6.5 * s, 6.5 * s, 25.5 * s, 25.5 * s], outline=INK_SOFT, width=ring)
    d.ellipse([11 * s, 11 * s, 21 * s, 21 * s], outline=INK, width=ring)
    d.polygon([(14.4 * s, 13.2 * s), (14.4 * s, 18.8 * s), (19.2 * s, 16 * s)], fill=INK)
    return img

out = Path(sys.argv[1])
big = draw()
for n in (16, 32, 48, 128):
    big.resize((n, n), Image.LANCZOS).save(out / f"icon-{n}.png")
big.resize((512, 512), Image.LANCZOS).save(out / "icon-512.png")
print("icons written to", out)
