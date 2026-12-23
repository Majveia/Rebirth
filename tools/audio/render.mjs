// Renders the sound of the game without a sound card, for measuring. Nothing is served, nothing stays running.
// node tools/audio/render.mjs prologue arc:nox alive:vesper [--out dir] [--plain (no worklet)] [--low] [--sec 60] [--fps 30] [--stems]
import { chromium } from 'playwright';
import { build } from 'vite';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..'), A = process.argv.slice(2), has = k => A.includes('--' + k), arg = (k, d) => has(k) ? A[A.indexOf('--' + k) + 1] : d, out = path.resolve(ROOT, arg('out', 'shots/sound')), jobs = A.filter((a, i) => !a.startsWith('--') && !['--out', '--sec', '--fps', '--next', '--without'].includes(A[i - 1]));
const made = await build({ root: ROOT, configFile: false, logLevel: 'error', publicDir: false, build: { write: false, minify: false, lib: { entry: path.join(HERE, 'stage.js'), formats: ['iife'], name: 'RB_SOUND' } } }), code = [made].flat()[0].output.find(o => o.type === 'chunk').code; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); let bad = 0;
try { for (const job of jobs) {
  const c = await b.newContext({ acceptDownloads: true }), p = await c.newPage(); p.on('console', m => { if (['error', 'warning'].includes(m.type())) { bad++; console.log(' ', m.type(), m.text().slice(0, 300)); } }); p.on('pageerror', e => { bad++; console.log('  page', e.message.slice(0, 300)); });
  await p.route('http://localhost/**', r => { const f = /voice\/(\w+\.mp3)/.exec(r.request().url()); return f ? r.fulfill({ body: fs.readFileSync(path.join(ROOT, 'public/voice', f[1])), contentType: 'audio/mpeg' }) : r.fulfill({ body: '<!doctype html><title>sound</title>', contentType: 'text/html' }); }); await p.goto('http://localhost/'); await p.addScriptTag({ content: code });
  const [scene, realm, next] = job.split(':'), o = await p.evaluate(x => window.renderScene(x), { scene, realm: realm || 'nox', next, sec: +arg('sec', 0) || undefined, fps: +arg('fps', 30), plain: has('plain'), low: has('low'), without: arg('without', '').split(',') }), name = job.replace(/:/g, '-') + (has('plain') ? '-plain' : '') + (has('low') ? '-low' : '');
  for (const [i, s] of [[0, ''], ...(has('stems') || o.say.length ? [[2, '.music'], [4, '.voice']] : []), ...(scene === 'fx' ? [[6, '.sfx']] : [])]) { const w = p.waitForEvent('download'); await p.evaluate(([i, n]) => window.saveStem(i, n), [i, name + s + '.wav']); await (await w).saveAs(path.join(out, name + s + '.wav')); }
  fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(o)); const { trace, log, cue, say, ...show } = o; console.log(name, JSON.stringify(show)); await c.close();
} } finally { await b.close(); } process.exit(bad ? 1 : 0);
