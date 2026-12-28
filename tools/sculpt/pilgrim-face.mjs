// The Pilgrim's face: pale, long, narrow; heavy lids, a straight nose, full lips that do not smile. Nobody's portrait.
// Same method as head.mjs (units of FACE.u metres, y = 0 at the eyes, z forward): a loft, and over it a relief with one crisp line from brow to nose.
import { curve, path2, smin, smax, ell, sstep, lerp, clamp, bump, RAD } from './lib.mjs';
import { EYE, FACE } from '../../src/player/skeleton.js';
const { abs, exp, sqrt, pow, max, min } = Math, sq = x => x * x;

const A = curve([[-12.2, .5], [-11.6, 1.62], [-10.8, 2.62], [-10, 3.34], [-8.9, 4.12], [-7, 5.10], [-5, 6.02], [-2.5, 6.86], [0, 7.28], [2.6, 7.42], [5, 7.45], [7, 7.05], [9, 6.1], [10.4, 4.9]]); // half width
const PZ = curve([[-12, 6.7], [-11.4, 8.0], [-10.9, 8.85], [-10.1, 9.34], [-9, 9.30], [-8, 9.50], [-7, 9.68], [-6.2, 9.74], [-5, 9.62], [-4, 9.46], [-2, 9.32], [0, 9.40], [1.5, 9.58], [2.6, 9.62], [3.5, 9.56], [5, 9.30], [6, 9.02], [7.6, 8.3], [9, 7.2], [10.4, 5.5]]); // profile without nose and lips
const NX = curve([[-12, 2], [-9, 2.02], [-7, 2.10], [-5, 2.18], [-3, 2.28], [0, 2.38], [2, 2.45], [5, 2.35], [9, 2.1]]), Z0 = curve([[-12, 5.6], [-11.3, 5], [-10.3, 3.7], [-9, 2.3], [-7, 1], [-5, .3], [-3, 0], [12, 0]]), ZB = curve([[-12, 1.5], [-9, 3], [-6, 4], [-3, 6], [0, 8], [4, 9.6]]);
const loft = (ax, y, z) => { const a = A(y), z0 = Z0(y), dz = z - z0, c = dz > 0 ? PZ(y) - z0 : ZB(y), n = NX(y), q = pow(pow(ax / a, n) + pow(abs(dz) / c, n), 1 / n), l = sqrt(ax * ax + dz * dz); return q < .02 ? -min(a, c) : l * (1 - 1 / q); };
const mask = (ax, y) => { const a = A(y), z0 = Z0(y), n = NX(y), u = min(ax / a, .985); return z0 + (PZ(y) - z0) * pow(1 - pow(u, n), 1 / n); };

