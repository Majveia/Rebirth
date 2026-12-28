// Paints the slow, heavy part of the sky into textures once, so that looking at it costs a few fetches per pixel:
// a star catalogue (one texel per cell) and a cube of matter (starlight, dust, glow) that is filled tile by tile.
import * as THREE from 'three';
import { Pass, rt, NEAREST } from '../core/fsq.js';
import { G, F } from '../core/globals.js';
import { SKY_LIB, USES_PAINT, USES_GIANT, USES_CIRRUS, USES_LUNA } from '../glsl/sky.js';
import { GIANT_PAINT } from '../glsl/sky/giant.js';
import { CIRRUS_SEED, CIRRUS_COMB, CIRRUS_PACK } from '../glsl/sky/cirrus.js';
import { LUNA_PAINT } from '../glsl/sky/luna.js';
import { STAR_GRID } from '../glsl/sky/core.js';
import { FACE_DIR, NOISE3, NURSERIES, CATALOGUE, GALAXY_PAINT, FIELD_MAX } from '../glsl/sky/paint.js';

const LOW = 128, cube = (n, o) => new THREE.WebGLCubeRenderTarget(n, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, depthBuffer: false, magFilter: THREE.LinearFilter, ...o });
export class SkyMap {
  constructor(engine) {
    this.engine = engine; this.uFace = { value: 0 }; this.uTile = { value: new THREE.Vector4(0, 0, 1, 0) }; this.todo = []; this.source = null;
    const { A, B, C } = STAR_GRID; this.stars = rt(6 * C, A + B + C, { type: THREE.UnsignedByteType, ...NEAREST }); G.tStars.value = this.stars.texture; this.sow(GALAXY_PAINT);
    this.low = cube(LOW, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); G.tSkyLow.value = this.low.texture;
    this.high = cube(4, { minFilter: THREE.LinearFilter }); G.tSkyMap.value = this.high.texture; // stands in until a realm needs the real one
  }
  /** stars where the painted sky has light for them */
  sow(glsl) { if (this.sown === glsl) return; this.sown = glsl; const p = new Pass('sky-catalogue', { frag: `${SKY_LIB}${NOISE3}${NURSERIES}${glsl}${CATALOGUE}` }); p.render(this.engine.renderer, this.stars); p.dispose(); }
  giant() { if (this.card) return; const n = F.test ? 768 : 1024, p = new Pass('sky-giant', { frag: `${NOISE3}${GIANT_PAINT}` }); this.card = rt(n, n, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); p.render(this.engine.renderer, this.card); p.dispose(); G.tGiant.value = this.card.texture; }
  luna() { if (this.moon) return; const n = this.engine.quality.id === 'low' ? 512 : 768, p = new Pass('sky-luna', { frag: `${NOISE3}${LUNA_PAINT}` }); this.moon = rt(n, n, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); p.render(this.engine.renderer, this.moon); p.dispose(); G.tLuna.value = this.moon.texture; }
  /** three steps: where the ice is born, how it is combed out, and which flank of every fibre is which */
  cirrus() {
    if (this.ice) return; const q = this.engine.quality.id, n = q === 'low' ? 512 : 1024, r = this.engine.renderer, tile = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }, seed = rt(n, n, tile), comb = rt(n, n, tile); this.ice = rt(n, n, { ...tile, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: q === 'low' ? 1 : 4 });
    for (const [frag, uniforms, to] of [[CIRRUS_SEED, {}, seed], [CIRRUS_COMB, { tSeed: { value: seed.texture } }, comb], [CIRRUS_PACK, { tComb: { value: comb.texture } }, this.ice]]) { const p = new Pass('sky-cirrus', { frag, uniforms }); p.render(r, to); p.dispose(); }
    seed.dispose(); comb.dispose(); G.tCirrus.value = this.ice.texture;
  }
  /** face size: about one texel per internal pixel at a 55° lens */
  size() { const want = new URLSearchParams(location.search).get('sky'); if (want) return +want; const px = this.engine.H * this.engine.scale; if (F.test) return px < 480 ? 768 : 1024; return { low: 512, medium: 1024, high: 1536, ultra: 2048 }[this.engine.quality.id] || 1024; }
  setRealm(realm) {
    const own = realm.skyGLSL.replace(SKY_LIB, ''), glsl = realm.skyPaint || GALAXY_PAINT; this.active = USES_PAINT.test(own); if (USES_GIANT.test(own)) this.giant(); if (USES_CIRRUS.test(own)) this.cirrus(); if (USES_LUNA.test(own)) this.luna(); this.probe?.dispose(); this.probe = null; if (!this.active) return;
    if (F.test) this.probe = new Pass('sky-probe', { defines: { SKY_PROBE: 1 }, uniforms: { ...(realm.skyUniforms || {}) }, frag: `${realm.skyGLSL}\nvoid main(){ vec2 uv = vec2(vUV.x, fract(vUV.y*2.)); vec3 rd = viewRay(uv); if (vUV.y > .5) rd.y = abs(rd.y); vec3 c = skyColor(rd, 1., 1.); o = vec4(skSeen, c.x*1e-6); }` });
    const n = this.size(); if (this.source === glsl && this.high.width === n) return; this.source = glsl; this.sow(glsl); const r = this.engine.renderer;
    this.paint?.dispose(); this.paint = new Pass('sky-paint', { uniforms: { uFace: this.uFace, uTile: this.uTile }, frag: `${FACE_DIR}${NOISE3}${NURSERIES}${glsl}\nvoid main(){ vec4 f = sqrt(saturate(skyPaint(faceDir(uTile.xy+vUV*uTile.z))/${FIELD_MAX})); o = f+(vec4(pcg3(uvec3(gl_FragCoord.xy, uFace+7.)), 0).xyzx*U2F-.5)/255.; }` });
    this.uTile.value.set(0, 0, 1, 0); for (let f = 0; f < 6; f++) { this.uFace.value = f; this.paint.render(r, this.low, f); }
    this.high.dispose(); this.high = cube(n, { minFilter: THREE.LinearFilter }); G.tSkyMap.value = this.high.texture;
    const copy = new Pass('sky-fill', { uniforms: { uFace: this.uFace, uTile: this.uTile, tL: G.tSkyLow }, frag: `${FACE_DIR} uniform samplerCube tL; void main(){ o = textureLod(tL, faceDir(vUV), 0.); }` });
    for (let f = 0; f < 6; f++) { this.uFace.value = f; copy.render(r, this.high, f); } copy.dispose();
    this.tile = Math.min(n, 256); const k = n / this.tile; this.todo = []; for (let f = 0; f < 6; f++) for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) this.todo.push({ f, x: x / k, y: y / k, s: 1 / k });
  }
  /** test runs only: find the tiles the camera and the mirror can see, so a screenshot never paints the far side of the sky */
  visible() {
    const W = 96, H = 108, r = this.engine.renderer, t = this.probeRT ||= rt(W, H, { type: THREE.FloatType, ...NEAREST }), px = this.probePx ||= new Float32Array(W * H * 4); this.probe.render(r, t); r.readRenderTargetPixels(t, 0, 0, W, H, px); const seen = new Set(), k = this.high.width / this.tile;
    for (let i = 0; i < px.length; i += 4) { const x = px[i], y = px[i + 1], z = px[i + 2], a = Math.abs(x), b = Math.abs(y), c = Math.abs(z); if (!(a + b + c > .1)) continue; let f, u, v; if (a >= b && a >= c) { f = x > 0 ? 0 : 1; u = (x > 0 ? -z : z) / a; v = -y / a; } else if (b >= c) { f = y > 0 ? 2 : 3; u = x / b; v = (y > 0 ? z : -z) / b; } else { f = z > 0 ? 4 : 5; u = (z > 0 ? x : -x) / c; v = -y / c; } const cl = q => Math.min(k - 1, Math.floor((q * .5 + .5) * k)); seen.add(`${f},${cl(u) / k},${cl(v) / k}`); }
    return t => seen.has(`${t.f},${t.x},${t.y}`);
  }
  update() {
    if (!this.active || !this.todo.length) return; let batch; if (F.test) { const see = this.visible(); batch = this.todo.filter(see); if (!batch.length) return; this.todo = this.todo.filter(t => !see(t)); } else batch = this.todo.splice(0, this.engine.quality.id === 'low' ? 2 : 6);
    const n = this.high.width, h = this.high, r = this.engine.renderer; h.scissorTest = true; for (const t of batch) { this.uFace.value = t.f; this.uTile.value.set(t.x, t.y, t.s, 0); h.viewport.set(t.x * n, t.y * n, this.tile, this.tile); h.scissor.copy(h.viewport); this.paint.render(r, h, t.f); } h.scissorTest = false; h.viewport.set(0, 0, n, n);
  }
}
