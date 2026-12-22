// The Stair: a monumental flight that once wound round a storm. It broke, but nobody told the pieces to fall.
import * as THREE from 'three';
import { surfaceMesh } from '../../core/surface.js';
import { block, column, merge } from '../parts/stone.js';
import { band } from '../parts/shapes.js';
const h = n => { const v = Math.sin(n * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); }, E = new THREE.Euler(), Q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)).clone(), one);
export class Stair {
  constructor({ scene, world, surf, center, radius = 105, from = -8, to = 226, turns = 1.3, start = 1.45 }) {
    const N = 74, W = 12.5, parts = [], walk = [], L = turns * Math.PI * 2 * radius, step = L / N, rise = (to - from) / N, slope = Math.atan2(rise, step), kinds = [0, 1, 2, 3].map(k => this.flight(W, step * .86, rise * .86, k)); this.path = [];
    for (let i = 0; i < N; i++) {
      const a = start - i / N * turns * Math.PI * 2, x = center.x + Math.cos(a) * radius, z = center.z + Math.sin(a) * radius, y = from + i * rise, ry = -a + Math.PI / 2 + Math.PI, near = i < 3 || i > N - 4; this.path.push(new THREE.Vector3(x, y, z)); if (!near && (i % 9 === 5 || i % 17 === 11)) continue; // some are gone
      const t = near ? 0 : 1, m = at(x, y + t * (h(i) - .5) * .9, z, t * (h(i + 40) - .5) * .05, ry + t * (h(i + 80) - .5) * .05, t * (h(i + 120) - .5) * .07); parts.push([kinds[i % 4], m]); walk.push([block(W, .7, step * .90, .05), m.clone().multiply(at(0, rise * .43 - .1, 0, slope))]); }
    // the pavilion at the top: a floor of rings, eight columns, a crown that holds the bell
    const a = start - turns * Math.PI * 2 - .10, top = this.top = new THREE.Vector3(center.x + Math.cos(a) * (radius - 2), to + .4, center.z + Math.sin(a) * (radius - 2)), T = at(top.x, top.y, top.z), P = (g, m) => parts.push([g, T.clone().multiply(m)]);
    const disc = new THREE.CylinderGeometry(12.6, 12.0, 1.3, 96), d2 = new THREE.CylinderGeometry(9.8, 10.2, .5, 96), d3 = new THREE.CylinderGeometry(11, 3.2, 9, 40, 6); { const p = d3.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .28 * Math.sin(p.getX(i) * .9 + p.getY(i)) * Math.sin(p.getZ(i) * .8 - p.getY(i) * .7); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } d3.computeVertexNormals(); } P(disc, at(0, -.65, 0)); P(d2, at(0, .2, 0)); P(d3, at(0, -5.7, 0)); const cg = column(.55, 9.2, { seg: 64 }), cb = column(.55, 9.2, { seg: 64, broken: .55, seed: 7 });
    for (let i = 0; i < 8; i++) { const b = i / 8 * Math.PI * 2 + .39; P(i === 6 ? cb : cg, at(Math.cos(b) * 9.0, .4, Math.sin(b) * 9.0, 0, b)); } const ent = band(9.0, .62, .85, 96); P(ent, at(0, 10.2, 0, Math.PI / 2)); const rib = i => { const g = new THREE.TorusGeometry(9.0, .30, 10, 40, Math.PI / 2 * (i === 5 ? .55 : 1)); return g; }; for (let i = 0; i < 8; i++) P(rib(i), at(0, 10.8, 0, 0, i / 8 * Math.PI * 2 + .39)); P(band(1.6, .4, .4, 48), at(0, 19.7, 0, Math.PI / 2)); walk.push([new THREE.CylinderGeometry(12.6, 12, 1.3, 24), T.clone().multiply(at(0, -.65, 0))], [new THREE.CylinderGeometry(10, 10.2, .5, 24), T.clone().multiply(at(0, .2, 0))]);
    const g = merge(parts), m = surfaceMesh(g, surf); scene.add(m); world.solids.add(m, { albedo: [.52, .49, .45], emissive: [.03, .02, .01], rough: .8 }, { proxy: merge(walk) });
  }
  /** steps along -Z rising, centred on the piece; its underside is where it tore from the rest */
  flight(W, len, rise, k) {
    const n = 7, p = [], t = len / n, r = rise / n; for (let i = 0; i < n; i++) { const w = W * (i === 0 || i === n - 1 ? .82 + .18 * h(k * 7 + i) : 1), z = len / 2 - (i + .5) * t, y = (i + .5) * r; p.push([block(w, .52, t + .24, .06), at((h(k + i) - .5) * .3, y, z)]); if (i > 0 && i < n - 1) for (const s of [-1, 1]) p.push([block(.62, 1.05 + r * .5, t + .05, .09), at(s * (W / 2 - .05), y + .62, z)]); }
    for (let i = 0; i < 9; i++) { const u = h(k * 13 + i), v = h(k * 31 + i * 3), s = 1.6 + 2.2 * h(i + k * 5) * (1 - Math.abs(u - .5)); p.push([block(s * 1.3, s * .9, s, .22), at((u - .5) * W * .72, rise * (.5 - (v - .5)) - .4 - s * .42, (v - .5) * len * .74, (u - .5) * .5, u * 3, (v - .5) * .6)]); } return merge(p);
  }
}
/** the cloister on the garden isle: a ring of pointed arches round a dais */
export function cloister({ scene, world, surf, center, ground, radius = 27, n = 12, arch }) {
  const parts = [], A = arch(5.0, 7.4, 1.0, { point: 1.4, seg: 26, depth: 1.35 }), C = column(.72, 7.8, { seg: 64 }), B = column(.72, 7.8, { seg: 64, broken: .5, seed: 3 }); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + .13, x = center.x + Math.cos(a) * radius, z = center.z + Math.sin(a) * radius, y = ground(x, z) - .4; if (i !== 4 && i !== 9) parts.push([A, at(x, y, z, 0, -a + Math.PI / 2)]); const b = a + Math.PI / n, cx = center.x + Math.cos(b) * radius, cz = center.z + Math.sin(b) * radius; parts.push([i === 3 || i === 9 ? B : C, at(cx, ground(cx, cz) - .3, cz, 0, b)]); }
  const y = ground(center.x, center.z); [[9.5, .5], [7.6, 1.0], [5.7, 1.5]].forEach(([r, q]) => parts.push([new THREE.CylinderGeometry(r, r + .15, 2.4, 72), at(center.x, y + q - 1.2, center.z)])); for (let i = 0; i < 26; i++) { const a = h(i) * 6.28, r = radius * (.75 + .8 * h(i + 50)), x = center.x + Math.cos(a) * r, z = center.z + Math.sin(a) * r, s = .5 + 1.3 * h(i + 90) ** 2; parts.push([block(s * 1.6, s, s, .1), at(x, ground(x, z) + s * .12, z, h(i) * .7, i, h(i + 9) * .6)]); }
  const m = surfaceMesh(merge(parts), surf); scene.add(m); world.solids.add(m, { albedo: [.52, .49, .45], emissive: [.03, .02, .01], rough: .8 }); return m;
}
