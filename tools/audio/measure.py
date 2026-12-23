#!/usr/bin/env python3
"""Reads what render.mjs wrote and says what an ear would: loudness (ITU-R BS.1770), true peak, silence, brightness, width, clicks, DC, and how well the voice stands over the music.
usage: measure.py file.wav [...] [--png] [--hit 44.9] [--silence 15.0 16.8] [--quiet]"""
import sys, json, os
import numpy as np
from PIL import Image, ImageDraw
def load(p):
    b = open(p, 'rb').read(); i = b.index(b'data') + 8; sr = int(np.frombuffer(b[24:28], '<u4')[0]); return np.frombuffer(b[i:], '<f4').reshape(-1, 2).astype(np.float64), sr
def kweight(x, sr):
    n = len(x); m = 1 << int(np.ceil(np.log2(n + sr))); z = np.exp(-2j * np.pi * np.fft.rfftfreq(m)); f = lambda b, a: (b[0] + b[1] * z + b[2] * z * z) / (1 + a[0] * z + a[1] * z * z)
    H = f([1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, .73248077421585]) * f([1, -2, 1], [-1.99004745483398, .99007225036621]); return np.stack([np.fft.irfft(np.fft.rfft(x[:, c], m) * H, m)[:n] for c in range(2)], 1)
def windows(y, sr, win, hop=.1):
    c = np.vstack([np.zeros((1, 2)), np.cumsum(y * y, 0)]); w, h = int(win * sr), int(hop * sr); s = np.arange(0, max(1, len(y) - w), h); return s / sr, -.691 + 10 * np.log10(((c[s + w] - c[s]) / w).sum(1) + 1e-14)
def integrated(y, sr, a=0, b=None):
    y = y[int(a * sr):None if b is None else int(b * sr)]
    if len(y) < .5 * sr: return -99.
    _, m = windows(y, sr, .4); m = m[m > -70]
    if not len(m): return -99.
    e = 10 ** ((m + .691) / 10); g = -.691 + 10 * np.log10(e.mean()) - 10; return -.691 + 10 * np.log10(e[m > g].mean())
def truepeak(x):
    top = 0.
    for c in range(2):
        for i in range(0, len(x), 1 << 16):
            s = x[max(0, i - 64):i + (1 << 16) + 64, c]; F = np.fft.rfft(s); top = max(top, np.abs(np.fft.irfft(np.concatenate([F, np.zeros(len(s) * 2 - len(F) + 1)]), len(s) * 4) * 4).max())
    return 20 * np.log10(top + 1e-12)
def spec(x, sr, n=4096, hop=None):
    hop = hop or n // 2; w = np.hanning(n); k = max(1, (len(x) - n) // hop); return np.stack([np.abs(np.fft.rfft(x[i * hop:i * hop + n] * w)) ** 2 for i in range(k)], 1), np.fft.rfftfreq(n, 1 / sr), np.arange(k) * hop / sr
def clicks(x, sr):  # single-sample corners that the 20 ms around them do not explain
    d = np.abs(np.diff(x.mean(1), 3)); w = int(.02 * sr); n = len(d) // w; b = d[:n * w].reshape(n, w); pk = b.max(1); med = np.sqrt((b ** 2).mean(1)); prev = np.concatenate([[1e-9], med[:-1]]); r = pk / (np.maximum(med, 1e-9)); hot = np.where((pk > .012) & (r > 9))[0]; return [(round(i * w / sr, 2), round(float(r[i]), 1)) for i in hot]
def colour(v):
    v = np.clip(v, 0, 1)[..., None]; P = np.array([[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]], float); q = v * (len(P) - 1); i = np.clip(q.astype(int), 0, len(P) - 2)[..., 0]; f = q - i[..., None]; return (P[i] * (1 - f) + P[i + 1] * f).astype(np.uint8)
