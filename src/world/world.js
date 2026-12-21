// The living state of a realm: ground, colliders, life, waves of rebirth, and the look that blends between asleep and alive.
import * as THREE from 'three';
import { G, F, MAX_WAVES } from '../core/globals.js';
import { GRADE_DEFAULT } from '../passes/post.js';
import { Terrain } from './terrain.js';

export const REALMS = {
  nox: () => import('../realms/nox.js'),
};
const lerp = (a, b, t) => a + (b - a) * t, _v = new THREE.Vector3();
export class World {
  constructor(engine) { F.world = this; this.engine = engine; this.life = 0; this.waves = []; this.colliders = []; this.listeners = {}; this.root = null; this.terrain = null; this.time = 0; }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); return () => { this.listeners[ev] = this.listeners[ev].filter(f => f !== fn); }; }
  emit(ev, data) { (this.listeners[ev] || []).forEach(f => f(data)); }
  async load(id) {
    this.unload(); const mod = (await REALMS[id]()).default; const realm = this.realm = typeof mod === 'function' ? mod(id) : mod; const e = this.engine;
    this.root = new THREE.Group(); e.scene.add(this.root); this.fxRoot = new THREE.Group(); e.fx.add(this.fxRoot); this.life = 0; this.waves.length = 0; this.colliders.length = 0; G.uWaves.value.forEach(w => w.set(0, 0, 0, 0)); G.uLifeBase.value = G.uLifeSky.value = 0;
    if (realm.land) this.terrain = new Terrain(e, realm.land); e.setRealm(realm); this.applyLook(0); this.live = await realm.build({ engine: e, world: this, scene: this.root, fx: this.fxRoot, terrain: this.terrain, player: F.player, audio: F.audio, quality: e.quality }) || {}; e.passes.env.dirty = true; e.cut(); this.emit('realm', realm); return realm;
  }
  unload() { if (!this.realm) return; this.live?.dispose?.(); const e = this.engine; for (const g of [this.root, this.fxRoot]) { g.parent?.remove(g); g.traverse(o => { o.geometry?.dispose?.(); }); } this.terrain?.dispose(); this.terrain = null; e.lights.length = 0; this.realm = null; }
  /** walkable height under (x,z) */
  groundAt(x, z) { let h = -1e4; if (this.terrain) h = this.terrain.heightAt(x, z); if (this.realm?.walkWater) h = Math.max(h, G.uWaterY.value); const g = this.live?.groundAt?.(x, z, h); return g ?? h; }
  normalAt(x, z, out = new THREE.Vector3(), e = .6) { return out.set(this.groundAt(x - e, z) - this.groundAt(x + e, z), 2 * e, this.groundAt(x, z - e) - this.groundAt(x, z + e)).normalize(); }
  /** start a front of rebirth. speed m/s; max = radius it stops at (Infinity = the whole world) */
  wave(pos, { max = 90, speed = 26, glow = 1 } = {}) { if (this.waves.length >= MAX_WAVES) this.waves.shift(); const w = { x: pos.x, y: pos.y, z: pos.z, r: .01, max, speed, glow }; this.waves.push(w); this.emit('wave', w); return w; }
  look(life) { return this.realm.look(life); }
  applyLook(l) {
    const k = this.look(l), g = G; const s = _v.fromArray(k.sunDir).normalize(); g.uSunDir.value.copy(s); g.uSunColor.value.fromArray(k.sunColor); g.uAmbient.value.fromArray(k.ambient || [1, 1, 1]); g.uFogColor.value.fromArray(k.fogColor || [1, 1, 1]); g.uFog.value.fromArray(k.fog || [.0003, .01, 0, 1]); g.uFogSun.value.fromArray(k.fogSun || [1, 1, 1, .76]);
    if (k.wind) { g.uWind.value.x = k.wind[0]; g.uWind.value.y = k.wind[1]; g.uWind.value.z = k.wind[2]; } if (k.ember) g.uEmber.value.fromArray(k.ember); const v = this.engine.passes.volumetric.u; v.uMist.value.fromArray(k.mist || [0, .1, 0, .5]); v.uShaft.value.fromArray(k.shaft || [1, 1, 1, 200]); this.engine.look = k; this.engine.grade = { ...GRADE_DEFAULT, ...(k.grade || {}) };
  }
  update(dt) {
    this.time += dt; const front = this.waves.reduce((m, w) => Math.max(m, w.r < w.max ? w.glow : 0), 0); let i = 0; for (const w of this.waves) { if (w.r < w.max) { w.r = Math.min(w.max, w.r + w.speed * dt); if (w.r >= w.max) this.emit('waveEnd', w); } G.uWaves.value[i++].set(w.x, w.y, w.z, w.r); } G.uWaveGlow.value += (front - G.uWaveGlow.value) * Math.min(1, dt * 2.5);
    G.uWind.value.w += dt * (.4 + G.uWind.value.z); if (this.realm) { this.applyLook(G.uLifeSky.value); this.live?.update?.(dt, this.time); if (this.terrain) this.terrain.update(this.engine.camera.position); } if (G.uCall.value.w >= 0) { G.uCall.value.w += dt; if (G.uCall.value.w > 6) G.uCall.value.w = -1; }
  }
}
