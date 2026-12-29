// The light of the city, baked once in a few hundred milliseconds: every sign, lamp and window throws its colour into a grid of air around the heart of Vesper,
// towers stand in its way, and what arrives is handed on once more, wall to wall. Walls, wet stone and mist all read this one volume; how much of it burns is decided per metre by the waves of rebirth.
import * as THREE from 'three';
import { HUES, SIZE } from './plan.js';
const LO = [-384, 0, -576], HI = [384, 160, 448];
export const neonU = { tNeon: { value: null }, tNeonD: { value: null }, uNeon: { value: new THREE.Vector4(1, 0, 0, 0) } }; // x gain (breathes with the music) · y how much of the living city glimmers up through the puddles · z the lamp that still works
/** where the dragon is, for everybody who has to make room: 64 strips of the avenue (middle, width, weight), and its head */
export const wyrmU = { tAisle: { value: null }, uWyrm: { value: new THREE.Vector4(0, 60, -250, 0) }, uRose: { value: 0 } }; // uRose: the window burns although the city is dark
neonU.uThirst = { value: wyrmU.uWyrm.value }; // the same four numbers under another name, for shaders that already know the first
/** it still drinks: where it passes, signs and windows sink and flicker, and for a moment it is the only lamp in the street */
export const THIRST = 'uniform vec4 uWyrm; float drunk(vec3 P){ float d = distance(P, uWyrm.xyz)/34.; return 1.-.84*uWyrm.w*exp(-d*d*d); }\n';
const fl = v => v.toFixed(2);
export const ROOM = /* glsl */`
#define ROOM_IRR
#define ROOM_SPEC
#define ROOM_AIR
uniform sampler3D tNeon, tNeonD; uniform vec4 uNeon, uThirst;
const vec3 NLO = vec3(${LO.map(fl)}), NHI = vec3(${HI.map(fl)});
float nEdge(vec3 u){ vec3 e = min(u, 1.-u); return smoothstep(0., .06, min(e.x, e.z))*smoothstep(1., .82, u.y); }
// rgb = what the signs send here once the city lives, a = how much sky is seen from here
vec4 neonAt(vec3 P){ vec3 u = (P-NLO)/(NHI-NLO); vec4 v = textureLod(tNeon, clamp(u, .002, .998), 0.); float e = nEdge(u); v.rgb *= e*(1.-.74*uThirst.w*exp(-sq(distance(P, uThirst.xyz)/32.))); v.a = mix(.72, v.a, smoothstep(0., .06, min(min(u.x, 1.-u.x), min(u.z, 1.-u.z)))); v.a = mix(v.a, 1., smoothstep(.85, 1., u.y)); return v; }
vec3 roomIrr(vec3 sky, vec3 P, vec3 N){ vec3 q = P+N*2.6+vec3(0., .5, 0.); vec4 v = neonAt(q); vec3 u = clamp((q-NLO)/(NHI-NLO), .002, .998), D = textureLod(tNeonD, u, 0.).xyz*2.-1.; float L = lifeAt(P), k = .55+1.15*dot(N, D); float low = exp(-max(P.y, 0.)*.16)*saturate(.55-.55*N.y);
  return sky*v.a*mix(.35, 1., saturate(.5+.5*N.y))+v.rgb*(max(k, .12)*L*uNeon.x+(1.-L)*uNeon.y*(low+.05)); }
vec3 roomSpec(vec3 sky, vec3 P, vec3 R, float rough){ vec4 a = neonAt(P+R*5.), b = neonAt(P+R*17.), c = neonAt(P+R*46.); float L = lifeAt(P), open = a.a*.2+b.a*.35+c.a*.45, up = smoothstep(-.05, .45, R.y); return sky*open*mix(.25, 1., up)+(a.rgb*.30+b.rgb*.42+c.rgb*.28)*(L*uNeon.x*.62+(1.-L)*uNeon.y*.5*exp(-max(P.y, 0.)*.12)); }
vec3 roomAir(vec3 amb, vec3 P){ vec4 v = neonAt(P); float L = lifeAt(P); return amb*mix(.35, 1., v.a)+v.rgb*(L*uNeon.x*.42+(1.-L)*uNeon.y*.9*exp(-max(P.y, 0.)*.22)); }
`;
/** lights: [{ x, y, z, c:[r,g,b], r }]; boxes: solid volumes of the plan */
export async function bake(plan, lights, low, pause) {
  const cell = low ? 8 : 4, NX = (HI[0] - LO[0]) / cell, NY = (HI[1] - LO[1]) / cell, NZ = (HI[2] - LO[2]) / cell, n = NX * NY * NZ, C = new Float32Array(n * 3), D = new Float32Array(n * 3), H = new Float32Array(NX * NZ), T = new Float32Array(NX * NZ).fill(-1); // H: height of what stands in this column, T: hue of its windows
  for (const b of plan.boxes) { if (!b.main || b.h < 1) continue; const x0 = Math.ceil((b.x - b.w / 2 - LO[0]) / cell - .5), x1 = Math.floor((b.x + b.w / 2 - LO[0]) / cell - .5), z0 = Math.ceil((b.z - b.d / 2 - LO[2]) / cell - .5), z1 = Math.floor((b.z + b.d / 2 - LO[2]) / cell - .5); for (let k = Math.max(0, z0); k <= Math.min(NZ - 1, z1); k++) for (let i = Math.max(0, x0); i <= Math.min(NX - 1, x1); i++) { const q = k * NX + i; if (b.y + b.h > H[q]) { H[q] = b.y + b.h; T[q] = b.hue; } } }
  const at = (i, j, k) => (k * NY + j) * NX + i, solid = (i, j, k) => i >= 0 && k >= 0 && i < NX && k < NZ && H[k * NX + i] > (j + .5) * cell; await pause?.();
  // every light, to everything near it that it can see
  let m = 0; for (const l of lights) {
    const lx = (l.x - LO[0]) / cell - .5, ly = (l.y - LO[1]) / cell - .5, lz = (l.z - LO[2]) / cell - .5, R = l.r / cell; if (lx < -R || lz < -R || lx > NX + R || lz > NZ + R) continue; const lum = l.c[0] * .3 + l.c[1] * .55 + l.c[2] * .15;
    for (let k = Math.max(0, Math.ceil(lz - R)); k <= Math.min(NZ - 1, lz + R); k++) for (let j = Math.max(0, Math.ceil(ly - R)); j <= Math.min(NY - 1, ly + R); j++) for (let i = Math.max(0, Math.ceil(lx - R)); i <= Math.min(NX - 1, lx + R); i++) {
      const dx = lx - i, dy = ly - j, dz = lz - k, d2 = dx * dx + dy * dy + dz * dz, q = d2 / (R * R); if (q >= 1 || H[k * NX + i] > (j + .5) * cell) continue; const d = Math.sqrt(d2), st = Math.ceil(Math.hypot(dx, dz) / .9); let vis = 1; for (let s = 1; s < st - 1 && vis; s++) { const t = s / st, h = H[Math.round(k + dz * t) * NX + Math.round(i + dx * t)]; if (h > (j + dy * t + .5) * cell) vis = 0; }
      if (!vis) continue; const w = (1 - q) * (1 - q) / (d2 * cell * cell + 14), a = at(i, j, k) * 3; C[a] += l.c[0] * w; C[a + 1] += l.c[1] * w; C[a + 2] += l.c[2] * w; const e = lum * w / (d + .001); D[a] += dx * e; D[a + 1] += dy * e; D[a + 2] += dz * e;
    }
    if (++m % 160 === 0) await pause?.();
  }
  // windows: a faint skin of light along every wall
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, K = k + b; if (I < 0 || K < 0 || I >= NX || K >= NZ) continue; const h = Math.min(NY, H[K * NX + I] / cell), t = T[K * NX + I]; if (h <= 0 || t < 0) continue; const c = HUES[t]; for (let j = Math.max(0, Math.floor(H[k * NX + i] / cell)); j < h; j++) { const q = at(i, j, k) * 3, w = .010; C[q] += (1 * .7 + c[0] * .3) * w; C[q + 1] += (.60 * .7 + c[1] * .3) * w; C[q + 2] += (.32 * .7 + c[2] * .3) * w; } }
  await pause?.();
  // hand on: twice, a third of what the neighbours hold
  const step = (src, keep, give) => { const o = new Float32Array(src.length), nb = [1, -1, NX, -NX, NX * NY, -NX * NY]; for (let k = 1; k < NZ - 1; k++) for (let j = 0; j < NY; j++) for (let i = 1; i < NX - 1; i++) { const q = at(i, j, k); if (solid(i, j, k)) continue; let r = 0, g = 0, b = 0, w = 0; for (let s = 0; s < 6; s++) { if (s === 2 && j === NY - 1 || s === 3 && j === 0) continue; const e = q + nb[s]; if (H[(k + (s === 4) - (s === 5)) * NX + i + (s === 0) - (s === 1)] > (j + (s === 2) - (s === 3) + .5) * cell) continue; r += src[e * 3]; g += src[e * 3 + 1]; b += src[e * 3 + 2]; w++; } if (!w) continue; const f = give / 6; o[q * 3] = src[q * 3] * keep + r * f; o[q * 3 + 1] = src[q * 3 + 1] * keep + g * f; o[q * 3 + 2] = src[q * 3 + 2] * keep + b * f; } return o; };
  let L = step(C, .84, .30); await pause?.(); L = step(L, .84, .30); await pause?.();
  // how much sky: horizons in eight directions, on a coarser grid
  const g = 8, GX = (HI[0] - LO[0]) / g, GY = (HI[1] - LO[1]) / g, GZ = (HI[2] - LO[2]) / g, S = new Float32Array(GX * GY * GZ), hAt = (x, z) => { const i = Math.floor((x - LO[0]) / cell), k = Math.floor((z - LO[2]) / cell); return i < 0 || k < 0 || i >= NX || k >= NZ ? 0 : H[k * NX + i]; }, reach = [5, 10, 17, 27, 42, 64, 96], dir = Array.from({ length: 8 }, (_, i) => [Math.cos((i + .5) * Math.PI / 4), Math.sin((i + .5) * Math.PI / 4)]);
  for (let k = 0; k < GZ; k++) { for (let i = 0; i < GX; i++) { const x = LO[0] + (i + .5) * g, z = LO[2] + (k + .5) * g, hs = dir.map(([a, b]) => reach.map(r => hAt(x + a * r, z + b * r))); for (let j = 0; j < GY; j++) { const y = (j + .3) * g; let v = 0; for (const h of hs) { let t = 0; for (let r = 0; r < 7; r++) t = Math.max(t, (h[r] - y) / reach[r]); v += 1 - t / Math.sqrt(1 + t * t); } S[(k * GY + j) * GX + i] = v / 8; } } if (k % 24 === 0) await pause?.(); }
  const sky = (x, y, z) => { const X = Math.min(GX - 1.001, Math.max(0, (x - LO[0]) / g - .5)), Y = Math.min(GY - 1.001, Math.max(0, y / g - .5)), Z = Math.min(GZ - 1.001, Math.max(0, (z - LO[2]) / g - .5)), i = X | 0, j = Y | 0, k = Z | 0, a = X - i, b = Y - j, c = Z - k, o = (k * GY + j) * GX + i, m2 = (p, q, t) => p + (q - p) * t; return m2(m2(m2(S[o], S[o + 1], a), m2(S[o + GX], S[o + GX + 1], a), b), m2(m2(S[o + GX * GY], S[o + GX * GY + 1], a), m2(S[o + GX * GY + GX], S[o + GX * GY + GX + 1], a), b), c); };
  // cells inside walls borrow from the air beside them, so nothing dark leaks out through the filter
  const half = THREE.DataUtils.toHalfFloat, A = new Uint16Array(n * 4), B = new Uint8Array(n * 4); for (let k = 0; k < NZ; k++) { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const q = at(i, j, k); let r = L[q * 3], gg = L[q * 3 + 1], b = L[q * 3 + 2], dx = D[q * 3], dy = D[q * 3 + 1], dz = D[q * 3 + 2]; if (solid(i, j, k)) { let w = 0; r = gg = b = dx = dy = dz = 0; for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const I = i + e, K = k + f; if (I < 0 || K < 0 || I >= NX || K >= NZ || solid(I, j, K)) continue; const u = at(I, j, K) * 3; r += L[u]; gg += L[u + 1]; b += L[u + 2]; dx += D[u]; dy += D[u + 1]; dz += D[u + 2]; w++; } if (w) { r /= w; gg /= w; b /= w; dx /= w; dy /= w; dz /= w; } }
    A[q * 4] = half(r); A[q * 4 + 1] = half(gg); A[q * 4 + 2] = half(b); A[q * 4 + 3] = half(sky(LO[0] + (i + .5) * cell, (j + .5) * cell, LO[2] + (k + .5) * cell)); const lum = (r * .3 + gg * .55 + b * .15) || 1, s = Math.min(1, .9 / Math.max(1e-6, Math.hypot(dx, dy, dz) / lum)) / lum; B[q * 4] = (dx * s * .5 + .5) * 255; B[q * 4 + 1] = (dy * s * .5 + .5) * 255; B[q * 4 + 2] = (dz * s * .5 + .5) * 255; B[q * 4 + 3] = 255; } if (k % 32 === 0) await pause?.(); }
  const tex = (data, type) => { const t = new THREE.Data3DTexture(data, NX, NY, NZ); t.format = THREE.RGBAFormat; t.type = type; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; }; neonU.tNeon.value?.dispose(); neonU.tNeonD.value?.dispose(); neonU.tNeon.value = tex(A, THREE.HalfFloatType); neonU.tNeonD.value = tex(B, THREE.UnsignedByteType);
  /** on the CPU, for things that are lit one by one */
  return { at(x, y, z) { const i = Math.floor((x - LO[0]) / cell), j = Math.floor((y - LO[1]) / cell), k = Math.floor((z - LO[2]) / cell); if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return [0, 0, 0]; const q = at(i, j, k) * 3; return [L[q], L[q + 1], L[q + 2]]; }, top: hAt };
}
void SIZE;