def picture(path, x, y, sr, meta):
    S, f, t = spec(x.mean(1), sr, 4096, max(512, len(x) // 1500)); H, W = 520, min(1500, S.shape[1]); g = np.geomspace(25, 20000, H); idx = np.clip(np.searchsorted(f, g), 1, len(f) - 1); D = 10 * np.log10(np.maximum.reduceat(S, np.unique(idx), 0) + 1e-9) if False else 10 * np.log10(S[idx] + 1e-9); D = D[:, np.linspace(0, S.shape[1] - 1, W).astype(int)][::-1]; top = np.percentile(D, 99.7); im = Image.new('RGB', (W + 50, H + 190), (12, 12, 16)); im.paste(Image.fromarray(colour((D - top + 78) / 78)), (50, 0)); d = ImageDraw.Draw(im); T = len(x) / sr
    for F in (50, 100, 200, 500, 1000, 2000, 5000, 10000): q = H - 1 - int(np.searchsorted(g, F)); d.text((4, q - 6), f'{F}', fill=(170, 170, 180)); d.line([(46, q), (50, q)], fill=(170, 170, 180))
    tm, m = windows(y, sr, .4); px = lambda a: 50 + a / T * W; py = lambda v: H + 10 + (np.clip(-v, 6, 66) - 6) / 60 * 130
    for v in (-10, -20, -30, -40, -50, -60): d.line([(50, py(v)), (W + 50, py(v))], fill=(40, 40, 50)); d.text((14, py(v) - 6), str(v), fill=(150, 150, 160))
    d.line([(px(a + .2), py(b)) for a, b in zip(tm, m)], fill=(255, 196, 90), width=2)
    for a in range(0, int(T) + 1, 5 if T < 100 else 10): d.line([(px(a), H), (px(a), H + 6)], fill=(200, 200, 210)); d.text((px(a) + 2, H + 150), str(a), fill=(180, 180, 190))
    for a, name in meta: d.line([(px(a), 0), (px(a), H + 145)], fill=(90, 160, 200)); d.text((px(a) + 3, H + 166), name, fill=(120, 190, 230))
    im.save(path)
def main():
    A = sys.argv[1:]; opt = lambda k, n: [float(v) for v in A[A.index(k) + 1:A.index(k) + 1 + n]] if k in A else None; files = [a for a in A if a.endswith('.wav')]
    for p in files:
        x, sr = load(p); y = kweight(x, sr); T = len(x) / sr; j = p[:-4] + '.json'; o = json.load(open(j)) if os.path.exists(j) else {}; tm, m = windows(y, sr, .4); ts, st = windows(y, sr, 3); corr = np.sum(x[:, 0] * x[:, 1]) / np.sqrt(np.sum(x[:, 0] ** 2) * np.sum(x[:, 1] ** 2) + 1e-20)
        print(f'{os.path.basename(p)}  {T:.1f}s  integrated {integrated(y, sr):.1f} LUFS  loudest .4s {m.max():.1f} @{tm[m.argmax()]:.1f}  3s {st.max():.1f}  true peak {truepeak(x):.2f} dBTP  sample peak {20 * np.log10(np.abs(x).max() + 1e-12):.2f}  DC {np.abs(x.mean(0)).max():.1e}  L-R {10 * np.log10(np.sum(x[:, 0] ** 2) / np.sum(x[:, 1] ** 2)):+.1f} dB  corr {corr:.2f}  clipped {int((np.abs(x) >= .999).sum())}')
        S, f, t = spec(x.mean(1), sr); E = S.sum(0) + 1e-20; cen = (S * f[:, None]).sum(0) / E; mid, side = x.mean(1), (x[:, 0] - x[:, 1]) / 2; bands = [(20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]; tot = S.sum(); print('  balance dB ', ' '.join(f'{a}:{10 * np.log10(S[(f >= a) & (f < b)].sum() / tot + 1e-12):.0f}' for a, b in bands))
        if '--quiet' not in A:
            for a in range(0, int(T), 10): L = []; print(f'  {a:4d}s ', ' '.join(f'{(m[(tm >= b) & (tm < b + 1)].max() if ((tm >= b) & (tm < b + 1)).any() else -99):4.0f}' for b in range(a, min(a + 10, int(T)))), '| cen', ' '.join(f'{np.median(cen[(t >= b) & (t < b + 2.5)]) if ((t >= b) & (t < b + 2.5)).any() else 0:4.0f}' for b in np.arange(a, min(a + 10, T), 2.5)), '| width', ' '.join(f'{np.sqrt((side[int(b * sr):int((b + 5) * sr)] ** 2).sum() / ((mid[int(b * sr):int((b + 5) * sr)] ** 2).sum() + 1e-16)):.2f}' for b in np.arange(a, min(a + 10, T), 5)))
        w = int(.02 * sr); r = np.sqrt((x[:len(x) // w * w] ** 2).reshape(-1, w * 2).mean(1)); dead = r < 1e-5; run = []; s = None
        for i, v in enumerate(np.append(dead, False)):
            if v and s is None: s = i
            if not v and s is not None:
                if (i - s) * .02 >= .1: run.append((round(s * .02, 2), round(i * .02, 2)))
                s = None
        print('  below -100 dBFS:', run[:12]); c = clicks(x, sr); print(f'  corners ({len(c)}):', c[:16])
        q = opt('--silence', 2)
        if q: a, b = q; z = x[int(a * sr):int(b * sr)]; print(f'  silence {a}-{b}: peak {20 * np.log10(np.abs(z).max() + 1e-12):.1f} dBFS')
        h = opt('--hit', 1)
        if h: h = h[0]; before = integrated(y, sr, h - 30.2, h - .2); peak = m[(tm >= h - .1) & (tm < h + 2)].max(); print(f'  hit at {h}: {peak:.1f} LUFS against {before:.1f} in the 30 s before = {peak - before:+.1f} LU')
        if o.get('log') and '--log' in A:
            L = o['log']; print('  each alone, loudest .4 s LUFS / centroid:', '  '.join(f"{n} {m[(tm >= a - .2) & (tm < (L[i + 1][0] - .4 if i + 1 < len(L) else a + 2.6))].max():.1f}/{np.median(cen[(t >= a) & (t < a + .8)]):.0f}" for i, (a, n) in enumerate(L)))
        if o.get('say') and os.path.exists(p[:-4] + '.voice.wav'):
            V, _ = load(p[:-4] + '.voice.wav'); M, _ = load(p[:-4] + '.music.wav'); off = .4; row = []; Vk, Mk = kweight(V, sr), kweight(M, sr)
            for at, name, dur in o['say']:
                a, b = int((at + off) * sr), int((at + off + dur) * sr); v, f, _ = spec(V[a:b].mean(1), sr, 1024, 512); u, _, _ = spec(M[a:b].mean(1), sr, 1024, 512); n = min(v.shape[1], u.shape[1]); v, u = v[:, :n], u[:, :n]; q = (f > 300) & (f < 4000); on = v[q].sum(0) > v[q].sum(0).max() * 1e-3; ratio = 10 * np.log10(v[q][:, on].sum() / (u[q][:, on].sum() + 1e-12)); B = [(400, 630), (630, 1000), (1000, 1600), (1600, 2500), (2500, 4000), (4000, 6300)]; ai = np.mean([np.clip((10 * np.log10((v[(f >= l) & (f < h_)][:, on].sum(0) + 1e-12) / (u[(f >= l) & (f < h_)][:, on].sum(0) + 1e-12)) + 12) / 30, 0, 1).mean() for l, h_ in B]); row.append(f'{name} {ratio:+.0f}dB/{ai:.2f}/{integrated(Vk, sr, at + off, at + off + dur):.0f}v{integrated(Mk, sr, at + off, at + off + dur):.0f}')
            print('  voice over music, 300-4000 Hz / articulation 0..1 / LUFS voice v music:\n   ', '  '.join(row))
        if o.get('trace'):
            Z = o['trace']; print('  uAudio max/mean', ' '.join(f'{max(z[i] for z in Z):.2f}/{np.mean([z[i] for z in Z]):.2f}' for i in (1, 2, 3, 4)), ' beats', Z[-1][5], ' voices most', max(z[6] for z in Z), ' backwards', sum(b[5] < a[5] - 1e-6 for a, b in zip(Z, Z[1:])))
        if '--png' in A: cue = [(v + .4, k) for k, v in (o.get('cue') or {}).items() if isinstance(v, (int, float))] or [(a, n) for a, n in o.get('log', [])]; picture(p[:-4] + '.png', x, y, sr, cue)
main()
