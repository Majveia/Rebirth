// The Face. One serene head for the whole universe: asleep in the sea of Nox, buried as a king in Aurum.
// Units: centimetres of a real head. y = 0 at the eyes, z forward, symmetric in x. The sculpture is drawn, not blobbed:
// a loft (silhouette + profile + sections), over which the front is a relief: a T-shaped plateau (forehead running into the nose) with one
// crisp line around it, the brow-nose line; sockets, cheeks and muzzle lie below it. Lids, nostrils, ears and hair are true solids.
import { curve, path2, smin, smax, ell, sstep, lerp, clamp, bump, RAD } from './lib.mjs';
const abs = Math.abs, exp = Math.exp, sqrt = Math.sqrt, pow = Math.pow, sq = x => x * x;

const A = curve([[-12.2, .6], [-11.6, 2.0], [-10.8, 3.35], [-10, 4.2], [-8.9, 4.95], [-7, 5.82], [-5, 6.6], [-2.5, 7.2], [0, 7.45], [2.6, 7.55], [5, 7.5], [7, 7.05], [9, 6.1], [10.4, 4.9]]); // half width
const PZ = curve([[-12, 6.6], [-11.4, 7.9], [-10.9, 8.75], [-10.1, 9.28], [-9, 9.32], [-8, 9.55], [-7, 9.72], [-6.2, 9.76], [-5, 9.62], [-4, 9.45], [-2, 9.3], [0, 9.38], [1.5, 9.56], [2.6, 9.6], [3.5, 9.52], [5, 9.22], [6, 8.95], [7.6, 8.2], [9, 7.1], [10.4, 5.4]]); // profile without nose and lips
const NX = curve([[-12, 2], [-9, 2.05], [-7, 2.15], [-5, 2.25], [-3, 2.35], [0, 2.42], [2, 2.45], [5, 2.35], [9, 2.1]]), Z0 = curve([[-12, 5.6], [-11.3, 5], [-10.3, 3.7], [-9, 2.3], [-7, 1], [-5, .3], [-3, 0], [12, 0]]), ZB = curve([[-12, 1.5], [-9, 3], [-6, 4], [-3, 6], [0, 8], [4, 9.6]]);
const loft = (ax, y, z) => { const a = A(y), z0 = Z0(y), dz = z - z0, c = dz > 0 ? PZ(y) - z0 : ZB(y), n = NX(y), q = pow(pow(ax / a, n) + pow(abs(dz) / c, n), 1 / n), l = sqrt(ax * ax + dz * dz); return q < .02 ? -Math.min(a, c) : l * (1 - 1 / q); };
const mask = (ax, y) => { const a = A(y), z0 = Z0(y), n = NX(y), u = Math.min(ax / a, .985); return z0 + (PZ(y) - z0) * pow(1 - pow(u, n), 1 / n); };

