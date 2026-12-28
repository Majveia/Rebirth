// The dragon's way through the city. Numbers only: the body, whoever rides it and the test that proves it touches nothing all read this one list.
// It lies around the rose of the cathedral like a sign nobody has switched on for a hundred years. Awake, it lets go, comes down over the square and along the avenue,
// turns above the drowned quarter, comes home through the five gates and the nave, and leaves by the roof that is not there.
import { NAVE } from './plan.js';
const { cos, sin, PI, hypot, max, min, atan } = Math;
export const DS = 2, LONG = 184, ROSE_Y = 66;                            // metres between two nodes, nose of the neck to the tip of the tail
const W = NAVE.front + 3.6, RING = [27.4, 21.4];                          // how far before the wall it lies, how wide the coil is, outside and inside
/** node: [x, y, z, how far it may sway, metres a second, 1 = belly to the wall] */
const N = [ // the turn over black water, the gates, the nave, the hole in the roof, the open sky
  [0, 7.6, 520, .8, 19], [0, 8.4, 566, .8, 18], [6, 10.5, 610, .9, 18], [27, 14, 650, 1, 18], [62, 17, 668, 1, 18], [98, 17, 653, 1, 18], [113, 14.5, 620, 1, 18], [98, 11.5, 592, .8, 18], [64, 9.4, 584.5, .5, 18], [30, 8, 583, .4, 18], [6, 7.1, 570, .3, 18], [-2.4, 6.6, 538, .5, 19],
  [1.5, 6.3, 470, .6, 20], [-2.1, 6.2, 416, .6, 20], [2.1, 6.2, 372, .6, 20], [0, 6.2, 330, .4, 20], [-2.1, 6.2, 285, .6, 20], [2.1, 6.2, 230, .6, 20], [-2.1, 6.2, 175, .6, 20], [0, 6.2, 124, .4, 20], [2.1, 6.4, 82, .6, 20], [0, 6.4, 40, .4, 20], [-2.1, 6.4, -10, .6, 20], [0, 6.4, -62, .4, 20], [2.1, 6.6, -120, .6, 20], [0, 7.4, -178, .4, 19],
  [0, 9.4, -225, .5, 18], [0, 10.2, -266, 0, 17], [0, 10.6, -300, .4, 16], [-3.2, 11, -335, .8, 15], [2, 13.5, -368, .6, 14], [0, 22, -396, .3, 14], [0, 38, -417, 0, 14], [0, 58, -436, 0, 15], [0, 82, -457, .4, 16], [2, 108, -483, .8, 18], [16, 132, -520, 1, 20], [46, 150, -551, 1, 21], [88, 161, -560, 1, 22], [126, 165, -539, 1, 22], [147, 166, -497, 1, 22]];
const JOIN = [150, 166, -446, 1, 22];
const ring = () => { const L = [], a0 = 180, a1 = 540 + 40; for (let a = a0; a <= a1; a += 18) { const k = (a - a0) / 360, r = RING[0] + (RING[1] - RING[0]) * min(1, k * k * (3 - 2 * k)), t = a / 180 * PI; L.push([r * cos(t), ROSE_Y + r * sin(t), W, 0, 13, 1]); } return L; };
const R = [ // to the rose, around it, down the avenue
  JOIN, [146, 166, -392, 1, 22], [128, 165, -326, 1, 22], [92, 162, -268, 1, 21], [44, 157, -232, 1, 20], [6, 147, -222, .8, 18, .1], [-18, 131, -234, .4, 16, .5], [-26.6, 112, -250, .2, 14, .8], [-27.6, 92, W, 0, 13, 1], ...ring(),
  [-7.6, 45.4, W + 1.9, 0, 12, .7], [-1, 43.4, W + 9, 0, 12, .3], [0, 41.8, W + 19, 0, 13], [0, 37.4, W + 32, .2, 15], [0, 28, W + 50, .3, 17], [0, 16.5, -190, .3, 19], [0, 9.2, -170, .4, 20], [-1.6, 6.9, -138, .6, 20], [2.1, 6.5, -100, .6, 20], [0, 6.4, -62, .4, 21], [-2.1, 6.4, -12, .6, 21], [0, 6.4, 40, .4, 21], [2.1, 6.4, 82, .6, 21], [0, 6.4, 124, .4, 21], [-2.1, 6.3, 176, .6, 21], [2.1, 6.3, 232, .6, 21], [-2.1, 6.3, 284, .6, 21], [0, 6.3, 330, .4, 21], [2.1, 6.4, 374, .6, 21], [-2.1, 6.6, 420, .6, 20], [1.2, 7, 472, .6, 20]];
