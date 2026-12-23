// The mirror world: everything above the water as the water sees it, already reborn and lit by the reborn sky.
// Besides colour it writes screen motion and distance, so the reflection stays as sharp in motion as the thing itself.
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { rt, NEAREST } from '../core/fsq.js';
import { EnvPass } from './env.js';
import { SHADOW_GLSL } from './shadows.js';

const R = new THREE.Matrix4(), S = new THREE.Matrix4(), VM = new THREE.Matrix4(), PM = new THREE.Matrix4(), TM = new THREE.Matrix4(), cam = new THREE.PerspectiveCamera(), C = new THREE.Vector4(), Q = new THREE.Vector4();
const swap = (a, b) => { let t = a.x; a.x = b.x; b.x = t; t = a.y; a.y = b.y; b.y = t; t = a.z; a.z = b.z; b.z = t; if (a.isVector4) { t = a.w; a.w = b.w; b.w = t; } };
const LAMPS = 8, OUT = 'layout(location=0) out vec4 o_;';

export class MirrorPass {
  constructor(engine) {
    this.engine = engine; this.enabled = false; this.pad = new THREE.Vector4(1, 1, 0, 0); this.life = 1; this.scale = .6; this.sharp = false; this.target = null; this.list = []; this.hidden = []; this.save = { vpj: new THREE.Matrix4(), vp: new THREE.Matrix4(), pvp: new THREE.Matrix4(), res: new THREE.Vector4() };
    this.look = { sunDir: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Vector3(), ambient: new THREE.Vector3(1, 1, 1), fogColor: new THREE.Vector3(1, 1, 1), fog: new THREE.Vector4(), fogSun: new THREE.Vector4() };
    const env = G.tEnv.value, sh = G.tSH.value; this.env = new EnvPass(engine, 128); G.tEnv.value = env; G.tSH.value = sh; // its constructor claims the globals
    this.far = new THREE.DataTexture(new Float32Array([1e5, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); this.far.needsUpdate = true;
    this.lamps = { uMLp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uMLc: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) } }; this.frame = 0;
    // engine.prewarm() reads every field of every pass before it collects materials: patch the mirror shaders at that moment, so they compile once
    Object.defineProperty(this, 'armed', { enumerable: true, get: () => { engine.scene?.traverse(o => { const m = o.userData.surf?.mirrorMaterial; if (m) this.arm(m); }); return null; } });
  }
  /** sharp: one texel per internal pixel (black glass); otherwise the tier decides */
  setRealm(realm, { life = 1, sharp = false } = {}) {
    this.life = life; const k = realm.look(life), L = this.look; L.sunDir.fromArray(k.sunDir).normalize(); L.sunColor.fromArray(k.sunColor); L.ambient.fromArray(k.ambient || [1, 1, 1]); L.fogColor.fromArray(k.fogColor || [1, 1, 1]); L.fog.fromArray(k.fog || [.0003, .01, 0, 1]); L.fogSun.fromArray(k.fogSun || [1, 1, 1, .76]);
    this.env.setRealm(realm); if (sharp !== this.sharp) { this.sharp = sharp; if (this.engine.w) this.resize(this.engine.w, this.engine.h); }
  }
  resize(w, h) {
    if (this.target) { this.glow.depthTexture = this.target.depthTexture = null; this.target.dispose(); this.glow.dispose(); this.depth.dispose(); } const q = this.engine.quality.mirror ?? .6, k = this.scale = this.sharp ? Math.min(1, q * 1.7) : q;
    // the picture is a little wider than the screen, by whole texels: waves near the border still find something to reflect, and calm water stays texel on pixel
    const iw = Math.max(2, Math.round(w * k)), ih = Math.max(2, Math.round(h * k)), px = Math.ceil(iw * .022), py = Math.ceil(ih * .035), W = iw + 2 * px, H = Math.ceil((ih + 2 * py) / 16) * 16; this.pad.set(iw / W, ih / H, px / W, py / H);
    const depth = this.depth = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.target = rt(W, H, { count: 2, depthBuffer: true, depthTexture: depth }); Object.assign(this.target.textures[1], NEAREST); // [0] light, a = coverage · [1] motion.xy, distance
    this.glow = rt(W, H, { depthBuffer: true, depthTexture: depth }); this.glow.texture.dispose(); this.glow.textures[0] = this.target.textures[0]; // same image, for things that only add light
    this.engine.renderer.initRenderTarget(this.target); this.engine.renderer.initRenderTarget(this.glow);
  }
  /** mirror materials come from surface.js with colour only: add motion + distance, cast shadows and the nearest lamps */
  arm(m) {
    if (m.userData.armed) return; m.userData.armed = true; Object.assign(m.uniforms, this.lamps);
    // what stands healed in the mirror knows its last pose only in the broken world. Taken for motion, that gap would send the temporal filter after a ghost and leave every edge jagged: here it stands still
    if (m.vertexShader.includes('uMirrorPass > .5')) { const v = m.vertexShader; m.vertexShader = v.replace('vPrevClip = uPrevVP*vec4(PP, 1.)', 'vPrevClip = uPrevVP*vec4(P, 1.)'); if (m.vertexShader === v) console.warn('mirror: motion of', m.name, 'not patched'); else m.needsUpdate = true; }
    if (m.fragmentShader.includes('oV_')) return;
    m.fragmentShader = m.fragmentShader.replace(OUT, `${OUT} layout(location=1) out vec4 oV_; uniform vec4 uMLp[${LAMPS}], uMLc[${LAMPS}];\n${m.fragmentShader.includes('sunShadowFast') ? '' : SHADOW_GLSL}`)
      .replace('float sh = terrainSun(P);', 'float sh = terrainSun(P)*sunShadowFast(P);')
      .replace('return c + s.emissive; }', `for (int i=0;i<${LAMPS};i++){ if (uMLc[i].w < .5) break; vec3 l = uMLp[i].xyz-P; float q2 = dot(l,l), r2 = uMLp[i].w*uMLp[i].w; if (q2 < r2) c += (kd+f0*.3)*uMLc[i].rgb*saturate(dot(N,l)*inversesqrt(q2+1e-5))*sq(saturate(1.-sq(q2/r2)))/(q2+.04); }\n  return c + s.emissive; }`)
      .replace('void main(){ if (vWP.y', 'void main(){ oV_ = vec4((vClip.xy/vClip.w-vPrevClip.xy/vPrevClip.w)*.5, distance(uCam, vWP), 1.); if (vWP.y'); m.needsUpdate = true;
  }
  _look() { const L = this.look; swap(G.uSunDir.value, L.sunDir); swap(G.uSunColor.value, L.sunColor); swap(G.uAmbient.value, L.ambient); swap(G.uFogColor.value, L.fogColor); swap(G.uFog.value, L.fog); swap(G.uFogSun.value, L.fogSun); }
  /** cube of the sky the water remembers (prefiltered like tEnv) */
  get sky() { return G.uLifeSky.value > .995 && this.life > .995 ? this.engine.passes.env.pre.texture : this.env.pre.texture; }
  get sh() { return this.sky === this.env.pre.texture ? this.env.sh.texture : this.engine.passes.env.sh.texture; }
  render() {
    if (!this.enabled) return; const e = this.engine, r = e.renderer, y = G.uWaterY.value, s = this.save, list = this.list, hidden = this.hidden, own = this.sky === this.env.pre.texture, g = this.pad; list.length = hidden.length = 0;
    const life = G.uLifeOverride.value, env = G.tEnv.value, sh = G.tSH.value, dep = G.tDepth.value; this._look(); G.uLifeOverride.value = Math.max(life, this.life);
    if (own) { if (this.env.dirty || this.frame++ % 6 === 0) this.env.render(); G.tEnv.value = this.env.pre.texture; G.tSH.value = this.env.sh.texture; }
    e.scene.traverseVisible(o => { if (!o.isMesh) return; if (o.userData.mirror) list.push(o); else hidden.push(o); }); e.fx.traverseVisible(o => { if (o.userData.mirror === false) hidden.push(o); });
    for (const o of hidden) o.visible = false; for (const o of list) { const m = o.userData.surf.mirrorMaterial; this.arm(m); o.userData._mat = o.material; o.material = m; }
    const L = e.lights, near = L.length > LAMPS ? [...L].sort((a, b) => a.pos.distanceToSquared(e.camera.position) - b.pos.distanceToSquared(e.camera.position)) : L; for (let i = 0; i < LAMPS; i++) { const l = near[i], c = this.lamps.uMLc.value[i]; if (l && l.intensity > 0) { this.lamps.uMLp.value[i].set(l.pos.x, l.pos.y, l.pos.z, l.radius); c.set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, 1); } else c.w = 0; }
    // the camera, reflected. Everything that builds rays or billboards from the camera basis sees the mirrored one
    s.vpj.copy(G.uVPJ.value); s.vp.copy(G.uVP.value); s.pvp.copy(G.uPrevVP.value); s.res.copy(G.uRes.value); R.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1); S.makeScale(g.x, g.y, 1); S.elements[12] = g.x + 2 * g.z - 1; S.elements[13] = g.y + 2 * g.w - 1; const flip = () => { for (const k of ['uCamFwd', 'uCamRight', 'uCamUp']) G[k].value.y *= -1; G.uCam.value.y = 2 * y - G.uCam.value.y; G.uPrevCam.value.y = 2 * y - G.uPrevCam.value.y; };
    G.uVP.value.multiply(R); G.uPrevVP.value.multiply(R); cam.copy(e.camera, false); cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false; cam.matrixWorld.multiplyMatrices(R, e.camera.matrixWorld); VM.multiplyMatrices(e.camera.matrixWorldInverse, R); cam.matrixWorldInverse.copy(VM); cam.projectionMatrix.multiplyMatrices(S, e.camera.projectionMatrix);
    // near plane = the water itself, so nothing from below leaks in, whatever its material. Only valid while the reflected eye is under water
    PM.copy(e.camera.projectionMatrix); PM.elements[8] -= G.uJitter.value.x * 2; PM.elements[9] -= G.uJitter.value.y * 2; PM.premultiply(S); if (G.uCam.value.y > y + .02) { const p = PM.elements; C.set(0, 1, 0, .03 - y).applyMatrix4(TM.copy(cam.matrixWorld).transpose()); Q.set((Math.sign(C.x) + p[8]) / p[0], (Math.sign(C.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); C.multiplyScalar(2 / C.dot(Q)); p[2] = C.x; p[6] = C.y; p[10] = C.z + 1; p[14] = C.w; }
    G.uVPJ.value.multiplyMatrices(PM, VM); flip(); G.uMirrorPass.value = 1; G.uRes.value.set(this.target.width, this.target.height, 1 / this.target.width, 1 / this.target.height); G.tDepth.value = this.far;
    r.setRenderTarget(this.target); r.setClearColor(0, 0); r.clear(true, true, false); r.render(e.scene, cam); if (e.quality.id !== 'low') { r.setRenderTarget(this.glow); r.render(e.fx, cam); }
    flip(); G.uVPJ.value.copy(s.vpj); G.uVP.value.copy(s.vp); G.uPrevVP.value.copy(s.pvp); G.uRes.value.copy(s.res); G.uMirrorPass.value = 0; G.uLifeOverride.value = life; G.tEnv.value = env; G.tSH.value = sh; G.tDepth.value = dep; this._look();
    for (const o of list) o.material = o.userData._mat; for (const o of hidden) o.visible = true;
  }
}
