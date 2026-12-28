#!/usr/bin/env node
// Sculpts the Pilgrim. Every garment is a form of its own (signed distance fields for what is modelled, lifted sheets for what is worn), meshed, thinned out,
// given weights and shadows, broken into shards for the prologue → public/mesh/pilgrim.bin (read by src/player/body.js).
// node tools/sculpt/pilgrim.mjs                       full bake (~1 min)
// node tools/sculpt/pilgrim.mjs --clay shots/c.png    look at the sculpture without the engine (--fast: no shards, no light copy; --only head,handL; --view face,back)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { B, NB, ARM, HAND, FINGERS, dot, cross, unit, HEART, MAT, EYE, FACE, COLLAR } from '../../src/player/skeleton.js';
import { meshField, decimate, bakeAO, shade, sheet as contact } from './lib.mjs';
import { ear, face, toFace, fromFace, fromEye, lidEdges, TEAR } from './pilgrim-face.mjs';
import { cutAll, finish } from './pilgrim-shards.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), arg = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
const { abs, min, max, sqrt, pow, floor, sin, cos, exp, PI } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const t0 = Date.now(), say = m => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${m}`), fast = !!arg('fast');

// ------------------------------------------------------------------------------------------------ the body under the clothes
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, a, b, c) => { const X = x / a, Y = y / b, Z = z / c, k0 = sqrt(X * X + Y * Y + Z * Z), u = X / a, v = Y / b, w = Z / c, k1 = sqrt(u * u + v * v + w * w); return k1 < 1e-9 ? -min(a, b, c) : k0 * (k0 - 1) / k1; };
const rod = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => { const ex = bx - ax, ey = by - ay, ez = bz - az, px = x - ax, py = y - ay, pz = z - az, t = clamp((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez), 0, 1), dx = px - ex * t, dy = py - ey * t, dz = pz - ez * t; return sqrt(dx * dx + dy * dy + dz * dz) - lerp(ra, rb, t); };
/** natural cubic spline through rows [t, …values]: curvature-continuous, so highlights flow */
function spline(rows) {
  const n = rows.length, T = rows.map(r => r[0]), C = []; for (let c = 1; c < rows[0].length; c++) { const y = rows.map(r => r[c]), M = new Float64Array(n), u = new Float64Array(n); for (let i = 1; i < n - 1; i++) { const s = (T[i] - T[i - 1]) / (T[i + 1] - T[i - 1]), p = s * M[i - 1] + 2; M[i] = (s - 1) / p; u[i] = (6 * ((y[i + 1] - y[i]) / (T[i + 1] - T[i]) - (y[i] - y[i - 1]) / (T[i] - T[i - 1])) / (T[i + 1] - T[i - 1]) - s * u[i - 1]) / p; } for (let i = n - 2; i >= 0; i--) M[i] = M[i] * M[i + 1] + u[i]; C.push({ y, M }); }
  return { T, t0: T[0], t1: T[n - 1], at(t, out) { let i = 0; while (i < n - 2 && t > T[i + 1]) i++; const h = T[i + 1] - T[i], a = (T[i + 1] - t) / h, b = 1 - a, ka = (a * a * a - a) * h * h / 6, kb = (b * b * b - b) * h * h / 6; for (let c = 0; c < C.length; c++) { const { y, M } = C[c]; out[c] = a * y[i] + b * y[i + 1] + ka * M[i] + kb * M[i + 1]; } return out; } };
}
// a limb or torso drawn like a sculptor does: front, back, inner and outer profile along an axis. rows: t, centre u, centre v, +u, −u, +v, −v, roundness +v, roundness −v (2 = ellipse, < 2 = blade, > 2 = slab)
const R = new Float64Array(8), loftOf = rows => spline([...rows].sort((a, b) => a[0] - b[0]).map(r => r.length < 9 ? [...r, 2, 2].slice(0, 9) : r));
function loft(S, u, t, v) {
  const tc = clamp(t, S.t0, S.t1); S.at(tc, R); const du = u - R[0], dv = v - R[1], a = du > 0 ? R[2] : R[3], b = dv > 0 ? R[4] : R[5], p = dv > 0 ? R[6] : R[7], x = abs(du) / a, y = abs(dv) / b; let f;
  if (abs(p - 2) < .01) { const k0 = sqrt(x * x + y * y), k1 = sqrt(x * x / (a * a) + y * y / (b * b)); f = k1 < 1e-9 ? -min(a, b) : k0 * (k0 - 1) / k1; } else { const r = pow(pow(x, p) + pow(y, p), 1 / p); if (r < 1e-6) f = -min(a, b); else { const g = pow(r, 1 - p), gx = pow(x, p - 1) / a * g, gy = pow(y, p - 1) / b * g; f = (r - 1) / sqrt(gx * gx + gy * gy); } }
  const dt = abs(t - tc); return dt > 0 ? (f > 0 ? sqrt(f * f + dt * dt) : dt) : f;
}
const TORSO = loftOf([ // y, 0, −z centre, half width ×2, front, back, roundness
  [.850, 0, -.004, .070, .070, .040, .050], [.900, 0, -.006, .118, .118, .072, .080, 2.1, 2.1], [.960, 0, -.008, .146, .146, .088, .094, 2.1, 2.1], [1.020, 0, -.010, .141, .141, .090, .084, 2.15, 2.15], [1.075, 0, -.010, .125, .125, .085, .070, 2.15, 2.15], [1.130, 0, -.006, .108, .108, .077, .058, 2.1, 2.1], [1.180, 0, .000, .105, .105, .074, .058, 2.1, 2.1], [1.240, 0, .004, .114, .114, .083, .070, 2.15, 2.15], [1.300, 0, .004, .127, .127, .094, .084, 2.2, 2.2],
  [1.360, 0, .002, .138, .138, .101, .093, 2.25, 2.25], [1.410, 0, -.002, .143, .143, .096, .095, 2.25, 2.25], [1.455, 0, -.010, .134, .134, .080, .086, 2.2, 2.2], [1.490, 0, -.018, .102, .102, .060, .070, 2.1, 2.1], [1.520, 0, -.024, .068, .068, .050, .056], [1.550, 0, -.026, .048, .048, .044, .046]]);
const NECK = loftOf([[1.490, 0, -.028, .060, .060, .050, .054], [1.530, 0, -.026, .0465, .0465, .0430, .0430], [1.570, 0, -.020, .0415, .0415, .0400, .0405], [1.610, 0, -.012, .0395, .0395, .0395, .0405], [1.650, 0, -.005, .0405, .0405, .0410, .0440], [1.700, 0, -.003, .044, .044, .046, .050]]);
const THROAT = loftOf([[1.490, 0, -.030, .040, .040, .032, .036], [1.530, 0, -.028, .0325, .0325, .0300, .0325], [1.570, 0, -.020, .0310, .0310, .0305, .0325], [1.610, 0, -.010, .0318, .0318, .0340, .0350], [1.650, 0, -.003, .0342, .0342, .0375, .0390], [1.700, 0, -.002, .0385, .0385, .0430, .0460]]); // what shows of the neck above the collar
const LEG = loftOf([ // y, x centre, −z centre, outer, inner, front, back
  [1.075, .060, -.006, .010, .010, .012, .012], [1.035, .078, -.006, .042, .042, .048, .050], [.985, .088, -.005, .064, .060, .070, .073], [.930, .090, -.004, .075, .068, .080, .084], [.860, .093, .000, .0755, .069, .082, .082, 2, 2.05], [.780, .095, .004, .069, .063, .077, .073, 2.05, 2.1], [.700, .096, .006, .060, .055, .069, .063, 2.05, 2.1], [.620, .097, .007, .051, .047, .060, .053, 2, 2.1], [.565, .097, .006, .0450, .0425, .0530, .0465, 2, 2.1], [.525, .097, .004, .0430, .0410, .0500, .0430, 2, 2.1], [.485, .097, .001, .0410, .0400, .0460, .0465, 1.85, 2.1],
  [.430, .097, -.003, .0420, .0420, .0440, .0550, 1.62, 2.1], [.375, .098, -.006, .0415, .0420, .0420, .0575, 1.55, 2.1], [.310, .098, -.009, .0350, .0350, .0380, .0480, 1.55, 2.05], [.240, .097, -.012, .0270, .0265, .0340, .0345, 1.6, 2], [.175, .096, -.015, .0225, .0220, .0300, .0270, 1.75, 1.9], [.125, .096, -.017, .0220, .0220, .0275, .0265, 2, 1.9], [.080, .096, -.018, .0225, .0225, .027, .026]]);
const FOOT = loftOf([ // −z, x centre, y centre, outer, inner, top, bottom: heel lifted, weight on the ball, one unbroken shell
  [-.060, .0955, .084, .011, .011, .016, .014], [-.048, .0955, .086, .0215, .0205, .034, .025], [-.020, .0955, .088, .0250, .0235, .046, .030], [.020, .0960, .079, .0255, .0235, .047, .031], [.060, .0975, .060, .0305, .0255, .037, .029], [.095, .0985, .0425, .0375, .0300, .0265, .0275], [.125, .0985, .0290, .0395, .0325, .0190, .0225], [.155, .0965, .0190, .0350, .0305, .0130, .0160], [.180, .0935, .0130, .0240, .0220, .0085, .0105], [.197, .0920, .0105, .0080, .0080, .0040, .0050]]);
const UPPER = loftOf([[-.062, 0, 0, .009, .009, .011, .011], [-.035, .002, 0, .028, .028, .032, .034], [0, .003, 0, .0430, .0385, .0435, .0455], [.045, .003, 0, .0445, .0365, .0435, .0440], [.100, .002, 0, .0385, .0340, .0400, .0405, 1.95, 2.05], [.160, 0, 0, .0325, .0315, .0355, .0365, 1.95, 2.05], [.220, 0, 0, .0285, .0290, .0315, .0325], [.265, 0, 0, .0268, .0275, .0285, .0300], [.295, 0, 0, .024, .025, .025, .027], [.330, 0, 0, .009, .009, .009, .009]]);
const LOWER = loftOf([[-.062, 0, 0, .008, .008, .009, .009], [-.030, 0, 0, .024, .024, .026, .026], [.010, 0, 0, .0280, .0270, .0290, .0290], [.060, .001, 0, .0305, .0275, .0305, .0290, 1.9, 1.9], [.110, .001, 0, .0275, .0245, .0280, .0260, 1.75, 1.8], [.170, 0, 0, .0215, .0195, .0225, .0205, 1.75, 1.8], [.220, 0, 0, .0165, .0155, .0195, .0180, 1.9, 1.9], [.255, 0, 0, .0145, .0140, .0195, .0180], [.285, 0, 0, .0125, .0125, .019, .017], [.315, 0, 0, .005, .005, .007, .007]]);
const PALM = loftOf([[-.045, 0, 0, .006, .006, .005, .005, 2.1, 2.1], [-.014, 0, 0, .0165, .0160, .0120, .0115, 2.1, 2.1], [.020, .001, 0, .0215, .0215, .0130, .0112, 2.3, 2.3], [.050, .001, .001, .0315, .0295, .0130, .0110, 2.5, 2.5], [.078, -.001, .001, .0345, .0345, .0110, .0100, 2.6, 2.6], [.094, -.002, .001, .031, .031, .0082, .0080, 2.5, 2.5], [.108, -.002, .001, .016, .016, .0035, .0035, 2.3, 2.3]]);
const HEAD = loftOf([ // y, 0, −z centre, half width ×2, face, back
  [1.6330, 0, .054, .008, .008, .008, .010], [1.6420, 0, .049, .0205, .0205, .0255, .0270], [1.6580, 0, .038, .0350, .0350, .0425, .0480, 2.05, 2], [1.6800, 0, .027, .0480, .0480, .0560, .0660, 2.1, 2], [1.7050, 0, .019, .0570, .0570, .0660, .0790, 2.12, 2], [1.7300, 0, .013, .0625, .0625, .0725, .0870, 2.12, 2], [1.7550, 0, .009, .0655, .0655, .0755, .0920, 2.1, 2], [1.7800, 0, .004, .0655, .0655, .0750, .0935, 2.05, 2], [1.8050, 0, -.003, .0590, .0590, .0690, .0800], [1.8250, 0, -.010, .0440, .0440, .0540, .0600], [1.8420, 0, -.018, .0150, .0150, .0200, .0200]]);
const A = { o: [-ARM.d1[1], ARM.d1[0], 0] }, fo = unit(cross(ARM.d2, [0, 0, 1])).map(v => -v), ff = cross(fo, ARM.d2).map(v => -v); // outward axis of the upper arm; outward and forward axes of the forearm
const hc = ARM.w.map((v, i) => v + HAND.h[i] * .095);
let pT, pA, pL, pH, pN; // distance to each part, kept for skinning
function arm(x, y, z) {
  const px = x - ARM.s[0], py = y - ARM.s[1], pz = z - ARM.s[2], d1 = ARM.d1, t = px * d1[0] + py * d1[1] + pz * d1[2]; let d = loft(UPPER, px * A.o[0] + py * A.o[1], t, -pz); d = smin(d, ell(x - .174, y - 1.456, z - .012, .047, .054, .050), .03);
  const qx = x - ARM.e[0], qy = y - ARM.e[1], qz = z - ARM.e[2], q = [qx, qy, qz], s = dot(q, ARM.d2); if (s > -.13) d = smin(d, loft(LOWER, dot(q, fo), s, dot(q, ff)), .022);
  if ((x - hc[0]) ** 2 + (y - hc[1]) ** 2 + (z - hc[2]) ** 2 < .034) { const w = [x - ARM.w[0], y - ARM.w[1], z - ARM.w[2]]; let e = loft(PALM, dot(w, HAND.l), dot(w, HAND.h), dot(w, HAND.n)); d = smin(d, e, .012); let f = 9; for (const k in FINGERS) { const { j, rad } = FINGERS[k]; let g = 9; for (let i = 0; i < 3; i++) g = smin(g, rod(x, y, z, ...j[i], ...j[i + 1], rad[i], rad[i + 1]), .002); d = smin(d, g, k === 'thb' ? .014 : .007); } }
  return d;
}
function leg(x, y, z) {
  let d = loft(LEG, x, y, -z); if (y < .62) { d = smin(d, ell(x - .097, y - .532, z + .043, .025, .034, .014), .02); if (y < .26) { let f = loft(FOOT, x, -z, y); d = smin(d, f, .022); d = smin(d, ell(x - .1165, y - .124, z - .018, .007, .014, .012), .016); d = smin(d, ell(x - .0770, y - .134, z - .010, .006, .014, .012), .016); } } return d;
}
const HK = .945; // small head: the figure stands 8.7 heads tall
function head(X, Y, Z) {
  const x = X / HK, y = 1.64 + (Y - 1.64) / HK, z = Z / HK; let h = loft(HEAD, x, y, -z); h = smin(h, ell(x, y - 1.7700, z - .0120, .0655, .0930, .0880), .030); h = smin(h, rod(x, y, z, 0, 1.7850, .0480, 0, 1.7980, .0860, .046, .026), .06); // crown, swept back a little
  h = smin(h, rod(x, y, z, .0500, 1.7000, .0040, .0150, 1.6480, -.0600, .0085, .0100), .03);
  return h * HK;
}
export function field(X, y, z) {
  const x = X < 0 ? -X : X; pT = pA = pL = pH = pN = 9;
  if (y > .76 && y < 1.64 && x < .30) {
    let t = loft(TORSO, x, y, -z);
    if (y > 1.16) { t = smin(t, ell(x - .060, y - 1.392, z + .052, .070, .056, .046), .05); const sx = x - .080, sy = y - 1.405; t = smin(t, ell(sx * .97 + sy * .24, sy * .97 - sx * .24, z - .066, .040, .068, .028), .05); t = smin(t, rod(x, y, z, .016, 1.4865, -.0430, .150, 1.4960, .0040, .0075, .0085), .018); t = smin(t, rod(x, y, z, .022, 1.560, .034, .128, 1.488, .022, .024, .020), .05);
      t = smin(t, rod(x, y, z, .000, 1.300, -.0800, .068, 1.236, -.0600, .0090, .0070), .050); }
    if (y < 1.16) { t = smin(t, ell(x - .062, y - .938, z - .050, .062, .074, .056), .035); t = smin(t, rod(x, y, z, .108, 1.075, -.016, .040, .975, -.068, .0060, .0040), .050); }
    t = smax(t, -rod(x, y, z, 0, 1.100, .0830, 0, 1.450, .1190, .0040, .0120), .030); t = smax(t, -rod(x, y, z, 0, 1.285, -.1060, 0, 1.060, -.0975, .0060, .0050), .022); pT = t;
  }
  if (x < .16 && y > 1.40 && y < 1.76) { pN = loft(NECK, x, y, -z); pN = smin(pN, rod(x, y, z, .0440, 1.688, .012, .0110, 1.4950, -.0290, .0080, .0062), .018); }
  if (x < .2 && y > 1.58) pH = head(x, y, z);
  if (x > .06 && y > .74) pA = arm(x, y, z);
  if (y < 1.10 && x < .28) pL = leg(x, y, z);
  let d = smin(pT, pN, .035); d = smin(d, pA, .042); d = smin(d, pL, .034); return smin(d, pH, .014);
}

// ------------------------------------------------------------------------------------------------ skin
function weights(x, y, z, w) {
  field(x, y, z); const R_ = x >= 0 ? 'R' : 'L', ax = abs(x); w.fill(0); const add = (b, v) => { if (v > 0) w[B[b]] += v; }; const t = min(pT, pN, pL), a = pA > 8 ? 0 : ss(-.034, .034, t - pA) * ss(1.60, 1.54, y), l = pL > 8 ? 0 : ss(-.040, .040, min(pT, .2) - pL) * ss(1.03, .93, y), h = pH > 8 ? 0 : ss(-.012, .012, pN - pH) * ss(1.625, 1.665, y - .25 * z); let r = 1;
  if (a > 0) { const p = [ax - ARM.s[0], y - ARM.s[1], z - ARM.s[2]], q = [ax - ARM.e[0], y - ARM.e[1], z - ARM.e[2]], v = [ax - ARM.w[0], y - ARM.w[1], z - ARM.w[2]], e = ss(-.030, .030, dot(q, unit(ARM.d1.map((c, i) => c + ARM.d2[i])))), k = ss(-.020, .018, dot(v, ARM.d3)), sh = ss(-.045, .055, dot(p, ARM.d1)); add('clav' + R_, a * (1 - sh) * .75); add('chest', a * (1 - sh) * .25); add('arm' + R_, a * sh * (1 - e)); add('fore' + R_, a * sh * e * (1 - k)); let left = a * sh * e * k;
    if (left > 0) { let best = 1e9, F = null, S1 = 0, S2 = 0; for (const f in FINGERS) { const { j } = FINGERS[f]; for (let i = 0; i < 3; i++) { const d = rod(ax, y, z, ...j[i], ...j[i + 1], .008, .006); if (d < best) { best = d; F = f; } } } const { j } = FINGERS[F], d0 = unit(j[1].map((c, i) => c - j[0][i])), d1 = unit(j[2].map((c, i) => c - j[1][i])), g = F === 'pky' ? 'rng' : F; S1 = ss(-.007, .011, dot([ax - j[0][0], y - j[0][1], z - j[0][2]], d0)); S2 = ss(-.007, .007, dot([ax - j[1][0], y - j[1][1], z - j[1][2]], d1)); if (F === 'thb') S1 *= ss(.024, .004, best); add('hand' + R_, left * (1 - S1)); add(g + '1' + R_, left * S1 * (1 - S2)); add(g + '2' + R_, left * S1 * S2); } r -= a; }
  if (l > 0 && r > 0) { const u = min(l, r), k = ss(.060, -.060, y - .528), f = Math.max(ss(.040, -.022, y - .118 - Math.max(z - .017, -.055) * .6), ss(-.030, -.072, z) * ss(.17, .11, y)), o = f * ss(-.082, -.112, z); add('thigh' + R_, u * (1 - k)); add('shin' + R_, u * k * (1 - f)); add('foot' + R_, u * (f - o)); add('toe' + R_, u * o); r -= u; }
  if (h > 0 && r > 0) { const u = min(h, r); add('head', u); r -= u; }
  if (r > 0) { const s1 = ss(1.02, 1.14, y), s2 = ss(1.13, 1.27, y), s3 = ss(1.25, 1.38, y), nk = Math.max(ss(1.485, 1.565, y + (z - .03) * .25) * ss(.11, .05, ax), ss(1.58, 1.64, y)), hd = ss(1.625, 1.70, y), cl = ss(.045, .15, ax) * ss(1.40, 1.50, y) * .65; add('pelvis', r * (1 - s1)); add('spine', r * s1 * (1 - s2)); add('ribs', r * s2 * (1 - s3)); add('chest', r * s3 * (1 - nk) * (1 - cl)); add('clav' + R_, r * s3 * (1 - nk) * cl); add('neck', r * nk * (1 - hd)); add('head', r * nk * hd); }
}
/** the trunk alone: for everything worn around it, so an arm or a leg never pulls at a sash */
function trunk(x, y, z, w) { const ax = abs(x), R_ = x >= 0 ? 'R' : 'L', s1 = ss(1.02, 1.14, y), s2 = ss(1.13, 1.27, y), s3 = ss(1.25, 1.38, y), cl = ss(.05, .17, ax) * ss(1.40, 1.50, y) * .8; w.fill(0); w[B.pelvis] = 1 - s1; w[B.spine] = s1 * (1 - s2); w[B.ribs] = s2 * (1 - s3); w[B.chest] = s3 * (1 - cl); w['clav' + R_ in B ? B['clav' + R_] : 0] += s3 * cl; }
const only = (...b) => (x, y, z, w) => { w.fill(0); for (const [k, v] of b) w[B[k]] = v; };

// ------------------------------------------------------------------------------------------------ what is modelled: skin, suit, gauntlet, boots
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mad = (a, d, l) => [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l], orth = (v, n) => unit(mad(v, n, -dot(v, n)));
/** every phalanx: root, direction, back of the finger, across, length, radii */
const PH = {}; for (const k in FINGERS) { const { j, rad } = FINGERS[k], pad = k === 'thb' ? unit([0, 1, 2].map(i => HAND.n[i] * .5 - HAND.l[i] * .7 + HAND.h[i] * .35)) : HAND.n; PH[k] = [0, 1, 2].map(i => { const v = sub3(j[i + 1], j[i]), d = unit(v), b = orth(pad.map(q => -q), d); return { o: j[i], d, b, s: cross(d, b), l: Math.hypot(...v), ra: rad[i], rb: rad[i + 1], e: j[i + 1] }; }); }
for (const k in PH) { const a = PH[k][0].o, b = PH[k][2].e; PH[k].c = a.map((v, i) => (v + b[i]) / 2); PH[k].r = Math.hypot(...sub3(b, a)) / 2; }
const foreAt = (x, y, z) => { const q = [x - ARM.e[0], y - ARM.e[1], z - ARM.e[2]]; return [dot(q, fo), dot(q, ARM.d2), dot(q, ff)]; }, palmAt = (x, y, z) => { const w = [x - ARM.w[0], y - ARM.w[1], z - ARM.w[2]]; return [dot(w, HAND.l), dot(w, HAND.h), dot(w, HAND.n)]; };
const inUnits = (x, y, z) => face(...toFace(x, y, z)) * FACE.u;
function headSkin(x, y, z) {
  let d = head(x, y, z); const w = ss(.012, .034, -z) * (1 - ss(1.752, 1.772, y)); if (w > 0) d = lerp(d, inUnits(x, y, z), w); const ax = abs(x);
  if (y < 1.76) { let n = loft(THROAT, ax, y, -z); n = smin(n, rod(ax, y, z, .0400, 1.686, .013, .0085, 1.5300, -.0080, .0062, .0044), .014); n = smin(n, ell(x, y - 1.606, z + .0190, .008, .011, .007), .014); if (y > 1.655) d = smin(d, ear(ax / FACE.u, (y - FACE.y) / FACE.u, (-z - FACE.z) / FACE.u) * FACE.u, .0022); d = smin(d, n, .016); } return smax(d, 1.515 - y, .004);
}
const CUFF = .224; // a tight black under-sleeve ends just above the wrist
const KNUCKLE = ['idx', 'mid', 'rng', 'pky'].map(k => PH[k][0]);
/** a bare hand and forearm, as on the right side */
function bareHand(x, y, z) {
  const [u, s, v] = foreAt(x, y, z); let d = loft(LOWER, u, s, v), [l, h, n] = palmAt(x, y, z);
  if (h > -.05) { let e = loft(PALM, l, h, n); e = smin(e, ell(l - .017, h - .034, n - .008, .015, .030, .010), .012); e = smin(e, ell(l + .021, h - .036, n - .006, .011, .032, .009), .012); // the two pads of the palm
    for (const k of KNUCKLE) { const q = palmAt(...mad(k.o, k.b, .0052)); e = smin(e, ell(l - q[0], h - q[1], n - q[2], .0066, .0088, .0052), .008); const t = clamp((h - .012) / (q[1] - .012), 0, 1); e = smin(e, sqrt((l - lerp(.004 + q[0] * .25, q[0], t)) ** 2 + (n - lerp(-.0110, q[2] - .0008, t)) ** 2 + max(0, h - q[1], .012 - h) ** 2) - .0016, .0060); } // knuckles, and the sinews that run to them
    d = smin(d, e, .012);
    for (const k in PH) { const F = PH[k], far = Math.hypot(x - F.c[0], y - F.c[1], z - F.c[2]) - F.r - .014; if (far > max(d, .004) + .015) continue; let g = 9; for (const p of F) { g = smin(g, rod(x, y, z, ...p.o, ...p.e, p.ra * .96, p.rb * .96), .0024); const c = mad(p.o, p.b, .0010); g = smin(g, sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) - p.ra * .93, .003); } const t = PH[k][2], c = mad(mad(t.e, t.d, .0018), t.b, -.0004); g = smin(g, sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) - t.rb * .82, .003); d = smin(d, g, k === 'thb' ? .013 : .0062); } }
  d = smin(d, ell(u - .012, s - .238, v + .012, .006, .009, .006), .008); return smax(d, CUFF - .016 - s, .004); // the little bone of the wrist
}
const nail = (long, wide) => (x, y, z) => { let d = 9; for (const k in PH) { const t = PH[k][2], away = Math.hypot(x - t.e[0], y - t.e[1], z - t.e[2]) - .016; if (away > .006) { d = min(d, away); continue; } const big = k === 'thb' ? 1.25 : k === 'pky' ? .82 : 1, q = sub3([x, y, z], mad(mad(t.e, t.d, long * .20), t.b, t.rb * .66)), a = dot(q, t.d), s = dot(q, t.s), b = dot(q, t.b) + 58 * s * s + 5 * a * a; d = min(d, ell(a, s, b, long * (k === 'thb' ? 1.05 : 1), wide * big * (1 - .25 * clamp(a / long, 0, 1)), .0011)); } return d; };
function gauntlet(x, y, z) { // black lacquer in lames, claws like a bird's
  const [u, s, v] = foreAt(x, y, z), [l, h, n] = palmAt(x, y, z), T = .045, k = floor((s - .072) / T), t = (s - .072) / T - k; let d = 9;
  if (s < .28) { const fl = .0046 + .0095 * ss(.13, .070, s) + .0026 * (1 - t) * ss(.05, .075, s), keel = .0024 * exp(-(((u - .001) / .0060) ** 2)) * (v < 0 ? 1 : 0); d = loft(LOWER, u, s, v) - fl - keel; d = smax(d, .072 - s, .0016); d = smax(d, s - .262, .0016); d = max(d, -max(loft(LOWER, u, s, v) - .0022 - .0085 * ss(.12, .070, s), s - .105)); }
  if (h > -.05) { const p = loft(PALM, l, h, n); let e = p - .0011; const back = smax(p - .0042 - .0012 * exp(-((l / .010) ** 2)), max(n + .0005, h - .086, -.012 - h), .0022); e = min(e, back); for (const q of KNUCKLE) { const c = palmAt(...mad(q.o, q.b, .0064)); e = min(e, ell(l - c[0], h - c[1], n - c[2], .0098, .0125, .0058)); } d = min(d, e); }
  for (const f in PH) { const F = PH[f], far = Math.hypot(x - F.c[0], y - F.c[1], z - F.c[2]) - F.r - .045; if (far > max(d, 0) + .006) { d = min(d, far + .004); continue; } let g = 9; F.forEach((p, i) => { const a = mad(p.o, p.d, -.0022), e = mad(p.o, p.d, p.l * .985), r0 = p.ra + (i ? .0040 : .0034), r1 = p.rb + .0012; g = min(g, smin(rod(x, y, z, ...a, ...e, r0, r1), rod(x, y, z, ...mad(a, p.b, r0 * .92), ...mad(e, p.b, r1 * .94), .0017, .0011), .0035)); });
    const q = PH[f][2], c0 = mad(q.e, q.d, -.004), c1 = mad(mad(q.e, q.d, .0125), q.b, .0010), c2 = mad(mad(q.e, q.d, .0250), q.b, -.0032), c3 = mad(mad(q.e, q.d, .0345), q.b, -.0105); g = min(g, smin(smin(rod(x, y, z, ...c0, ...c1, q.rb + .0030, .0036), rod(x, y, z, ...c1, ...c2, .0036, .0020), .003), rod(x, y, z, ...c2, ...c3, .0020, .0003), .002)); d = min(d, g); }
  return d;
}
function suit(X, y, z) { field(X, y, z); const x = abs(X); let a = pA; if (a < 9) { const s = foreAt(x, y, z)[1]; a = smax(a, s - (X > 0 ? .105 : CUFF), .003); } let t = smin(pT, pN, .035); t = smin(t, a, .042); t = smin(t, pL, .034) - .0036; return smax(smax(t, .30 - y, .004), y - 1.520, .004); }
function boot(X, y, z) {
  const x = abs(X); let f = loft(FOOT, x, -z, y) - .0030, s = loft(LEG, x, y, -z) - .0042 - .0050 * ss(.40, .470, y); s = smin(s, f, .026); s = smax(s, y - .462 - .012 * cos(Math.atan2(x - .097, z) * 1), .004); // the shaft ends higher behind
  let h = rod(x, y, z, .0955, .074, .041, .0955, -.002, .0300, .0225, .0118); h = smax(h, .0060 - z + .16 * y, .005); h = smax(h, -y, .0015); s = smin(s, h, .008); // the heel
  const sole = smax(loft(FOOT, x, -z, y + .0035) - .0036, y - (.0072 + .055 * ss(.085, -.01, -z)), .0015); return smax(min(s, sole), -y + .0005, .001);
}
function clasp(x, y, z) { // a quatrefoil with two leaves, holding the collar shut
  const c = [0, 1.562, COLLAR.z - lerp(COLLAR.r0 - .005, COLLAR.r1 - .0085, .64) - .0040], X = x, Y = y - c[1], Z = z - c[2]; let d = ell(X, Y, Z, .0034, .0034, .0030); for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const r = sqrt((X - a * .0056) ** 2 + (Y - b * .0056) ** 2); d = min(d, sqrt((r - .0040) ** 2 + Z * Z) - .0011); }
  for (const s of [1, -1]) { d = smin(d, rod(X, Y, Z, s * .009, 0, .0002, s * .0200, .0024, .0030, .0014, .0005), .002); d = smin(d, rod(X, Y, Z, s * .009, 0, .0002, s * .0195, -.0030, .0030, .0012, .0005), .002); } return d;
}

// ------------------------------------------------------------------------------------------------ what is worn: sheets laid around the body at a given height above it
const G3 = [0, 0, 0], gradOf = (f, p, e = .001) => { const [x, y, z] = p, a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e), k = .25 / e; G3[0] = (a - b - c + d) * k; G3[1] = (-a - b + c + d) * k; G3[2] = (-a + b - c + d) * k; return G3; };
/** move p along the slope of f until it lies `gap` above the surface */
const snap = (f, p, gap, n = 7) => { for (let i = 0; i < n; i++) { const d = f(...p) - gap; if (abs(d) < 5e-5) break; const g = gradOf(f, p), q = clamp(d, -.03, .03) / (g[0] * g[0] + g[1] * g[1] + g[2] * g[2] + 1e-9); p = [p[0] - g[0] * q, p[1] - g[1] * q, p[2] - g[2] * q]; } return p; };
const mesh = () => ({ P: [], N: [], U: [], T: [], W: [], M: [], F: [] }); // position, normal, metres on the cloth, triangles, weights, material, part
/** a grid of points as a skin. two: both faces. flip: the outside is on the other side */
function grid(nu, nv, at, { closed = false, two = false, flip = false, uv, mat, w }) {
  const Q = [], M = mesh(), m = nu + 1, k = nv + 1; for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) Q.push(closed && i === nu ? Q[j] : at(i / nu, j / nv)); const id = (i, j) => i * k + j, N = Q.map((_, q) => { const i = floor(q / k), j = q % k, a = Q[id(i < nu ? i + 1 : closed ? 1 : nu, j)], b = Q[id(i > 0 ? i - 1 : closed ? nu - 1 : 0, j)], c = Q[id(i, min(j + 1, nv))], d = Q[id(i, max(j - 1, 0))]; return unit(cross(sub3(a, b), sub3(c, d))).map(v => flip ? -v : v); });
  for (const s of two ? [1, -1] : [1]) { const o = M.P.length / 3; Q.forEach((p, q) => { M.P.push(...mad(p, N[q], two ? s * .0004 : 0)); M.N.push(...N[q].map(v => v * s)); M.U.push(...(uv ? uv(floor(q / k) / nu, (q % k) / nv) : [0, 0])); const W = new Float32Array(NB); w(...p, W); M.W.push(W); M.M.push(mat); }); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + id(i, j), b = o + id(i + 1, j), c = b + 1, d = a + 1; if ((s > 0) !== flip) M.T.push(a, b, c, a, c, d); else M.T.push(a, c, b, a, d, c); } } return M;
}
const TAU = 2 * PI, torso = (x, y, z) => { field(x, y, z); return smin(pT, pN, .035) - .0036; };
const around = (phi, r, y, z0 = .010) => [sin(phi) * r, y, z0 + cos(phi) * r]; // phi 0: the middle of the back
/** belts and frills lie level: the point at height y, straight out from the spine, `gap` off the body */
const belt = (phi, y, gap) => { let a = .02, b = .30; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (torso(...around(phi, m, y)) > gap) b = m; else a = m; } return around(phi, (a + b) / 2, y); };
/** mail: laid around neck and shoulders like a hood let down. s 0 at the neck, 1 at the rim */
const mailRim = phi => { const c = cos(phi), q = sin(phi) ** 2; return [.228 * sin(phi), c > 0 ? lerp(1.330, 1.404, pow(q, .55)) : lerp(1.228, 1.404, pow(q, .40)), .016 + (c > 0 ? .108 : .118) * c]; };
/** what the mail lies on: the breast filled up to one calm form */
const DRAPE = loftOf([[1.150, 0, .000, .098, .098, .086, .062], [1.240, 0, .000, .116, .116, .101, .076], [1.320, 0, .000, .127, .127, .1065, .087], [1.390, 0, .000, .134, .134, .1070, .093], [1.440, 0, -.006, .128, .128, .0920, .089], [1.490, 0, -.016, .100, .100, .0660, .070]]); // a curtain does not go in again below the breast: it hangs
const under = (x, y, z) => { let d = suit(x, y, z); if (y > 1.13 && y < 1.51) d = smin(d, loft(DRAPE, x, y, -z), .030); return d; };
const mailAt = (u, s) => { const phi = (u * 2 - 1) * PI, e = mailRim(phi), n = [sin(phi) * .0575, 1.548 + .006 * cos(phi), COLLAR.z + cos(phi) * .0575], k = min(s * 1.04, 1), up = sin(PI * pow(k, .8)) * (.018 + .010 * sin(phi) ** 2); const p = [lerp(n[0], e[0], pow(k, .92)), lerp(n[1], e[1], pow(k, 1.25)) + up, lerp(n[2], e[2], pow(k, .92))];
  const roll = (c, w, a) => a * exp(-(((k - c) / w) ** 2)), g = .0078 + roll(.070, .042, .0110 + .0040 * cos(phi + .5)) + roll(.185, .046, .0095 - .0050 * cos(phi - .5)) + roll(.310, .050, .0060 - .0058 * cos(phi + .35)) + roll(.45, .055, .0036 * max(0, -cos(phi - .3))) + (.0050 * sin(phi * 7 + 1.1 + 1.6 * k) + .0030 * sin(phi * 13 + .4 - 2 * k) + .0040 * max(0, sin(phi * 4 - .6)) ** 2) * ss(.32, .92, k); return snap(under, p, s > .975 ? .0006 : g * ss(-.02, .02, k)); };
const sashAt = (u, v) => { const phi = (u * 2 - 1) * PI, c = cos(phi), y = lerp(1.014 + .010 * c, 1.168 + .012 * c, v), f = .0118 + .0022 * cos(TAU * (v * 3.6 + .10 * sin(phi * 2 + .6))) + .0012 * cos(TAU * (v * 8.3 - .16 * sin(phi * 3))); return belt(phi, y, v < .001 || v > .999 ? .0012 : f * (1 - .35 * pow(abs(2 * v - 1), 5))); };
const cordAt = r => (u, v) => { const phi = (u * 2 - 1) * PI, c = belt(phi, 1.090 + .010 * cos(phi), .0148), g = unit([...gradOf(torso, c)]), a = v * TAU, tw = 1 + .16 * cos(3 * a + u * 520); return [c[0] + g[0] * cos(a) * r * tw, c[1] + g[1] * cos(a) * r * tw + sin(a) * r * tw, c[2] + g[2] * cos(a) * r * tw]; };
/** a narrow frill along the rim of the mail */
const ruffleAt = (seed, n) => (u, v) => { const phi = (u * 2 - 1) * PI, wv = cos(n * phi + 1.7 * sin(phi * 3 + seed) + seed), y = mailRim(phi)[1] + .003 - v * .027; let a = .02, b = .30; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (under(...around(phi, m, y)) > .0050 + v * (.0050 + .0058 * wv) * (1 - .75 * ss(.55, .95, abs(sin(phi))))) b = m; else a = m; } const p = around(phi, (a + b) / 2, y); p[1] += v * .0035 * sin(n * phi + seed + 1.7 * sin(phi * 3 + seed)); return p; };
/** metres from the neck, along the mail: its rings are all of one size */
const RUN = new Map(), mailRun = (u, v) => { const k = u.toFixed(4); if (!RUN.has(k)) { const L = [0]; let a = mailAt(u, 0); for (let i = 1; i <= 24; i++) { const b = mailAt(u, i / 24); L.push(L[i - 1] + Math.hypot(...sub3(b, a))); a = b; } RUN.set(k, L); } const L = RUN.get(k), x = v * 24, i = min(23, floor(x)); return lerp(L[i], L[i + 1], x - i); };
const collarAt = (u, v) => { const phi = (u * 2 - 1) * PI, th = .0013, c = cos(phi), H = COLLAR.y1 - COLLAR.y0, q = v < .44 ? [v / .44, 1] : v < .56 ? [1, cos(PI * (v - .44) / .12)] : [1 - (v - .56) / .44, -1], rim = v > .44 && v < .56 ? sin(PI * (v - .44) / .12) : 0, y = COLLAR.y0 + H * q[0] + rim * th * 1.5 + .005 * c * q[0], r = lerp(COLLAR.r0 - .005, COLLAR.r1 - .0085, q[0]) - .0018 + q[1] * th * (1 + .8 * ss(.9, 1, q[0])); return [sin(phi) * r * (1 - .05 * abs(c)), y, COLLAR.z + c * r]; };
/** a loop of the bow behind: a folded band, pinched at the knot. t runs out and back again */
const KNOT = [0, 1.045, .150], loopAt = (sd, big, dy, dz = 0) => (t, v) => { const a = t * TAU, out = (1 - cos(a)) / 2, w = 2 * v - 1, x = .212 * big * pow(out, .80), h = lerp(.0120, .066 * big, ss(0, .50, out)) * (1 - .20 * ss(.72, 1, out)), z = .040 * sin(a) * (1 - .35 * out) - .034 * out * out; return [sd * (x + .008) - sd * .010 * w * w * out, KNOT[1] + dy * out - .062 * big * out * out + w * h * (1 - .20 * sin(a)) + .0045 * sin(w * 5 + a * 2) * out, KNOT[2] + dz + z + .013 * (1 - w * w) * out + .0052 * cos(w * 9 + a) * out + .0035 * cos(w * 17 - a * 2) * ss(0, .6, out) * (1 - .4 * out)]; };
const knotAt = (u, v) => { const a = u * TAU, b = (v - .5) * PI; return [KNOT[0] + .0265 * cos(b) * sin(a) * (1 + .10 * cos(5 * a)), KNOT[1] + .0330 * sin(b), KNOT[2] + .012 + .0230 * cos(b) * cos(a) * (1 + .10 * cos(5 * a))]; };
/** the gold cord round the knot, twice */
const tieAt = y => (u, v) => { const a = u * TAU, b = v * TAU, k = cos(Math.asin(clamp(y / .0330, -1, 1))), tw = 1 + .16 * cos(3 * b + u * 90), r = .0034 * tw; return [KNOT[0] + (.0265 * k * (1 + .10 * cos(5 * a)) + .002 + r * cos(b)) * sin(a), KNOT[1] + y + .10 * .0265 * sin(a) + r * sin(b), KNOT[2] + .012 + (.0230 * k * (1 + .10 * cos(5 * a)) + .002 + r * cos(b)) * cos(a)]; };
function eyeball(sg, nu, nv) { return grid(nu, nv, (u, v) => { const s = sin((u - .5) * 3.0), a = (v - .5) * 2.4 - .12, q = sqrt(1 - s * s), p = fromEye(s * EYE.ball[0], q * EYE.ball[1] * cos(a), q * EYE.ball[1] * sin(a)); p[0] *= sg; return fromFace(p); }, { mat: MAT.EYE, flip: sg > 0, w: only(['head', 1]) }); }
/** lashes grow forward from the edge of the lids, hang a little and curl up at the end; towards the outer corner they get longer and sweep out. they stand in small tufts. uv.x: 1 = upper, .5 = lower */
function lashes(sg) {
  const M = mesh(), W = new Float32Array(NB); W[B.head] = 1; const put = (s, tip, phi, up, len, wide) => { const o = M.P.length / 3, n = up ? 4 : 2, q = sqrt(max(0, 1 - (s / EYE.rx) ** 2)), r0 = EYE.r * .975 * q, a = [s, cos(phi) * r0, sin(phi) * r0]; for (let i = 0; i <= n; i++) { const t = i / n, w = wide * (1 - t * .9); for (const e of [-1, 1]) { const p = fromEye(a[0] + (tip - s) * t * (1.2 - .2 * t) + e * w, a[1] + len * t * (.95 - .15 * t), a[2] + len * (up ? -.16 * t + .52 * t * t : -.30 * t - .10 * t * t)); p[0] *= sg; M.P.push(...fromFace(p)); M.N.push(EYE.f[0] * sg, EYE.f[1], -EYE.f[2]); M.U.push(up ? 1 : .5, t); M.W.push(W); M.M.push(MAT.LASH); } } for (let i = 0; i < n; i++) { const b = o + i * 2; M.T.push(b, b + 1, b + 3, b, b + 3, b + 2); } };
  const N = 57; for (let i = 0; i < N; i++) { const u = (i + .5) / N * 2 - 1, j = sin(i * 12.9) * .5, c = ((floor(i / 3) * 3 + 1.5) / N) * 2 - 1, s = u * EYE.half * .985, len = (.42 + .60 * ss(-.7, .75, u)) * (1 + .30 * j) * (1 - .35 * ss(.93, 1, abs(u))); put(s, lerp(s, c * EYE.half * .985, .55) + len * (-.10 + .95 * ss(-.5, 1, u)), lidEdges(s)[0] + .015, true, len, .032 + .008 * j); }
  for (let i = 0; i < 9; i++) { const u = .12 + .82 * (i + .5) / 9, s = u * EYE.half * .95, len = .20 * (1 + .4 * sin(i * 7.7)) * (.5 + .7 * u); put(s, s + len * u * 1.1, lidEdges(s)[1] - .01, false, len, .012); } return M;
}

// ------------------------------------------------------------------------------------------------ parts: field, box, cell, triangles (rich, light), material, weights
const mirror = f => (x, y, z) => f(-x, y, z), rigid = {}; // plates of the gauntlet follow one bone each
const plates = (x, y, z, w) => { w.fill(0); const [, s] = foreAt(x, y, z), [, h] = palmAt(x, y, z); let best = .0125, b = null; for (const f in PH) PH[f].forEach((p, i) => { const e = i === 2 ? mad(mad(p.e, p.d, .030), p.b, -.005) : p.e, d = rod(x, y, z, ...p.o, ...e, .001, .001); if (d < best) { best = d; b = (f === 'pky' ? 'rng' : f) + (i ? 2 : 1) + 'R'; } }); if (b && h > .070 || b?.startsWith('thb') && best < .0098) { w[B[b]] = 1; return; } const k = ss(.236, .258, s); w[B.foreR] = 1 - k; w[B.handR] = k; };
const headW = (x, y, z, w) => { weights(x, y, z, w); const k = max(ss(.018, .034, -z) * ss(1.622, 1.632, y), ss(1.70, 1.72, y)); for (let i = 0; i < NB; i++) w[i] *= 1 - k; w[B.head] += k; };
const FORMS = [
  { name: 'head', mat: MAT.SKIN, f: headSkin, lo: [-.078, 1.505, -.115], hi: [.078, 1.872, .118], h: .00115, slack: 4, coarse: 1.1, tri: [12500, 4600], w: headW, dense: (x, y, z) => z > -.02 || y > 1.775 ? (abs(x) > .050 && y > 1.672 && y < 1.752 && z < .040 ? 1.1 : .12) : 1 + 9 * exp(-(((y - 1.729) / .013) ** 2)) + 6 * exp(-(((y - 1.678) / .016) ** 2) - (x / .024) ** 2) },
  { name: 'handL', mat: MAT.SKIN, f: mirror(bareHand), lo: [-.655, .800, -.125], hi: [-.325, 1.265, .06], h: .00125, tri: [6000, 700], w: weights, dense: (x, y) => y < 1.05 ? 3 : 1 },
  { name: 'nails', mat: MAT.NAIL, f: mirror(nail(.0125, .0040)), lo: [-.655, .800, -.125], hi: [-.45, 1.03, .03], h: .00062, tri: [800, 80], w: weights },
  { name: 'gauntlet', mat: MAT.LACQUER, f: gauntlet, lo: [.36, .755, -.135], hi: [.67, 1.215, .06], h: .00120, tri: [7600, 900], w: plates, uv: (x, y, z) => { let best = .0135, u = null; for (const f in PH) PH[f].forEach(p => { const d = rod(x, y, z, ...p.o, ...p.e, .001, .001); if (d < best) { best = d; u = [dot(sub3([x, y, z], p.o), p.d) + .0022, .5]; } }); const [, s] = foreAt(x, y, z); if (u && palmAt(x, y, z)[1] > .068) return u; return s < .262 ? [((s - .072) / .045 - floor(max((s - .072) / .045, 0))) * .045 + .0, 1] : [.02, 1.5]; } },
  { name: 'suit', mat: MAT.SUIT, f: suit, lo: [-.55, .295, -.135], hi: [.40, 1.556, .150], h: .0042, tri: [4600, 1900], w: weights, dense: (x, y) => 1 + 2 * exp(-(((y - .53) / .06) ** 2)) + 1.5 * ss(1.14, 1.2, y) * ss(1.44, 1.38, y) },
  { name: 'boots', mat: MAT.BOOT, f: boot, lo: [-.150, -.002, -.215], hi: [.150, .482, .085], h: .0021, tri: [4800, 900], w: weights, dense: (x, y) => 1 + 2.5 * ss(.2, .1, y) },
  { name: 'clasp', mat: MAT.GOLD, f: clasp, lo: [-.026, 1.545, -.050], hi: [.026, 1.579, -.022], h: .00050, tri: [800, 60], w: only(['neck', .55], ['chest', .45]) },
];
const collarW = (x, y, z, w) => { const k = .85 * ss(COLLAR.y0, COLLAR.y1, y); w.fill(0); w[B.neck] = k; w[B.chest] = 1 - k; };
const mailW = (x, y, z, w) => { weights(x, y, z, w); const k = .5 * ss(1.52, 1.575, y) * ss(.12, .07, Math.hypot(x, z - .02)); for (let i = 0; i < NB; i++) w[i] *= 1 - k; w[B.neck] += k; };
const WORN = d => { const n = (a, b) => d ? a : b, S = []; const put = (name, M) => { if (M) S.push({ name, M }); };
  put('collar', grid(n(60, 24), n(10, 6), collarAt, { closed: true, flip: false, mat: MAT.COLLAR, w: collarW, uv: (u, v) => [u * .42, v * .24] }));
  put('mail', grid(n(100, 36), n(22, 8), mailAt, { closed: true, flip: true, mat: MAT.MAIL, w: mailW, uv: (u, v) => [u, mailRun(u, v)] }));
  put('ruffle', grid(n(160, 48), n(3, 1), ruffleAt(1, 38), { closed: true, two: true, flip: true, mat: MAT.RUFFLE, w: mailW, uv: (u, v) => [u * .92, v * .027] }));
  put('sash', grid(n(76, 30), n(14, 4), sashAt, { closed: true, flip: false, mat: MAT.SILK, w: trunk, uv: (u, v) => [u * .80, v * .155] }));
  if (d) put('cord', grid(96, 6, cordAt(.0034), { closed: true, flip: false, mat: MAT.GOLD, w: trunk, uv: (u, v) => [u * .8, v * .02] }));
  const bow = only(['pelvis', .75], ['spine', .25]); for (const sd of [1, -1]) { put('loop' + sd, grid(n(28, 11), n(10, 3), loopAt(sd, 1, .016), { two: true, flip: sd < 0, mat: MAT.SILK, w: bow, uv: (u, v) => [u * .48, v * .13] })); if (d) put('loopb' + sd, grid(26, 8, loopAt(sd, .76, -.050, .010), { two: true, flip: sd < 0, mat: MAT.SILK, w: bow, uv: (u, v) => [u * .36, v * .10] })); }
  if (d) for (const y of [-.007, .006]) put('tie' + y, grid(30, 6, tieAt(y), { closed: true, flip: false, mat: MAT.GOLD, w: bow, uv: (u, v) => [u * .1, v * .02] }));
  put('knot', grid(n(26, 10), n(12, 5), knotAt, { closed: true, flip: false, mat: MAT.SILK, w: bow, uv: (u, v) => [v * .06, u * .1] }));
  for (const sg of [1, -1]) { put('eye' + sg, eyeball(sg, n(20, 10), n(16, 8))); if (d) put('lash' + sg, lashes(sg)); } return S; };

const pick = arg('only') && arg('only') !== true ? arg('only').split(',') : null, want = n => !pick || pick.some(p => n.startsWith(p));
function sculpt(li) { // one mesh of everything; li 0 rich, 1 light
  const M = mesh(), join = (Q, name) => { const o = M.P.length / 3, f = M.F.length ? M.F[M.F.length - 1] + 1 : 0; for (const k of ['P', 'N', 'U', 'W', 'M']) for (const v of Q[k]) M[k].push(v); for (const t of Q.T) M.T.push(t + o); for (let i = 0; i < Q.P.length / 3; i++) M.F.push(f); if (!li) say(`${name.padEnd(9)} ${Q.T.length / 3} triangles`); };
  for (const F of FORMS) { if (!want(F.name)) continue; const k = li ? F.coarse || 2.2 : 1, m = decimate(meshField(F.f, F.lo, F.hi, F.h * k, { slack: F.slack || 2 }), F.tri[li], F.dense), Q = mesh(), n = m.P.length / 3; Q.P = Array.from(m.P); Q.T = Array.from(m.I); for (let i = 0; i < n; i++) { const p = [m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]], W = new Float32Array(NB); Q.N.push(...unit([...gradOf(F.f, p, F.h * .45)])); F.w(...p, W); Q.W.push(W); Q.M.push(F.mat); Q.U.push(...(F.uv ? F.uv(...p) : [0, 0])); } join(Q, F.name); }
  for (const { name, M: Q } of WORN(!li)) if (want(name)) join(Q, name); return M;
}
/** triangles nobody can see (body under clothes) go. what is left keeps its share of sky */
function lit(M, occ, drop) { const A = bakeAO({ P: M.P, N: Float32Array.from(M.N) }, { P: occ.P, I: occ.T }, { rays: 56, far: .075, eps: .0012 }); M.A = Array.from(A, v => clamp(v * 1.12, 0, 1)); if (drop) { const T = []; for (let t = 0; t < M.T.length; t += 3) { const v = [M.T[t], M.T[t + 1], M.T[t + 2]], m = M.M[v[0]]; if ((m === MAT.SUIT || m === MAT.SKIN) && M.P[v[0] * 3 + 1] > .9 && M.P[v[0] * 3 + 1] < 1.60 && max(...v.map(q => A[q])) < .045) continue; T.push(...v); } say(`${(M.T.length - T.length) / 3} hidden triangles dropped`); M.T = T; } }

// ------------------------------------------------------------------------------------------------ bake
const hi = sculpt(0); say(`rich: ${hi.P.length / 3} vertices, ${hi.T.length / 3} triangles`); lit(hi, hi, true);
if (!fast) {
  const lo = sculpt(1); lit(lo, lo, true); say(`light: ${lo.T.length / 3} triangles`); const limb = (x, y, z) => { field(x, y, z); return { pT, pA, pL, pH, pN }; }; const planes = cutAll(hi, limb), H = finish(hi, null); cutAll(lo, limb, planes); const L = finish(lo, H.ids); say(`${H.shards.length} shards`);
  const chunks = []; let at = 0; const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = at; chunks.push(b); at += b.length; const p = (4 - at % 4) % 4; if (p) { chunks.push(Buffer.alloc(p)); at += p; } return o; };
  const pack = ({ M, D, v, sh, T, n: nn, inr }) => { const n = v.length, pos = new Int16Array(n * 4), nor = new Int16Array(n * 4), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), uv = new Uint16Array(n * 2), ms = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const a = v[i], N = nn ? nn[i] : [M.N[a * 3], M.N[a * 3 + 1], M.N[a * 3 + 2]], ins = inr?.[i] ? .0045 : 0; for (let k = 0; k < 3; k++) { pos[i * 4 + k] = Math.round((M.P[a * 3 + k] - M.N[a * 3 + k] * ins - (k === 1 ? .93 : 0)) * 32767); nor[i * 4 + k] = Math.round(clamp(N[k], -1, 1) * 32767); } nor[i * 4 + 3] = Math.round(M.A[a] * 32767); pos[i * 4 + 3] = nn ? 32767 : 0;
      const w = [...M.W[a]].map((q, b) => [q, b]).sort((p, q) => q[0] - p[0]).slice(0, 4), s = w.reduce((p, q) => p + q[0], 0) || 1; let left = 255; for (let k = 3; k >= 0; k--) { bi[i * 4 + k] = w[k][1]; const q = k ? Math.round(w[k][0] / s * 255) : left; bw[i * 4 + k] = q; left -= q; } uv[i * 2] = Math.round(clamp(M.U[a * 2] / 2, 0, 1) * 65535); uv[i * 2 + 1] = Math.round(clamp(M.U[a * 2 + 1] / 2, 0, 1) * 65535); ms[i * 4] = sh[i]; ms[i * 4 + 1] = Math.round(min(D[a] / .03, 1) * 255); ms[i * 4 + 2] = Math.round(clamp(Math.hypot(M.P[a * 3] - HEART[0], M.P[a * 3 + 1] - HEART[1], M.P[a * 3 + 2] - HEART[2]) / 1.6, 0, 1) * 255); ms[i * 4 + 3] = M.M[a]; }
    const ix = n < 65536 ? Uint16Array.from(T) : Uint32Array.from(T); return { n, tris: T.length / 3, pos: put(pos), nor: put(nor), bi: put(bi), bw: put(bw), uv: put(uv), misc: put(ms), index: put(ix), wide: n >= 65536 }; };
  const headr = { hi: pack(H), lo: pack(L), walls: pack({ ...H.wall, M: hi, D: H.D }), shards: H.shards }, js = Buffer.from(JSON.stringify(headr).padEnd(Math.ceil(JSON.stringify(headr).length / 4) * 4)), size = Buffer.alloc(4); size.writeUInt32LE(js.length); const f = path.join(ROOT, 'public/mesh/pilgrim.bin'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.concat([size, js, ...chunks])); say(`${f}: ${(fs.statSync(f).size / 1024).toFixed(0)} KB, ${headr.hi.tris} + ${headr.lo.tris} triangles, ${headr.walls.tris} wall triangles`);
}

// ------------------------------------------------------------------------------------------------ clay
if (arg('clay')) {
  const C = { [MAT.SKIN]: [.78, .74, .70], [MAT.SUIT]: [.16, .16, .18], [MAT.MAIL]: [.50, .48, .42], [MAT.SILK]: [.42, .02, .03], [MAT.GOLD]: [.85, .55, .15], [MAT.LACQUER]: [.07, .07, .08], [MAT.BOOT]: [.06, .06, .06], [MAT.NAIL]: [.02, .02, .03], [MAT.EYE]: [.85, .85, .85], [MAT.LASH]: [.01, .01, .01], [MAT.COLLAR]: [.12, .12, .14], [MAT.RUFFLE]: [.20, .20, .23] };
  const pal = hi.M.flatMap((m, i) => { let c = C[m]; if (m === MAT.EYE) { const [x, y, z] = toFace(hi.P[i * 3], hi.P[i * 3 + 1], hi.P[i * 3 + 2]), q = Math.hypot(abs(x) - 3.25, y + .02, (z - 8.4) * .3); if (q < .92) c = [.03, .02, .02]; } return c; }), K = 100, M = { P: hi.P.map(v => v * K), N: hi.N, I: hi.T, ao: hi.A, col: pal };
  const V = { front: [[0, 1.0, -6], [0, .93, 0], 18.5], back: [[0, 1.2, 6], [0, .93, 0], 18.5], side: [[-6, 1.0, 0], [0, .93, 0], 18.5], three: [[-3.6, 1.35, -4.7], [0, .93, 0], 18.5], face: [[0, 1.725, -1], [0, 1.722, 0], 15], face3: [[-.62, 1.74, -.80], [0, 1.718, -.02], 15], faceS: [[-1, 1.725, 0], [0, 1.718, -.03], 16], eye: [[-.10, 1.735, -.6], [-.027, 1.728, -.07], 6], bust: [[-.7, 1.66, -1.7], [0, 1.45, 0], 19], bustB: [[.7, 1.75, 1.7], [0, 1.38, 0], 21], handL: [[-1.1, 1.05, -.75], [-.545, .955, -.03], 15], handLb: [[-1.25, 1.10, .55], [-.545, .955, -.03], 15], claw: [[1.15, 1.10, -.75], [.545, .965, -.03], 19], claw2: [[1.15, 1.0, .75], [.545, .965, -.03], 19], boot: [[-.95, .45, -.75], [-.07, .20, -.05], 27], boot2: [[-1.1, .2, .1], [-.07, .20, -.05], 27] };
  const sel = arg('view') && arg('view') !== true ? arg('view').split(',') : ['front', 'three', 'side', 'back', 'face', 'face3', 'bust', 'bustB']; const shots = sel.map(k => shade(M, { eye: V[k][0].map(v => v * K), at: V[k][1].map(v => v * K), fov: V[k][2], w: 400, h: 520, sun: [-.75, .75, -.65], key: 2.1, amb: .5 })); contact(path.resolve(arg('clay')), shots, Math.min(4, shots.length)); say('clay → ' + arg('clay'));
}
