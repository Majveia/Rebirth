// The body of the stag, at rest, in metres. It looks along -Z. A cathedral that walks: ribs of living wood, panes of coloured glass between them, a light inside.
// The flesh is a distance field. The skin is meshed from it once, and every cord of wood is laid onto it.
import * as THREE from 'three';

const { sin, cos, abs, min, max, sqrt, hypot, PI, floor, atan2 } = Math, TAU = PI * 2, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, k) => a + (b - a) * k, sst = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** joints. 0 pelvis 1 loin 2 chest 3-5 neck 6 head 7,8 ears 9 tail, then four legs of four: 10 left fore, 14 right fore, 18 left hind, 22 right hind */
export const J = { pelvis: [0, 11.5, 4.6], loin: [0, 11.4, 1.8], chest: [0, 11.2, -1.5], neck: [[0, 12.1, -5.6], [0, 14.6, -8.0], [0, 17.4, -9.5]], head: [0, 19.9, -10.6], ear: [.72, 20.55, -10.9], tail: [0, 12.3, 6.7],
  fore: [[1.75, 10.0, -4.7], [1.75, 7.7, -3.5], [1.62, 4.5, -4.0], [1.55, 1.32, -4.0], [1.55, 0, -4.55]], hind: [[1.45, 11.2, 4.4], [1.80, 8.5, 3.1], [1.6, 5.2, 5.5], [1.5, 1.38, 4.95], [1.5, 0, 4.40]] };
export const BONES = 26, LEG = i => 10 + 4 * i; // i: 0 left fore, 1 right fore, 2 left hind, 3 right hind

// ---------------------------------------------------------------- flesh: cones with round ends. [ax ay az, bx by bz, ra, rb, group]
const T = 0, L = 1, H = 2, mirror = l => l.flatMap(c => [c, [-c[0], c[1], c[2], -c[3], c[4], c[5], c[6], c[7], c[8]]]);
const C = [[0, 12.0, 6.9, 0, 11.8, 5.6, .55, 1.65, T], [0, 11.65, 5.3, 0, 11.4, 2.2, 2.10, 1.86, T], [0, 11.4, 2.2, 0, 11.05, -1.4, 1.86, 2.42, T], [0, 11.05, -1.4, 0, 10.95, -4.0, 2.42, 2.55, T], [0, 12.3, -2.4, 0, 12.75, -4.8, 1.45, 1.50, T], [0, 10.95, -4.0, 0, 12.0, -6.1, 2.55, 2.0, T], [0, 12.2, -5.7, 0, 14.7, -7.7, 2.35, 1.85, T], [0, 14.7, -7.7, 0, 17.4, -9.3, 1.85, 1.34, T], [0, 17.4, -9.3, 0, 19.7, -10.5, 1.34, 1.02, T], [0, 11.6, -6.6, 0, 14.6, -8.7, 1.55, 1.15, T],
  [0, 20.05, -10.75, 0, 20.1, -12.0, .98, .86, H], [0, 19.90, -12.0, 0, 18.98, -14.6, .76, .41, H], [0, 19.25, -11.2, 0, 18.60, -14.2, .60, .28, H], [0, 18.92, -14.85, 0, 18.86, -15.02, .33, .29, H],
  ...mirror([[.45, 19.6, -11.5, .42, 19.35, -12.3, .55, .42, H], [.50, 20.50, -12.0, .62, 20.42, -12.75, .40, .22, H], [.50, 20.75, -11.0, .56, 21.4, -11.0, .46, .38, H], [.19, 18.98, -14.95, .17, 18.92, -15.08, .19, .16, H],
    [1.10, 12.3, -3.4, 1.72, 10.0, -4.7, 1.20, 1.10, L], [1.72, 10.0, -4.7, 1.75, 7.8, -3.5, 1.08, .80, L], [1.75, 7.8, -3.5, 1.62, 4.75, -4.0, .74, .42, L], [1.62, 4.62, -4.05, 1.62, 4.38, -4.02, .50, .46, L], [1.62, 4.4, -4.0, 1.55, 1.45, -4.0, .36, .29, L], [1.55, 1.40, -4.0, 1.55, 1.25, -4.02, .42, .38, L], [1.55, 1.25, -4.05, 1.55, .72, -4.40, .33, .36, L],
    [1.22, 11.7, 4.2, 1.72, 8.9, 3.3, 1.85, 1.20, L], [1.75, 8.7, 3.1, 1.62, 5.5, 5.3, 1.08, .48, L], [1.6, 5.35, 5.48, 1.6, 5.05, 5.42, .54, .47, L], [1.6, 5.0, 5.35, 1.5, 1.5, 4.95, .42, .30, L], [1.5, 1.45, 4.95, 1.5, 1.3, 4.93, .43, .39, L], [1.5, 1.3, 4.9, 1.5, .75, 4.55, .34, .37, L]])];
