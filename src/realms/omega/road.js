// The road to the Door: a stave of light that heads straight for the hole, bends into a long spiral, and ends in a leap.
import * as THREE from 'three';
export const HOLE = new THREE.Vector3(0, 215, 0), RS = 68, HALF = 12, N = 2400;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function makeRoad() {
  const P = new Float32Array(N * 4), T = new Float32Array(N * 4); let r = 1880, al = Math.PI / 2, s = 0; const ds = 2.7; let n = 0; // xyz + bank ; tangent + s
  for (; n < N; n++) {
    const psi = 1.385 * ss(330, 860, s) * (1 - ss(420, 270, r) * .94); const hills = ss(420, 1000, s) * ss(300, 560, r); const y = 62 * (1 - ss(70, 640, s)) + hills * (8.5 * Math.sin(s / 41) + 6 * Math.sin(s / 67 + 1.3) + 5 * Math.sin(s / 23 + .4) * ss(2600, 3600, s)) + 105 * Math.pow(ss(560, 225, r), 2.4) - 26 * ss(1500, 700, r) * ss(400, 620, r);
    P.set([r * Math.cos(al), y, r * Math.sin(al), 0], n * 4); T.set([0, 0, 0, s], n * 4); const c = Math.cos(psi); r -= c * ds; al += Math.sin(psi) / r * ds; s += ds; if (r < 232) { n++; break; }
  }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2) * 4, b = Math.min(n - 1, i + 2) * 4, v = new THREE.Vector3(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).normalize(); T[i * 4] = v.x; T[i * 4 + 1] = v.y; T[i * 4 + 2] = v.z; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 14) * 4, b = Math.min(n - 1, i + 14) * 4; P[i * 4 + 3] = (T[a] * T[b + 2] - T[a + 2] * T[b]) * 1.9; } // signed curvature → banking
  const road = {
    n, ds, length: (n - 1) * ds, P, T, last: 0,
    at(s, out = {}) { const f = Math.min(n - 1.001, Math.max(0, s / ds)), i = Math.floor(f), t = f - i, a = i * 4; const L = (A, k) => A[a + k] + (A[a + 4 + k] - A[a + k]) * t; out.pos = (out.pos || new THREE.Vector3()).set(L(P, 0), L(P, 1), L(P, 2)); out.dir = (out.dir || new THREE.Vector3()).set(L(T, 0), L(T, 1), L(T, 2)).normalize(); out.bank = L(P, 3); out.right = (out.right || new THREE.Vector3()).set(-out.dir.z, 0, out.dir.x).normalize(); return out; },
    /** nearest place on the road: { s, u (metres to the right), y } */
    near(x, z, y = 0) { let best = 1e18, bi = 0; const d = i => { const a = i * 4, dx = P[a] - x, dz = P[a + 2] - z, dy = (P[a + 1] - y) * .25; return dx * dx + dz * dz + dy * dy; }; for (let i = 0; i < n; i += 12) { const v = d(i); if (v < best) { best = v; bi = i; } } for (let i = Math.max(0, bi - 12); i < Math.min(n, bi + 13); i++) { const v = d(i); if (v < best) { best = v; bi = i; } } const a = bi * 4, tx = T[a], tz = T[a + 2], h = Math.hypot(tx, tz) || 1, along = ((x - P[a]) * tx + (z - P[a + 2]) * tz) / h; const s = Math.min(road.length, Math.max(0, bi * ds + along)), q = road.at(s, road.q ||= {}); const u = (x - q.pos.x) * q.right.x + (z - q.pos.z) * q.right.z; return { s, u, y: road.height(s, u), off: Math.max(0, bi * ds + along - road.length, -(bi * ds + along)) }; },
    height(s, u) { const q = road.at(s, road.h ||= {}); return q.pos.y - Math.max(-.42, Math.min(.42, q.bank)) * u + 4.2 * Math.pow(Math.min(1.1, Math.abs(u) / HALF), 4); },
  }; return road;
}
