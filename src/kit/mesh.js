// Baked kit meshes: quantised, delta coded, deflated (tools/sculpt/pack.mjs writes them). loadKit('sleeper') → { lods, meta }
import * as THREE from 'three';
import { bytes } from '../core/bytes.js';
const cache = new Map();
/** name → { lods: [BufferGeometry, …] finest first, meta }. Geometries are shared: do not dispose them with a realm unless you call freeKit */
export function loadKit(name) { if (!cache.has(name)) cache.set(name, bytes(`mesh/${name}.kit`).then(decodeKit)); return cache.get(name); }
export const freeKit = name => { cache.get(name)?.then(k => k.lods.forEach(g => g.dispose())); cache.delete(name); };
const inflate = async u8 => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
export async function decodeKit(buf) {
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x314b4252) throw new Error('not a kit mesh'); const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), d = await inflate(new Uint8Array(buf, 8 + n)); let o = 0;
  const lods = meta.lods.map(L => { const g = new THREE.BufferGeometry(); for (const a of L.attrs) { const N = L.verts, c = a.size, q = new Uint16Array(N * c), b = a.bits > 8 ? 2 : 1; for (let k = 0; k < c; k++) { let p = 0; for (let i = 0; i < N; i++) { const z = b === 2 ? d[o + i] | d[o + N + i] << 8 : d[o + i]; p = p + (z >> 1 ^ -(z & 1)) & 65535; q[i * c + k] = p; } o += N * b; }
      if (a.kind === 'u8') g.setAttribute(a.name, new THREE.BufferAttribute(Uint8Array.from(q), c, a.norm)); else if (a.kind === 'oct') { const f = new Float32Array(N * 3), m = 2 / ((1 << a.bits) - 1); for (let i = 0; i < N; i++) { let x = q[i * 2] * m - 1, y = q[i * 2 + 1] * m - 1; const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(-z, 0); x += x >= 0 ? -t : t; y += y >= 0 ? -t : t; const l = 1 / Math.hypot(x, y, z); f[i * 3] = x * l; f[i * 3 + 1] = y * l; f[i * 3 + 2] = z * l; } g.setAttribute(a.name, new THREE.BufferAttribute(f, 3)); }
      else { const f = new Float32Array(N * c), m = 1 / ((1 << a.bits) - 1); for (let i = 0; i < N * c; i++) f[i] = a.lo[i % c] + q[i] * m * (a.hi[i % c] - a.lo[i % c]); g.setAttribute(a.name, new THREE.BufferAttribute(f, c)); } }
    const I = L.verts > 65535 ? new Uint32Array(L.tris * 3) : new Uint16Array(L.tris * 3); let hw = 0; for (let i = 0; i < I.length; i++) { let v = 0, s = 0, x; do { x = d[o++]; v |= (x & 127) << s; s += 7; } while (x & 128); I[i] = hw - v; if (!v) hw++; } g.setIndex(new THREE.BufferAttribute(I, 1)); if (meta.uv === 'cyl') { const p = g.attributes.position.array, u = new Float32Array(L.verts * 2); for (let i = 0; i < L.verts; i++) { u[i * 2] = Math.atan2(p[i * 3], p[i * 3 + 2]) * 8; u[i * 2 + 1] = p[i * 3 + 1]; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); } g.computeBoundingSphere(); g.computeBoundingBox(); return g; });
  return { lods, meta };
}
/** shows one of several meshes by distance to the camera: the same choice for shadows, mirror and picture. dist = [switch to 1, switch to 2, …] in metres */
export class Lod { constructor(meshes, dist, centre = null) { this.m = meshes; this.d = dist; this.c = centre; this.i = -1; this.pick(0); } pick(i) { if (i === this.i) return; this.i = i; this.m.forEach((m, k) => { m.visible = k === i; }); } update(cam) { const c = this.c || this.m[0].getWorldPosition(_p), d = cam.distanceTo(c); let i = 0; while (i < this.d.length && d > this.d[i] * (i < this.i ? .92 : 1)) i++; this.pick(Math.min(i, this.m.length - 1)); } }
const _p = new THREE.Vector3();