const TOES = mirror([[1.55, -4.42], [1.5, 4.53]].flatMap(([x, z]) => [-.23, .25].map(o => [x + o, .62, z + .02, x + o * 1.25, .16, z - .50, .36, .27, L])));
const ALL = [...C, ...TOES], N = ALL.length;
const near = (c, x, y, z) => { const sx = c[8] === T ? 1.13 : 1, bx = c[3] - c[0], by = c[4] - c[1], bz = c[5] - c[2], ax = (x - c[0]) * sx, ay = y - c[1], az = z - c[2], h = clamp((ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz)), r = c[6] + (c[7] - c[6]) * h; return (hypot(ax - bx * h, ay - by * h, az - bz * h) - r) / (sx > 1 ? 1.06 : 1); };
/** distance to the flesh. Limbs grow out of the trunk with wide webs, toes stay apart */
export function flesh(x, y, z) {
  let d = 1e9; for (let i = 0; i < N; i++) { const c = ALL[i]; if (c[0] * x < 0 && abs(x) > .9) continue; const lo = min(c[1], c[4]) - 3.4, hi = max(c[1], c[4]) + 3.4; if (y < lo || y > hi || z < min(c[2], c[5]) - 3.9 || z > max(c[2], c[5]) + 3.9) continue;
    const e = near(c, x, y, z), k = i >= C.length ? .10 : c[8] === H ? .26 : y < 7 ? .24 : y > 15 ? .5 : .85, h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * k * .25; }
  { const ex = abs(x) - .80, q = hypot(ex, y - 20.16, (z + 12.42) * .82); if (q < .8) d = max(d, .40 - q); } // the hollow of the eye
  return max(d, .02 - y);
}
export function grad(x, y, z, out, e = .02) { const a = flesh(x + e, y - e, z - e), b = flesh(x - e, y - e, z + e), c = flesh(x - e, y + e, z - e), d = flesh(x + e, y + e, z + e); out.set(a - b - c + d, -a - b + c + d, -a + b - c + d); const l = out.length() || 1; return out.multiplyScalar(1 / l); }

