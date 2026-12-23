// From fields to meshes: net every part, thin it per LOD, pull it back onto its field, bake light, hollows, edges and depth.
import { meshField, decimate, settle, bakeAO, toGeometry, clamp } from './lib.mjs';
const t0 = Date.now(); export const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
/**
 * parts: [{ f, lo, hi, h, tris: [lod0, lod1, …] }] · o: { weight(x,y,z), skin(x,y,z): the unbroken field, depth: thickness of the shell, tag(x,y,z,d,part), seam(x,y,z,part): distance to a break,
 * seamR, shut(M): pose for the light bake, fix(M): last word on normals, far: reach of the occlusion, cav: radii that find hollows, extra(l): BufferGeometry to add (aBake, aTag, uv ready) }
 */
export function cast(parts, o) {
  const made = parts.map((p, i) => { const M = meshField(p.f, p.lo, p.hi, p.h, { slack: 3.8 }); log('part', i, M.I.length / 3); return M; }), out = [], cav = o.cav || [.12, .3, .7], e = o.wear || .10, seamR = o.seamR || 1.5; let occ = null;
  for (let l = 0; l < parts[0].tris.length; l++) {
    const A = { P: [], N: [], I: [], part: [] }; parts.forEach((p, i) => { made[i] = decimate(made[i], p.tris[l], o.weight); const M = settle({ P: made[i].P.slice(), I: made[i].I }, p.f, p.h * (l ? .8 : .4), 2), b = A.P.length / 3; for (let k = 0; k < M.P.length; k++) { A.P.push(M.P[k]); A.N.push(M.N[k]); } for (const k of M.I) A.I.push(k + b); for (let k = 0; k < M.P.length / 3; k++) A.part.push(i); });
    const M = { P: Float64Array.from(A.P), N: Float32Array.from(A.N), I: Uint32Array.from(A.I) }, n = M.P.length / 3; o.fix?.(M); const posed = o.shut ? o.shut({ P: M.P.slice(), N: M.N.slice(), I: M.I }) : M; occ ||= posed; const ao = bakeAO(posed, occ, { rays: l ? 64 : 160, far: o.far || 9, eps: parts[0].h * .4 }), bake = new Uint8Array(n * 4), tag = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const x = M.P[i * 3], y = M.P[i * 3 + 1], z = M.P[i * 3 + 2], nx = M.N[i * 3], ny = M.N[i * 3 + 1], nz = M.N[i * 3 + 2], p = A.part[i], f = parts[p].f; let c = 0; for (const r of cav) c += clamp((r - f(x + nx * r, y + ny * r, z + nz * r)) / r) / cav.length; let lap = -6 * f(x, y, z); for (let k = 0; k < 3; k++) for (const s of [-e, e]) lap += f(x + (k === 0 ? s : 0), y + (k === 1 ? s : 0), z + (k === 2 ? s : 0)); const d = o.skin ? o.skin(x, y, z) : 0; bake.set([ao[i] * 255, (1 - clamp(c * 1.3)) * 255, clamp(.5 + lap / e * .16) * 255, clamp(-d / (o.depth || 1)) * 255], i * 4); tag.set([o.tag(x, y, z, d, p), p, 0, o.seam ? clamp(1 - o.seam(x, y, z, p) / seamR) * 255 : 0], i * 4); }
    posed.ao = ao; const g = toGeometry(M, { aBake: [4, bake], aTag: [4, tag] }); g.userData.posed = posed; out.push(g); log('lod', l, M.I.length / 3);
  }
  return out;
}
