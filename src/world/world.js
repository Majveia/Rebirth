// The living state of a realm: ground, solids, life, waves of rebirth, and the look that blends between asleep and alive.
import * as THREE from 'three';
import { G, F, MAX_WAVES } from '../core/globals.js';
import { GRADE_DEFAULT } from '../passes/post.js';
import { Terrain } from './terrain.js';
import { Solids } from './solids.js';
import { Story } from './story.js';

// every file in src/realms is a realm; its file name is its id. `dream:<seed>` loads realms/dream.js with the seed
const FILES = import.meta.env.DEV || import.meta.env.VITE_LABS ? import.meta.glob('../realms/*.js') : import.meta.glob(['../realms/*.js', '!../realms/lab*.js']); export const REALMS = Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k.split('/').pop().replace('.js', ''), v]));
const _v = new THREE.Vector3(), STEP = .75;
export class World {
  constructor(engine) { F.world = this; this.engine = engine; this.waves = []; this.listeners = {}; this.root = null; this.terrain = null; this.time = 0; this.timeScale = 1; this.solids = new Solids(); this.movers = []; this.story = new Story(this); this.lookOverride = null; }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); return () => { this.listeners[ev] = this.listeners[ev].filter(f => f !== fn); }; }
  emit(ev, data) { (this.listeners[ev] || []).slice().forEach(f => f(data)); }
  /** fetch a realm module (safe to call early, to warm the cache) */
  async fetch(id) { const [file, seed] = id.split(':'); if (!REALMS[file]) throw new Error('no realm ' + id); const m = (await REALMS[file]()).default; return typeof m === 'function' ? m(seed) : m; }
  async load(id) {
    const realm = await this.fetch(id); this.unload(); this.realm = realm; realm.id = id; const e = this.engine;
    this.root = new THREE.Group(); e.scene.add(this.root); this.fxRoot = new THREE.Group(); e.fx.add(this.fxRoot); this.waves.length = 0; G.uWaves.value.forEach(w => w.set(0, 0, 0, 0)); G.uLifeBase.value = G.uLifeSky.value = 0; G.uDrain.value.set(0, 0, 0, 1); this.story.begin(realm); this.story.sky = 0;
    e.setRealm(realm); if (realm.land) this.terrain = new Terrain(e, realm.land); this.applyLook(0);
    this.live = await realm.build({ engine: e, world: this, scene: this.root, fx: this.fxRoot, terrain: this.terrain, player: F.player, audio: F.audio, vfx: F.fx, quality: e.quality }) || {};
    this.story.ready(); this.solids.build(); e.rays.setRealm(realm, this); e.passes.gi?.setRealm?.(realm, this); e.passes.env.dirty = true; e.cut(); this.emit('realm', realm); return realm;
  }
  unload() { if (!this.realm) return; this.live?.dispose?.(); const e = this.engine; for (const g of [this.root, this.fxRoot]) { g.parent?.remove(g); g.traverse(o => { o.geometry?.dispose?.(); }); } this.terrain?.dispose(); this.terrain = null; this.solids.clear(); this.movers.length = 0; e.lights.length = 0; this.realm = null; this.live = null; this.emit('unload'); }
  /** highest thing you can stand on at (x,z) that is not above y + a step. Terrain has no caves, so land always wins if higher */
  groundAt(x, z, y = 1e9, info = null) {
    let h = -1e4, kind = 'void'; if (this.terrain) { h = this.terrain.heightAt(x, z); kind = 'land'; } if (this.realm?.walkWater && G.uWaterY.value > h) { h = G.uWaterY.value; kind = 'water'; } if (info) { info.kind = kind; info.item = null; info.mover = null; }
    if (this.solids.bvh) { const top = Math.min(y + STEP, 5e3), hit = this.solids.raycast(x, top, z, 0, -1, 0, Math.max(top - h, .01)); if (hit && hit.point.y > h && hit.normal.y > .25) { h = hit.point.y; if (info) { info.kind = 'solid'; info.item = hit.item; info.normal = hit.normal; } } }
    for (const m of this.movers) { const g = m.ground?.(x, z, y); if (g && g.y > h && g.y < y + STEP) { h = g.y; if (info) { info.kind = 'mover'; info.mover = m; info.normal = g.normal; } } }
    return this.live?.groundAt?.(x, z, y, h, info) ?? h;
  }
  normalAt(x, z, out = new THREE.Vector3(), e = .6, y = 1e9) { return out.set(this.groundAt(x - e, z, y) - this.groundAt(x + e, z, y), 2 * e, this.groundAt(x, z - e, y) - this.groundAt(x, z + e, y)).normalize(); }
  /** is the segment from a to b blocked by land or solids? returns distance to the hit or Infinity */
  castTo(a, b) { _v.subVectors(b, a); const L = _v.length(); if (L < 1e-4) return Infinity; _v.multiplyScalar(1 / L); let best = this.solids.raycast(a.x, a.y, a.z, _v.x, _v.y, _v.z, L, false)?.distance ?? Infinity; const n = Math.min(24, Math.ceil(L / .5)); for (let i = 1; i <= n; i++) { const t = L * i / n; if (t > best) break; if (a.y + _v.y * t < (this.terrain ? this.terrain.heightAt(a.x + _v.x * t, a.z + _v.z * t) : -1e4)) { best = t; break; } } return best; }
  /** start a front of rebirth. speed m/s; max = radius it stops at (Infinity = the whole world) */
  wave(pos, { max = 90, speed = 26, glow = 1 } = {}) { if (this.waves.length >= MAX_WAVES) this.waves.splice(Math.max(0, this.waves.findIndex(q => q.max !== Infinity)), 1); const w = { x: pos.x, y: pos.y, z: pos.z, r: .01, max, speed, glow }; this.waves.push(w); this.emit('wave', w); return w; }
  /** life 0..1 at a point, CPU side (for spawning, audio) */
  lifeAt(x, z) { let l = G.uLifeBase.value; for (const w of this.waves) l = Math.max(l, Math.min(1, Math.max(0, (w.r - Math.hypot(x - w.x, z - w.z)) / (5 + Math.min(w.r, 400) * .07)))); const d = G.uDrain.value; if (d.w < 1) { const k = Math.min(1, Math.max(0, .5 + .5 * (d.z - Math.hypot(x - d.x, z - d.y)) / (10 + d.z * .07))); l *= d.w + (1 - d.w) * k * k * (3 - 2 * k); } return l; }
  applyLook(l) {
    const k = this.realm.look(l), g = G; g.uSunDir.value.fromArray(k.sunDir).normalize(); g.uSunColor.value.fromArray(k.sunColor); g.uAmbient.value.fromArray(k.ambient || [1, 1, 1]); g.uFogColor.value.fromArray(k.fogColor || [1, 1, 1]); g.uFog.value.fromArray(k.fog || [.0003, .01, 0, 1]); g.uFogSun.value.fromArray(k.fogSun || [1, 1, 1, .76]);
    { const c = k.clear; if (c) { g.uClearA.value.set(c[0], c[1], c[2], c[6]); g.uClearB.value.set(c[3], c[4], c[5], 0); } else g.uClearA.value.w = 0; } if (k.wind) { g.uWind.value.x = k.wind[0]; g.uWind.value.y = k.wind[1]; g.uWind.value.z = k.wind[2]; } if (k.ember) g.uEmber.value.fromArray(k.ember); const v = this.engine.passes.volumetric.u; v.uMist.value.fromArray(k.mist || [0, .1, 0, .5]); v.uShaft.value.fromArray(k.shaft || [1, 1, 1, 200]); this.engine.look = k; this.engine.grade = { ...GRADE_DEFAULT, ...(k.grade || {}) }; this.lookOverride?.(this.engine, k);
  }
  update(dt) {
    this.time += dt; if (!this.realm) return; this.story.update(dt); const front = this.waves.reduce((m, w) => Math.max(m, w.r < w.max ? w.glow : 0), 0); let i = 0; for (const w of this.waves) { if (w.r < w.max) { w.r = Math.min(w.max, w.r + w.speed * dt); if (w.r >= w.max) this.emit('waveEnd', w); } G.uWaves.value[i++].set(w.x, w.y, w.z, w.r); } G.uWaveGlow.value += (front - G.uWaveGlow.value) * Math.min(1, dt * 2.5);
    G.uWind.value.w += dt * (.4 + G.uWind.value.z); this.applyLook(G.uLifeSky.value); this.live?.update?.(dt, this.time); if (this.terrain) this.terrain.update(this.engine.camera.position); if (G.uCall.value.w >= 0) { G.uCall.value.w += dt; if (G.uCall.value.w > 6) G.uCall.value.w = -1; }
  }
}
