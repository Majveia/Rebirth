// Water: one sheet to the horizon that carries the mirror world. Realms choose its temper.
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { rt, Pass, NEAREST } from '../core/fsq.js';
import { GUARD } from './mirror.js';
import { Ripples, RIPPLE_U } from '../world/ripples.js';
import { SHEET_VS, GLASS_FS, LIGHT_FS, VEIL_FS, POOL_FS, SHORE_FS } from '../glsl/water.js';

G.uOpen ||= { value: 0 }; // 0 black glass … 1 no glass: an iris runs from the Pilgrim to the horizon and the deep galaxy is seen directly
export const BELOW = 5;   // render layer of things that live beneath the glass: they are drawn into it, so everything that bends the glass bends them
const v4 = (...a) => ({ value: new THREE.Vector4(...a) }), v3 = (...a) => ({ value: new THREE.Vector3(...a) });
export const GLASS = { mirrorGain: .9, memory: 1, breath: 1, inner: 1, dust: 1, gold: 1, crest: 1, ghost: .07, soft: 1, through: 1, veil: [.0105, 0, .0003, 24], bounce: [.6, 1, 1.4] };

/** living water. deep/shallow: colour of the water itself under white light; absorb: per metre, r g b + how cloudy; chop 0..1; size of the waves (m); flow (m/s); rain, foam, caustics 0..1; wet: height of the dark band (m) */
export const POOL = { deep: [.003, .045, .068], shallow: [.02, .15, .17], absorb: [.55, .15, .075, .10], chop: .5, size: 1.1, flow: [0, 0], rain: 0, foam: .8, caustics: 1, wet: .42, veil: [0, 0, 0, 24] };