// the brow-nose line, from the temple over the eye and down to the foot of the nose: sockets on its left (positive)
const LINE = path2([[8.4, -.9], [7.4, .45], [6.35, 1.75], [5.25, 2.62], [4.2, 3.02], [3.3, 3.0], [2.45, 2.66], [1.64, 2.05], [1.06, 1.3], [.74, .5], [.60, -.4], [.57, -1.4], [.63, -2.4], [.74, -3.3], [.78, -4.1], [.58, -4.8], [0, -5.1], [-.8, -5.1]], 5);
const DORSUM = curve([[-5.6, 9.75], [-5.05, 10.1], [-4.7, 10.7], [-4.3, 11.15], [-3.8, 11.45], [-3.4, 11.5], [-2.8, 11.34], [-2, 10.96], [-1, 10.4], [0, 9.92], [.8, 9.66], [1.6, 9.57], [2.6, 9.6]]);
const SOCKET = curve([[-3.7, 0], [-2.6, .10], [-1.4, .40], [0, .82], [1, .96], [2, .98], [3.2, .86], [4.2, .6]]), SIDE = curve([[0, 1.1], [1.6, 1.22], [2.6, 1.04], [3.6, 1], [4.8, .84], [5.8, .55], [6.6, .2], [7.3, 0]]);
export const MOUTH = { y: -7.0, half: 2.45 };
const lipLine = t => MOUTH.y - .05 * (1 - Math.min(1, sq(t * 1.6))) - .07 * exp(-sq(t / .17)) + .30 * pow(t, 3);
function lips(ax, y) {
  const w = MOUTH.half, t = ax / w; if (y > -4.9 || y < -9.4 || t > 1.7) return 0; const s = Math.min(t, 1), e = pow(1 - pow(s, 2.3), .72), yM = lipLine(s), yU = yM + (1.22 * pow(1 - pow(s, 1.9), .85) + .02) * (1 - .17 * exp(-sq(ax / .3))), yL = yM - 1.42 * pow(1 - pow(s, 2.5), .8) - .02; let h = 0;
  if (t < 1) { if (y >= yM) { const v = (y - yM) / (yU - yM), H = .86 * e; h = v < .46 ? H * sqrt(1 - sq(1 - v / .46)) : v < 1 ? H * (1 - .40 * pow((v - .46) / .54, 1.7)) : H * .60 * exp(-(y - yU) / .62); h += .07 * e * exp(-sq((y - yU) / .07)); } else { const v = (yM - y) / (yM - yL), H = .76 * e; h = v < .5 ? H * sqrt(1 - sq(1 - v / .5)) : v < 1 ? H * (1 - .70 * sq((v - .5) / .5)) : H * .30 * exp(-(yL - y) / .3); h += .03 * e * exp(-sq((y - yL) / .08)); } h -= .10 * e * exp(-sq((y - yM) / .05)); }
  const cy = lipLine(1); return h - .17 * bump(ax, y, w + .04, cy, .42, .34) + .15 * bump(ax, y, w + .8, cy + .1, .7, 1.0);
}
function relief(ax, y, age = 0) { // desired front surface minus the loft. age 0..1: deeper folds, hollower cheeks, a stronger bridge
  const m = mask(ax, y), dk = LINE(ax, y), nose = sstep(2.7, .5, y);
  let up = lerp(m, DORSUM(y) + .20 * age * exp(-sq((y + 1.1) / 1.05)) - sq(ax / .6) * .20, nose * sstep(2.4, 1.2, ax)) + .10 * exp(-sq((dk + .45) / .5)) * sstep(.8, 2.2, y);
  let lo = m - SOCKET(y) * SIDE(ax) + .26 * bump(ax, y, 4.9, -2.3, 2.0, 1.6) + .22 * bump(ax, y, 4.1, -5.2, 1.9, 1.7) - .10 * bump(ax, y, 6.3, 3.9, 1.3, 1.6);
  { const x0 = 1.95, y0 = -3.9, x1 = 3.2, y1 = -6.7, t = clamp(((ax - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (sq(x1 - x0) + sq(y1 - y0))), dd = sq(ax - lerp(x0, x1, t)) + sq(y - lerp(y0, y1, t)); lo -= (.15 + .15 * age) * exp(-dd / sq(.55 - .1 * age)) * (1 - .5 * t); if (age) { const u = clamp((ax - 1.7) / 2.6), e = y + 1.55 + .85 * u; lo -= age * (.15 * exp(-sq(e / .34)) * sstep(1.3, 1.9, ax) * sstep(5.2, 4, ax) + .34 * bump(ax, y, 5.0, -5.6, 1.5, 2.3)); } }
  lo += lips(ax, y) * (1 - .12 * age) + .46 * bump(ax, y, 0, -10.1, 1.95, 1.15) - .24 * bump(ax, y, 0, -8.95, 1.9, .42);
  if (y < -4.9 && y > -6.6) { const k = sstep(-4.9, -5.3, y) * sstep(-6.35, -5.95, y); lo += k * (.035 * exp(-sq((ax - .46) / .2)) - .085 * exp(-sq(ax / .27))); }
  const w = y > .5 ? lerp(1.15, 1.2, sstep(.5, 2.3, y)) : y > -3.8 ? 1.15 : lerp(.5, 1.15, sstep(-4.7, -3.8, y)), s0 = Math.max(0, dk) / w, s = sqrt(s0 * s0 + .004) - .0632, c = s >= 1 ? 1 : 1 - sq(1 - s); let S = lerp(up, lo, c);
  const r = sqrt(ax * ax + sq(y - 4.15)); if (r < .8) S += r < .40 ? .10 * sqrt(1 - sq(r / .40)) : -.05 * exp(-sq((r - .5) / .06));
  return (S - m) * sstep(7.25, 6.2, ax);
}

// eyes: spheroids whose axis runs from corner to corner, so that lids can turn about it and the corners stay
export const EYE = (() => { const C = [3.2, .1, 7.05], a = [3.1, .46, -1.0], l = Math.hypot(...a), e = a.map(x => x / l), f0 = [-e[2] * e[0], -e[2] * e[1], 1 - e[2] * e[2]], m = Math.hypot(...f0), f = f0.map(x => x / m), u = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]]; return { C, e, f, u, rx: 2.15, r: 1.62, half: 1.93, lid: .20, ball: [1.90, 1.37], shut: -25, up: 16, low: -31, fold: 53, foot: -62 }; })();
const E = EYE, gOpen = s => pow(Math.max(0, 1 - sq(s / E.half)), .8);
/** move a point with the lids: o = 1 as modelled (open), 0 = shut. Returns the turn in radians. The shader does the same */
export function lidTurn(s, rho, phi, fwd, o) { if (fwd < 0 || rho > 2.3 || abs(s) > E.rx) return 0; const g = gOpen(s), c = E.shut * RAD, hi = c + (E.up * RAD - c) * g, lo = c + (E.low * RAD - c) * g, F = E.fold * RAD, B = E.foot * RAD, w = sstep(2.3, 1.85, rho); if (phi > F || phi < B) return 0; const mid = (hi + lo) / 2; if (phi > mid) { const h1 = c + (hi - c) * o - .035 * (1 - o), k = (F - Math.max(phi, hi)) / (F - hi); return (h1 - hi) * k * w; } const l1 = c + (lo - c) * o, k = (Math.min(phi, lo) - B) / (lo - B); return (l1 - lo) * k * w; }
export const toEye = (ax, y, z) => { const x = ax - E.C[0], v = y - E.C[1], w = z - E.C[2]; return [x * E.e[0] + v * E.e[1] + w * E.e[2], x * E.f[0] + v * E.f[1] + w * E.f[2], x * E.u[0] + v * E.u[1] + w * E.u[2]]; };
function eye(d, ax, y, z) {
  const x = ax - E.C[0], v = y - E.C[1], w = z - E.C[2]; if (x * x + v * v + w * w > 12) return d; const s = x * E.e[0] + v * E.e[1] + w * E.e[2], fw = x * E.f[0] + v * E.f[1] + w * E.f[2], up = x * E.u[0] + v * E.u[1] + w * E.u[2], rho = sqrt(fw * fw + up * up), phi = Math.atan2(up, fw), g = gOpen(s), c = E.shut * RAD, hi = c + (E.up * RAD - c) * g, lo = c + (E.low * RAD - c) * g, wedge = rho * Math.max(phi - hi, lo - phi) + .16 * (1 - Math.min(1, g * 7));
  let o = ell(s, rho, 0, E.rx, E.r, 9); if (wedge > -.05) o -= .045 * exp(-sq((wedge - .05) / .09)) * Math.min(1, g * 2); o += .05 * exp(-sq((phi - E.fold * RAD) * rho / .075)) * g; d = smin(d, o, lerp(.95, .13, sstep(-50, -14, phi / RAD)) * lerp(1, .5, sstep(1.2, 1.9, abs(s))));
  const cav = Math.max(ell(s, rho, 0, E.rx - .2, E.r - E.lid, 9), -.15 - fw); d = smax(d, -cav, .02); return smax(d, -Math.max(wedge, .9 - rho, -fw), .17);
}

