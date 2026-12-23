// The frame graph. Owns the renderer, the shared targets and the order of passes.
import * as THREE from 'three';
import { setRoom } from './room.js';
import { G, F } from './globals.js';
import { Pass, rt, NEAREST } from './fsq.js';
import { endFrameMatrices } from './surface.js';
import { TIERS, guessTier, scaleFor, Governor } from './quality.js';
import { initNoise } from './noise.js';
import { EnvPass } from '../passes/env.js';
import { ShadowPass } from '../passes/shadows.js';
import { MirrorPass } from '../passes/mirror.js';
import { AOPass } from '../passes/ao.js';
import { LightingPass } from '../passes/lighting.js';
import { BackgroundPass } from '../passes/background.js';
import { VolumetricPass } from '../passes/volumetric.js';
import { WaterPass } from '../passes/water.js';
import { TAAPass } from '../passes/taa.js';
import { PostPass, GRADE_DEFAULT } from '../passes/post.js';
import { GIPass } from '../passes/gi.js';
import { ReflectionPass } from '../passes/reflections.js';
import { CloudPass } from '../passes/clouds.js';
import { LensPass } from '../passes/lens.js';
import { PathTracePass } from '../passes/pathtrace.js';
import { RayScene } from '../passes/rayscene.js';

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const V = new THREE.Vector3();