// ---------------------------------------------------------------- which bones carry a point: two at most
const seg = (x, y, z, a, b) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], h = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)); return hypot(x - a[0] - bx * h, y - a[1] - by * h, z - a[2] - bz * h); };
export function weigh(x, y, z) {
  const s = x < 0 ? 0 : 1, ax = abs(x), join = (a, b, k) => k <= 0 ? [a, a, 0] : k >= 1 ? [b, b, 0] : [a, b, k];
  // up the neck, by the distance along it
  const up = (z < -4.6 && y > 11) ? (() => { const n = [[0, 12.0, -4.6], ...J.neck, J.head]; let best = 0, bd = 1e9; for (let i = 0; i < 4; i++) { const d = seg(x, y, z, n[i], n[i + 1]); if (d < bd) { bd = d; best = i; } } const A = n[best], B = n[best + 1], h = ((x - A[0]) * (B[0] - A[0]) + (y - A[1]) * (B[1] - A[1]) + (z - A[2]) * (B[2] - A[2])) / ((B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2 + (B[2] - A[2]) ** 2); return best + h; })() : -1;
  const leg = (P, base, top) => { // along a leg
    const q = [ax, y, z]; if (y < 1.05) return [base + 3, base + 3, 0]; if (y < 1.75) return join(base + 3, base + 2, sst(1.05, 1.75, y)); const k = P[2][1]; if (y < k - .45) return [base + 2, base + 2, 0]; if (y < k + .45) return join(base + 2, base + 1, sst(k - .45, k + .45, y)); const e = P[1][1]; if (y < e - .8) return [base + 1, base + 1, 0]; if (y < e + .8) return join(base + 1, base, sst(e - .8, e + .8, y)); return join(base, top, sst(P[0][1] - .9, P[0][1] + 1.7, y + max(0, 1.6 - ax) * 1.1)); };
  if (up > .05) { const k = up - .5, i = floor(up), f_ = up - i; if (up >= 3.75) return [6, 6, 0]; if (up < 1) return join(2, 3, sst(.15, 1, up)); const c = clamp(f_, 0, 1); return i >= 3 ? join(5, 6, sst(.1, .75, c)) : join(i + 2, i + 3, sst(.0, 1, c)); }
  const fd = z < 0, P = fd ? J.fore : J.hind, dl = min(seg(ax, y, z, P[0], P[1]), seg(ax, y, z, P[1], P[2])), under = y < 7.6, on = under ? 1 : sst(fd ? 1.75 : 2.15, fd ? .85 : 1.0, dl) * sst(fd ? 12.6 : 12.8, fd ? 10.4 : 10.6, y) * sst(.55, 1.15, ax);
  if (under || on > .5) { const w = leg(P, LEG((fd ? 0 : 2) + s), fd ? 2 : 0); if (under || w[2] > 0 || on > .98) return w; return join(fd ? 2 : 0, w[0], (on - .5) * 2 * .999 + .001 > .99 ? 1 : mix(.5, 1, (on - .5) * 2)); }
  if (on > .02) return join(fd ? 2 : 0, LEG((fd ? 0 : 2) + s), on);
  if (z > 6.3 && y > 11) return join(0, 9, sst(6.3, 7.1, z));
  return z > 2.6 ? join(0, 1, sst(4.6, 2.6, z)) : z > 0 ? join(0, 1, 1) : join(1, 2, sst(.2, -2.6, z));
}

// ---------------------------------------------------------------- skin: surface nets
export function skin(res = 1) {
  const pos = [], nor = [], bone = [], idx = [], g = new THREE.Vector3(), box = (x0, y0, z0, x1, y1, z1, h, off, cut) => {
    const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, F = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k), id = new Int32Array(nx * ny * nz).fill(-1), f0 = off;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[at(i, j, k)] = flesh(x0 + i * h, y0 + j * h, z0 + k * h) - f0;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { let c = 0, sx = 0, sy = 0, sz = 0; const v = [0, 1, 2, 3, 4, 5, 6, 7].map(q => F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2 & 1))]); for (const [a, b] of EDGE) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); sx += mix(a & 1, b & 1, t); sy += mix(a >> 1 & 1, b >> 1 & 1, t); sz += mix(a >> 2 & 1, b >> 2 & 1, t); c++; } if (!c) continue;
      let x = x0 + (i + sx / c) * h, y = y0 + (j + sy / c) * h, z = z0 + (k + sz / c) * h; for (let n = 0; n < 2; n++) { grad(x, y, z, g); const d = flesh(x, y, z) - f0; x -= g.x * d * .8; y -= g.y * d * .8; z -= g.z * d * .8; } grad(x, y, z, g, .04); id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(g.x, g.y, g.z); bone.push(...weigh(x, y, z), 0); }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (cut) { const X = (pos[a * 3] + pos[c * 3]) / 2, Y = (pos[a * 3 + 1] + pos[c * 3 + 1]) / 2, Z = (pos[a * 3 + 2] + pos[c * 3 + 2]) / 2; if (!cut(X, Y, Z)) return; } flip ? idx.push(a, d, c, a, c, b) : idx.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = F[at(i, j, k)] < 0; if (a !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a); if (a !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a); if (a !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a); } };
  const hd = (x, y, z) => y > 18.9 + (z + 10.6) * .55; // the plane between neck and head
  box(-3.3, 1.55, -11.8, 3.3, 20.4, 8.0, .34 / res, -.10, (x, y, z) => !hd(x, y, z) && y > 1.7); box(-1.7, 16.6, -15.9, 1.7, 22.1, -8.8, .135 / res, 0, hd); for (const z of [-5.6, 3.35]) box(-2.6, -.05, z, 2.6, 1.95, z + 2.6, .125 / res, 0, (x, y) => y <= 1.72);
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); o.setAttribute('aB', new THREE.Float32BufferAttribute(bone, 4)); o.setIndex(idx); return o;
}
const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