const F = [ // with somebody on its back it does not go near the wall: between the towers, over the lanterns
  JOIN, [148, 164, -392, 1, 22], [134, 160, -326, 1, 22], [104, 153, -262, 1, 22], [62, 141, -208, 1, 21], [25, 126, -158, 1, 21], [5, 107, -104, .8, 21], [0, 88, -46, .8, 21], [2.6, 76, 12, 1, 21], [-2.6, 71.5, 66, 1, 21], [2.6, 69.5, 122, 1, 21], [0, 68.5, 192, .5, 21], [-2.6, 67, 250, 1, 21], [2.6, 62, 306, 1, 21], [-1.4, 53, 360, 1, 21], [0, 40, 410, .8, 21], [0, 25, 455, .8, 20], [0, 13, 492, .8, 20]];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => hypot(...a), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** a smooth line through the points from i0 to i1 (what lies outside that range only bends its ends), one node every DS metres */
function walk(P, i0, i1) {
  const d = (a, b) => Math.sqrt(max(1e-3, hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))), fine = [];
  for (let i = i0; i < i1; i++) { const a = P[i - 1], b = P[i], c = P[i + 1], e = P[i + 2], t1 = d(a, b), t2 = t1 + d(b, c), t3 = t2 + d(c, e), n = 40; // centripetal Catmull-Rom: no loops, no overshoot
    for (let k = 0; k < n; k++) { const t = t1 + (t2 - t1) * k / n, q = []; for (let j = 0; j < 6; j++) { const A = a[j] || 0, B = b[j] || 0, C = c[j] || 0, E = e[j] || 0; if (j > 2) { const u = k / n, s = u * u * (3 - 2 * u); q.push(B + (C - B) * s); continue; } const A1 = A * (t1 - t) / t1 + B * t / t1, A2 = B * (t2 - t) / (t2 - t1) + C * (t - t1) / (t2 - t1), A3 = C * (t3 - t) / (t3 - t2) + E * (t - t2) / (t3 - t2), B1 = A1 * (t2 - t) / t2 + A2 * t / t2, B2 = A2 * (t3 - t) / (t3 - t1) + A3 * (t - t1) / (t3 - t1); q.push(B1 * (t2 - t) / (t2 - t1) + B2 * (t - t1) / (t2 - t1)); } fine.push(q); } }
  fine.push([...P[i1], ...new Array(6 - P[i1].length).fill(0)]); const L = [0]; for (let i = 1; i < fine.length; i++) L.push(L[i - 1] + len(sub(fine[i], fine[i - 1]))); const T = L[L.length - 1], n = Math.round(T / DS), out = []; let j = 0;
  for (let i = 0; i < n; i++) { const s = T * i / n; while (L[j + 1] < s) j++; const k = (s - L[j]) / (L[j + 1] - L[j] || 1); out.push(fine[j].map((v, m) => v + (fine[j + 1][m] - v) * k)); } return out; // the last point belongs to whoever comes next
}
const soft = (A, n, ends) => { for (let k = 0; k < n; k++) { const B = A.map(q => q.slice()); for (let i = 0; i < A.length; i++) { const a = A[i - 1] ? B[i - 1] : ends[0], b = A[i + 1] ? B[i + 1] : ends[1]; for (let j = 0; j < 3; j++) A[i][j] = B[i][j] * .5 + (a[j] + b[j]) * .25; } } return A; };
/** which way its back looks: up, but away from the wall while it lies there; and it leans into every turn */
function backs(A, before, after) {
  const all = [...before, ...A, ...after], o = before.length; let lean = null; const roll = all.map((q, i) => { const a = all[max(0, i - 4)], b = all[min(all.length - 1, i + 4)], t1 = unit(sub(q, a)), t2 = unit(sub(b, q)), k = [t2[0] - t1[0], t2[1] - t1[1], t2[2] - t1[2]], t = unit(sub(b, a)), side = unit([-t[2], 0, t[0]]); const c = i > 3 && i < all.length - 4 ? dot(k, side) / (4 * DS) : 0, v = q[4]; return atan(c * v * v / 9.8 * .85) * (1 - q[5]) * min(1, hypot(t[0], t[2]) * 1.6); });
  for (let k = 0; k < 14; k++) { lean = roll.slice(); for (let i = 1; i < roll.length - 1; i++) roll[i] = lean[i] * .5 + (lean[i - 1] + lean[i + 1]) * .25; }
  const T = all.map((q, i) => unit(sub(all[min(all.length - 1, i + 1)], all[max(0, i - 1)]))), square = (u, t) => { const d = dot(u, t); return unit([u[0] - t[0] * d, u[1] - t[1] * d, u[2] - t[2] * d]); }, turn = (u, t, c) => { const r = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]; return unit([0, 1, 2].map(j => u[j] * cos(c) + r[j] * sin(c))); };
  const U = all.map((q, i) => q[5] < .02 ? turn(square([0, 1, 0], T[i]), T[i], roll[i]) : q[5] > .98 ? square([0, 0, 1], T[i]) : null);
  for (let i = 1; i < U.length; i++) { if (U[i]) continue; const a = i - 1; let b = i; while (b < U.length - 1 && !U[b]) b++; if (!U[b]) U[b] = square(U[a], T[b]); const c = [U[a]]; for (let k = a + 1; k <= b; k++) c.push(square(c[c.length - 1], T[k])); const e = c[c.length - 1], w = U[b], t = T[b], x = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]], f = Math.atan2(dot(w, x), dot(w, e)); for (let k = a + 1; k < b; k++) { const s = (k - a) / (b - a); U[k] = turn(c[k - a], T[k], f * s * s * (3 - 2 * s)); } i = b; }
  for (let k = 0; k < 3; k++) { const B = U.slice(); for (let i = 1; i < U.length - 1; i++) U[i] = square([0, 1, 2].map(j => B[i][j] * 2 + B[i - 1][j] + B[i + 1][j]), T[i]); }
  return U.slice(o, o + A.length);
}
/** three pieces of road; N then R, or N then F, again and again */
export function way() {
  const n = walk([R[R.length - 1], ...N, JOIN, R[1]], 1, N.length + 1), r = walk([N[N.length - 1], ...R, N[0], N[1]], 1, R.length + 1), f = walk([N[N.length - 1], ...F, N[0], N[1]], 1, F.length + 1);
  soft(n, 6, [r[r.length - 1], r[0]]); soft(r, 5, [n[n.length - 1], n[0]]); soft(f, 6, [n[n.length - 1], n[0]]);
  const up = { n: backs(n, r.slice(-20), r.slice(0, 20)), r: backs(r, n.slice(-20), n.slice(0, 20)), f: backs(f, n.slice(-20), n.slice(0, 20)) }; const pack = (A, U, id) => { const o = A.map((q, i) => ({ p: q.slice(0, 3), up: U[i], sway: q[3], pace: q[4], wall: q[5] })); o.id = id; return o; };
  const out = { n: pack(n, up.n, 'n'), r: pack(r, up.r, 'r'), f: pack(f, up.f, 'f') }; // where it sleeps: its neck stands out from the wall under the rose
  out.bed = out.r.findIndex((q, i) => i > 60 && q.p[2] > W + 9.5 && q.p[1] < 60); return out;
}
