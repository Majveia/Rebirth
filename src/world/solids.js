// The solid world: every static mesh you register is merged into one BVH.
// One source of truth for footsteps, camera collision, ray-traced light and reflections.
import * as THREE from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';

const _ray = new THREE.Ray(), _hit = { point: new THREE.Vector3(), normal: new THREE.Vector3() }, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _box = new THREE.Box3(), _seg = new THREE.Line3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
export class Solids {
  constructor() { this.items = []; this.bvh = null; this.version = 0; }
  /**
   * Register a static mesh (its matrixWorld is read at build()).
   * mat: { albedo:[r,g,b], emissive:[r,g,b], rough, metal } = the average look that bounced light and reflections see. emissive is multiplied by life unless mat.always
   * proxy: optional lighter BufferGeometry (same local space) used instead of the drawn one. walk:false = you pass through it, but light doesn't
   */
  add(mesh, mat = {}, { proxy = null, walk = true } = {}) { this.items.push({ mesh, mat: { albedo: [.3, .3, .3], emissive: [0, 0, 0], rough: .8, metal: 0, always: false, ...mat }, proxy, walk }); return mesh; }
  /** merge everything into one geometry: position + triMat (material index per triangle) */
  build() {
    this.dispose(); if (!this.items.length) return; let nv = 0, ni = 0; const parts = this.items.map(it => { const g = it.proxy || it.mesh.geometry; it.mesh.updateWorldMatrix(true, false); nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; return { it, g }; });
    const pos = new Float32Array(nv * 3), mid = new Uint16Array(nv), idx = new Uint32Array(ni); let v = 0, i = 0;
    parts.forEach(({ it, g }, m) => { const p = g.attributes.position, M = it.mesh.matrixWorld, flip = M.determinant() < 0; for (let k = 0; k < p.count; k++) { _a.fromBufferAttribute(p, k).applyMatrix4(M); pos.set([_a.x, _a.y, _a.z], (v + k) * 3); mid[v + k] = m; } const n = g.index ? g.index.count : p.count; for (let k = 0; k < n; k++) idx[i + k] = v + (g.index ? g.index.getX(k) : k); if (flip) for (let k = 0; k < n; k += 3) { const t = idx[i + k + 1]; idx[i + k + 1] = idx[i + k + 2]; idx[i + k + 2] = t; } v += p.count; i += n; });
    const g = this.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('mid', new THREE.BufferAttribute(mid, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); this.bvh = new MeshBVH(g, { strategy: SAH, maxLeafSize: 6, maxLeafTris: 6 }); this.version++;
  }
  /** first hit along a ray → { distance, point, normal, item } or null (shared object: copy what you keep) */
  raycast(ox, oy, oz, dx, dy, dz, far = Infinity, walkOnly = true) {
    if (!this.bvh) return null; _ray.origin.set(ox, oy, oz); _ray.direction.set(dx, dy, dz); const h = this.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, far); if (!h) return null; const item = this.items[this.geometry.attributes.mid.getX(this.geometry.index.getX(h.faceIndex * 3))]; if (walkOnly && !item.walk) return null;
    _hit.distance = h.distance; _hit.point.copy(h.point); _hit.normal.copy(h.face.normal); if (_hit.normal.dot(_ray.direction) > 0) _hit.normal.negate(); _hit.item = item; return _hit;
  }
  /** push a vertical capsule (feet at pos, given height and radius) out of walls. Mutates pos, returns the push normal or null */
  pushOut(pos, radius, height, out = _n) {
    if (!this.bvh) return null; _seg.start.set(pos.x, pos.y + radius, pos.z); _seg.end.set(pos.x, pos.y + Math.max(height - radius, radius + .01), pos.z); _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end); _box.min.addScalar(-radius); _box.max.addScalar(radius); const y0 = _seg.start.y; _c.copy(_seg.start);
    this.bvh.shapecast({ intersectsBounds: b => b.intersectsBox(_box), intersectsTriangle: t => { const d = t.closestPointToSegment(_seg, _p, _q); if (d < radius) { _b.subVectors(_q, _p); if (_b.lengthSq() < 1e-10) t.getNormal(_b); else _b.normalize(); _seg.start.addScaledVector(_b, radius - d); _seg.end.addScaledVector(_b, radius - d); } } });
    out.subVectors(_seg.start, _c); const L = out.length(); if (L < 1e-5) return null; pos.x += out.x; pos.y += out.y; pos.z += out.z; return out.multiplyScalar(1 / L);
  }
  dispose() { this.geometry?.dispose(); this.geometry = null; this.bvh = null; }
  clear() { this.dispose(); this.items.length = 0; this.version++; }
}
