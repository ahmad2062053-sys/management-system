# Shrinks the generated PNGs (palette, no visible change). Used by tools/make-icons.js.
import sys, os
from PIL import Image
d = sys.argv[1]
before = after = 0
for f in sorted(os.listdir(d)):
    if not f.endswith(".png"): continue
    p = os.path.join(d, f); before += os.path.getsize(p)
    im = Image.open(p).convert("RGBA")
    # launch screens are mostly one flat colour: a 256-colour palette looks the same and is 6x smaller;
    # icons are small already and keep full colour so the yellow gradient stays smooth
    if f.startswith("splash"):
        q = im.convert("RGB").quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    else:
        q = im
    q.save(p, optimize=True)
    after += os.path.getsize(p)
print(before//1024, "KB ->", after//1024, "KB")
