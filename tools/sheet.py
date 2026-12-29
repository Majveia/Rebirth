# Contact sheet: python3 tools/sheet.py out.png cols label=img.png label=img.png …
import sys
from PIL import Image, ImageDraw
out, cols, items = sys.argv[1], int(sys.argv[2]), [a.split('=', 1) if '=' in a else ('', a) for a in sys.argv[3:]]
ims = [(l, Image.open(f).convert('RGB')) for l, f in items]; w, h = ims[0][1].size; cols = min(cols, len(ims)); rows = -(-len(ims) // cols); g = 6; bar = 18
S = Image.new('RGB', (cols * w + (cols - 1) * g, rows * (h + bar) + (rows - 1) * g), (24, 24, 24)); d = ImageDraw.Draw(S)
for i, (l, im) in enumerate(ims):
    x, y = (i % cols) * (w + g), (i // cols) * (h + bar + g); d.text((x + 6, y + 3), l, fill=(200, 200, 200)); S.paste(im if im.size == (w, h) else im.resize((w, h), Image.LANCZOS), (x, y + bar))
S.save(out)
