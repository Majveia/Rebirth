# contact sheet: python3 tools/motion/sheet.py out.png columns cell_width a.png b.png ...
import sys
from PIL import Image
out, cols, cw, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]; ims = [i.resize((cw, round(i.height * cw / i.width)), Image.LANCZOS) for i in ims]
rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]; H = sum(max(i.height for i in r) + 6 for r in rows); S = Image.new('RGB', (cols * (cw + 6), H), (60, 20, 60)); y = 0
for r in rows:
    for k, i in enumerate(r): S.paste(i, (k * (cw + 6), y))
    y += max(i.height for i in r) + 6
S.save(out)