// the brow-nose line: almost level over the eye, a narrow bridge, a slim foot
const LINE = path2([[8.4, -.7], [7.4, .75], [6.35, 1.95], [5.25, 2.68], [4.2, 2.94], [3.3, 2.86], [2.45, 2.52], [1.58, 1.95], [.96, 1.25], [.64, .5], [.50, -.4], [.47, -1.4], [.52, -2.4], [.62, -3.3], [.66, -4.1], [.50, -4.8], [0, -5.1], [-.8, -5.1]], 5);
const DORSUM = curve([[-5.6, 9.75], [-5.05, 10.1], [-4.7, 10.8], [-4.3, 11.32], [-3.8, 11.62], [-3.4, 11.62], [-2.8, 11.42], [-2, 11.04], [-1, 10.52], [0, 10.04], [.8, 9.76], [1.6, 9.62], [2.6, 9.62]]);
const SOCKET = curve([[-3.7, 0], [-2.6, .10], [-1.4, .42], [0, .86], [1, 1.02], [2, 1.02], [3.2, .84], [4.2, .5]]), SIDE = curve([[0, 1.1], [1.6, 1.24], [2.6, 1.06], [3.6, 1], [4.8, .84], [5.8, .55], [6.6, .2], [7.3, 0]]);
export const MOUTH = { y: -6.95, half: 2.32, up: .80, low: .98 };
const lipLine = t => MOUTH.y - .04 * (1 - min(1, sq(t * 1.6))) - .10 * exp(-sq(t / .17)) - .10 * pow(t, 3); // the corners sink a little: no smile
/** the two rims of the lips at |x| = t·half: [upper, seam, lower] (the shader paints with the same numbers) */
export const lipRims = t => { const s = min(t, 1), m = lipLine(s); return [m + (MOUTH.up * pow(1 - pow(s, 1.8), .85) + .02) * (1 - .20 * exp(-sq(s * MOUTH.half / .30))), m, m - MOUTH.low * pow(1 - pow(s, 2.4), .8) - .02]; };
function lips(ax, y) {
  const w = MOUTH.half, t = ax / w; if (y > -4.9 || y < -9.4 || t > 1.7) return 0; const s = min(t, 1), e = pow(1 - pow(s, 2.3), .72), [yU, yM, yL] = lipRims(s); let h = 0;
  if (t < 1) { if (y >= yM) { const v = (y - yM) / (yU - yM), H = .70 * e; h = v < .46 ? H * sqrt(1 - sq(1 - v / .46)) : v < 1 ? H * (1 - .40 * pow((v - .46) / .54, 1.7)) : H * .60 * exp(-(y - yU) / .58); h += .08 * e * exp(-sq((y - yU) / .07)); } else { const v = (yM - y) / (yM - yL), H = .74 * e; h = v < .5 ? H * sqrt(1 - sq(1 - v / .5)) : v < 1 ? H * (1 - .66 * sq((v - .5) / .5)) : H * .34 * exp(-(yL - y) / .3); h += .03 * e * exp(-sq((y - yL) / .08)) - .05 * e * exp(-sq(ax / .16)) * sstep(0, .3, v); } h -= .13 * e * exp(-sq((y - yM) / .055)); }
  const cy = lipLine(1); return h - .17 * bump(ax, y, w + .04, cy, .40, .34) + .10 * bump(ax, y, w + .8, cy + .1, .7, 1.0);
}
function relief(ax, y) { // desired front surface minus the loft
  const m = mask(ax, y), dk = LINE(ax, y), nose = sstep(2.7, .5, y);
  const up = lerp(m, DORSUM(y) - sq(ax / .56) * .22, nose * sstep(2.2, 1.0, ax)) + .12 * exp(-sq((dk + .45) / .5)) * sstep(.8, 2.2, y);
  let lo = m - SOCKET(y) * SIDE(ax) + .34 * bump(ax, y, 5.0, -2.1, 1.9, 1.4) + .12 * bump(ax, y, 4.0, -4.6, 1.8, 1.6) - .30 * bump(ax, y, 4.6, -6.0, 1.5, 2.2) - .10 * bump(ax, y, 6.3, 3.9, 1.3, 1.6); // high cheekbones, a hollow under them
  { const x0 = 1.75, y0 = -3.9, x1 = 2.95, y1 = -6.6, t = clamp(((ax - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (sq(x1 - x0) + sq(y1 - y0))), dd = sq(ax - lerp(x0, x1, t)) + sq(y - lerp(y0, y1, t)); lo -= .17 * exp(-dd / sq(.56)) * (1 - .6 * t); const u = clamp((ax - 1.7) / 2.6), e = y + 1.62 + .75 * u; lo -= .07 * exp(-sq(e / .32)) * sstep(1.3, 1.9, ax) * sstep(5.0, 3.8, ax); }
  lo += lips(ax, y) + .44 * bump(ax, y, 0, -10.15, 1.6, 1.1) - .27 * bump(ax, y, 0, -8.95, 1.7, .42);
  if (y < -4.9 && y > -6.6) { const k = sstep(-4.9, -5.3, y) * sstep(-6.35, -5.95, y); lo += k * (.05 * exp(-sq((ax - .42) / .17)) - .10 * exp(-sq(ax / .24))); }
  const w = y > .5 ? lerp(1.10, 1.2, sstep(.5, 2.3, y)) : y > -3.8 ? 1.10 : lerp(.5, 1.10, sstep(-4.7, -3.8, y)), s0 = max(0, dk) / w, s = sqrt(s0 * s0 + .004) - .0632, c = s >= 1 ? 1 : 1 - sq(1 - s);
  return (lerp(up, lo, c) - m) * sstep(7.25, 6.2, ax);
}
// ears: a small leaf in its own plane, close to the head (the hair hides them until it flies)
const HELIX = path2([[.35, -.1], [-.35, .45], [-.62, 1.4], [-.35, 2.5], [.45, 3.25], [1.45, 3.15], [2.2, 2.35], [2.45, 1.1], [2.2, -.3], [1.75, -1.6], [1.4, -2.8], [1.28, -4.2], [1.12, -5.5], [.55, -6.3], [-.1, -5.9], [-.32, -4.6], [-.35, -3.2], [-.42, -1.9]], 4), ANTI = path2([[.72, -2.35], [1.28, -1.75], [1.5, -.7], [1.42, .4], [1.0, 1.25], [.35, 1.75]], 4), LEAF = HELIX.pts;
const inLeaf = (x, y) => { let c = false; for (let i = 0, j = LEAF.length - 1; i < LEAF.length; j = i++) { const a = LEAF[i], b = LEAF[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** distance to the ear, in units of the face */
export function ear(ax, Y, Z) {
  const K = .74, px = (ax - 7.02) / K, py = (Y + .95) / K, pz = (Z + 1.7) / K, out = max(-1.8 - px, px - 3, py - 4.1, -7.2 - py, pz - 2.2, -3.6 - pz); if (out > 0) return (out + .9) * K; const ca = .956, sa = .292, u = -pz * ca + px * sa, w = px * ca + pz * sa, v = py, dh = abs(HELIX(u, v)), ti = HELIX.t, din = inLeaf(u, v) ? -dh : dh, rh = lerp(.40, .27, sstep(.45, .75, ti)) * lerp(.55, 1, sstep(0, .12, ti)), lobe = sstep(-1.9, -3.4, v);
  let d = smax(din - .05, abs(w - .05 - .30 * lobe) - .26 - .10 * lobe, .15); d = smin(d, sqrt(dh * dh + sq(w - .42)) - rh, .16); d = smin(d, sqrt(sq(ANTI(u, v)) + sq(w - .34)) - .27, .22); d = smin(d, ell(u + .28, v + .75, w - .42, .36, .52, .32), .2); return smax(d, -ell(u - .42, v + .55, w - .55, .74, 1.05, .72), .16) * K;
}
const E = EYE, gOpen = s => pow(max(0, 1 - sq(s / E.half)), .8);
export const toEye = (ax, y, z) => { const x = ax - E.C[0], v = y - E.C[1], w = z - E.C[2]; return [x * E.e[0] + v * E.e[1] + w * E.e[2], x * E.f[0] + v * E.f[1] + w * E.f[2], x * E.u[0] + v * E.u[1] + w * E.u[2]]; };
export const fromEye = (s, f, u) => [0, 1, 2].map(k => E.C[k] + s * E.e[k] + f * E.f[k] + u * E.u[k]);
/** angles of the two lid edges at s along the eye */
export const lidEdges = s => { const g = gOpen(s), c = E.shut * RAD; return [c + (E.up * RAD - c) * g, c + (E.low * RAD - c) * g]; };
function eye(d, ax, y, z) {
  const [s, fw, up] = toEye(ax, y, z); if (s * s + fw * fw + up * up > 12) return d; const rho = sqrt(fw * fw + up * up), phi = Math.atan2(up, fw), g = gOpen(s), [hi, lo] = lidEdges(s), wedge = rho * max(phi - hi, lo - phi) + .16 * (1 - min(1, g * 7));
  let o = ell(s, rho, 0, E.rx, E.r, 9); if (wedge > -.05) o -= .045 * exp(-sq((wedge - .05) / .09)) * min(1, g * 2); o += .07 * exp(-sq((phi - E.fold * RAD) * rho / .075)) * g; d = smin(d, o, lerp(.95, .13, sstep(-50, -14, phi / RAD)) * lerp(1, .5, sstep(1.2, 1.9, abs(s))));
  const cav = max(ell(s, rho, 0, E.rx - .2, E.r - E.lid, 9), -.15 - fw); d = smax(d, -cav, .02); return smax(d, -max(wedge, .9 - rho, -fw), .15);
}
/** signed distance to the face in units; x may have either sign */
export function face(x, y, z) {
  const ax = abs(x), front = z > Z0(y) + .4 && y > -12.4 && y < 8.5 && ax < 7.25; let d = smax(loft(ax, y, front ? z - relief(ax, y) : z), (y + 11.45) * -.94 + (z - 8.0) * -.34, 1.0);
  if (front && y < -1.6 && y > -6.2 && z > 7 && ax < 3) { const t = ell(ax, y + 3.66, z - 10.72, .74, .74, 1.12), zz = z - 9.7, w = ell(ax - .80 + zz * .20, y + 4.06 - zz * .06, zz, .42, .56, 1.0); d = smin(d, smin(t, w, .62), lerp(lerp(.7, .10, sstep(.6, 1.05, ax)), 1.2, sstep(-4.1, -3.35, y))); d = smax(d, -ell(ax - .40 + (z - 10.2) * .16, y + 4.76 + (z - 10.2) * .10, z - 10.15, .15, .28, .48), .13); }
  return eye(d, ax, y, z);
}
/** metres, bind pose → units of the face */
export const toFace = (x, y, z) => [x / FACE.u, (y - FACE.y) / FACE.u, (-z - FACE.z) / FACE.u];
export const fromFace = ([x, y, z]) => [x * FACE.u, y * FACE.u + FACE.y, -(z * FACE.u + FACE.z)];
/** the crack that was mended: from the inner corner of the left eye to the jaw. x (positive) and y in units */
export const TEAR = [[1.52, -.30], [1.70, -.95], [1.58, -1.75], [2.02, -2.65], [2.12, -3.75], [2.72, -4.75], [2.78, -5.95], [3.30, -7.15], [3.26, -8.35], [3.72, -9.75], [3.60, -11.4]];
