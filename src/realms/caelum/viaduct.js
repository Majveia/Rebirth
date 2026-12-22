// The Viaduct: a road on two storeys of pointed arches that wades through the sea of clouds and stops in the middle of the sky.
import * as THREE from 'three';
import { surfaceMesh } from '../../core/surface.js';
import { block, column, arch, merge, stone } from '../parts/stone.js';
export const BAY = 44, DECK = 10;
const M = (x = 0, y = 0, z = 0, ry = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
const rnd = s => { const v = Math.sin(s * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** one bay, x along the road, deck at y = 0. cut: x where the masonry breaks off (null = whole). side = +1 keeps x < cut, -1 keeps x > cut */
function bay({ cut = null, side = 1, seed = 1, floor = -230 } = {}) {
  const H = BAY / 2, w1 = 15.6, w2 = 14.6; const pts = (w, spring, point = 1.35, n = 18) => { const R = w * point, C = R - w, A = Math.acos(C / R), l = []; for (let i = 0; i <= n; i++) { const a = A * i / n; l.push([-C + R * Math.cos(a), spring + R * Math.sin(a)]); } return l; };
  const S = new THREE.Shape(); const low = pts(w2, -118); S.moveTo(-H, floor); S.lineTo(-H, 0); S.lineTo(H, 0); S.lineTo(H, floor); S.lineTo(w2, floor); for (const [x, y] of low) S.lineTo(x, y); for (const [x, y] of low.slice(0, -1).reverse()) S.lineTo(-x, y); S.lineTo(-w2, floor); S.closePath();
  const hole = new THREE.Path(), up = pts(w1, -36); hole.moveTo(-w1, -78); hole.lineTo(w1, -78); for (const [x, y] of up) hole.lineTo(x, y); for (const [x, y] of up.slice(0, -1).reverse()) hole.lineTo(-x, y); hole.closePath(); S.holes.push(hole);
  for (const s of [-1, 1]) for (const [x, y, r] of [[18.4, -12, 1.9], [18.6, -92, 1.8]]) { const o = new THREE.Path(); o.absarc(s * x, y, r, 0, Math.PI * 2, true); S.holes.push(o); }
  let body = new THREE.ExtrudeGeometry(S, { depth: DECK - 2, bevelEnabled: true, bevelThickness: .55, bevelSize: .5, bevelOffset: -.5, bevelSegments: 2, curveSegments: 20, steps: 1 }); body.translate(0, 0, -(DECK - 2) / 2); body.setIndex([...Array(body.attributes.position.count).keys()]);
  const parts = [[body, M()]], bar = (y, h, d, w = BAY) => parts.push([block(w, h, d, .14), M(0, y, 0)]); bar(-1.0, 1.3, DECK + 1.6); bar(-2.4, .9, DECK + .7); bar(-36, 1.0, DECK + .3, .01 + BAY); bar(-80.4, 1.5, DECK + 1.2); bar(-82.2, .8, DECK + .4); bar(-118, 1.1, DECK + .3);
  // the string courses must not close the openings: they are cut back to the piers
  parts.splice(3, 1); parts.splice(5, 1); for (const s of [-1, 1]) for (const y of [-36, -118]) parts.push([block(H - w1 + .9, 1.1, DECK + .6, .14), M(s * (H - (H - w1) / 2), y, 0)]);
  for (const s of [-1, 1]) for (const z of [-1, 1]) { parts.push([block(3.4, 62, 2.6, .3), M(s * H - s * 0, -112, z * (DECK / 2 + .7))]); parts.push([block(2.5, 72, 1.7, .25), M(s * H, -42, z * (DECK / 2 + .2))]); parts.push([block(4.6, 90, 3.6, .3), M(s * H, -186, z * (DECK / 2 + 1.1))]); }
  // mouldings round the arches
  for (const z of [-1, 1]) { for (const [w, y] of [[w1, -36], [w2, -118]]) { const a = arch(w - .15, .4, 1.0, { point: 1.35, depth: 1.1, seg: 22 }); parts.push([a, M(0, y, z * (DECK / 2 - .55))]); } }
  // parapets
  for (const z of [-1, 1]) { parts.push([block(BAY, .34, .7, .07), M(0, .98, z * (DECK / 2 + .1))]); parts.push([block(BAY, .3, .62, .06), M(0, .13, z * (DECK / 2 + .1))]); for (let i = 0; i < 20; i++) parts.push([block(.42, .62, .34, .05), M(-H + 1.1 + i * 2.2, .5, z * (DECK / 2 + .1))]); }
  let g = merge(parts); if (cut === null) return g;
  // break it: triangles beyond the fracture go, those that straddle it are pulled onto a ragged surface
  const P = g.attributes.position, I = g.index.array, out = [], f = (y, z) => cut + side * -1 * (3.2 * Math.sin(y * .21 + seed) + 2.1 * Math.sin(y * .57 + z * .4 + seed * 2.3) + 1.2 * Math.sin(y * 1.7 + z * 1.3 + seed) + (y < -40 ? (y + 40) * .05 : 0)); const pos = Array.from(P.array), nor = Array.from(g.attributes.normal.array), uv = Array.from(g.attributes.uv.array); let n = P.count;
  const split = (a, b) => { const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2], bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2]; let lo = 0, hi = 1; const sg = (x, y, z) => side * (x - f(y, z)); for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; sg(ax + (bx - ax) * m, ay + (by - ay) * m, az + (bz - az) * m) < 0 ? lo = m : hi = m; } for (let k = 0; k < 3; k++) { pos.push(pos[a * 3 + k] + (pos[b * 3 + k] - pos[a * 3 + k]) * lo); nor.push(nor[a * 3 + k]); } uv.push(uv[a * 2] + (uv[b * 2] - uv[a * 2]) * lo, uv[a * 2 + 1] + (uv[b * 2 + 1] - uv[a * 2 + 1]) * lo); return n++; }; const cutEdges = [];
  const tess = (t, d = 0) => { const L = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]); const near = t.some(i => Math.abs(pos[i * 3] - cut) < 26) || Math.min(...t.map(i => pos[i * 3])) < cut && Math.max(...t.map(i => pos[i * 3])) > cut; const e = [L(t[0], t[1]), L(t[1], t[2]), L(t[2], t[0])], k = e.indexOf(Math.max(...e)); if (!near || e[k] < 3.2 || d > 9) return [t]; const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3]; for (let q = 0; q < 3; q++) { pos.push((pos[a * 3 + q] + pos[b * 3 + q]) / 2); nor.push(nor[a * 3 + q]); } uv.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2); const m = n++; return [...tess([a, m, c], d + 1), ...tess([m, b, c], d + 1)]; };
  const ins = i => side * (pos[i * 3] - f(pos[i * 3 + 1], pos[i * 3 + 2])) < 0; for (let i = 0; i < I.length; i += 3) for (const t of tess([I[i], I[i + 1], I[i + 2]])) { const k = t.map(ins), c = k.filter(Boolean).length; if (c === 3) out.push(...t); else if (c === 1) { const a = k.indexOf(true), A = t[a], B = t[(a + 1) % 3], C = t[(a + 2) % 3], p = split(A, B), q = split(A, C); out.push(A, p, q); cutEdges.push([p, q]); } else if (c === 2) { const a = k.indexOf(false), A = t[a], B = t[(a + 1) % 3], C = t[(a + 2) % 3], p = split(B, A), q = split(C, A); out.push(B, C, q, B, q, p); cutEdges.push([p, q]); } }
  // the wound: rough stone fanned from the cut edge inwards
  for (const [a, b] of cutEdges) { const q = [a, b].map(i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]); const base = n; for (const v of q) { pos.push(...v); nor.push(side, 0, 0); uv.push(v[2], v[1]); n++; } for (const v of q) { const y = v[1], z = v[2] * .35, j = 1.1 * Math.sin(y * 2.3 + seed) + .7 * Math.sin(y * 5.1 + z * 3); pos.push(v[0] - side * (1.2 + j), y + .3 * Math.sin(y * 3.3), z); nor.push(side, 0, 0); uv.push(z, y); n++; } out.push(base, base + 2, base + 1, base + 1, base + 2, base + 3, base + 2, base, base + 1, base + 2, base + 1, base + 3); }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(out); g.computeBoundingSphere(); return g;
}
export class Viaduct {
  constructor({ scene, world }) {
    this.surf = stone({ name: 'viaduct', pale: [.64, .60, .55], dark: [.37, .335, .31], course: 1.5, crack: 13, wet: .25, moss: [.10, .16, .07], extra: 's.albedo *= mix(.62, 1., smoothstep(-150., -20., vWP.y)); s.albedo = mix(s.albedo, s.albedo*vec3(.72,.80,.92), 1.-al);' });
    const put = (g, x, y, z, ry = 0, solid = true, proxy = null) => { const m = surfaceMesh(g, this.surf); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); if (solid) world.solids.add(m, { albedo: [.52, .49, .45], emissive: [.03, .02, .01], rough: .8 }, { proxy }); return m; };
    // whole bays: back to the horizon behind you, and on again far ahead where the road was never finished
    const whole = bay(), list = []; for (let i = 0; i < 2; i++) list.push([0, 0, 22 + BAY * i, Math.PI / 2]); let x = 0, z = 22 + BAY * 2 - BAY / 2, a = 0; for (let i = 0; i < 40; i++) { a += .012 + .010 * Math.sin(i * .4); const mx = x + Math.sin(a) * BAY / 2, mz = z + Math.cos(a) * BAY / 2; list.push([mx, 0, mz, Math.PI / 2 + a]); x += Math.sin(a) * BAY; z += Math.cos(a) * BAY; }
    const near = list.slice(0, 3); for (const [bx, by, bz, r] of near) put(whole, bx, by, bz, r); const far = list.slice(3);
    // lone piers and broken spans between here and the garden: the road goes on in the mind
    const ends = [[bay({ cut: 7, side: 1, seed: 2 }), 0, 0, -22, Math.PI / 2, false]]; for (const [g, bx, by, bz, r] of ends) put(g, bx, by, bz, r);
    const broken = [bay({ cut: 1, side: -1, seed: 5 }), bay({ cut: -6, side: 1, seed: 8 })]; put(broken[0], 0, -3, -242, Math.PI / 2, true).rotation.z = 0; put(broken[1], 1, -9, -290, Math.PI / 2 + .02);
    this.inst = far.map(([bx, by, bz, r]) => { const m = surfaceMesh(whole, this.surf); m.position.set(bx, by, bz); m.rotation.y = r; scene.add(m); return m; });
    // the avenue: columns, some snapped, and a gate at the end that frames the sky
    const cols = [column(.62, 8.6, { seed: 1 }), column(.62, 8.6, { broken: .45, seed: 4 }), column(.62, 8.6, { broken: .72, seed: 9 })], pick = [0, 0, 1, 0, 2, 0, 0, 1, 0, 0, 2, 0]; let c = 0; for (let k = 0; k < 9; k++) for (const s of [-1, 1]) { const zz = 58 - k * 9.6; const g = cols[pick[(c++ * 5 + (s > 0 ? 3 : 0)) % 12]]; put(g, s * 4.05, 0, zz, rnd(c) * 6); }
    const gate = arch(2.7, 6.2, .95, { point: 1.45, seg: 30, depth: 1.3 }); put(gate, 0, 0, -26.5); for (const s of [-1, 1]) put(block(1.7, .5, 1.8, .08), s * 3.2, .2, -26.5); put(block(.9, 1.6, .9, .1), 0, 13.2, -26.5, .785);
  }
  dispose() { this.surf.dispose(); }
}
