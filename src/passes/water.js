// Water: one sheet to the horizon that carries the mirror world. Realms choose its temper.
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { rt, Pass, NEAREST } from '../core/fsq.js';
import { Ripples, RIPPLE_U } from '../world/ripples.js';
import { GI_UNIFORMS } from './gi.js';
import { SHEET_VS, GLASS_FS, HEAVEN_FS, CALM_FS, NEAR_FS, SWELL_FS, LIGHT_FS, SHED_FS, VEIL_FS, POOL_FS, SHORE_FS, WET_FS, BANK } from '../glsl/water.js';

G.uOpen ||= { value: 0 }; // 0 black glass … 1 no glass: an iris runs from the Pilgrim to the horizon and the deep galaxy is seen directly
export const BELOW = 5;   // render layer of things that live beneath the glass: they are drawn into it, so everything that bends the glass bends them
const v4 = (...a) => ({ value: new THREE.Vector4(...a) }), v3 = (...a) => ({ value: new THREE.Vector3(...a) });
/** black glass that is water after all. swell: rms slope of the waves 20 to 70 m long, 6 to 20 m, 2 to 6 m, and of everything finer; smear: how soon slopes too fine to see swallow the stars; gold: footprints; crest: light on wave edges; shed: how strongly it lights what stands beside it; street: how much of the mirror wet ground gives back (0 = there is none) */
export const GLASS = { mirrorGain: .9, memory: 1, breath: 1, motes: 1, swell: [.0032, .0046, .0048, .0050], smear: .14, gold: 1, crest: 1, through: 1, veil: [.0105, 0, .0003, 24], bounce: [.6, 1, 1.4], shed: 2.3 };

/** living water. deep/shallow: colour of the water itself under white light; absorb: per metre, r g b + how cloudy; chop 0..1; size of the waves (m); flow (m/s); rain, foam, caustics 0..1; wet: height of the dark band (m); sheen: what it mirrors where you look straight down (real water: .02) */
export const POOL = { deep: [.003, .045, .068], shallow: [.02, .15, .17], absorb: [.55, .15, .075, .10], chop: .22, size: 1.1, flow: [0, 0], rain: 0, foam: .8, caustics: 1, wet: .42, sheen: .34, veil: [0, 0, 0, 24] };

