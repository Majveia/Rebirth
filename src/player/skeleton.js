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
const F = { idx: [.086, .0225, 0, 2, [.050, .032, .025], [7, 11, 8], [.0070, .0061, .0051, .0036]], mid: [.091, .0070, -.001, 0, [.056, .036, .027], [13, 18, 10], [.0072, .0063, .0052, .0037]], rng: [.087, -.0085, -.001, -2, [.052, .034, .026], [17, 23, 12], [.0069, .0060, .0050, .0035]], pky: [.079, -.0225, 0, -6, [.042, .027, .023], [12, 19, 12], [.0061, .0053, .0044, .0032]] };
export const FINGERS = {};
for (const [k, [a, b, c, sp, len, curl, rad]] of Object.entries(F)) {
  let p = mad(mad(mad(ARM.w, h, a), l, b), n, c), dir = mix2(h, Math.cos(sp * D), l, Math.sin(sp * D)), up = n; const j = [p];
  len.forEach((L, i) => { const c1 = Math.cos(curl[i] * D), s1 = Math.sin(curl[i] * D), d2 = mix2(dir, c1, up, s1); up = mix2(up, c1, dir, -s1); dir = d2; p = mad(p, dir, L); j.push(p); }); FINGERS[k] = { j, rad };
}
{ let p = mad(mad(mad(ARM.w, h, .016), l, .017), n, .006), dir = unit(mix2(mix2(h, .80, l, .50), 1, n, .34)); const bend = unit(mix2(mix2(n, .5, l, -.7), 1, h, .35)), j = [p]; [.046, .038, .032].forEach((L, i) => { dir = unit(mix2(dir, 1, bend, [0, .22, .2][i])); p = mad(p, dir, L); j.push(p); }); FINGERS.thb = { j, rad: [.0118, .0080, .0066, .0043] }; }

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
/** what a triangle of the figure is made of (one number per vertex, constant over every part) */
export const MAT = { SKIN: 0, SUIT: 1, MAIL: 2, SILK: 3, GOLD: 4, LACQUER: 5, BOOT: 6, NAIL: 7, EYE: 8, LASH: 9, COLLAR: 10, RUFFLE: 11 };
/** the face is modelled in its own units: a unit is u metres, y = 0 at the eyes (height y), z forward from the axis of the skull (offset z) */
export const FACE = { u: .0081, y: 1.7285, z: .0020 };
/** eyes: spheroids whose axis runs from corner to corner, so lids can turn about it and the corners stay (same frame as tools/sculpt/head.mjs, read by src/kit/lids.js) */
export const EYE = (() => { const C = [3.2, .1, 7.05], a = unit([3.1, .40, -1.0]), f = unit([-a[2] * a[0], -a[2] * a[1], 1 - a[2] * a[2]]), u = cross(f, a); return { C, e: a, f, u, rx: 2.15, r: 1.62, half: 1.96, lid: .20, ball: [1.90, 1.37], shut: -25, up: 17, low: -30, fold: 50, foot: -62, open: .74 }; })();
/** collar and mail as the hair and the cloth feel them */
export const COLLAR = { x: 0, z: .024, y0: 1.500, y1: 1.595, r0: .0590, r1: .0610 };
