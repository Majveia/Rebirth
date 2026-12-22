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
const F = { idx: [.088, .026, 0, 3, [.041, .025, .019], [7, 12, 8], [.0086, .0077, .0066, .0050]], mid: [.093, .008, -.001, 0, [.046, .029, .021], [12, 18, 10], [.0088, .0079, .0068, .0051]], rng: [.089, -.010, -.001, -3, [.043, .027, .020], [16, 22, 12], [.0084, .0075, .0064, .0048]], pky: [.080, -.0265, 0, -8, [.034, .021, .017], [13, 20, 12], [.0074, .0065, .0056, .0043]] };
export const FINGERS = {};
for (const [k, [a, b, c, sp, len, curl, rad]] of Object.entries(F)) {
  let p = mad(mad(mad(ARM.w, h, a), l, b), n, c), dir = mix2(h, Math.cos(sp * D), l, Math.sin(sp * D)), up = n; const j = [p];
  len.forEach((L, i) => { const c1 = Math.cos(curl[i] * D), s1 = Math.sin(curl[i] * D), d2 = mix2(dir, c1, up, s1); up = mix2(up, c1, dir, -s1); dir = d2; p = mad(p, dir, L); j.push(p); }); FINGERS[k] = { j, rad };
}
{ let p = mad(mad(mad(ARM.w, h, .016), l, .017), n, .006), dir = unit(mix2(mix2(h, .66, l, .66), 1, n, .36)); const bend = unit(mix2(mix2(n, .5, l, -.7), 1, h, .35)), j = [p]; [.043, .033, .026].forEach((L, i) => { dir = unit(mix2(dir, 1, bend, [0, .22, .2][i])); p = mad(p, dir, L); j.push(p); }); FINGERS.thb = { j, rad: [.0135, .0098, .0085, .0058] }; }

const list = [['pelvis', '', 0, .975, .010], ['spine', 'pelvis', 0, 1.085, .016], ['ribs', 'spine', 0, 1.205, .012], ['chest', 'ribs', 0, 1.330, .012], ['neck', 'chest', 0, 1.528, .028], ['head', 'neck', 0, 1.672, .004]];
const J = FINGERS, limb = [['clav', 'chest', .022, 1.484, -.010], ['arm', 'clav', ...ARM.s], ['fore', 'arm', ...ARM.e], ['hand', 'fore', ...ARM.w], ['idx1', 'hand', ...J.idx.j[0]], ['idx2', 'idx1', ...J.idx.j[1]], ['mid1', 'hand', ...J.mid.j[0]], ['mid2', 'mid1', ...J.mid.j[1]], ['rng1', 'hand', ...J.rng.j[0]], ['rng2', 'rng1', ...J.rng.j[1]], ['thb1', 'hand', ...J.thb.j[0]], ['thb2', 'thb1', ...J.thb.j[1]], ['thigh', 'pelvis', .088, .965, .004], ['shin', 'thigh', .096, .525, -.004], ['foot', 'shin', .096, .118, .017], ['toe', 'foot', .098, .030, -.098]];
for (const s of ['R', 'L']) for (const [nm, p, x, y, z] of limb) list.push([nm + s, limb.some(b => b[0] === p) ? p + s : p, s === 'R' ? x : -x, y, z]);
/** bone name → index */
export const B = Object.fromEntries(list.map((b, i) => [b[0], i]));
export const NB = list.length;
export const PARENT = Int8Array.from(list, b => b[1] ? B[b[1]] : -1);
/** bind joint positions, xyz per bone */
export const BIND = Float64Array.from(list.flatMap(b => b.slice(2)));
