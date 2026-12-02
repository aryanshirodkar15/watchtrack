# Shrinks the launch images from make-splash.mjs: 256-colour PNGs with
# Floyd-Steinberg dithering keep the soft gradient smooth at about a sixth
# of the size. Run after make-splash.mjs:  python3 scripts/shrink-splash.py
import glob
from PIL import Image

for path in glob.glob("public/splash/*.png"):
    image = Image.open(path).convert("RGB")
    image.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(path, optimize=True)
    print("shrank", path)
