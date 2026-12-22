// Water: one sheet to the horizon that carries the mirror world. Realms choose its temper (black glass now; pool and sea share the same frame).
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { rt, Pass, NEAREST } from '../core/fsq.js';
import { GUARD } from './mirror.js';
import { Ripples, RIPPLE_U } from '../world/ripples.js';
import { SHEET_VS, GLASS_FS, VEIL_FS } from '../glsl/water.js';

const v4 = (...a) => ({ value: new THREE.Vector4(...a) }), v3 = (...a) => ({ value: new THREE.Vector3(...a) });
export const GLASS = { mirrorGain: .96, breath: 1, inner: 1, dust: 1, gold: 1, ghost: .07, stretch: 1, through: 1, veil: [.010, 1.3, .00035, 16] };

export class WaterPass {
  constructor(engine) {
    this.engine = engine; this.enabled = false; this.scene = new THREE.Scene(); this.ripples = new Ripples(engine);
    this.u = {
      tMirror: { value: null }, tMirrorV: { value: null }, tScene: { value: null }, tEnvM: { value: null }, tPortal: { value: engine.white }, uGuard: { value: 1 / GUARD }, uMirrorLife: { value: 1 }, uSunDirM: { value: engine.passes?.mirror?.look.sunDir ?? new THREE.Vector3(0, 1, 0) }, uSunColorM: v3(),
      uDeep: v3(), uShallow: v3(0, .02, .03), uAbsorb: v4(.6, .25, .18, 1), uGain: { value: .96 }, uGlass: v4(1, 1, 1, 1), uGlass2: v4(.07, 1, 1, 0), uVeil: v4(.01, 1.3, .00035, 16),
      uOpen: v4(0, 0, 1, 0),   // the Eye: x, z, radius, openness 0..1. See open()
      uPortal: v4(0, 0, 0, 0), // light added inside the Eye; w = 1 shows tPortal (a screen-space picture) instead of the galaxy
      ...RIPPLE_U,
    };
    const pos = [], idx = [], seg = 48, R = [0, 3, 40, 600, 2.28e4, 3e5]; R.forEach(r => { for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2; pos.push(Math.cos(a), r, Math.sin(a)); } }); for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
    this.flat = new THREE.BufferGeometry(); this.flat.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.flat.setIndex(idx); // y = ring radius
    // colour + "this is pure light" flag, and depth, as they are before water: the sheet refracts one while it writes the other
    this.copy = new Pass('water-grab', { out: false, uniforms: { tS: { value: null }, gD: { value: null } }, frag: 'layout(location=0) out vec4 a; layout(location=1) out vec4 b; uniform sampler2D tS, gD; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); a = vec4(texelFetch(tS, p, 0).rgb, step(5.5, texelFetch(gD, p, 0).w)); b = vec4(texelFetch(tDepth, p, 0).x); }' });
    this.veil = new Pass('water-veil', { blend: 'over', uniforms: this.u, frag: VEIL_FS });
  }
  resize(w, h) {
    const e = this.engine, t = e.t; this.grab?.dispose(); if (this.sheet) { this.sheet.depthTexture = null; this.sheet.dispose(); }
    this.grab = rt(w, h, { count: 2 }); Object.assign(this.grab.textures[1], { type: THREE.FloatType, format: THREE.RedFormat, ...NEAREST });
    // the sheet writes colour, motion and linear depth straight into the frame, so fog, particles and the temporal filter see water as a real surface
    const s = this.sheet = new THREE.WebGLRenderTarget(w, h, { count: 3, type: THREE.HalfFloatType, depthBuffer: true, depthTexture: t.depth, generateMipmaps: false }); s.textures.forEach(x => x.dispose()); s.textures[0] = t.hdr.texture; s.textures[1] = t.gbuf.textures[3]; s.textures[2] = t.lin.texture; e.renderer.initRenderTarget(s); e.renderer.initRenderTarget(t.hdrd);
  }
  /** water parameters can be changed at any time: water.set({ gold: .5 }) */
  set(p = {}) {
    const k = this.params = { ...this.params, ...p }, u = this.u; u.uGain.value = k.mirrorGain; u.uGlass.value.set(k.breath, k.inner, k.dust, k.gold); u.uGlass2.value.set(k.ghost, k.stretch, k.through, 0); u.uVeil.value.fromArray(k.veil); u.uDeep.value.fromArray(k.deep || [0, 0, 0]); u.uShallow.value.fromArray(k.shallow || [0, .02, .03]); if (k.absorb) u.uAbsorb.value.fromArray([...k.absorb, 1]); if (k.y !== undefined) G.uWaterY.value = k.y;
  }
  /**
   * The Eye. k 0 = whole glass, ~.15 a gold ring draws itself, 1 = fully open: the galaxy below is seen directly.
   * color: extra light rising from the next world. texture: a picture of it from the same camera. Or drive u.uOpen.value yourself.
   */
  open(x, z, radius, k, { color, texture } = {}) { const u = this.u; u.uOpen.value.set(x, z, radius, k); if (color) { u.uPortal.value.x = color[0]; u.uPortal.value.y = color[1]; u.uPortal.value.z = color[2]; } if (texture !== undefined) { u.tPortal.value = texture || this.engine.white; u.uPortal.value.w = texture ? 1 : 0; } }
  setRealm(realm) {
    const w = realm.water, mirror = this.engine.passes.mirror; if (this.mesh) { this.scene.remove(this.mesh); this.mesh.material.dispose(); this.mesh = null; } this.enabled = !!w; mirror.enabled = !!w && w.mirror !== false; G.uWaterY.value = w ? w.y ?? 0 : -1e4; this.u.uOpen.value.w = 0; this.ripples.clear(); if (!w) return;
    this.mode = w.mode || 'glass'; this.params = {}; this.set({ ...GLASS, ...w, y: w.y ?? 0 }); const life = this.u.uMirrorLife.value = w.mirrorLife ?? 1; mirror.setRealm(realm, { life, sharp: this.mode === 'glass' }); this.u.uSunDirM.value = mirror.look.sunDir.clone(); this.u.uSunColorM.value = mirror.look.sunColor.clone();
    const mat = new THREE.RawShaderMaterial({ name: 'water-' + this.mode, glslVersion: THREE.GLSL3, uniforms: { ...G, ...this.u, ...(realm.skyUniforms || {}) }, side: THREE.DoubleSide, vertexShader: SHEET_VS, fragmentShader: GLASS_FS(realm.skyGLSL, realm.waterGLSL) }); this.mesh = new THREE.Mesh(this.flat, mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  render(t) {
    if (!this.enabled) return; const r = this.engine.renderer, u = this.u, m = this.engine.passes.mirror, c = this.copy.uniforms; this.ripples.update();
    c.tS.value = t.hdr.texture; c.gD.value = t.gbuf.textures[3]; this.copy.render(r, this.grab); u.tScene.value = this.grab.textures[0]; [u.tMirror.value, u.tMirrorV.value] = m.target.textures; u.tEnvM.value = m.sky;
    G.tDepth.value = this.grab.textures[1]; r.setRenderTarget(this.sheet); r.render(this.scene, this.engine.camera); G.tDepth.value = t.lin.texture; this.veil.render(r, t.hdr);
  }
}
