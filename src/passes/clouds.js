// An ocean of cloud you can fly through. Its great forms and their light are baked into a volume; the rest is ray-marched, one pixel in four each frame, and laid over the sky and the land before water.
// Realms opt in with realm.clouds = life => ({ … }) (or a plain object). Lengths in metres:
//   sea      height of the mean surface            swell   height of the long waves        tower  height of the thunderheads     skin   depth over which cloud gathers density
//   scale    size of the largest billows           density extinction per metre            erode  how torn the edges are 0..1    billow how far billows push the surface (in skins)
//   ambient  gain on sky light                     sun     gain on sun light               haze   metres to dissolve into sky    storm  0..1 lightning
//   rays     light held by the clear air per metre (about 5e-5): towers cast shafts through it
//   disc     angular radius of the visible sun         path   how much brighter the crests below a low sun: its road over the sea
//   wind     [x, y, z] metres per second           far     how far to march
//   towers   [[x, z, radius, height 0..1], …] up to 16 thunderheads (default: a dozen around a clearing of `clear` metres at the origin).
// sea, swell and towers are fixed when the realm loads; everything else may change with life. If the sun moves, the light is baked again a few slices a frame.
// engine.passes.clouds.strike(x, y, z, power) lights the inside of the clouds; .bolt (xyz, w = brightness now) can drive sound and drawn lightning.
// Other shaders: `${CLOUD_SHADOW}` gives cloudShadow(P) 0..1, the sunlight that clouds let through to any point; `${CLOUD_VEIL}` gives effects cloudVeil(P) 0..1, how much of P is seen through them.
import * as THREE from 'three';
import { Pass, rt } from '../core/fsq.js';
import { G, F } from '../core/globals.js';
import { airOf } from '../glsl/sky.js';
import { CLOUD_TRACE, CLOUD_FORM, CLOUD_LIGHT, CLOUD_MAP, CLOUD_RESOLVE, CLOUD_LAY, CLOUD_LAND, CLOUD_N, CLOUD_D, MAX_TOWERS } from '../glsl/sky/clouds.js';
export { CLOUD_SHADOW, CLOUD_VEIL } from '../glsl/sky/clouds.js';

