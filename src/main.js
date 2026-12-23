import * as THREE from 'three';
import { Engine } from './core/engine.js';
import { G, F } from './core/globals.js';
import { World } from './world/world.js';
import { Journey, save } from './world/journey.js';
import { fromAddress } from './world/dreams.js';
import { Input } from './input/input.js';
import { Player } from './player/player.js';
import { Pilgrim } from './player/pilgrim.js';
import { CameraRig } from './player/camera.js';
import { Audio } from './audio/audio.js';
import { FX } from './fx/fx.js';
import { UI } from './ui/ui.js';
import { Director } from './cine/director.js';

const q = new URLSearchParams(location.search), test = q.has('test'), canvas = document.getElementById('view');
/** a quiet card instead of a black screen */
function sorry(a, b, act) { let e = document.getElementById('boot'); if (!e) { e = document.createElement('div'); e.id = 'boot'; document.body.append(e); } e.className = 'sorry'; e.textContent = ''; const p = document.createElement('p'), s = document.createElement('small'); p.textContent = a; s.textContent = b; e.append(p, s); if (act) e.addEventListener('pointerdown', act); }
if (!document.createElement('canvas').getContext('webgl2')) { sorry('This universe is drawn with WebGL 2, and this browser does not offer it.', 'a current Chrome, Edge, Safari or Firefox with graphics acceleration will'); throw new Error('no WebGL 2'); }
const engine = new Engine(canvas, { quality: q.get('q') || undefined, test }); if (q.has('scale')) engine.scale = +q.get('scale');
const size = () => engine.resize(test ? +(q.get('w') || 960) : innerWidth, test ? +(q.get('h') || 540) : innerHeight, test ? 1 : Math.min(devicePixelRatio || 1, 3)); size(); addEventListener('resize', size);
const ctx = { THREE, G, F, engine, quality: engine.quality, params: q }; ctx.progress = p => document.getElementById('boot')?.style.setProperty('--p', p.toFixed(3)); ctx.world = new World(engine); ctx.input = new Input(canvas); ctx.player = new Player(engine, ctx.world, ctx.input); ctx.pilgrim = new Pilgrim(engine, ctx); ctx.rig = new CameraRig(engine, ctx.player, ctx.input); ctx.audio = new Audio(ctx); ctx.fx = new FX(engine, ctx.world); ctx.ui = new UI(document.getElementById('ui'), ctx); ctx.director = new Director(ctx); ctx.journey = new Journey(ctx);
const { world, input, player, pilgrim, rig, audio, fx, ui, director, journey } = ctx;

/** one tick of the universe. dt = real seconds; the world may run slower (world.timeScale) */
export function step(dt, render = true) {
  journey.update(dt); const w = dt * world.timeScale; F.dt = w; F.time += w; G.uTime.value = F.time; G.uDt.value = Math.max(w, 1e-4);
  input.poll(dt); player.update(w, rig.yaw); world.update(w); pilgrim.update(w, player); director.update(dt); rig.update(dt); fx.update(w); audio.update(dt, engine.camera, player); ui.update(dt); input.endFrame(); if (render) engine.render();
}
async function boot() {
  const s = save.load(), asked = q.get('realm') || fromAddress(); await Promise.all([journey.enter(asked || (s.seen ? s.realm : 'nox')), pilgrim.ready]); if (test) return;
  let last = performance.now(); const loop = now => { requestAnimationFrame(loop); const ms = Math.max(0, now - last); last = Math.max(last, now); /* after a long block the first frame carries a time from before it: never run backwards */ if (document.hidden || window.RB.hold) return; const dt = Math.min(.05, ms / 1000); engine.governor.open(); step(dt); engine.governor.close(); engine.governor.tick(ms, dt); }; requestAnimationFrame(loop);
  if (q.has('skip')) { journey.open = true; addEventListener('pointerdown', () => audio.unlock(), { once: true }); return; }
  const first = !asked && !s.seen; if (first) director.play('gate'); director.veil.ready(); await ui.gate(first); audio.unlock(); journey.open = true; if (!first) journey.greet();
  if (first) { await director.play('prologue'); save.data.seen = true; save.store(); } else await director.play('arrive');
}
const ready = boot(); ready.catch(e => { console.error(e); sorry('Something went dark while this universe was being built.', 'reload to try again'); });
addEventListener('hashchange', () => { const id = fromAddress(); if (id && id !== world.realm?.id && journey.open) journey.travel(id); });
// a phone may take the picture away to save memory: ask for it back instead of standing there black
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); window.RB.hold = true; sorry('The light went out.', 'touch to bring it back', () => location.reload()); });

// ---- scripted access: tools/shot.mjs, automated playtests, curious people in the console
let script = null, track = null;
window.RB = {
  ...ctx, ready, step, travel: id => journey.travel(id), enter: id => journey.enter(id),
  /** fixed camera: position, target, fov */
  view(px, py, pz, tx, ty, tz, fov = 50) { rig.free = true; const c = engine.camera; c.up.set(0, 1, 0); c.position.set(px, py, pz); c.lookAt(tx, ty, tz); c.fov = fov; engine.cut(); },
  /** whole realm at this life, instantly */
  life(v) { G.uLifeBase.value = v; G.uLifeSky.value = v; world.story.sky = v; if (v >= 1) { world.story.state = 'alive'; } world.applyLook(v); engine.passes.env.dirty = true; engine.cut(); },
  /** hold keys on a timetable: [['KeyW',0,4],['Space',1,1.2]] (seconds from now) */
  keys(list) { script = list.map(([c, a, b]) => [c, F.time + a, F.time + b]); },
  record() { return window.__track = track = []; },
  async run(n, dt = 1 / 60, render = true) {
    const gl = engine.gl, px = new Uint8Array(4); for (let i = 0; i < n; i++) {
      if (script) for (const k of script) { const on = F.time >= k[1] && F.time < k[2]; if (on && !k[3]) { k[3] = true; dispatchEvent(new KeyboardEvent('keydown', { code: k[0], key: k[0], bubbles: true })); } else if (!on && k[3]) { k[3] = false; dispatchEvent(new KeyboardEvent('keyup', { code: k[0], key: k[0], bubbles: true })); } }
      step(dt, render); if (track) track.push({ t: F.time, p: player.pos.toArray(), v: player.vel.toArray(), yaw: player.yaw, state: player.state, grounded: player.grounded, energy: player.energy, cam: engine.camera.position.toArray(), fov: engine.camera.fov });
      if (render) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i % 4 === 3) await new Promise(r => setTimeout(r));
    }
  },
  /** true: the live loop stands still and only run() moves time (films then count its steps instead of the clock) */
  hold: false,
  shot: () => new Promise(r => canvas.toBlob(b => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }, 'image/png')),
};
