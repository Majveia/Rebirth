#!/usr/bin/env node
// Blind test: puts two images side by side in random order. The key is written to a separate file the judge must not open.
// node tools/ab.mjs old.png new.png --out shots/ab_01.png      → shots/ab_01.png + shots/ab_01.key.json
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const [a, b] = process.argv.slice(2).filter(x => !x.startsWith('--')); const oi = process.argv.indexOf('--out'); const out = oi > 0 ? process.argv[oi + 1] : 'shots/ab.png'; const files = process.argv.slice(2).filter((x, i, s) => !x.startsWith('--') && s[i - 1] !== '--out'); const flip = crypto.randomInt(2) === 1; const [L, R] = flip ? [files[1], files[0]] : [files[0], files[1]];
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
l, r, o = sys.argv[1:4]; a = Image.open(l).convert('RGB'); b = Image.open(r).convert('RGB')
if b.size != a.size: b = b.resize(a.size, Image.LANCZOS)
w, h = a.size; vert = w > h * 1.2; g = 12; bar = 28
im = Image.new('RGB', (w, h*2+g+bar*2) if vert else (w*2+g, h+bar), (18,18,18)); d = ImageDraw.Draw(im)
if vert: d.text((10, 8), 'A', fill=(255,255,255)); im.paste(a, (0, bar)); d.text((10, h+bar+g+8), 'B', fill=(255,255,255)); im.paste(b, (0, h+bar*2+g))
else: d.text((10, 8), 'A', fill=(255,255,255)); im.paste(a, (0, bar)); d.text((w+g+10, 8), 'B', fill=(255,255,255)); im.paste(b, (w+g, bar))
im.save(o)`, L, R, out]); fs.writeFileSync(out.replace(/\.png$/, '.key.json'), JSON.stringify({ A: L, B: R })); console.log(out, '(key written separately)');
