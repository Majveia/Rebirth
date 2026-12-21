#!/usr/bin/env node
// Deterministic screenshots of the running universe (software GL, no GPU needed).
// node tools/shot.mjs --realm nox --view "0,3,12,0,2,0,50" --life 0 --frames 16 --w 960 --h 540 --q high --out shots/a.png
//   --time 12        advance the simulation this many seconds first (no rendering)
//   --eval "js"      run in the page after load, before --time (has RB: RB.G, RB.world, RB.player, RB.engine, RB.view(...))
//   --after "js"     run after --time, before the frames
//   --play           keep the third-person camera (don't use --view)
//   --seq 5 --every 0.4   write a contact sequence out_0.png… (motion check), advancing every seconds between
//   --scale 1        internal resolution scale (default tier value). --errors prints console output only.
import { chromium } from 'playwright'; import { createServer } from 'vite'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const a = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) { const k = av[i].slice(2); a[k] = av[i + 1] === undefined || av[i + 1].startsWith('--') ? true : av[++i]; }
const lockDir = process.env.RB_LOCKS || '/tmp/claude-0/s/245277838836/scratchpad/locks', SLOTS = +(process.env.RB_SLOTS || 3); fs.mkdirSync(lockDir, { recursive: true }); let lock = null;
const alive = p => { try { process.kill(p, 0); return true; } catch { return false; } };
async function acquire() { const t0 = Date.now(); for (;;) { for (let s = 0; s < SLOTS; s++) { const f = path.join(lockDir, 'slot' + s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; return (Date.now() - t0) / 1000; } catch { try { const p = +fs.readFileSync(f, 'utf8'); if (p && !alive(p)) fs.rmSync(f, { force: true }); } catch { /* raced */ } } } await new Promise(r => setTimeout(r, 400 + Math.random() * 400)); } }
const release = () => { if (lock) { fs.rmSync(lock, { force: true }); lock = null; } }; process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { release(); process.exit(1); });
const waited = await acquire(); const T0 = Date.now(); const srv = await createServer({ root, configFile: path.join(root, 'vite.config.js'), logLevel: 'error', cacheDir: path.join(root, 'node_modules/.vite-' + process.pid), server: { port: 5200 + (process.pid % 3000), strictPort: false, hmr: false, watch: null, host: '127.0.0.1' } }); await srv.listen(); const base = srv.resolvedUrls.local[0];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] }); let code = 0;
try {
  const w = +(a.w || 960), h = +(a.h || 540); const pg = await b.newPage({ viewport: { width: Math.min(w, 1600), height: Math.min(h, 1200) }, deviceScaleFactor: 1 }); const log = []; pg.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning' || a.log) && !/GPU stall due to ReadPixels/.test(t)) log.push(`[${m.type()}] ${t.slice(0, 2500)}`); }); pg.on('pageerror', e => log.push('[pageerror] ' + (e.stack || e).toString().slice(0, 1500)));
  const url = `${base}${a.page || 'index.html'}?test=1&w=${w}&h=${h}&realm=${a.realm || 'nox'}&q=${a.q || 'high'}${a.scale ? '&scale=' + a.scale : ''}${a.query ? '&' + a.query : ''}`; await pg.goto(url, { waitUntil: 'load', timeout: 180000 }); await pg.waitForFunction('window.RB && window.RB.ready', null, { timeout: 180000 }); await pg.evaluate('RB.ready');
  const run = async js => { const r = await pg.evaluate(`(async()=>{ ${js} })()`); if (r !== undefined) console.log('eval →', JSON.stringify(r)); };
  if (a.life !== undefined) await run(`RB.life(${+a.life})`); if (a.eval) await run(a.eval); if (a.time) await run(`await RB.run(${Math.round(+a.time * 60)}, 1/60, false)`); if (a.view) await run(`RB.view(${a.view})`); if (a.after) await run(a.after);
  const out = path.resolve(a.out || 'shots/out.png'); fs.mkdirSync(path.dirname(out), { recursive: true }); const frames = +(a.frames || 14), tl = Date.now(); const save = async f => { const d = await pg.evaluate('RB.shot()'); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); };
  await run(`await RB.run(${frames}, ${a.dt || '1/60'})`); if (a.seq) { const n = +a.seq, ev = +(a.every || .4); for (let i = 0; i < n; i++) { if (i) await run(`await RB.run(${Math.max(1, Math.round(ev * 60) - 5)}, 1/60, false); await RB.run(5)`); await save(out.replace(/\.png$/, `_${i}.png`)); } } else await save(out);
  if (log.length) { console.log([...new Set(log)].slice(0, 30).join('\n')); if (log.some(l => /pageerror|THREE.WebGLProgram|INVALID_|GL_INVALID/.test(l))) code = 2; }
  console.log(`${out}  load ${((tl - T0) / 1000).toFixed(1)}s render ${((Date.now() - tl) / 1000).toFixed(1)}s (${((Date.now() - tl) / 1000 / frames).toFixed(2)}s/frame) queued ${waited.toFixed(0)}s`);
} catch (e) { console.error(String(e).slice(0, 3000)); code = 1; } finally { await b.close(); await srv.close(); fs.rmSync(path.join(root, 'node_modules/.vite-' + process.pid), { recursive: true, force: true }); release(); process.exit(code); }