export class WaterPass {
  constructor(engine) {
    this.engine = engine; this.enabled = false; this.scene = new THREE.Scene(); this.ripples = new Ripples(engine); this.deepCam = new THREE.Camera(); this.deepCam.layers.set(BELOW);
    this.u = {
      tMirror: { value: null }, tMirrorV: { value: null }, tScene: { value: null }, tBelow: { value: null }, tEnvM: { value: null }, uMem: { value: 1 }, tPortal: { value: engine.white }, uGuard: { value: 1 / GUARD }, uMirrorLife: { value: 1 }, uSunDirM: v3(0, 1, 0), uSunColorM: v3(),
      uDeep: v3(), uShallow: v3(0, .02, .03), uAbsorb: v4(.6, .25, .18, 1), uGain: { value: .96 }, uGlass: v4(1, 1, 1, 1), uGlass2: v4(.07, 1, 1, 1), uVeil: v4(.0128, 0, .0003, 24), uBounce: v3(.6, 1, 1.4),
      uOpen: G.uOpen, uEye: v4(0, 0, 1, 0), // the Eye: x, z, radius, openness. See open()
      uPortal: v4(0, 0, 0, 0),              // light added inside the Eye; w = 1 shows tPortal (a screen-space picture) instead of the galaxy
      uPool: v4(), uPool2: v4(),
      ...RIPPLE_U,
    };
    this.tri = new THREE.BufferGeometry(); this.tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    // colour + "this is pure light" flag, and depth, as they are before water: the sheet looks at one while it writes the other
    this.copy = new Pass('water-grab', { out: false, uniforms: { tS: { value: null }, gD: { value: null } }, frag: 'layout(location=0) out vec4 a; layout(location=1) out vec4 b; uniform sampler2D tS, gD; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); a = vec4(texelFetch(tS, p, 0).rgb, step(5.5, texelFetch(gD, p, 0).w)); b = vec4(texelFetch(tDepth, p, 0).x); }' });
    const g = { gA: { value: null }, gB: { value: null } }; this.light = new Pass('water-light', { blend: 'add', uniforms: { ...this.u, ...g, tSH: { value: null } }, frag: LIGHT_FS }); this.shore = new Pass('water-shore', { blend: 'fog', uniforms: { ...this.u, ...g }, frag: SHORE_FS }); this.veil = new Pass('water-veil', { blend: 'over', uniforms: this.u, frag: VEIL_FS });
  }
  resize(w, h) {
    const e = this.engine, t = e.t; this.grab?.dispose(); this.below?.dispose(); if (this.sheet) { this.sheet.depthTexture = null; this.sheet.dispose(); }
    this.grab = rt(w, h, { count: 2 }); Object.assign(this.grab.textures[1], { type: THREE.FloatType, format: THREE.RedFormat, ...NEAREST }); this.below = rt(w, h); this.u.tBelow.value = this.below.texture;
    // the sheet writes colour, motion and linear depth straight into the frame, so fog, particles and the temporal filter see water as a real surface
    const s = this.sheet = new THREE.WebGLRenderTarget(w, h, { count: 3, type: THREE.HalfFloatType, depthBuffer: true, depthTexture: t.depth, generateMipmaps: false }); s.textures.forEach(x => x.dispose()); s.textures[0] = t.hdr.texture; s.textures[1] = t.gbuf.textures[3]; s.textures[2] = t.lin.texture; e.renderer.initRenderTarget(s); e.renderer.initRenderTarget(t.hdrd);
  }
  /** water parameters can be changed at any time: water.set({ gold: .5 }) */
  set(p = {}) {
    const k = this.params = { ...this.params, ...p }, u = this.u; u.uGain.value = k.mirrorGain; u.uMem.value = k.memory ?? 1; u.uGlass.value.set(k.breath, k.inner, k.dust, k.gold); u.uGlass2.value.set(k.ghost, k.soft, k.through, k.crest); u.uVeil.value.fromArray(k.veil); u.uBounce.value.fromArray(k.bounce); u.uDeep.value.fromArray(k.deep || [0, 0, 0]); u.uShallow.value.fromArray(k.shallow || [0, .02, .03]); if (k.absorb) u.uAbsorb.value.set(k.absorb[0], k.absorb[1], k.absorb[2], k.absorb[3] ?? .3); u.uPool.value.set(k.chop ?? 0, k.size ?? 1, k.rain ?? 0, k.foam ?? 0); u.uPool2.value.set(k.flow?.[0] ?? 0, k.flow?.[1] ?? 0, k.caustics ?? 0, k.wet ?? 0); if (k.y !== undefined) G.uWaterY.value = k.y;
  }
  /**
   * The Eye. k 0 = whole glass, ~.15 a gold ring draws itself, 1 = fully open: the galaxy below is seen directly.
   * color: extra light rising from the next world. texture: a picture of it from the same camera. Or drive u.uEye.value yourself.
   */
  open(x, z, radius, k, { color, texture } = {}) { const u = this.u, p = u.uPortal.value; u.uEye.value.set(x, z, radius, k); if (color) p.set(color[0], color[1], color[2], p.w); if (texture !== undefined) { u.tPortal.value = texture || this.engine.white; p.w = texture ? 1 : 0; } }
  setRealm(realm) {
    const w = realm.water, mirror = this.engine.passes.mirror; if (this.mesh) { this.scene.remove(this.mesh); this.mesh.material.dispose(); this.mesh = null; } this.enabled = !!w; mirror.enabled = !!w && w.mirror !== false; G.uWaterY.value = w ? w.y ?? 0 : -1e4; this.u.uEye.value.w = G.uOpen.value = 0; this.ripples.clear(); if (!w) return;
    this.mode = w.mode || (realm.walkWater ? 'glass' : 'pool'); this.params = {}; this.set({ ...GLASS, ...(this.mode === 'glass' ? {} : POOL), ...w, y: w.y ?? 0 }); const life = this.u.uMirrorLife.value = w.mirrorLife ?? 1; mirror.setRealm(realm, { life, sharp: this.mode === 'glass' }); this.u.uSunDirM.value.copy(mirror.look.sunDir); this.u.uSunColorM.value.copy(mirror.look.sunColor);
    const mat = new THREE.RawShaderMaterial({ name: 'water-' + this.mode, glslVersion: THREE.GLSL3, uniforms: { ...G, ...this.u, ...(realm.skyUniforms || {}) }, defines: { ...(this.engine.quality.id === 'low' ? { LOW: 1 } : {}), DEEP: { low: 2, medium: 3, ultra: 6 }[this.engine.quality.id] || 4 }, depthFunc: THREE.AlwaysDepth, vertexShader: SHEET_VS, fragmentShader: (this.mode === 'glass' ? GLASS_FS : POOL_FS)(realm.skyGLSL, realm.waterGLSL) }); this.mesh = new THREE.Mesh(this.tri, mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  render(t) {
    if (!this.enabled) return; const e = this.engine, r = e.renderer, u = this.u, m = e.passes.mirror, c = this.copy.uniforms, glass = this.mode === 'glass', light = glass ? this.light : this.shore, l = light.uniforms; this.ripples.update(); u.tEnvM.value = m.sky; [u.tMirror.value, u.tMirrorV.value] = m.target.textures;
    [l.gA.value, l.gB.value] = t.gbuf.textures; if (glass) l.tSH.value = m.sh; light.render(r, t.hdr);
    if (glass) { e.fx.traverse(o => { if (o.layers.mask === 1 && o.material?.name?.endsWith('-below')) o.layers.set(BELOW); }); r.setRenderTarget(this.below); r.setClearColor(0, 0); r.clear(true, false, false); r.render(e.fx, this.deepCam); }
    c.tS.value = t.hdr.texture; c.gD.value = t.gbuf.textures[3]; this.copy.render(r, this.grab); u.tScene.value = this.grab.textures[0];
    G.tDepth.value = this.grab.textures[1]; r.setRenderTarget(this.sheet); r.render(this.scene, e.camera); G.tDepth.value = t.lin.texture; if (glass) this.veil.render(r, t.hdr);
  }
}