export class WaterPass {
  constructor(engine) {
    this.engine = engine; this.enabled = false; this.scene = new THREE.Scene(); this.ripples = new Ripples(engine); this.deepCam = new THREE.Camera(); this.deepCam.layers.set(BELOW);
    this.u = {
      tMirror: { value: null }, tMirrorV: { value: null }, tScene: { value: null }, tBelow: { value: null }, tEnvM: { value: null }, uMem: { value: 1 }, uPad: v4(1, 1, 0, 0), uMirrorLife: { value: 1 }, uSunDirM: v3(0, 1, 0), uSunColorM: v3(),
      tHeaven: { value: null }, tCalm: { value: null }, tSwell: { value: null }, tSwellP: { value: null }, uSettled: { value: 0 }, uSwell: v4(), tNear: { value: null },
      uDeep: v3(), uShallow: v3(0, .02, .03), uAbsorb: v4(.6, .25, .18, 1), uGain: { value: .96 }, uDepths: { value: new THREE.Vector2(1, 1) }, uGlass: v4(1, 1, 1, 1), uVeil: v4(.0128, 0, .0003, 24), uBounce: v3(.6, 1, 1.4), uOpen: G.uOpen,
      uPool: v4(), uPool2: v4(), uSheen: { value: .02 },
      ...RIPPLE_U,
    };
    this.tri = new THREE.BufferGeometry(); this.tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    // colour + "this is pure light" flag, and depth, as they are before water: the sheet looks at one while it writes the other
    this.copy = new Pass('water-grab', { out: false, uniforms: { tS: { value: null }, gD: { value: null } }, frag: 'layout(location=0) out vec4 a; layout(location=1) out vec4 b; uniform sampler2D tS, gD; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); a = vec4(texelFetch(tS, p, 0).rgb, step(5.5, texelFetch(gD, p, 0).w)); b = vec4(texelFetch(tDepth, p, 0).x); }' });
    const g = { gA: { value: null }, gB: { value: null } }; this.light = new Pass('water-light', { blend: 'add', uniforms: { ...this.u, ...g, ...GI_UNIFORMS, tSH: { value: null }, tAO: { value: null }, tShed: { value: null }, uShed: { value: new THREE.Vector4() }, uLevel: this.level = { value: 0 } }, frag: LIGHT_FS }); this.shine = new Pass('water-shed', { uniforms: { tS: { value: null }, tBefore: { value: null }, uLevel: this.level }, frag: SHED_FS }); this.shore = new Pass('water-shore', { blend: 'fog', uniforms: { ...this.u, ...g }, frag: SHORE_FS }); this.veil = new Pass('water-veil', { blend: 'over', uniforms: this.u, frag: VEIL_FS });
    this.swell = [0, 1].map(() => rt(128, 128, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })); this.waves = new Pass('water-swell', { frag: SWELL_FS });
    this.still = new Pass('water-calm', { uniforms: { tA: { value: null }, uRows: { value: 0 } }, frag: CALM_FS }); this.heaven = null; this.swung = -1;
    this.gather = new Pass('water-near', { uniforms: { tA: { value: null }, tB: { value: null }, uCell: v3(), uGo: { value: new THREE.Vector2() } }, frag: NEAR_FS });
  }
  resize(w, h) {
    const e = this.engine, t = e.t; this.grab?.dispose(); this.below?.dispose(); this.shed?.dispose(); this.shed = rt(Math.ceil(w / 8), Math.ceil(h / 8), { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.shining = false; if (this.sheet) { this.sheet.depthTexture = null; this.sheet.dispose(); }
    this.grab = rt(w, h, { count: 2 }); Object.assign(this.grab.textures[1], { type: THREE.FloatType, format: THREE.RedFormat, ...NEAREST }); this.below = rt(w, h); this.u.tBelow.value = this.below.texture;
    // the sheet writes colour, motion and linear depth straight into the frame, so fog, particles and the temporal filter see water as a real surface
    const s = this.sheet = new THREE.WebGLRenderTarget(w, h, { count: 3, type: THREE.HalfFloatType, depthBuffer: true, depthTexture: t.depth, generateMipmaps: false }); s.textures.forEach(x => x.dispose()); s.textures[0] = t.hdr.texture; s.textures[1] = t.gbuf.textures[3]; s.textures[2] = t.lin.texture; e.renderer.initRenderTarget(s); e.renderer.initRenderTarget(t.hdrd);
  }
  /** water parameters can be changed at any time: water.set({ gold: .5 }) */
  set(p = {}) {
    const k = this.params = { ...this.params, ...p }, u = this.u; u.uGain.value = k.mirrorGain; u.uDepths.value.x = k.motes; u.uMem.value = k.memory ?? 1; u.uGlass.value.set(k.gold, k.crest, k.through, k.smear); u.uSwell.value.fromArray(k.swell).multiplyScalar(k.breath); u.uVeil.value.fromArray(k.veil); u.uBounce.value.fromArray(k.bounce); u.uDeep.value.fromArray(k.deep || [0, 0, 0]); u.uShallow.value.fromArray(k.shallow || [0, .02, .03]); if (k.absorb) u.uAbsorb.value.set(k.absorb[0], k.absorb[1], k.absorb[2], k.absorb[3] ?? .3); u.uPool.value.set(k.chop ?? 0, k.size ?? 1, k.rain ?? 0, k.foam ?? 0); u.uPool2.value.set(k.flow?.[0] ?? 0, k.flow?.[1] ?? 0, k.caustics ?? 0, k.wet ?? 0); u.uSheen.value = k.sheen ?? .02; if (k.y !== undefined) G.uWaterY.value = k.y;
  }
  setRealm(realm) {
    const w = realm.water, mirror = this.engine.passes.mirror; if (this.mesh) { this.scene.remove(this.mesh); this.mesh.material.dispose(); this.mesh = null; } this.enabled = !!w; mirror.enabled = !!w && w.mirror !== false; G.uWaterY.value = w ? w.y ?? 0 : -1e4; G.uOpen.value = 0; this.heaven?.dispose(); this.wet?.dispose(); this.heaven = this.wet = null; this.ripples.clear(); this.ripples.shores.length = 0; this.live = null; if (!w) return;
    this.mode = w.mode || (realm.walkWater ? 'glass' : 'pool'); this.params = {}; this.set({ ...GLASS, ...(this.mode === 'glass' ? {} : POOL), ...w, y: w.y ?? 0 }); const life = this.u.uMirrorLife.value = w.mirrorLife ?? 1; mirror.setRealm(realm, { life, sharp: this.mode === 'glass' }); this.u.uSunDirM.value.copy(mirror.look.sunDir); this.u.uSunColorM.value.copy(mirror.look.sunColor); this.u.uPad.value = mirror.pad; this.u.tAir = mirror.tAir; this.u.uAir = mirror.uAir;
    if (this.mode === 'glass') this.heaven = new Pass('water-heaven', { uniforms: { ...this.u, ...(realm.skyUniforms || {}) }, frag: HEAVEN_FS(realm.skyGLSL) });
    // a bank of earth is dark and wet where glass begins. A street is wet everywhere: a margin there would only be a black bar
    const land = realm.land, bank = this.mode === 'glass' && land && (land.rough ?? 1) > .45 ? BANK(land.detail) : '', lu = bank ? land.uniforms || {} : {}; if (bank) this.wet = new Pass('water-wet', { blend: 'fog', uniforms: { ...this.u, ...lu, gB: this.light.uniforms.gB }, frag: WET_FS(bank) });
    const mat = new THREE.RawShaderMaterial({ name: 'water-' + this.mode, glslVersion: THREE.GLSL3, uniforms: { ...G, ...this.u, ...lu, ...(realm.skyUniforms || {}) }, defines: this.engine.quality.id === 'low' ? { LOW: 1 } : {}, depthFunc: THREE.AlwaysDepth, vertexShader: SHEET_VS, fragmentShader: this.mode === 'glass' ? GLASS_FS(realm.waterGLSL, bank) : POOL_FS(realm.skyGLSL, realm.waterGLSL) }); this.mesh = new THREE.Mesh(this.tri, mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  /** how near solids are to the water, for glass and pool alike */
  nearness(m) {
    const r = this.engine.renderer, W = m.target.width, H = m.target.height, w = Math.ceil(W / 8), h = Math.ceil(H / 8), k = this.gather.uniforms; if (this.nb?.width !== w || this.nb.height !== h) { this.na?.dispose(); this.nb?.dispose(); this.na = rt(w, h, { format: THREE.RGFormat }); this.nb = rt(w, h, { format: THREE.RGFormat }); this.u.tNear.value = this.nb.texture; }
    k.tA.value = m.target.textures[1]; k.tB.value = m.picture; k.uCell.value.set(W / w, H / h, 0); if (m.past) k.uGo.value.set(G.uJitter.value.x * m.pad.x * W, G.uJitter.value.y * m.pad.y * H); else k.uGo.value.set(0, 0); this.gather.render(r, this.na); k.tA.value = this.na.texture; k.uCell.value.z = 1; this.gather.render(r, this.nb);
  }
  /** whatever stands in the water moves it: islands and trunks along the box of their waterline, bells by the tear that falls from them. Once per realm */
  shores(world) {
    const R = this.ripples, y = G.uWaterY.value; R.shores.length = 0; world.root?.traverse(o => {
      const g = o.geometry; if (!o.isMesh || !o.userData.mirror || o.isInstancedMesh || g.isInstancedBufferGeometry || !g.attributes.position) return; o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, p = g.attributes.position; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); if (Math.abs(e[1] * X + e[5] * Y + e[9] * Z + e[13] - y) < .35) { x0 = Math.min(x0, X); x1 = Math.max(x1, X); z0 = Math.min(z0, Z); z1 = Math.max(z1, Z); } }
      const sx = Math.hypot(e[0], e[2]), sz = Math.hypot(e[8], e[10]), hx = Math.max((x1 - x0) / 2 * sx, .05), hz = Math.max((z1 - z0) / 2 * sz, .05); if (x1 < x0 || Math.max(hx, hz) > 45) return; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; R.shore(e[0] * cx + e[8] * cz + e[12], e[2] * cx + e[10] * cz + e[14], e[0] / sx, e[2] / sx, hx, hz, .8);
    }); for (const b of world.story?.bells || []) if (b.pos) R.shore(b.pos.x, b.pos.z, 1, 0, .06, .06, .7, b.hush); // a string that still waits for its story makes no rings
  }
  /** what the water will look at: the remembered sky with all that lives beneath the glass, and the same sky without its stars */
  pictures(m) {
    const e = this.engine, r = e.renderer, u = this.u, src = m.target, W = src.width, H = src.height;
    if (this.raw?.width !== W || this.raw.height !== H) { this.raw?.dispose(); this.calm?.dispose(); this.raw = rt(W, H); this.calm = rt(W, H >> 1); u.tHeaven.value = this.raw.texture; u.tCalm.value = this.calm.texture; this.raw.scissorTest = this.calm.scissorTest = true; }
    e.fx.traverse(o => { if (o.layers.mask === 1 && o.material?.name?.endsWith('-below')) o.layers.set(BELOW); }); const dep = G.tDepth.value; G.tDepth.value = m.far; r.setRenderTarget(this.below); r.setClearColor(0, 0); r.clear(true, false, false); r.render(e.fx, this.deepCam); G.tDepth.value = dep; // the swell of this frame and of the last one: how far a wave has carried a picture is part of that picture's motion
    this.swell.reverse(); this.waves.render(r, this.swell[0]); if (this.swung < 0) { this.swung = 0; this.waves.render(r, this.swell[1]); } u.tSwell.value = this.swell[0].texture; u.tSwellP.value = this.swell[1].texture;
    // nobody looks at rows above the horizon: how many are needed?
    const p = G.uProjInfo.value, U = G.uCamUp.value.y; let top = 1; if (U > .05 && G.uCam.value.y > G.uWaterY.value) top = Math.min(1, .5 + .5 * (Math.abs(G.uCamRight.value.y) * p.x - G.uCamFwd.value.y) / (U * p.y) + .06); this.u.uDepths.value.y = Math.max(.02, top); if (top <= 0) return; const rows = top >= 1 ? H : Math.min(H, Math.ceil((top * m.pad.y + m.pad.w) * H) + 2);
    this.raw.scissor.set(0, 0, W, rows); this.heaven.render(r, this.raw); const k = this.still.uniforms; k.tA.value = this.raw.texture; k.uRows.value = rows - 1; this.calm.scissor.set(0, 0, W, Math.min(H >> 1, (rows >> 1) + 1)); this.still.render(r, this.calm);
  }
  render(t) {
    if (!this.enabled) return; if (F.world?.live && F.world.live !== this.live) { this.live = F.world.live; this.shores(F.world); } const e = this.engine, r = e.renderer, u = this.u, m = e.passes.mirror, c = this.copy.uniforms, glass = this.mode === 'glass', l = this.light.uniforms; this.ripples.sea = glass; this.ripples.update(); u.tEnvM.value = m.sky; u.tMirror.value = m.picture; u.tMirrorV.value = m.target.textures[1]; u.uSettled.value = m.past ? 1 : 0;
    [l.gA.value, l.gB.value] = t.gbuf.textures; l.tSH.value = m.sh; l.tAO.value = e.passes.ao.texture; l.tShed.value = this.shed.texture; const k = this.params; this.level.value = k.street ? .6 : 0; l.uShed.value.set(this.shining && e.passes.taa.u.uReset.value < .5 ? k.shed : 0, glass ? 1 : k.sheen, glass ? 1 : 0, this.shed.height); this.light.render(r, t.hdr); if (!glass) this.shore.render(r, t.hdr); this.wet?.render(r, t.hdr);
    this.nearness(m); if (glass) this.pictures(m);
    c.tS.value = t.hdr.texture; c.gD.value = t.gbuf.textures[3]; this.copy.render(r, this.grab); u.tScene.value = this.grab.textures[0];
    G.tDepth.value = this.grab.textures[1]; r.setRenderTarget(this.sheet); r.render(this.scene, e.camera); G.tDepth.value = t.lin.texture;
    this.shine.uniforms.tS.value = t.hdr.texture; this.shine.uniforms.tBefore.value = this.grab.textures[1]; this.shine.render(r, this.shed); this.shining = true; if (glass) this.veil.render(r, t.hdr);
  }
}