const v4 = () => ({ value: new THREE.Vector4() }), BASE = { sea: 0, swell: 170, tower: 800, skin: 62, scale: 430, density: .095, erode: .68, billow: 2.9, ambient: 1, sun: 1, haze: 9000, storm: 0, rays: 0, disc: .0165, path: 0, wind: [6, 0, 2], far: 16000, clear: 1100 };
G.uCloudL ||= v4(); G.uCloudS ||= v4(); G.uCloudW ||= v4(); G.uCloudV ||= v4(); G.tCloudVol ||= { value: null }; G.tCloudSeen ||= { value: null }; G.tCloudFar ||= { value: null };
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const volume = () => new THREE.WebGL3DRenderTarget(CLOUD_N, CLOUD_N, CLOUD_D, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false });
const ORDER = { 2: [0, 3, 1, 2], 3: [0, 4, 8, 2, 6, 1, 5, 3, 7] };
export class CloudPass {
  constructor(engine) { this.engine = engine; this.enabled = false; this.bolt = new THREE.Vector4(0, 0, 0, 0); this.drift = new THREE.Vector3(); this.lit = new THREE.Vector3(); this.next = 2; this.power = 0; this.age = 9; this.n = this.slice = 0; this.u = { uCloudA: v4(), uBolt: { value: this.bolt }, uSub: v4(), uHaze: v4(), tCur: { value: null }, tFar: { value: null }, tHist: { value: null } }; }
  setRealm(realm) { this.of = realm.clouds; this.enabled = !!this.of; this.n = 0; this.u.uHaze.value.x = airOf(realm) ? 1 : 0; if (!this.enabled) { G.uCloudV.value.set(0, 0, 0, 1); return; } this.build(); this.sculpt(this.state(0)); if (this.w) this.resize(this.w, this.h); }
  state(life) { return { ...BASE, ...(typeof this.of === 'function' ? this.of(life) : this.of) }; }
  /** swells and thunderheads, once, slice by slice */
  sculpt(c) {
    const r = this.engine.renderer, rnd = mulberry(c.seed || 7), list = c.towers || Array.from({ length: 13 }, (_, i) => { const a = i * 2.39996 + rnd() * .7, d = c.clear + 420 + (CLOUD_LAND * .5 - c.clear) * Math.sqrt(rnd()); return [Math.cos(a) * d, Math.sin(a) * d, 260 + 360 * rnd(), .42 + .58 * rnd()]; });
    const y0 = c.sea - c.swell - 60, y1 = c.sea + Math.max(c.swell * 1.4, c.tower * 1.10) + 150, map = rt(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }), at = v4(); this.box = { y0, h: y1 - y0, ys: c.sea + c.swell, tower: c.tower };
    const chart = new Pass('clouds-chart', { frag: CLOUD_MAP }), form = new Pass('clouds-form', { frag: CLOUD_FORM, uniforms: { uForm: at, tCloudMap: { value: map.texture }, uTowers: { value: Array.from({ length: MAX_TOWERS }, (_, i) => new THREE.Vector4(...(list[i] || [0, 0, 1, 0]))) } } });
    chart.render(r, map); for (let i = 0; i < CLOUD_D; i++) { at.value.set(y0 + (i + .5) / CLOUD_D * (y1 - y0), c.sea, c.swell, c.tower); form.render(r, this.form, i); } chart.dispose(); form.dispose(); map.dispose(); this.fresh = true;
  }
  light(slices) { const b = this.box, r = this.engine.renderer, u = this.lamp.uniforms.uForm.value; for (; slices > 0; slices--) { u.set((this.slice + .5) / CLOUD_D, b.y0, b.h, 0); this.lamp.render(r, this.vol, this.slice); this.slice = (this.slice + 1) % CLOUD_D; if (!this.slice) break; } }
  build() {
    if (this.trace) return; const id = this.engine.quality.id, steps = { low: 40, medium: 56, high: 72, ultra: 96 }[id] || 72; this.block = (this.engine.quality.clouds || 1) < .6 ? 3 : 2;
    this.form = volume(); this.vol = volume(); G.tCloudVol.value = this.vol.texture; this.lamp = new Pass('clouds-light', { frag: CLOUD_LIGHT, uniforms: { uForm: v4(), tForm: { value: this.form.texture } } });
    this.trace = new Pass('clouds', { uniforms: this.u, defines: { STEPS: steps }, out: false, frag: CLOUD_TRACE }); this.resolve = new Pass('clouds-resolve', { uniforms: this.u, frag: CLOUD_RESOLVE }); this.lay = new Pass('clouds-lay', { uniforms: this.u, blend: 'fog', frag: CLOUD_LAY });
  }
  resize(w, h) { this.w = w; this.h = h; if (!this.enabled) return; for (const t of ['raw', 'a', 'b']) this[t]?.dispose(); this.raw = rt(Math.ceil(w / this.block), Math.ceil(h / this.block), { count: 2 }); this.a = rt(w, h); this.b = rt(w, h); this.n = 0; }
  strike(x, y, z, power = 1) { this.bolt.set(x, y, z, 0); this.power = power; this.age = 0; }
  update() {
    const life = Math.max(G.uLifeSky.value, G.uLifeOverride.value), c = this.state(life), dt = F.dt, b = this.box, cam = G.uCam.value, sun = G.uSunDir.value; this.drift.x -= c.wind[0] * dt; this.drift.y -= c.wind[1] * dt; this.drift.z -= c.wind[2] * dt;
    G.uCloudL.value.set(c.sea, c.swell, c.tower, c.skin); G.uCloudS.value.set(c.scale, c.density, c.erode, c.billow); G.uCloudW.value.set(this.drift.x, this.drift.y, this.drift.z, c.far); G.uCloudV.value.set(b.y0, 1 / b.h, b.ys, b.tower / c.tower); this.u.uCloudA.value.set(c.ambient * (1 + .9 * c.storm), c.sun, c.haze, c.rays); this.u.uHaze.value.y = c.disc; this.u.uHaze.value.z = c.path; this.u.uHaze.value.w = c.path && this.engine.quality.id !== 'low' ? 1.15 : 0;
    if (this.fresh) { this.fresh = false; this.lit.copy(sun); this.slice = 0; this.light(CLOUD_D); } else if (this.slice || this.lit.distanceToSquared(sun) > 4e-6) { if (!this.slice) this.lit.copy(sun); this.light(4); }
    // lightning: a few stuttering strokes, then dark again
    this.age += dt; if (!F.test && c.storm > 0 && (this.next -= dt) < 0) { this.next = (2 + 9 * Math.random() ** 2) / c.storm; const a = Math.random() * 6.283, d = 500 + 3800 * Math.random(); this.strike(cam.x + Math.cos(a) * d, c.sea + 60 + Math.random() * c.tower * .5, cam.z + Math.sin(a) * d, .5 + Math.random()); }
    const t = this.age; this.bolt.w = t > 1.2 ? 0 : this.power * (Math.exp(-t * 14) + .7 * Math.exp(-Math.abs(t - .16) * 30) + .9 * Math.exp(-Math.abs(t - .31) * 18) + .15 * Math.exp(-t * 3));
  }
  render(t) {
    if (!this.enabled || !this.raw) return; const r = this.engine.renderer, u = this.u, B = this.block, m = B * B; this.update(); if (this.engine.passes.taa.u.uReset.value > .5) this.n = 0;
    const k = ORDER[B][this.n % m]; u.uSub.value.set(k % B, k / B | 0, B, this.n ? Math.max(.14, 1 / (1 + Math.floor(this.n / m))) : -1); this.n++;
    this.trace.render(r, this.raw); u.tCur.value = this.raw.textures[0]; u.tFar.value = this.raw.textures[1]; u.tHist.value = this.b.texture; this.resolve.render(r, this.a); u.tCur.value = G.tCloudSeen.value = this.a.texture; G.tCloudFar.value = this.raw.textures[1]; this.lay.render(r, t.hdr);[this.a, this.b] = [this.b, this.a];
  }
}
