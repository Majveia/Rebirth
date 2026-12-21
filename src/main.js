import * as THREE from 'three';
import { Engine } from './core/engine.js';
import { G, F } from './core/globals.js';
import { World } from './world/world.js';
import { Input } from './input/input.js';
import { Player } from './player/player.js';
import { Pilgrim } from './player/pilgrim.js';
import { CameraRig } from './player/camera.js';

const q = new URLSearchParams(location.search), test = q.has('test');
const canvas = document.getElementById('view');
const engine = new Engine(canvas, { quality: q.get('q') || undefined, test });
if (q.has('scale')) engine.scale = +q.get('scale');
const size = () => engine.resize(test ? +(q.get('w') || 960) : innerWidth, test ? +(q.get('h') || 540) : innerHeight, test ? 1 : Math.min(devicePixelRatio || 1, 3)); size(); addEventListener('resize', size);
const world = new World(engine), input = new Input(canvas), player = new Player(engine, world, input), pilgrim = new Pilgrim(engine), rig = new CameraRig(engine, player, input);

export function step(dt, render = true) {
  F.dt = dt; F.time += dt; G.uTime.value = F.time; G.uDt.value = dt; input.poll?.(); player.update(dt, rig.yaw); pilgrim.update(dt, player); rig.update(dt); world.update(dt); input.endFrame?.(); if (render) engine.render();
}
async function enter(id) { const r = await world.load(id); player.spawn(r.spawn || [0, 0, 0], r.yaw || 0); rig.snap(); return r; }

const ready = enter(q.get('realm') || 'nox').then(() => { if (!test) { let last = performance.now(); const loop = now => { requestAnimationFrame(loop); const ms = now - last; last = now; const dt = Math.min(.05, ms / 1000); step(dt); engine.governor.tick(ms, dt); }; requestAnimationFrame(loop); } });

// ---- scripted access for tools/shot.mjs and automated playtests
window.RB = {
  THREE, G, F, engine, world, player, pilgrim, rig, input, ready, enter, step,
  view(px, py, pz, tx, ty, tz, fov = 50) { rig.free = true; const c = engine.camera; c.position.set(px, py, pz); c.up.set(0, 1, 0); c.lookAt(tx, ty, tz); c.fov = fov; engine.cut(); },
  life(v) { G.uLifeBase.value = v; G.uLifeSky.value = v; world.applyLook(v); engine.passes.env.dirty = true; engine.cut(); },
  async run(n, dt = 1 / 60, render = true) { const gl = engine.gl, px = new Uint8Array(4); for (let i = 0; i < n; i++) { step(dt, render); if (render) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i % 4 === 3) await new Promise(r => setTimeout(r)); } },
  shot: () => new Promise(r => canvas.toBlob(b => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }, 'image/png')),
};
