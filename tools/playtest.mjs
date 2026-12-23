// Plays the real game (no test mode, real clock, real input events) in headless Chromium and photographs it.
// node tools/playtest.mjs [--w 640] [--h 360] [--mobile] [--steps gate,prologue,skip,walk,climax,dive] [--out shots/play]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, has = k => process.argv.includes('--' + k);
const w = +arg('w', 640), h = +arg('h', 360), mobile = has('mobile'), out = arg('out', 'shots/play'), steps = arg('steps', 'gate,skip,walk,climax,dive').split(','), port = 5300 + Math.floor(Math.random() * 500), realm = arg('realm', '');
const srv = spawn('npx', ['vite', has('dist') ? 'preview' : 'dev', '--port', port, '--strictPort', '--logLevel', 'error'], { stdio: 'ignore', detached: true }); const stop = () => { try { process.kill(-srv.pid); } catch { /* gone */ } }; process.on('exit', stop);
for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${port}/`); break; } catch { await new Promise(r => setTimeout(r, 250)); } }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }), c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 }), p = await c.newPage(), errors = [];
await p.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('no pointer lock in tests')); }; });   // headless Chrome floods a locked page with synthetic pointer events: hundreds of megabytes in seconds
p.on('pageerror', e => errors.push('page: ' + e.message.slice(0, 300))); p.on('console', m => { const t = m.text(); if (['error', 'warning'].includes(m.type()) && !/KHR_parallel_shader_compile|GPU stall|GroupMarker|software WebGL|swiftshader/i.test(t)) errors.push(m.type() + ': ' + t.slice(0, 300)); });
const wait = s => p.waitForTimeout(s * 1000), state = () => p.evaluate(() => ({ film: RB.director.active?.id || null, t: +(RB.director.active?.t || 0).toFixed(1), realm: RB.world.realm?.id, story: RB.world.story.state, pos: RB.player.pos.toArray().map(v => +v.toFixed(1)), voice: +(RB.audio.voiceLevel || 0).toFixed(2), audio: RB.audio.ctx?.state, frames: RB.F.frame, fps: +(RB.engine.governor?.fps || 0).toFixed?.(1) })), shot = async n => { await p.screenshot({ path: `${out}_${n}.png`, timeout: 400000 }); console.log(n.padEnd(12), JSON.stringify(await state())); };
fs.mkdirSync('shots', { recursive: true }); const t0 = Date.now(); await p.goto(`http://localhost:${port}/?q=${arg('q', 'low')}${realm ? '&realm=' + realm : ''}${arg('url', '')}`); await p.waitForFunction(() => window.RB?.world?.realm && RB.director.active, null, { timeout: 120000 }); console.log('booted in', ((Date.now() - t0) / 1000).toFixed(1), 's'); await wait(3);
const tap = async (x = w / 2, y = h / 2) => mobile ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
const until = async (test, max = 90) => { for (let i = 0; i < max * 2; i++) { if (await p.evaluate(test)) return true; await p.evaluate(() => RB.run(15, 1 / 30, false)); } errors.push('test: waited in vain for ' + test); return false; };   // time passes without pictures
for (const s of steps) {
  if (s === 'gate') { await shot('gate'); await tap(); await wait(4); await shot('begun'); }
  if (s === 'prologue') for (const t of (arg('at', '10,20,32,45,51,58,61,68')).split(',').map(Number)) { await until(`!RB.director.active || RB.director.active.t > ${t - .55}`); await p.evaluate(() => RB.run(8, 1 / 20, true)); await shot('pro' + t); }
  if (s === 'skip') { await p.evaluate(() => RB.director.skip()); await until('!RB.director.active'); await wait(1.5); await shot('free'); }
  if (s === 'walk') { await p.keyboard.down('KeyW'); await wait(4); await shot('walk'); await p.keyboard.down('ShiftLeft'); await wait(4); await p.keyboard.press('Space'); await wait(1); await shot('surge'); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft'); await p.keyboard.press('KeyE'); await wait(1.5); await shot('call'); }
  if (s === 'climax') { await p.evaluate(() => RB.world.story.awaken()); await until("RB.director.active?.id === 'reveal'"); await p.evaluate(() => RB.run(60, 1 / 30, false)); await wait(5); await shot('wave'); await until("RB.world.story.state === 'alive' && !RB.director.active"); await wait(4); await shot('alive'); }
  if (s === 'dive') { await p.evaluate(() => { RB.world.story.eye ? RB.world.emit('dive', RB.world.story.eye) : RB.travel('aurum'); }); await until("RB.director.active?.id === 'dive'"); await wait(3); await shot('fall'); await until('!RB.director.active'); await wait(4); await shot('arrived'); }
}
console.log(errors.length ? 'ERRORS\n' + [...new Set(errors)].slice(0, 12).join('\n') : 'no errors'); await b.close(); stop(); process.exit(errors.length ? 1 : 0);
