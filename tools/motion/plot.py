# telemetry → picture: python3 tools/motion/plot.py ride.json out.png     speed, height over ground, energy; camera turn rate and field of view; colour band = state
import json, math, sys
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); T = d['T'] if isinstance(d, dict) else d; ev = d.get('ev', []) if isinstance(d, dict) else []; W, P, L = 1200, 170, 60; t0, t1 = T[0]['t'], T[-1]['t']
wrap = lambda a: math.atan2(math.sin(a), math.cos(a)); X = lambda t: L + (t - t0) / max(t1 - t0, 1e-6) * (W - L - 12)
turn = [0] + [math.hypot(wrap(b['rot'][0] - a['rot'][0]), wrap(b['rot'][1] - a['rot'][1])) / b['dt'] * 57.3 for a, b in zip(T, T[1:])]
panels = [('speed m/s', [q['V'] for q in T], (255, 196, 110), None), ('over ground m', [max(q.get('gap', q.get('h', 0)), 0) for q in T], (120, 200, 255), None), ('camera turn deg/s', turn, (255, 130, 160), None), ('fov deg', [q['fov'] for q in T], (170, 230, 150), 40)]
C = dict(idle=(90, 90, 90), walk=(130, 120, 90), run=(190, 160, 80), surf=(230, 140, 40), jump=(120, 200, 120), air=(70, 130, 190), flap=(180, 230, 255), glide=(110, 180, 255), dive=(210, 80, 190), land=(255, 255, 255), call=(255, 230, 150))
im = Image.new('RGB', (W, len(panels) * P + 40), (14, 14, 18)); g = ImageDraw.Draw(im); y = 0
for name, v, col, lo in panels:
    lo = min(0, min(v)) if lo is None else min(lo, min(v)); hi = max(max(v), lo + 1); Y = lambda a: y + P - 12 - (a - lo) / (hi - lo) * (P - 30)
    g.line([(L, y + P - 12), (W - 12, y + P - 12)], fill=(50, 50, 60)); g.text((6, y + 6), name, fill=col); g.text((6, y + 20), f'{hi:.1f}', fill=(150, 150, 150)); g.text((6, y + P - 20), f'{lo:.1f}', fill=(150, 150, 150)); g.line([(X(q['t']), Y(a)) for q, a in zip(T, v)], fill=col, width=2); y += P
for a, b in zip(T, T[1:]): g.rectangle([X(a['t']), y + 4, X(b['t']) + 1, y + 16], fill=C.get(a['state'], (255, 0, 0)))
for e in ev:
    if e[1] != 'step': g.line([(X(e[0]), 14), (X(e[0]), y)], fill=(48, 48, 58)); g.text((X(e[0]) + 2, y + 18 + (hash(e[1]) % 2) * 9), str(e[1])[:6], fill=(150, 150, 160))
for s in range(int(t0), int(t1) + 1): g.text((X(s), y + 2), str(s), fill=(230, 230, 230)) if s % 2 == 0 else None
im.save(sys.argv[2])