export class Engine {
  constructor(canvas, { quality, test = false } = {}) {
    F.engine = this; F.test = test; this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: test });
    r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setPixelRatio(1);
    THREE.ColorManagement.enabled = false; const gl = this.gl = r.getContext(); gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
    this.p3 = false; try { if (!test && matchMedia('(color-gamut: p3)').matches && 'drawingBufferColorSpace' in gl) { gl.drawingBufferColorSpace = 'display-p3'; this.p3 = gl.drawingBufferColorSpace === 'display-p3'; } } catch { /* sRGB */ }
    this.setTier(quality || guessTier(gl), false);
    this.scene = new THREE.Scene(); this.fx = new THREE.Scene(); // opaque G-buffer world / HDR transparent world
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, .2, 24000); this.lights = []; this.grade = { ...GRADE_DEFAULT }; this.look = {}; this.jitterOn = true;
    initNoise(r); G.tHeight.value = G.tTerrainSun.value = this.white = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); this.white.needsUpdate = true;
    this.passes = { env: new EnvPass(this), shadows: new ShadowPass(this, this.quality.shadow), mirror: new MirrorPass(this), gi: new GIPass(this), ao: new AOPass(this), reflections: new ReflectionPass(this), pathtrace: new PathTracePass(this), lighting: new LightingPass(this), background: new BackgroundPass(this), clouds: new CloudPass(this), volumetric: new VolumetricPass(this), water: new WaterPass(this), taa: new TAAPass(this), lens: new LensPass(this), post: new PostPass(this) };
    this.passes.post.u.uP3.value = this.p3 ? 1 : 0; this.lin = new Pass('lin-depth', { uniforms: { tD: { value: null } }, frag: 'uniform sampler2D tD; void main(){ float d = texelFetch(tD, ivec2(gl_FragCoord.xy), 0).x; float n = uProjInfo.z, f = uProjInfo.w; o = vec4(d >= 1. ? 1e5 : n*f/(f-d*(f-n))); }' });
    this.rays = new RayScene(this); this.governor = new Governor(this); this.hooks = { pre: [], deep: [], post: [] }; // deep: things in space that bend the picture behind them (low-res, before the air, the sparks and TSR)
    this.still = 0; this.stats = {};
  }
  setTier(id, apply = true) { this.quality = F.quality = { ...(TIERS[id] || TIERS.high) }; this.scale = this.quality.scale; if (apply && this.W) { this.passes.shadows.setSize(this.quality.shadow); this.passes.mirror.scale = this.quality.mirror; this.resize(this.cssW, this.cssH, this.dpr); } }
  setScale(s) { this.scale = s; this.resizeInternal(); }
  /** 0..5: how many steps of output pixels are given up (governor only) */
  setThrift(n) { this.thrift = n; this.resize(this.cssW, this.cssH, this.dpr); }
  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr; let W = Math.round(w * dpr), H = Math.round(h * dpr); const k = F.test ? 1 : Math.sqrt(Math.min(1, this.quality.maxOut / (W * H)) * Math.max(.7 ** (this.thrift || 0), Math.min(1, 1.6e5 / (W * H)))); W = Math.max(2, Math.round(W * k)); H = Math.max(2, Math.round(H * k)); if (W === this.W && H === this.H) return;
    this.W = W; this.H = H; if (!F.test) { const q = this.quality, full = this.scale > q.scale - .005; q.scale = scaleFor(q, W, H); this.scale = full ? q.scale : Math.min(this.scale, q.scale); } this.renderer.setSize(W, H, false); this.camera.aspect = W / H; G.uOutRes.value.set(W, H, 1 / W, 1 / H); this.passes.taa.resize(W, H); this.passes.lens.resize(W, H); this.passes.post.resize(W, H); this.resizeInternal();
  }
  resizeInternal() {
    const w = Math.max(2, Math.round(this.W * this.scale)), h = Math.max(2, Math.round(this.H * this.scale)); if (this.t && this.w === w && this.h === h) return; this.w = w; this.h = h; const t = this.t; if (t) { t.gbuf.dispose(); t.hdr.dispose(); t.hdrd.dispose(); t.lin.dispose(); t.depth.dispose(); }
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.NearestFilter;
    const gbuf = new THREE.WebGLRenderTarget(w, h, { count: 4, type: THREE.HalfFloatType, colorSpace: THREE.NoColorSpace, depthBuffer: true, depthTexture: depth, ...NEAREST, generateMipmaps: false }); gbuf.textures[0].type = THREE.UnsignedByteType; gbuf.textures.forEach((x, i) => { x.name = 'g' + 'ABCD'[i]; if (i) { x.minFilter = x.magFilter = i === 1 || i === 3 ? THREE.NearestFilter : THREE.LinearFilter; } });
    const hdr = rt(w, h); // colour only (safe to sample depth while drawing)
    const hdrd = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, colorSpace: THREE.NoColorSpace, depthBuffer: true, depthTexture: depth, generateMipmaps: false }); hdrd.texture.dispose(); hdrd.textures[0] = hdr.texture; // same colour, with depth attached
    const lin = rt(w, h, { type: THREE.FloatType, format: THREE.RedFormat, ...NEAREST });
    this.t = { gbuf, hdr, hdrd, lin, depth, prevColor: this.passes.taa.b }; for (const p of ['mirror', 'ao', 'reflections', 'pathtrace', 'clouds', 'volumetric', 'water']) this.passes[p].resize(w, h); this.passes.taa.u.uReset.value = 1;
  }
  cut() { this.passes.taa.u.uReset.value = 1; this.passes.post.first = true; this._cut = true; }
  setRealm(realm) { this.realm = realm; setRoom(realm); for (const p of ['env', 'background', 'clouds', 'water', 'lighting']) this.passes[p].setRealm(realm); this.passes.env.dirty = true; this.cut(); }
  updateCamera() {
    const c = this.camera, g = G; c.updateMatrixWorld(true); c.updateProjectionMatrix(); const w = this.w, h = this.h; const first = this._cut || !this._had; this._had = true; this._cut = false;
    if (!first) { g.uPrevVP.value.copy(g.uVP.value); g.uPrevCam.value.copy(g.uCam.value); }
    g.uViewM.value.copy(c.matrixWorldInverse); g.uProjM.value.copy(c.projectionMatrix); g.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); g.uInvVP.value.copy(g.uVP.value).invert(); g.uCam.value.setFromMatrixPosition(c.matrixWorld);
    if (first) { g.uPrevVP.value.copy(g.uVP.value); g.uPrevCam.value.copy(g.uCam.value); }
    const e = c.matrixWorld.elements; g.uCamRight.value.set(e[0], e[1], e[2]); g.uCamUp.value.set(e[4], e[5], e[6]); g.uCamFwd.value.set(-e[8], -e[9], -e[10]); const ty = Math.tan(c.fov * Math.PI / 360) / c.zoom; g.uProjInfo.value.set(ty * c.aspect, ty, c.near, c.far);
    const phases = Math.max(8, Math.ceil(8 / (this.scale * this.scale))) * (this.still > .5 ? 4 : 1), i = F.frame % phases + 1, odd = F.frame & 3; // slopes are measured over squares of 2 x 2 pixels: when the grid moves on by a whole pixel, nobody sees the squares
    const jx = this.jitterOn ? (halton(i, 2) - .5 + (odd === 1 || odd === 2 ? 1 : 0)) / w : 0, jy = this.jitterOn ? (halton(i, 3) - .5 + (odd & 1)) / h : 0; g.uJitterWas.value.copy(g.uJitter.value); g.uJitter.value.set(jx, jy);
    const pj = c.projectionMatrix.clone(); pj.elements[8] -= jx * 2; pj.elements[9] -= jy * 2; g.uVPJ.value.multiplyMatrices(pj, c.matrixWorldInverse); g.uInvVPJ.value.copy(g.uVPJ.value).invert();
    V.copy(g.uCam.value).sub(g.uPrevCam.value); const a = g.uVP.value.elements, b = g.uPrevVP.value.elements; let d = V.lengthSq() * 4; for (let k = 0; k < 16; k++) d += Math.abs(a[k] - b[k]) * (k > 11 ? .002 : 1); this.still += ((d < 2e-4 ? 1 : 0) - this.still) * (d < 2e-4 ? .15 : 1); this.passes.taa.u.uStill.value = this.still;
    g.uRes.value.set(w, h, 1 / w, 1 / h); g.uFrame.value = F.frame;
  }
  /** run one stage; with profiling on, waits for the GPU and records milliseconds */
  stage(name, fn) { if (!this.prof) return fn(); const sync = () => { this.renderer.setRenderTarget(null); this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, this._px ||= new Uint8Array(4)); }; sync(); const t0 = performance.now(), r = fn(); sync(); this.prof[name] = (this.prof[name] || 0) + performance.now() - t0; return r; }
  render() {
    const r = this.renderer, t = this.t, p = this.passes, S = (n, f) => this.stage(n, f); if (!this.realm) return; r.info.reset(); this.updateCamera(); p.post.setGrade(this.grade); for (const h of this.hooks.pre) h(this);
    S('shadows', () => p.shadows.render()); S('env', () => p.env.render()); S('gi', () => p.gi.render(t)); S('mirror', () => p.mirror.render());
    S('gbuffer', () => { r.setRenderTarget(t.gbuf); r.setClearColor(0, 0); r.clear(true, true, false); r.render(this.scene, this.camera); this.lin.material.uniforms.tD.value = t.depth; this.lin.render(r, t.lin); G.tDepth.value = t.lin.texture; });
    t.prevColor = p.taa.b; if (!S('pathtrace', () => p.pathtrace.render(t))) { S('ao', () => p.ao.render(t)); S('reflections', () => p.reflections.render(t)); S('lighting', () => p.lighting.render(t)); }
    S('sky', () => p.background.render(t)); S('clouds', () => p.clouds.render(t)); S('water', () => p.water.render(t)); if (this.hooks.deep.length) S('deep', () => { for (const h of this.hooks.deep) h(this, t); }); S('volumetric', () => p.volumetric.render(t)); S('fx', () => { r.setRenderTarget(t.hdrd); r.render(this.fx, this.camera); });
    let out = S('taa', () => p.taa.render(t)); out = S('lens', () => p.lens.render(out, t)); for (const h of this.hooks.post) out = h(this, out) || out; S('post', () => p.post.render(out, this.outTarget || null)); endFrameMatrices(this.scene); F.frame++; if (this.prof) this.prof.frames = (this.prof.frames || 0) + 1;
  }
  /** compile every shader that is reachable now, off the main thread where the driver allows it */
  async prewarm(extra = [], progress) {
    const s = new THREE.Scene(), seen = new Set(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); const add = m => { if (m && m.isMaterial && !seen.has(m)) { seen.add(m); s.add(new THREE.Mesh(g, m)); } };
    for (const p of [this, ...Object.values(this.passes)]) for (const v of Object.values(p)) { if (v instanceof Pass) add(v.material); else if (v?.isScene && v !== this.scene && v !== this.fx) v.traverse(o => add(o.material)); }
    for (const root of [this.scene, this.fx]) root.traverse(o => { add(o.material); const u = o.userData.surf; if (u) { add(u.shadowMaterial); if (this.passes.mirror.enabled) add(u.mirrorMaterial); } }); extra.forEach(add);
    const mats = [...this.renderer.compile(s, this.camera)], P = this.renderer.properties, N = mats.length || 1; await new Promise(ok => { const look = () => { const left = mats.filter(m => { const p = P.get(m).currentProgram; return p && !p.isReady(); }).length; progress?.(1 - left / N); if (left) setTimeout(look, 40); else ok(); }; look(); }); this.touch(); return seen.size;
  }
  /** draw everything once out of sight, even what is still hidden: drivers build their last pieces at the first draw, and that must not happen in the middle of a film */
  touch() {
    if (!this.realm || !this.t) return; const was = [], out = this.outTarget; for (const root of [this.scene, this.fx]) root.traverse(o => { if (o === root) return; was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); this.outTarget = this.blind ||= rt(4, 4);
    try { this.render(); } catch (e) { console.warn('touch', e); } finally { this.outTarget = out; for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } this.cut(); }
  }
}
