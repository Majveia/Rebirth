// The world as rays see it: a two-wide BVH over every solid triangle (world.solids) in float textures, plus the land as a height field.
// Used by probes, reflections and the path tracer. (base; owned by the rays builder)
import * as THREE from 'three';
import { G } from '../core/globals.js';

const W = 2048;
const tex = (data, comps = THREE.RGBAFormat) => { const h = Math.max(1, Math.ceil(data.length / 4 / W)), d = new Float32Array(W * h * 4); d.set(data); const t = new THREE.DataTexture(d, W, h, comps, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
/** merge into any shader that includes RAY_GLSL (3 samplers + tHeight) */
export const RAY_UNIFORMS = { tNodes: { value: null }, tTris: { value: null }, tMats: { value: null }, uRayInfo: { value: new THREE.Vector4(0, 0, 0, 0) } }; // x = node count (0 = no solids), y = land top, z = land bottom
export const RAY_GLSL = /* glsl */`
uniform sampler2D tNodes, tTris, tMats; uniform vec4 uRayInfo;
struct Hit { float t; vec3 P; vec3 N; vec3 albedo; float rough; float metal; vec3 emissive; float kind; }; // N faces the ray. kind 0 none, 1 solid, 2 land. emissive already × life
vec4 rfetch(sampler2D s, int i){ return texelFetch(s, ivec2(i & ${W - 1}, i >> ${Math.log2(W)}), 0); }
vec2 boxHit(vec3 a, vec3 b, vec3 ro, vec3 inv){ vec3 t0 = (a-ro)*inv, t1 = (b-ro)*inv; vec3 mn = min(t0, t1), mx = max(t0, t1); return vec2(max(max(mn.x, mn.y), mn.z), min(min(mx.x, mx.y), mx.z)); }
// closest solid triangle. returns t (or tmax), tri = index or -1. any = 1 stops at the first hit
float traceSolids(vec3 ro, vec3 rd, float tmax, bool any_, out int tri){
  tri = -1; if (uRayInfo.x < .5) return tmax; vec3 inv = 1./(rd + vec3(equal(rd, vec3(0)))*1e-9); float best = tmax; int stack[24]; int sp = 0; int node = 0;
  for (int it = 0; it < 160; it++){
    if (node < 0){ int first = (-node-1) >> 4, n = (-node-1) & 15; // leaf
      for (int k = 0; k < 8; k++){ if (k >= n) break; int b = (first+k)*3; vec4 v = rfetch(tTris, b); vec3 e1 = rfetch(tTris, b+1).xyz, e2 = rfetch(tTris, b+2).xyz; vec3 pv = cross(rd, e2); float det = dot(e1, pv); if (abs(det) < 1e-12) continue; float id = 1./det; vec3 tv = ro-v.xyz; float u = dot(tv, pv)*id; if (u < 0. || u > 1.) continue; vec3 qv = cross(tv, e1); float w = dot(rd, qv)*id; if (w < 0. || u+w > 1.) continue; float t = dot(e2, qv)*id; if (t > 1e-3 && t < best){ best = t; tri = first+k; if (any_) return best; } }
      if (sp == 0) break; node = stack[--sp]; continue; }
    int b = node*4; vec4 a0 = rfetch(tNodes, b), a1 = rfetch(tNodes, b+1), a2 = rfetch(tNodes, b+2), c = rfetch(tNodes, b+3);
    vec2 l = boxHit(a0.xyz, vec3(a0.w, a1.xy), ro, inv), r = boxHit(vec3(a1.zw, a2.x), a2.yzw, ro, inv); bool hl = l.y >= max(l.x, 0.) && l.x < best, hr = r.y >= max(r.x, 0.) && r.x < best; int nl = int(c.x), nr = int(c.y);
    if (hl && hr){ bool sw = r.x < l.x; if (sp < 23) stack[sp++] = sw ? nl : nr; node = sw ? nr : nl; } else if (hl) node = nl; else if (hr) node = nr; else { if (sp == 0) break; node = stack[--sp]; } }
  return best; }
// height field march with secant refinement
float traceLand(vec3 ro, vec3 rd, float tmax){ if (uTerrain.z < .5) return tmax; float t = .02; if (ro.y > uRayInfo.y){ if (rd.y >= 0.) return tmax; t = (uRayInfo.y-ro.y)/rd.y; } float pt = t, pd = 1e3;
  for (int i = 0; i < 48; i++){ vec3 p = ro+rd*t; if (t > tmax || (rd.y > 0. && p.y > uRayInfo.y)) return tmax; float d = p.y-terrainH(p.xz); if (d < 0.){ for (int k = 0; k < 4; k++){ float m = mix(pt, t, pd/(pd-d)); vec3 q = ro+rd*m; float e = q.y-terrainH(q.xz); if (e < 0.){ t = m; d = e; } else { pt = m; pd = e; } } return min(t, tmax); } pt = t; pd = d; t += max(d*.65, .05+t*.012); }
  return tmax; }
bool traceAny(vec3 ro, vec3 rd, float tmax){ int tri; if (traceSolids(ro, rd, tmax, true, tri) < tmax) return true; return traceLand(ro, rd, tmax) < tmax; }
bool traceScene(vec3 ro, vec3 rd, float tmax, out Hit h){ int tri; float ts = traceSolids(ro, rd, tmax, false, tri), tl = traceLand(ro, rd, ts); h.kind = 0.; h.t = tmax; h.emissive = vec3(0); h.metal = 0.;
  if (tl < ts){ h.t = tl; h.P = ro+rd*tl; vec3 s = terrainS(h.P.xz); h.N = normalize(vec3(-s.y, 1., -s.z)); vec4 m = rfetch(tMats, 0); h.albedo = m.rgb; h.rough = m.a; h.kind = 2.; return true; }
  if (tri < 0) return false; int b = tri*3; vec4 v = rfetch(tTris, b); vec3 e1 = rfetch(tTris, b+1).xyz, e2 = rfetch(tTris, b+2).xyz; h.t = ts; h.P = ro+rd*ts; h.N = normalize(cross(e1, e2)); if (dot(h.N, rd) > 0.) h.N = -h.N; int mi = int(v.w)*2+2; vec4 m0 = rfetch(tMats, mi), m1 = rfetch(tMats, mi+1); h.albedo = m0.rgb; h.rough = m0.a; h.metal = abs(m1.a) > 1.5 ? 1. : fract(abs(m1.a)); h.emissive = m1.rgb*(m1.a < 0. ? 1. : lifeAt(h.P)); h.kind = 1.; return true; }
`;
export class RayScene {
  constructor(engine) { this.engine = engine; this.tris = 0; this.nodes = 0; }
  /** call after world.solids.build(). land = { albedo, rough } average look of the ground */
  setRealm(realm, world) {
    for (const k of ['tNodes', 'tTris', 'tMats']) RAY_UNIFORMS[k].value?.dispose(); const S = world.solids, m = [...(realm.land?.albedo || [.3, .28, .25]), realm.land?.rough ?? .9, 0, 0, 0, 0];
    for (const it of S.items) { const a = it.mat; m.push(...a.albedo, a.rough, ...a.emissive, (a.metal > .5 ? 2 : .001) * (a.always ? -1 : 1)); } RAY_UNIFORMS.tMats.value = tex(m); let top = -1e4, bot = 1e4; if (world.terrain) for (const h of world.terrain.h) { if (h > top) top = h; if (h < bot) bot = h; } RAY_UNIFORMS.uRayInfo.value.set(0, top + 1, bot, 0);
    if (!S.bvh) { RAY_UNIFORMS.tNodes.value = tex([0, 0, 0, 0]); RAY_UNIFORMS.tTris.value = tex([0, 0, 0, 0]); return; }
    const g = S.geometry, p = g.attributes.position.array, ix = g.index.array, mid = g.attributes.mid.array, nt = ix.length / 3, T = new Float32Array(nt * 12); for (let i = 0; i < nt; i++) { const a = ix[i * 3] * 3, b = ix[i * 3 + 1] * 3, c = ix[i * 3 + 2] * 3; T.set([p[a], p[a + 1], p[a + 2], mid[ix[i * 3]], p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], 0, p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2], 0], i * 12); }
    const flat = [], path = []; S.bvh.traverse((depth, leaf, box, a, count) => { const n = { box: Float32Array.from(box), leaf, first: a, count, kids: [], id: -1 }; if (depth) path[depth - 1].kids.push(n); path[depth] = n; path.length = depth + 1; flat.push(n); });
    let id = 0; const inner = flat.filter(n => !n.leaf); inner.forEach(n => { n.id = id++; }); const ref = n => n.leaf ? -((n.first << 4 | Math.min(n.count, 8)) + 1) : n.id; let N; // leaves hold ≤ 8 triangles (Solids builds with 6)
    if (!inner.length) { const r = flat[0]; N = new Float32Array([...r.box.slice(0, 3), ...r.box.slice(3), 1e9, 1e9, 1e9, -1e9, -1e9, -1e9, ref(r), 0, 0, 0]); } else { N = new Float32Array(inner.length * 16); inner.forEach((n, i) => { const [l, r] = n.kids; N.set([...l.box, ...r.box, ref(l), ref(r), 0, 0], i * 16); }); }
    this.tris = nt; this.nodes = inner.length; RAY_UNIFORMS.tNodes.value = tex(N); RAY_UNIFORMS.tTris.value = tex(T); RAY_UNIFORMS.uRayInfo.value.x = Math.max(1, inner.length);
  }
}
