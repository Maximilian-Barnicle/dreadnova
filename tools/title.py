"""The title picture and the icons, out of two pictures of the running game: python3 tools/title.py title.png icon.png
Only light and colour are corrected here, nothing is painted."""
import sys; from PIL import Image, ImageEnhance, ImageFilter; import numpy as np
def grade(i, contrast=1.10, colour=1.12, edge=.30, centre=(.5, .5)):
    a = np.asarray(i.convert('RGB')).astype(np.float32) / 255; h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]
    a = np.clip((a - .5) * contrast + .5, 0, 1); a = a * a * (3 - 2 * a) * .28 + a * .72                                    # a soft S curve
    r = np.hypot((x / w - centre[0]) * 1.15, (y / h - centre[1])) / .72; a *= (1 - edge * np.clip(r - .45, 0, 1) ** 1.3)[..., None]  # darker towards the corners
    lum = a.mean(2, keepdims=True); a = np.clip(a + (np.array([.90, 1.0, 1.10]) - 1) * (1 - lum) * .10, 0, 1)                # shadows a little bluer
    return ImageEnhance.Color(Image.fromarray((a * 255).astype(np.uint8))).enhance(colour)
t = grade(Image.open(sys.argv[1]), centre=(.62, .42))
for name, w, q in (('title', 1920, 80), ('title_s', 1280, 74)):
    s = t.resize((w, round(w * t.height / t.width)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 45, 2)); s.save(f'src/art/{name}.webp', quality=q, method=6)
i = grade(Image.open(sys.argv[2]), 1.14, 1.15, .34, (.5, .40))
for n in (512, 192, 180, 64):
    s = i.resize((n, n), Image.LANCZOS).filter(ImageFilter.UnsharpMask(.8, 60 if n < 200 else 30, 2)); s.quantize(256, Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(f'public/icon/{n}.png', optimize=True)