// ---------------------------------------------------------------- wood: cords laid on the flesh
const V = (x, y, z) => new THREE.Vector3(x, y, z), curve = (P, n) => new THREE.CatmullRomCurve3(P.map(p => V(...p)), false, 'centripetal').getPoints(n);
/** guide points → a cord that lies on the skin; lift(t) = how far its middle stays above it */
function lay(P, n, lift) { const g = V(), out = curve(P, n); out.forEach((p, i) => { const h = typeof lift === 'function' ? lift(i / n) : lift; for (let k = 0; k < 4; k++) { const d = flesh(p.x, p.y, p.z) - h; if (abs(d) < .01) break; grad(p.x, p.y, p.z, g, .05); p.addScaledVector(g, -d * .9); } }); // and once more over it with a soft hand
  for (let k = 0; k < 2; k++) for (let i = 1; i < out.length - 1; i++) out[i].lerp(g.copy(out[i - 1]).add(out[i + 1]).multiplyScalar(.5), .35); return out; }
export const RIBS = 9, RIB = i => -4.55 + i * .86; // where they leave the spine
/** the ribs lean back as they come down: the same line in the wood, in the glass and in the light on the floor */
export const RAKE = (y) => { const k = (12.4 - y) / 4.2; return .95 * sin(clamp(k, -.2, 1.15) * PI * .62) - .25 * k * k; };
export function wood(tier = 2, seed = 5) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, L = [], few = tier < 1, k = [.55, .8, 1][tier]; let id = 0; const add = (p, r, o = {}) => L.push({ p, r: typeof r === 'function' ? p.map((_, i) => r(i / (p.length - 1))) : p.map(() => r), id: id++, k: o.k ?? 0, n: o.n ?? (tier < 1 ? 5 : 8), bone: o.bone });
  const both = f => { f(1); f(-1); }, spindle = (a, b = .5) => t => a * (b + (1 - b) * sin(PI * min(1, t * 1.15)) ** .6);
  const crest = [[0, 12.4, 6.9], [0, 13.5, 5.4], [0, 13.75, 4.2], [0, 13.35, 2], [0, 13.5, -.6], [0, 14.1, -3], [0, 14.4, -4.9], [0, 15.0, -6.2], [0, 16.5, -7.4], [0, 18.6, -8.8], [0, 20.4, -9.9], [0, 21.0, -10.6]]; // the line of the back
  for (let i = 0; i < 4; i++) add(lay(crest.map(([x, y, z], j) => [.24 * sin(j * .9 + i * 1.6), y + .1 * cos(j * .9 + i * 1.6), z]), few ? 34 : 64, t => .05 + .10 * cos(t * 10 + i * 1.6)), t => (i ? .17 : .24) * (.55 + .45 * sin(PI * clamp(t * .9 + .1))));
  both(m => { // ribs
    for (let i = 0; i < RIBS; i++) { const P = []; for (let j = 0; j <= 7; j++) { const t = j / 7, y = mix(13.75, 8.3, t), a = t * PI; P.push([m * (.22 + 2.7 * sin(min(PI, a * .94 + .1))), y, RIB(i) + RAKE(y)]); } add(lay(P, few ? 14 : 24, .05), t => mix(.21, .13, t) * (1 - .15 * abs(sin(t * 9 + i)))); }
    // stringers, over and under
    for (let i = 0; i < 4; i++) { const y = 12.7 - i * 1.15, P = []; for (let j = 0; j <= 8; j++) { const z = mix(4.6, -4.4, j / 8); P.push([m * 2.6, y + .28 * sin(z * .8 + i * 2) + (i > 1 ? .12 * z * (i - 1) * .5 : 0), z]); } add(lay(P, few ? 26 : 48, t => .05 + .13 * sin(t * PI * 10 + i * PI)), .085); }
    // shoulder: roots that come down from the withers and wind themselves into a leg
    const limb = (J_, tops, turn, r0, w) => tops.forEach((t0, i) => { const a0 = i / tops.length * TAU + .4, P = [...t0.map(([x, y, z]) => [m * x, y, z])], [A, B, K, Ft, Ho] = J_, ring = (c, R, a, f = 0) => [m * (c[0] + sin(a) * R), c[1], c[2] - cos(a) * R + f]; P.push(ring([...A.slice(0, 2).map((v, q) => (v + B[q]) / 2), (A[2] + B[2]) / 2], w, a0 + turn * .2), ring(B, w * .8, a0 + turn * .45), ring([(B[0] + K[0]) / 2, (B[1] + K[1]) / 2, (B[2] + K[2]) / 2], w * .55, a0 + turn * .75), ring(K, .5, a0 + turn), ring([(K[0] + Ft[0]) / 2, (K[1] + Ft[1]) / 2, (K[2] + Ft[2]) / 2], .33, a0 + turn * 1.5), ring(Ft, .40, a0 + turn * 2), ring([Ft[0], .72, (Ft[2] + Ho[2]) / 2], .42, a0 + turn * 2.1)); add(lay(P, few ? 34 : 62, t => mix(.06, .03, t)), t => mix(r0 * (.55 + .45 * sst(0, .12, t)), .085, sst(.35, .85, t)) * (t > .97 ? .7 : 1)); });
    limb(J.fore, [[[.4, 14.2, -4.6], [1.3, 12.9, -5.2], [2.1, 11.2, -5.7]], [[.5, 14.3, -4.0], [1.7, 13.0, -4.3], [2.75, 11.0, -4.8]], [[.5, 14.2, -3.2], [1.8, 12.9, -3.4], [2.85, 11.0, -3.9]], [[.5, 13.9, -2.3], [1.9, 12.6, -2.4], [2.8, 10.7, -3.1]], [[1.7, 11.6, -1.6], [2.5, 10.7, -2.2], [2.5, 9.6, -2.8]], [[.5, 11.0, -6.6], [1.0, 10.0, -6.0], [1.2, 9.0, -5.0]], [[.9, 12.6, -6.4], [1.6, 11.4, -6.2], [1.9, 10.0, -5.7]]].slice(0, few ? 5 : 7), 1.5, .20, .92);
    limb(J.hind, [[[.4, 13.6, 5.2], [1.5, 12.8, 5.9], [2.2, 11.0, 5.6]], [[.4, 13.8, 4.4], [1.9, 12.8, 4.8], [2.9, 10.9, 4.8]], [[.4, 13.7, 3.4], [2.0, 12.7, 3.7], [3.0, 10.9, 3.9]], [[.5, 13.4, 2.4], [1.9, 12.3, 2.5], [2.9, 10.6, 3.0]], [[1.8, 11.4, 1.4], [2.3, 10.4, 1.7], [2.5, 9.4, 2.3]], [[.6, 11.0, 6.4], [1.2, 10.3, 6.1], [1.4, 9.5, 5.2]], [[1.0, 10.0, 2.0], [1.2, 9.5, 2.4], [1.2, 9.2, 3.0]]].slice(0, few ? 5 : 7), -1.4, .22, 1.05);
    // neck: long cords that climb from the breast to the jaw, each a little around
    const neck = [[0, 11.4, -5.6], [0, 13.0, -6.8], [0, 14.8, -8.1], [0, 17.0, -9.3], [0, 18.8, -10.2], [0, 19.6, -11.0]], NR = [2.5, 2.3, 1.85, 1.4, 1.05, .95]; for (let i = 0; i < (few ? 5 : 8); i++) { const a = .55 + i * .32, w = (i % 2 ? .5 : -.35); add(lay(neck.map(([x, y, z], j) => { const b = a + w * j / 5, R = NR[j]; return [m * sin(b) * R, y - cos(b) * R * -.62, z - (-cos(b)) * R * -.78]; }), few ? 22 : 38, t => .05 + .05 * sin(t * 12 + i * 2)), t => mix(.17, .075, t)); }
    // head: the grain of a carved face. Brow, cheek, the bridge of the nose, the jaw
    if (!few) { const face = [[[.50, 21.4, -10.9], [.60, 20.95, -11.7], [.70, 20.62, -12.4], [.66, 20.30, -12.95], [.50, 20.0, -13.5]], [[.20, 21.3, -11.0], [.20, 20.9, -11.8], [.15, 20.6, -12.5], [.07, 20.15, -13.2]], [[.95, 20.5, -10.7], [1.0, 19.95, -11.3], [.90, 19.62, -12.0], [.72, 19.55, -12.7], [.52, 19.45, -13.4]], [[.74, 19.5, -10.7], [.66, 19.02, -11.5], [.50, 18.72, -12.5], [.32, 18.55, -13.5]]]; face.forEach((P, i) => add(lay(P.map(([x, y, z]) => [m * x, y, z]), 30, t => (i === 0 ? .045 : .012) - .085 * (1 - sin(PI * clamp(t)) ** .45)), t => [.10, .055, .07, .07, .06][i] * (.12 + .88 * sin(PI * clamp(t)) ** .6), { n: 7, bone: 6 })); }
  });
  add(lay([[0, 9.0, -6.6], [0, 8.2, -4.6], [0, 8.1, -2], [0, 8.9, .8], [0, 9.6, 3.0], [0, 9.8, 5.0]], few ? 20 : 34, .05), t => .19 * (.5 + .5 * sin(PI * t)));
  // tail: a short brush of twigs
  for (let i = 0; i < (few ? 5 : 11); i++) { const a = (i / 11 - .5) * 1.6, l = 1.5 + .8 * rnd(); add([V(0, 12.35, 6.6), V(sin(a) * .25, 12.35, 7.15), V(sin(a) * .7, 11.9 - .2 * rnd(), 7.5 + .2 * l), V(sin(a) * (.8 + .3 * l), 11.6 - l, 7.7 + .1 * l)], t => .10 * (1 - .8 * t), { n: 5, bone: 9 }); }
  return L;
}