// ears: a leaf in its own plane, turned out from the head
const HELIX = path2([[.35, -.1], [-.35, .45], [-.62, 1.4], [-.35, 2.5], [.45, 3.25], [1.45, 3.15], [2.2, 2.35], [2.45, 1.1], [2.2, -.3], [1.75, -1.6], [1.4, -2.8], [1.28, -4.2], [1.12, -5.5], [.55, -6.3], [-.1, -5.9], [-.32, -4.6], [-.35, -3.2], [-.42, -1.9]], 4), ANTI = path2([[.72, -2.35], [1.28, -1.75], [1.5, -.7], [1.42, .4], [1.0, 1.25], [.35, 1.75]], 4), ANTI2 = path2([[1.3, .8], [1.45, 1.6], [1.2, 2.35]], 3), LEAF = HELIX.pts;
const inLeaf = (x, y) => { let c = false; for (let i = 0, j = LEAF.length - 1; i < LEAF.length; j = i++) { const a = LEAF[i], b = LEAF[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
function ear(ax, y, z) { const px = ax - 7.05, py = y + .75, pz = z + .55; if (px < -1.8 || px > 3.4 || py > 4.3 || py < -7.4 || pz > 2.2 || pz < -4) return 9; const ca = .906, sa = .423, u = -pz * ca + px * sa, w = px * ca + pz * sa, v = py, dh = abs(HELIX(u, v)), ti = HELIX.t, din = inLeaf(u, v) ? -dh : dh, rh = lerp(.40, .27, sstep(.45, .75, ti)) * lerp(.55, 1, sstep(0, .12, ti)), lift = .42 - .1 * v * .1;
  const lobe = sstep(-1.9, -3.4, v); let d = smax(din - .05, abs(w - .05 - .30 * lobe) - .26 - .10 * lobe, .15); d = smin(d, sqrt(dh * dh + sq(w - lift)) - rh, .16); d = smin(d, sqrt(sq(ANTI(u, v)) + sq(w - .34)) - .27, .22); d = smin(d, sqrt(sq(ANTI2(u, v)) + sq(w - .30)) - .22, .2); d = smin(d, ell(u + .28, v + .75, w - .42, .36, .52, .32), .2); d = smax(d, -ell(u - .42, v + .55, w - .55, .74, 1.05, .72), .16); return smax(d, -Math.max(ell(u - .45, v + 4.35, 0, .24, .78, 9), abs(w) - 1.2), .14); }

const skull = (ax, y, z) => ell(ax, y - 3.4, z + 1.0, 7.7, 8.1, 9.6);
export const hairline = (ax, y, z) => { const front = y - 7.05 + .93 * (8.75 - z) + .16 * ax, side = Math.max(y - 1.55 - .1 * z, (-2.2 - z) * .95 - .06 * (y + 2)); return smin(front, side, 2.4); };
/** the neck, a leaning column with three calm lines. Shared with whatever stands under it */
export const neck = (ax, y, z, r0 = 5) => { const r = r0 + .6 * sstep(-13, -19, y); return (sqrt(sq(ax / r) + sq((z + 1.9) / (r * 1.08))) - 1) * r + .13 * (exp(-sq((y + 13.6 - .03 * z) / .16)) + exp(-sq((y + 15.5 - .03 * z) / .16))); };
/** o.hair: 'waves' | 'crop' (close to the skull) | 'none' · o.bottom: cut below · o.neck: radius · o.age 0..1 · o.jaw: widening of the lower face · o.extra(d, ax, y, z, x): last word */
export function makeHead(o = {}) {
  const hair = o.hair !== 'none', bottom = o.bottom ?? -19, age = o.age || 0, jaw = o.jaw || 0; const skin0 = (ax, y, z) => { let d = smax(loft(ax, y, z), (y + 11.4) * -.94 + (z - 8.0) * -.34, 1.4); if (y > 9.4) d = smax(d, (y - 10.6), .8); return smin(d, skull(ax, y, z), 1.8); };
  const parts = (x, y, z) => { const ax = abs(x) / (1 + jaw * sstep(-1, -8.5, y)); let d; const front = z > Z0(y) + .4 && y > -12.4 && y < 8.5 && ax < 7.25; if (front) { d = smax(loft(ax, y, z - relief(ax, y, age)), (y + 11.4) * -.94 + (z - 8.0) * -.34, 1.0); d = smin(d, skull(ax, y, z), 1.8); } else d = skin0(ax, y, z);
    if (front && y < -1.6 && y > -6.2 && z > 7 && ax < 3) { const t = ell(ax, y + 3.62, z - 10.5, .84, .78, 1.18), zz = z - 9.7, w = ell(ax - .94 + zz * .22, y + 4.02 - zz * .06, zz, .50, .60, 1.05); d = smin(d, smin(t, w, .7), lerp(lerp(.7, .10, sstep(.7, 1.2, ax)), 1.2, sstep(-4.1, -3.35, y))); d = smax(d, -ell(ax - .46 + (z - 10.2) * .16, y + 4.74 + (z - 10.2) * .10, z - 10.15, .17, .30, .50), .14); }
    d = eye(d, ax, y, z); if (y < -3) d = smin(d, smax(neck(ax, y, z, o.neck), y + 4.6, 1.5), 1.0);
    d = smin(d, ear(ax, y, z), .3); return d; };
  const mane = (x, y, z) => { const ax = abs(x), R = hairline(ax, y, z); if (R < -.8) return 9; const s = ax * .75 - z * .62, wv = R + .30 * Math.sin(s * 1.05 + R * .25) + .07 * Math.sin(s * 2.4 + 1 + R * .6), ph = wv / .74, st = pow(abs(Math.sin(ph * Math.PI)), .5), fine = pow(abs(Math.sin(ph * 3 * Math.PI + .4)), .8), part = exp(-sq(ax / .22)); if (o.hair === 'crop') return smax(skin0(ax, y, z) - .26 - .11 * st, -R * .72, .07); const th = .40 + .85 * (1 - exp(-Math.max(R, 0) / 1.6)) + .24 * st + .045 * fine - .26 * part - .28; return smax(skin0(ax, y, z) - th, -R * .72, .10); };
  const f = (x, y, z) => { let d = parts(x, y, z); if (hair) { const m = mane(x, y, z); if (m < d + .05) d = smin(d, m, .05); } if (o.extra) d = o.extra(d, abs(x), y, z, x); return smax(d, bottom - y, .3); };
  f.lo = [-10.6, bottom - .4, -12.6]; f.hi = [10.6, 13.4, 12.6]; f.isHair = (x, y, z) => hair && mane(x, y, z) < parts(x, y, z); f.parts = parts; return f;
}
/** close the lids of a mesh { P, N } in place */
export function pose(M, o) { const { P, N } = M; for (let i = 0; i < P.length; i += 3) { const sg = P[i] < 0 ? -1 : 1, q = toEye(P[i] * sg, P[i + 1], P[i + 2]), rho = Math.hypot(q[1], q[2]), a = lidTurn(q[0], rho, Math.atan2(q[2], q[1]), q[1], o); if (!a) continue; const c = Math.cos(a), s = Math.sin(a), f = q[1] * c - q[2] * s, u = q[1] * s + q[2] * c; for (let k = 0; k < 3; k++) P[i + k] = (E.C[k] + q[0] * E.e[k] + f * E.f[k] + u * E.u[k]) * (k ? 1 : sg); if (N) { const n = [N[i] * sg, N[i + 1], N[i + 2]], ns = n[0] * E.e[0] + n[1] * E.e[1] + n[2] * E.e[2], nf = n[0] * E.f[0] + n[1] * E.f[1] + n[2] * E.f[2], nu = n[0] * E.u[0] + n[1] * E.u[1] + n[2] * E.u[2], F = nf * c - nu * s, U = nf * s + nu * c; for (let k = 0; k < 3; k++) N[i + k] = (ns * E.e[k] + F * E.f[k] + U * E.u[k]) * (k ? 1 : sg); } } return M; }
/** rims of the lids: their outer face keeps the normal of the eye itself, so that shut lids meet in one clean line */
export function cleanRims({ P, N }) { for (let i = 0; i < P.length; i += 3) { const sg = P[i] < 0 ? -1 : 1, q = toEye(P[i] * sg, P[i + 1], P[i + 2]), rho = Math.hypot(q[1], q[2]); if (q[1] < 0 || rho > E.r + .1 || rho < E.r - .15 || abs(q[0]) > E.half) continue; const g = gOpen(q[0]), c = E.shut * RAD, ph = Math.atan2(q[2], q[1]), a = ph - c - (E.up - E.shut) * RAD * g, b = c + (E.low - E.shut) * RAD * g - ph; if (Math.min(abs(a), abs(b)) > .17) continue; const w = .92 * sstep(E.r - .15, E.r - .05, rho), t = [q[0] / (E.rx * E.rx), q[1] / (E.r * E.r), q[2] / (E.r * E.r)], l = Math.hypot(...t), n = [0, 1, 2].map(k => (t[0] * E.e[k] + t[1] * E.f[k] + t[2] * E.u[k]) / l * (k ? 1 : sg) * w + N[i + k] * (1 - w)), m = Math.hypot(...n); for (let k = 0; k < 3; k++) N[i + k] = n[k] / m; } }
/** cheap occlusion from the field itself, for previews */
export const quickAO = (M, f) => { const n = M.P.length / 3, A = new Float32Array(n); for (let i = 0; i < n; i++) { let o = 0; for (const r of [.25, .7, 1.7]) o += clamp((r - f(M.P[i * 3] + M.N[i * 3] * r, M.P[i * 3 + 1] + M.N[i * 3 + 1] * r, M.P[i * 3 + 2] + M.N[i * 3 + 2] * r)) / r) * .33; A[i] = 1 - clamp(o * 1.1); } return A; };
