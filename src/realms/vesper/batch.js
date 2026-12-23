// Thousands of parts, a handful of draw calls: everything that stands in a block of the city is kept together, and only the blocks an eye (or its mirror image) can see
// are copied into the buffers the GPU reads. The city is a torus: a block is drawn at whichever of its copies is nearest.
import * as THREE from 'three';
import { SIZE, P } from './plan.js';
export class Blocks {
  constructor(blocks) { this.blocks = blocks; this.batches = []; this.box = new THREE.Box3(); this.fr = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.last = new THREE.Matrix4(); this.vis = []; }
  /** items: [{ b, main?, f: [12 numbers] }]; opts: near, far = metres to the block's middle between which this batch is drawn; mainFar: beyond this only parts marked main */
  add(items, geometry, surf, mesh, { far = 1e9, near = 0, mainFar = 1e9, stride = 12, attrs }) {
    const n = this.blocks.length, by = Array.from({ length: n }, () => []); for (const it of items) by[it.b].push(it); const src = new Float32Array(items.length * stride), start = new Uint32Array(n + 1), mains = new Uint32Array(n); let o = 0;
    for (let b = 0; b < n; b++) { start[b] = o; by[b].sort((p, q) => (q.main ? 1 : 0) - (p.main ? 1 : 0)); for (const it of by[b]) { if (it.main) mains[b]++; src.set(it.f, o++ * stride); } } start[n] = o;
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(src.length || stride), stride); buf.setUsage(THREE.DynamicDrawUsage); const g = new THREE.InstancedBufferGeometry(); g.index = geometry.index; for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]); for (const [name, size, off] of attrs) g.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, size, off)); g.instanceCount = 0; const m = mesh(g, surf); m.frustumCulled = false;
    this.batches.push({ src, start, mains, buf, g, m, far, near, mainFar, stride }); this.dirty = true; return m;
  }
  /** once per frame: cheap when the camera hardly moved */
  update(cam, water = 0) {
    cam.updateMatrixWorld(); this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const a = this.m.elements, b = this.last.elements; if (!this.dirty) { let d = 0; for (let i = 0; i < 16; i++) d += Math.abs(a[i] - b[i]) * (i > 11 ? .06 : 1); if (d < .05) return; } this.last.copy(this.m); this.dirty = false; this.fr.setFromProjectionMatrix(this.m);
    const c = cam.position, vis = this.vis, box = this.box, h = P / 2 + 5; vis.length = 0; for (let i = 0; i < this.blocks.length; i++) {
      const q = this.blocks[i], x = q.x + SIZE * Math.round((c.x - q.x) / SIZE), z = q.z + SIZE * Math.round((c.z - q.z) / SIZE), d = Math.hypot(x - c.x, z - c.z); if (d > 1100) continue; if (d > 60) { box.min.set(x - h, water - 2, z - h); box.max.set(x + h, q.top + 34, z + h); let s = this.fr.intersectsBox(box); if (!s) { box.min.y = 2 * water - q.top - 34; box.max.y = water + 2; s = this.fr.intersectsBox(box); } if (!s) continue; } vis.push(i, d);
    }
    for (const t of this.batches) { let o = 0; const dst = t.buf.array, S = t.stride; for (let k = 0; k < vis.length; k += 2) { const d = vis[k + 1]; if (d > t.far + 46 || d < t.near - 46) continue; const i = vis[k], s = t.start[i], e = d > t.mainFar ? s + t.mains[i] : t.start[i + 1]; if (e > s) { dst.set(t.src.subarray(s * S, e * S), o * S); o += e - s; } } t.g.instanceCount = o; t.m.visible = o > 0; if (o) { t.buf.clearUpdateRanges(); t.buf.addUpdateRange(0, o * S); t.buf.needsUpdate = true; } }
  }
}
/** nearest copy on the torus, for vertex shaders; c = where the part stands at home */
export const NEAREST = `vec3 nearest(vec3 c){ c.xz += ${SIZE.toFixed(1)}*floor((uCam.xz-c.xz)/${SIZE.toFixed(1)}+.5); return c; }`;
/** unit box (x, z −.5 … .5, y 0 … 1) whose edges are cut by a fixed number of metres, whatever its size: position = which corner, uv = where the cut lies on this face */
export function edgeBox(bottom = false) {
  const pos = [], nor = [], uv = [], cut = [], idx = []; const quad = (v, n) => { const o = pos.length / 3; for (const [p, c] of v) { pos.push(...p); cut.push(...c); nor.push(...n); uv.push(0, 0); } const e = (i, k) => v[i][0].map((x, q) => (x - v[i][1][q] * .01 * Math.sign(x || 1)) - (v[k][0][q] - v[k][1][q] * .01 * Math.sign(v[k][0][q] || 1))), a = e(1, 0), b = e(2, 0), c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const f = c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0; f ? idx.push(o, o + 1, o + 2) : idx.push(o, o + 2, o + 1); if (v.length > 3) f ? idx.push(o, o + 2, o + 3) : idx.push(o, o + 3, o + 2); };
  const ax = [0, 1, 2]; for (const a of ax) for (const s of [-1, 1]) { if (a === 1 && s < 0 && !bottom) continue; const [b, c] = ax.filter(k => k !== a), n = [0, 0, 0]; n[a] = s; quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const p = [0, 0, 0], q = [0, 0, 0]; p[a] = s; p[b] = u; p[c] = v; q[b] = q[c] = 1; return [p, q]; }), n); }
  for (const c of ax) { const [a, b] = ax.filter(k => k !== c); for (const s of [-1, 1]) for (const t of [-1, 1]) { if (!bottom && (a === 1 && s < 0 || b === 1 && t < 0)) continue; const n = [0, 0, 0]; n[a] = s * Math.SQRT1_2; n[b] = t * Math.SQRT1_2; const V = (w, first) => { const p = [0, 0, 0], q = [0, 0, 0]; p[a] = s; p[b] = t; p[c] = w; q[c] = 1; q[first ? b : a] = 1; return [p, q]; }; quad([V(-1, true), V(1, true), V(1, false), V(-1, false)], n); } }
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of bottom ? [-1, 1] : [1]) { const k = Math.sqrt(1 / 3); quad([[[x, y, z], [0, 1, 1]], [[x, y, z], [1, 0, 1]], [[x, y, z], [1, 1, 0]]], [x * k, y * k, z * k]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aCut', new THREE.Float32BufferAttribute(cut, 3)); g.setIndex(idx); return g;
}
/** the same without cut edges, for far away */
export function plainBox() { const g = edgeBox(), n = 20, a = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'aCut']) { const s = g.attributes[k]; a.setAttribute(k, new THREE.Float32BufferAttribute(s.array.slice(0, n * s.itemSize), s.itemSize)); } a.attributes.aCut.array.fill(0); a.setIndex([...g.index.array.slice(0, 30)]); return a; }
/** GLSL: corner → metres. s = size, c = cut */
export const EDGE = 'vec3 edgeAt(vec3 corner, vec3 cut, vec3 s, float c){ return vec3(corner.x*(s.x*.5-cut.x*c), corner.y > 0. ? s.y-cut.y*c : cut.y*c, corner.z*(s.z*.5-cut.z*c)); }';