/** where moss hangs: throat, breast, the sides of the neck, a little under the belly. [point, normal, length, seed] */
export function mane(n = 260) { let s = 19; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [], p = V(), g = V(), axis = [[0, 10.2, -5.6], [0, 11.6, -6.2], [0, 14.6, -8.0], [0, 17.4, -9.5], [0, 18.9, -10.6]]; for (let i = 0; i < n; i++) { const belly = i % 9 === 8, u = rnd() ** .8 * 3.98, k = Math.floor(u), f = u - k, a = (rnd() - .5) * 2, b = a * abs(a) * 1.45; if (belly) p.set((rnd() - .5) * 2.4, 8.2, mix(-4.6, 4.4, rnd())); else p.set(mix(axis[k][0], axis[k + 1][0], f) + sin(b) * 2.6, mix(axis[k][1], axis[k + 1][1], f) - cos(b) * .9, mix(axis[k][2], axis[k + 1][2], f) - cos(b) * 2.2); for (let q = 0; q < 8; q++) { const d = flesh(p.x, p.y, p.z); if (abs(d) < .02) break; grad(p.x, p.y, p.z, g, .05); p.addScaledVector(g, -d * .9); } grad(p.x, p.y, p.z, g, .05); if (g.y > .75) continue; const front = 1 - .6 * abs(a), h = belly ? .5 + .9 * rnd() : (.9 + 2.3 * rnd() ** 1.6) * front * (1 - .45 * sst(16, 19, p.y)); out.push([p.clone(), g.clone(), h, rnd()]); } return out; }

