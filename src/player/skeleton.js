// The Pilgrim's bones in bind pose. Metres; model space: +X right, +Y up, −Z forward.
// Pure data: shared by the sculptor (tools/sculpt/pilgrim.mjs) and the runtime, so the skin always fits the bones.
const D = Math.PI / 180;
export const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mad = (a, d, l) => [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l];
const mix2 = (a, ca, b, cb) => [a[0] * ca + b[0] * cb, a[1] * ca + b[1] * cb, a[2] * ca + b[2] * cb];

/** right arm: shoulder, upper arm, forearm, hand axis */
export const ARM = { s: [.168, 1.462, .014], d1: unit([.669, -.743, 0]), l1: .285, d2: unit([.56, -.815, -.13]), l2: .255, d3: unit([.52, -.845, -.12]) };
ARM.e = mad(ARM.s, ARM.d1, ARM.l1); ARM.w = mad(ARM.e, ARM.d2, ARM.l2);
/** right hand frame: h along the fingers, l towards the thumb, n out of the palm */
const h = ARM.d3, l = unit(mix2([0, 0, -1], 1, h, h[2])), n = cross(l, h); export const HAND = { h, l, n };
// along the hand, across, out of the palm, spread°, phalanx lengths, bind curl°, radii
const F = { idx: [.086, .0235, 0, 2, [.046, .029, .022], [7, 11, 8], [.0078, .0070, .0060, .0042]], mid: [.091, .0075, -.001, 0, [.051, .033, .024], [13, 18, 10], [.0080, .0072, .0061, .0043]], rng: [.087, -.0085, -.001, -2, [.047, .031, .023], [17, 23, 12], [.0077, .0069, .0059, .0041]], pky: [.079, -.0235, 0, -6, [.038, .024, .020], [12, 19, 12], [.0068, .0060, .0051, .0037]] };
export const FINGERS = {};
for (const [k, [a, b, c, sp, len, curl, rad]] of Object.entries(F)) {
  let p = mad(mad(mad(ARM.w, h, a), l, b), n, c), dir = mix2(h, Math.cos(sp * D), l, Math.sin(sp * D)), up = n; const j = [p];
  len.forEach((L, i) => { const c1 = Math.cos(curl[i] * D), s1 = Math.sin(curl[i] * D), d2 = mix2(dir, c1, up, s1); up = mix2(up, c1, dir, -s1); dir = d2; p = mad(p, dir, L); j.push(p); }); FINGERS[k] = { j, rad };
}
{ let p = mad(mad(mad(ARM.w, h, .016), l, .017), n, .006), dir = unit(mix2(mix2(h, .80, l, .50), 1, n, .34)); const bend = unit(mix2(mix2(n, .5, l, -.7), 1, h, .35)), j = [p]; [.045, .036, .029].forEach((L, i) => { dir = unit(mix2(dir, 1, bend, [0, .22, .2][i])); p = mad(p, dir, L); j.push(p); }); FINGERS.thb = { j, rad: [.0125, .0090, .0076, .0050] }; }

const list = [['pelvis', '', 0, .975, .010], ['spine', 'pelvis', 0, 1.085, .016], ['ribs', 'spine', 0, 1.205, .012], ['chest', 'ribs', 0, 1.330, .012], ['neck', 'chest', 0, 1.528, .028], ['head', 'neck', 0, 1.672, .004]];
const J = FINGERS, limb = [['clav', 'chest', .022, 1.484, -.010], ['arm', 'clav', ...ARM.s], ['fore', 'arm', ...ARM.e], ['hand', 'fore', ...ARM.w], ['idx1', 'hand', ...J.idx.j[0]], ['idx2', 'idx1', ...J.idx.j[1]], ['mid1', 'hand', ...J.mid.j[0]], ['mid2', 'mid1', ...J.mid.j[1]], ['rng1', 'hand', ...J.rng.j[0]], ['rng2', 'rng1', ...J.rng.j[1]], ['thb1', 'hand', ...J.thb.j[0]], ['thb2', 'thb1', ...J.thb.j[1]], ['thigh', 'pelvis', .088, .965, .004], ['shin', 'thigh', .096, .525, -.004], ['foot', 'shin', .096, .118, .017], ['toe', 'foot', .098, .030, -.098]];
for (const s of ['R', 'L']) for (const [nm, p, x, y, z] of limb) list.push([nm + s, limb.some(b => b[0] === p) ? p + s : p, s === 'R' ? x : -x, y, z]);
/** bone name → index */
export const B = Object.fromEntries(list.map((b, i) => [b[0], i]));
export const NB = list.length;
export const PARENT = Int8Array.from(list, b => b[1] ? B[b[1]] : -1);
/** bind joint positions, xyz per bone */
export const BIND = Float64Array.from(list.flatMap(b => b.slice(2)));

/** where the first crack begins and the light lives */
export const HEART = [-.026, 1.392, -.104];
/** the mantle: three nested porcelain crescents. rx, zb/zf: half width, reach back/front; y at back, side, front; inner rim; end: opening angle */
export const LAM = [{ rx: .098, zb: .078, zf: .060, yb: 1.5750, ys: 1.5480, yf: 1.500, ix: .053, iz: .052, iy: 1.5700, end: 128, lift: .012, sag: .004 }, { rx: .160, zb: .104, zf: .074, yb: 1.5400, ys: 1.5330, yf: 1.4760, ix: .070, iz: .062, iy: 1.5520, end: 136, lift: .017, sag: .006 }, { rx: .232, zb: .126, zf: .082, yb: 1.5020, ys: 1.5330, yf: 1.4500, ix: .105, iz: .080, iy: 1.5270, end: 142, lift: .026, sag: .009 }];
/** a point on a crescent: phi 0 = middle of the back, ±90° = the sides; s 0 = at the neck, 1 = at the rim */
export function mantleAt(L, phi, s, out = [0, 0, 0]) {
  const { sin, cos, pow, max, PI } = Math, lerp = (a, b, k) => a + (b - a) * k, c = cos(phi), si = sin(phi), e = L.end * PI / 180, w = pow(max(cos(phi / e * PI / 2), 0), .55), q = si * si, zc = .022, yr = c > 0 ? lerp(L.yb, L.ys, pow(q, 1.6)) : lerp(L.yf, L.ys, pow(q, .8)), rx = L.rx * si, rz = zc + (c > 0 ? L.zb : L.zf) * c, ix = L.ix * si, iz = zc + L.iz * c, iy = L.iy - (c > 0 ? 0 : -c * .075) - q * .012, k = s * w;
  out[0] = lerp(ix, rx, k); out[1] = lerp(iy, yr, k) - L.sag * sin(PI * s) * w + L.lift * (s * s * s - s) * w * .6; out[2] = lerp(iz, rz, k); return out;
}