// ---------------------------------------------------------------- antlers: a lyre of two trees, open in the middle
export function antlers(tier = 2) {
  const few = tier < 1, L = [], tips = []; let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; let id = 200;
  const beam = [[.54, 21.2, -11.0], [.95, 22.6, -10.5], [2.4, 24.6, -9.3], [4.6, 27.2, -8.7], [6.2, 30.2, -9.3], [6.6, 33.2, -10.8], [5.6, 35.9, -12.2], [4.2, 37.8, -12.9]];
  for (const m of [1, -1]) { const e = m > 0 ? 0 : .4, M = beam.map(([x, y, z], i) => V(m * (x + .18 * sin(i * 2.1 + e * 7)), y + .2 * sin(i * 1.7 + e * 5), z + .2 * cos(i * 1.3 + e * 9))), c = new THREE.CatmullRomCurve3(M, false, 'centripetal'), P = c.getPoints(few ? 26 : 56), rad = t => mix(.46, .075, t ** .8) * (1 + .5 * Math.exp(-t * 22)); L.push({ p: P, r: P.map((_, i) => rad(i / (P.length - 1))), id: id++, k: 1, n: few ? 6 : 10, bone: 6 });
    // a second stem winds round the first
    for (const h of few ? [0] : [0, 2.1, 4.2]) { const Q = P.map((p, i) => { const t = i / (P.length - 1), a = h + t * 15, R = rad(t) * 1.05, T_ = P[min(P.length - 1, i + 1)].clone().sub(P[max(0, i - 1)]).normalize(), X = V(0, 0, 1).cross(T_).normalize(), Y = T_.clone().cross(X); return p.clone().addScaledVector(X, cos(a) * R).addScaledVector(Y, sin(a) * R); }); L.push({ p: Q, r: Q.map((_, i) => .11 * (1 - .75 * i / (Q.length - 1))), id: id++, k: 1, n: 5, bone: 6 }); }
    const grow = (o, d, len, r, depth, curl) => { const n = depth > 1 ? (few ? 7 : 14) : (few ? 4 : 8), p = [o.clone()], D = d.clone().normalize(), u = V(0, 1, 0); for (let i = 1; i <= n; i++) { D.addScaledVector(u, curl * .10).addScaledVector(V(rnd() - .5, rnd() - .5, rnd() - .5), .16).normalize(); p.push(p[i - 1].clone().addScaledVector(D, len / n)); } L.push({ p, r: p.map((_, i) => r * (1 - .82 * i / n) + .012), id: id++, k: 1, n: depth > 1 ? (few ? 5 : 7) : 4, bone: 6 });
      if (depth > 0) for (const t of depth > 1 ? [.34, .52, .68, .82, .95] : [.45, .75, .98]) { const q = p[Math.round(t * n)], side = V(rnd() - .5, rnd() * .6, rnd() - .5).cross(D).normalize(); grow(q, D.clone().multiplyScalar(.75).addScaledVector(side, .9).addScaledVector(u, .25), len * (.42 - .12 * t) * (.8 + .5 * rnd()), r * (.5 - .2 * t), depth - 1, curl); }
      if (depth < 2) for (let i = 1; i <= n; i++) if (depth === 0 || i > n * .4) tips.push([p[i].clone(), D.clone(), depth === 0 ? 1 : .85]); };
    const tine = (t, d, len, r) => grow(c.getPoint(t), V(m * d[0], d[1], d[2]), len, r, 2, 1); tine(.07, [.25, .35, -1], 4.6, .20); tine(.19, [.45, .5, -1], 3.9, .17); tine(.42, [.5, .75, -.9], 5.4, .20); tine(.56, [1, .55, .35], 4.6, .17); tine(.68, [.35, .6, -1], 4.4, .16); tine(.78, [1, .7, .5], 3.8, .13); tine(.88, [-.35, .9, -.6], 3.4, .11); tine(.94, [.6, 1, .5], 3.2, .10); tine(.995, [-.3, 1, -.35], 2.8, .08); }
  for (const l of L) for (const q of l.p) q.x *= .88; for (const t of tips) t[0].x *= .88; return { L, tips }; // no wider than the bays of the nave allow
}
/** tubes that know which bones carry them. aT = id, kind, metres along, how far along 0..1 */
export function bind(list) {
  const pos = [], nor = [], uv = [], aT = [], aB = [], idx = []; const X = V(), Y = V(), T_ = V();
  for (const { p, r, id, k, n: sd, bone } of list) { const n = p.length, base = pos.length / 3; X.set(0, 0, 1); let l = 0; for (let i = 0; i < n; i++) { T_.subVectors(p[min(n - 1, i + 1)], p[max(0, i - 1)]).normalize(); X.addScaledVector(T_, -X.dot(T_)); if (X.lengthSq() < 1e-4) X.set(1, 0, 0).addScaledVector(T_, -T_.x); X.normalize(); Y.crossVectors(T_, X); if (i) l += p[i].distanceTo(p[i - 1]); const R = r[i] * min(1, sqrt((i + .03) / 1.6), sqrt((n - 1 - i + .03) / 1.6)), w = bone !== undefined ? [bone, bone, 0] : weigh(p[i].x, p[i].y, p[i].z);
      for (let j = 0; j <= sd; j++) { const a = j / sd * TAU, c = cos(a), q = sin(a), x = X.x * c + Y.x * q, y = X.y * c + Y.y * q, z = X.z * c + Y.z * q; pos.push(p[i].x + x * R, p[i].y + y * R, p[i].z + z * R); nor.push(x, y, z); uv.push(j / sd, R); aT.push(id, k, l, i / (n - 1)); aB.push(w[0], w[1], w[2], 0); } }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sd; j++) { const a = base + i * (sd + 1) + j, b = a + sd + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(aB, 4)); g.setIndex(idx); return g;
}
