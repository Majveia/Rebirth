// The dancer. Nothing here is recorded: poses are weighed against each other, every joint runs on its own spring,
// and the legs are solved from feet that stay where they were put down.
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { ARM, HAND, B, NB, BIND, unit, cross, dot } from './skeleton.js';

const { sin, cos, abs, min, max, sqrt, hypot, PI, atan2, exp, ceil } = Math, D = PI / 180, TAU = PI * 2, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], FW = [0, 0, -1];
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qrot = (q, v) => { const x = 2 * (q[1] * v[2] - q[2] * v[1]), y = 2 * (q[2] * v[0] - q[0] * v[2]), z = 2 * (q[0] * v[1] - q[1] * v[0]); return [v[0] + q[3] * x + q[1] * z - q[2] * y, v[1] + q[3] * y + q[2] * x - q[0] * z, v[2] + q[3] * z + q[0] * y - q[1] * x]; };
export const qaxis = (a, t) => { const s = sin(t / 2); return [a[0] * s, a[1] * s, a[2] * s, cos(t / 2)]; };
export const qmix = (a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -k : k, q = [0, 1, 2, 3].map(i => a[i] * (1 - k) + b[i] * s), l = 1 / (hypot(...q) || 1); return q.map(v => v * l); };
const euler = (p, w, r) => qmul(qmul(qaxis(Y, w), qaxis(X, p)), qaxis(Z, r)), bind = b => [BIND[b * 3], BIND[b * 3 + 1], BIND[b * 3 + 2]], mir = v => [-v[0], v[1], v[2]], len = v => hypot(v[0], v[1], v[2]), orth = (v, n) => unit(add(v, n, -dot(v, n)));
const turn = a => atan2(sin(a), cos(a)), follow = (dt, rate) => 1 - exp(-dt * rate);
/** the rotation that takes the frame (a1, a2) to (b1, b2) */
const carry = (a1, a2, b1, b2) => {
  const a3 = cross(a1, a2), b3 = cross(b1, b2), m = (i, j) => b1[i] * a1[j] + b2[i] * a2[j] + b3[i] * a3[j], a = m(0, 0), b = m(1, 1), c = m(2, 2), t = a + b + c;
  const q = t > 0 ? [m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1), 1 + t] : a > b && a > c ? [1 + a - b - c, m(0, 1) + m(1, 0), m(0, 2) + m(2, 0), m(2, 1) - m(1, 2)] : b > c ? [m(0, 1) + m(1, 0), 1 - a + b - c, m(1, 2) + m(2, 1), m(0, 2) - m(2, 0)] : [m(0, 2) + m(2, 0), m(1, 2) + m(2, 1), 1 - a - b + c, m(1, 0) - m(0, 1)];
  const l = 1 / hypot(...q); return q.map(v => v * l);
};
const table = (T, x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const a = T[i], b = T[i + 1]; return mix(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]))); };
/** cubic through (K, V) with given slopes at both ends */
const curve = (K, V, m0, m1, s) => { const n = K.length; let i = 0; while (i < n - 2 && s > K[i + 1]) i++; const m = j => j === 0 ? m0 : j === n - 1 ? m1 : (V[j + 1] - V[j - 1]) / (K[j + 1] - K[j - 1]), h = K[i + 1] - K[i], t = clamp((s - K[i]) / h), t2 = t * t, t3 = t2 * t; return V[i] * (2 * t3 - 3 * t2 + 1) + m(i) * h * (t3 - 2 * t2 + t) + V[i + 1] * (3 * t2 - 2 * t3) + m(i + 1) * h * (t3 - t2); };

// ---- the body, side by side. a rotation on the left is the mirrored axis with the opposite angle
const PEL = bind(B.pelvis);
export const SIDE = ['R', 'L'].map((n, i) => {
  const m = i ? mir : v => v, b = k => B[k + n], d1 = m(ARM.d1), d2 = m(ARM.d2), a = unit(cross(d1, FW)), th = bind(b('thigh')), sh = bind(b('shin')), ft = bind(b('foot')), to = bind(b('toe')), t1 = sub(sh, th), t2 = sub(ft, sh);
  return { i, n, s: i ? -1 : 1, clav: b('clav'), arm: b('arm'), fore: b('fore'), hand: b('hand'), thigh: b('thigh'), shin: b('shin'), foot: b('foot'), toe: b('toe'), fingers: [['idx', -.06, .75], ['mid', .10, 1], ['rng', .15, 1.12]].map(([k, o, c]) => [b(k + 1), b(k + 2), o, c]), thb: [b('thb1'), b('thb2')], d1, d2, a1: a, a2: orth(a, d2), h: m(HAND.h), l: m(HAND.l), n_: m(HAND.n), hip: sub(th, PEL), ball: sub(to, ft), l1: len(t1), l2: len(t2), t1: unit(t1), t2: unit(t2), x1: orth(X, unit(t1)), x2: orth(X, unit(t2)) };
});

// ---- poses. b: hips [pitch, turn, roll]°, s: spine, n: neck, h: head (+pitch leans back). arms: u, w = directions of upper arm and forearm in the chest's frame, x pointing outwards;
// h = [twist, flex, deviation]°, f = curl of the fingers. l: hip → ankle in the frame of the hips (used in the air), pt: how far the foot is pointed
const AR = 15, NA = 13, LG = 41, NL = 5, NP = 51;
const arm = (a, b, e, i = 0) => { a *= D; b *= D; e *= D; const c = a + e, q = b * max(0, 1 - e / 2.2) - i * D; return [[sin(b), -cos(b) * cos(a), -cos(b) * sin(a)], [sin(q), -cos(q) * cos(c), -cos(q) * sin(c)]]; };
const A = (...k) => { const [u, w] = arm(...k); return { u, w }; }, O = [0, 0, 0];
/** two bones from a shoulder to a wrist: directions of upper arm and forearm. pole: where the elbow would like to be */
const bend = (s, T, pole) => { const v = sub(T, s), L = clamp(len(v), .12, (ARM.l1 + ARM.l2) * .998), d = unit(v), c = clamp((ARM.l1 * ARM.l1 + L * L - ARM.l2 * ARM.l2) / (2 * ARM.l1 * L), -1, 1), u = unit(add(d.map(x => x * c), orth(pole, d), sqrt(1 - c * c))), e = add(s, u, ARM.l1); return [u, unit(sub(add(s, d, L), e))]; };
/** an arm described by what the hand does: wrist at T, fingers along `to`, palm towards `face`. all in the chest's frame of the bind pose, x pointing outwards */
const place = (T, pole, to, face, f = .3, t = .3) => {
  const S = SIDE[0], [u, w] = bend(ARM.s, T, pole), q = carry(S.d2, S.a2, w, orth(unit(add(cross(u, w), cross(u, FW), .14)), w)), h = unit(to), Q = carry(S.h, S.n_, h, orth(face, h)), k = qmul([-q[0], -q[1], -q[2], q[3]], Q), a = [S.h, S.l, S.n_.map(x => -x)], m = (i, j) => dot(a[i], qrot(k, a[j]));
  return { u, w, h: [atan2(-m(1, 2), m(2, 2)), Math.asin(clamp(m(0, 2), -1, 1)), atan2(m(0, 1), m(0, 0))].map(x => x / D), f, t }; // the turn of the hand against the forearm, taken apart into twist, flex, deviation
};
const pose = o => {
  const t = new Float64Array(NP), put = (i, v, k = 1) => v.forEach((x, j) => { t[i + j] = x * k; }); put(0, o.p || O); put(3, o.b || O, D); put(6, o.s || O, D); put(9, o.n || O, D); put(12, o.h || O, D);
  [o.R || {}, { ...o.R, ...o.L }].forEach((a, s) => { const q = AR + s * NA, l = LG + s * NL; put(q, a.c || [0, 0]); put(q + 2, unit(a.u || O)); put(q + 5, unit(a.w || O)); put(q + 8, a.h || [0, 8, 0], D); t[q + 11] = a.f ?? .4; t[q + 12] = a.t ?? .3; put(l, a.l || [.004, -.82, .015]); t[l + 3] = (a.pt ?? 20) * D; t[l + 4] = (a.k ?? 4) * D; }); return t;
};
const POSE = {
  idle: pose({ p: [0, -.016, 0], s: [1.5, 0, 0], n: [-5, 0, 0], h: [4, 0, 0], R: place([.078, 1.040, -.178], [1, .10, .22], [-.86, -.32, -.40], [-.10, -.22, .97], .30, .3), L: place([.060, 1.060, -.204], [1, .10, .22], [-.88, -.28, -.38], [-.10, -.18, .98], .22, .25) }), // hands laid together before the sash: elbows out, sleeves hanging free, a waist to be seen from behind
  walk: pose({ p: [0, -.030, 0], b: [-2.5, 0, 0], n: [-4, 0, 0], h: [6, 0, 0], R: { h: [-10, 10, 0], f: .38 } }),
  run: pose({ p: [0, -.066, 0], b: [-8, 0, 0], s: [-4, 0, 0], n: [3, 0, 0], h: [8, 0, 0], R: { h: [0, 6, 0], f: .5 } }),
  sprint: pose({ p: [0, -.080, 0], b: [-18, 0, 0], s: [-8, 0, 0], n: [9, 0, 0], h: [15, 0, 0], R: { h: [-34, -12, 0], f: .18 } }),
  surf: pose({ p: [0, -.285, .02], b: [-9, -58, 8], s: [-12, 24, 5], n: [5, 20, 0], h: [8, 15, 0], R: { c: [.04, -.05], u: [.86, -.16, .34], w: [.88, .20, .30], h: [6, -14, 0], f: .14, k: 14 }, L: { u: [.88, -.42, -.10], w: [.84, -.36, -.36], h: [-6, -10, 0], f: .12 } }),
  jump: pose({ b: [-7, 0, 0], s: [10, 0, 0], h: [5, 0, 0], R: { c: [.06, .06], u: [.52, .44, -.66], w: [.36, .68, -.60], h: [-16, -10, 0], f: .12, l: [.0, -.60, -.44], pt: 34 }, L: { c: [.02, -.05], u: [.92, .0, .30], w: [.93, .16, .24], h: [0, -12, 0], f: .14, l: [.012, -.70, .42], pt: 48 } }),
  hop: pose({ b: [-2, 0, 0], s: [7, 0, 0], h: [5, 0, 0], R: { c: [.05, 0], u: [.62, .50, -.42], w: [.40, .84, -.30], h: [-10, -8, 0], f: .14, l: [.0, -.66, -.20], pt: 40 }, L: { u: [.90, -.05, .20], w: [.92, .10, .10], h: [0, -12, 0], f: .16, l: [.0, -.82, .10], pt: 50 } }),
  fall: pose({ b: [-7, 0, 0], s: [6, 0, 0], n: [-6, 0, 0], h: [-8, 0, 0], R: { c: [.08, 0], u: [.86, .36, .05], w: [.70, .70, -.06], h: [0, -16, 0], f: .16, l: [.01, -.76, -.14], pt: 30 }, L: { u: [.90, .26, .12], w: [.80, .58, .02], l: [.01, -.66, .15], pt: 40 } }),
  glide: pose({ s: [13, 0, 0], n: [20, 0, 0], h: [24, 0, 0], R: { c: [.06, -.02], u: [.965, .10, .12], w: [.95, -.14, .18], h: [0, -8, -6], f: .05, l: [-.012, -.838, .05], pt: 50, k: 0 }, L: { l: [-.012, -.822, .115] } }),
  dive: pose({ s: [4, 0, 0], n: [9, 0, 0], h: [11, 0, 0], R: { c: [-.05, -.06], u: [.30, -.92, .26], w: [.15, -.97, .19], h: [-30, -6, 0], f: .1, l: [-.03, -.842, .01], pt: 52, k: 0 }, L: { l: [-.03, -.835, .035] } }),
  land: pose({ p: [0, -.29, .03], b: [-21, 0, 0], s: [-16, 0, 0], n: [6, 0, 0], h: [16, 0, 0], R: { u: [.66, -.50, .54], w: [.64, -.72, .20], h: [0, -20, 0], f: .15 }, L: { u: [.74, -.44, .36], w: [.70, -.62, .04] } }),
  // on the back of something fast: one knee up, the other leg folded under, a hand on the creature, leaning into the wind
  ride: pose({ p: [.02, -.845, .05], b: [-13, 0, 5], s: [-17, 0, 4], n: [8, 0, 0], h: [17, 0, -4], R: { ...place([.20, 1.12, -.26], [1, -.3, .4], [-.1, -.35, -.93], [0, -.9, -.3], .3, .2), l: [.02, -.10, -.30] }, L: { ...place([.30, 1.02, .06], [.6, .2, .7], [.7, 0, -.7], [0, -1, 0], .06, .1) } }),
  // the pictures they fall into when they stand still for a while. raven: a perch · petals: an open palm, head bowed · moon: claws under a small red light · planted: both hands on the pommel · candle: a light held up, a hand held out
  raven: pose({ p: [0, -.012, 0], b: [0, 3, 0], s: [2, 3, 0], n: [-2, 6, 0], h: [2, 8, 3], R: place([.090, 1.035, -.185], [1, .10, .24], [-.82, -.30, -.48], [0, -.25, .97], .34, .3), L: place([.215, 1.240, -.300], [.85, -.5, .2], [-.35, -.46, -.82], [0, -.92, .39], .42, .3) }),
  petals: pose({ p: [0, -.018, .01], b: [-4, 0, 0], s: [-10, 2, 0], n: [-13, 3, 0], h: [-17, 4, 5], R: place([.035, 1.075, -.290], [.95, -.45, .1], [-.80, .02, -.60], [.05, 1, .10], .30, .2), L: place([.070, 1.130, -.345], [.95, -.55, .1], [-.32, .04, -.95], [0, 1, .06], .14, .1) }),
  moon: pose({ p: [0, -.012, 0], b: [1, -7, 0], s: [4, -4, -2], n: [0, -9, 0], h: [3, -15, 5], R: place([.385, 1.300, -.225], [.55, -.85, .15], [.30, .34, -.89], [-.12, .93, .33], .34, .3), L: place([.040, 1.120, -.170], [.95, -.25, .3], [-.94, -.02, -.33], [0, .05, 1], .22, .2) }),
  planted: pose({ p: [0, -.010, 0], b: [0, 0, 0], s: [3, 0, 0], n: [-1, 0, 0], h: [5, 0, 0], R: place([.034, 1.290, -.232], [1, -.42, .1], [-.38, -.32, -.87], [0, -.94, .34], .55, .4), L: place([.030, 1.316, -.225], [1, -.42, .1], [-.42, -.34, -.84], [0, -.93, .36], .50, .3) }),
  candle: pose({ p: [0, -.014, 0], b: [-1, -5, 0], s: [-2, -3, 0], n: [-13, 0, 0], h: [-19, 0, 5], R: place([.250, 1.250, -.300], [.7, -.8, .2], [-.12, .16, -.98], [-.99, -.05, .10], .92, .9), L: place([.140, 1.165, -.415], [.75, -.65, .3], [.06, .02, -1], [0, 1, .03], .14, .10) }), // the claw holds the light, the white hand is held out; the hair has fallen over the face
  call: pose({ p: [0, .002, -.02], b: [4, 0, 0], s: [16, 0, 0], n: [8, 0, 0], h: [21, 0, 0], R: { c: [.08, -.08], u: [.86, .32, .06], w: [.72, .68, -.10], h: [72, -16, 0], f: .02, t: 0 }, L: { u: [.90, .22, .08], w: [.80, .56, -.10] } }),
  blade: pose({ R: { c: [.10, -.02], u: [.42, .89, -.16], w: [.20, .96, -.20], h: [4, 4, 0], f: 1, t: .9 } }), // the arm that throws a sword up to the sky
  trail: pose({ R: { c: [-.05, .08], u: [.60, -.72, .36], w: [.52, -.70, .50], h: [0, 8, 0], f: 1, t: .9 } }), // and the one that lets it write on the ground
};
const PICTURES = ['raven', 'petals', 'moon', 'planted', 'candle'];
// springs: frequency (Hz) and damping of every parameter. hands and forearms come late and swing past: that is the dance
const FQ = new Float64Array(NP), ZT = new Float64Array(NP); { const set = (i, n, f, z) => { for (let k = i; k < i + n; k++) { FQ[k] = f; ZT[k] = z; } }; set(0, 3, 5, .9); set(3, 3, 3.6, .82); set(6, 3, 3.4, .72); set(9, 3, 3.1, .78); set(12, 3, 3, .82); for (const s of [0, 1]) { const q = AR + s * NA; set(q, 2, 4, .8); set(q + 2, 3, 3.3, .64); set(q + 5, 3, 2.6, .52); set(q + 8, 3, 2.3, .46); set(q + 11, 2, 2.8, .7); set(LG + s * NL, NL, 4, .8); } }
// gait by speed (m/s): steps per second, share of the cycle a foot stands, longest way it may stay behind
const CADENCE = [[0, 1.5], [1.4, 2], [3, 2.45], [5, 2.8], [9, 3], [14, 3.15]], DUTY = [[0, .68], [1.4, .58], [3, .42], [5, .3], [9, .2], [14, .16]], REACH = [[0, .45], [1.4, .76], [3, .8], [9, .84], [14, .88]], KEYS = [0, .25, .55, .82, 1], SOLE = .030, REST = [[.092, -.092], [-.116, -.186]], RESTYAW = [-.17, .26];
const AIR = new Set(['air', 'jump', 'flap', 'glide', 'dive', 'fall', 'fly', 'hover', 'doublejump']);

export class Dancer {
  constructor(ctx) {
    Object.assign(this, { ctx, x: POSE.idle.slice(), v: new Float64Array(NP), T: new Float64Array(NP), w: { idle: 1, walk: 0, run: 0, sprint: 0, surf: 0, jump: 0, hop: 0, fall: 0, glide: 0, dive: 0, ride: 0 }, pic: Object.fromEntries(PICTURES.map(n => [n, 0])), vignette: null, hold: 0, eyes: [0, 0], pins: SIDE.map(() => ({ k: 0, T: O, pole: O, to: O, face: O })), Q: Array.from({ length: NB }, () => [0, 0, 0, 1]), P: Array.from({ length: NB }, (_, b) => bind(b)), t: 0, phase: 0, duty: .5, air: 0, off: 0, sy: 0, ay: 0, bank: 0, rate: 0, def: 0, land: 0, impact: 0, seam: 1, call: 0, wing: 0, puff: 0, yaw: 0, first: true, tread: false, trav: [0, 0], look: [0, 0], gaze: null, glance: [0, 0, 2], shift: 1, shiftT: 1 });
    this.org = new THREE.Vector3(); this.last = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.acc = new THREE.Vector3(); this.feet = SIDE.map(() => ({ lock: false, step: false, t: 1, p: [0, 0, 0], rel: [0, SOLE, 0], yaw: 0, heel: 0, flat: 1, near: 1, tilt: [0, 0, 0, 1], from: [0, 0, 0], off: [0, 0, 0] })); this.dq = new Float32Array(NB * 8);
  }
  /** a point given in bind pose, carried by bone b. relative to `org`, axes of the world */
  at(b, v) { return add(this.P[b], qrot(this.Q[b], sub(v, bind(b)))); }
  reset(pl) { this.last.copy(pl.pos); this.vel.copy(pl.vel); this.acc.set(0, 0, 0); this.off = this.sy = this.ay = this.rate = this.def = this.land = this.puff = 0; this.yaw = pl.yaw; this.snap = true; this.first = false; this.wasAir = !pl.grounded; const q = qaxis(Y, pl.yaw); this.feet.forEach((f, i) => { f.rel = add(qrot(q, [REST[i][0], 0, REST[i][1]]), [0, SOLE, 0]); f.yaw = pl.yaw + RESTYAW[i]; f.lock = false; f.step = false; f.heel = 0; f.tilt = [0, 0, 0, 1]; }); }
  update(dt, pl) {
    const W = this.w, T = this.T, pos = pl.pos, vel = pl.vel, h = max(dt, 1e-4), st = pl.state, up = AIR.has(st) || !pl.grounded, on = !!(pl.kind === 'mover' && !up && pl.carry), cx = on ? pl.carry.x : 0, cz = on ? pl.carry.z : 0, gx = vel.x - cx, gz = vel.z - cz, vh = hypot(gx, gz); this.t += dt; const t = this.t; // legs only hear of the speed against what they stand on
    if (this.first || this.last.distanceTo(pos) > 2.5 + vel.length() * h * 2.5) this.reset(pl); if (this.tread) { this.trav[0] += vel.x * dt; this.trav[1] += vel.z * dt; } this.trav[0] -= cx * dt; this.trav[1] -= cz * dt; this.on = on;
    // ---- the root: exact in the plane, eased over steps and kerbs
    const sy = (pos.y - this.last.y) / h, kerb = !up && !this.wasAir ? (sy - this.sy) * h : 0; this.sy += (sy - this.sy) * follow(dt, 7); this.off = clamp((this.off - kerb) * exp(-dt * 9), -.45, .45); this.org.set(pos.x, pos.y + this.off, pos.z); this.last.copy(pos);
    const k12 = follow(dt, 12), ax = clamp((vel.x - this.vel.x) / h, -60, 60), ay = clamp((vel.y - this.vel.y) / h, -60, 60), az = clamp((vel.z - this.vel.z) / h, -60, 60); this.acc.x += (ax - this.acc.x) * k12; this.acc.y += (ay - this.acc.y) * k12; this.acc.z += (az - this.acc.z) * k12; const fell = this.vel.y; this.vel.copy(vel); this.ay += (ay - this.ay) * follow(dt, 9);
    this.rate += (clamp(turn(pl.yaw - this.yaw) / h, -9, 9) - this.rate) * follow(dt, 8); this.yaw = pl.yaw; const yaw = pl.yaw, hd = vh > .3 ? [gx / vh, gz / vh] : [-sin(yaw), -cos(yaw)], af = this.acc.x * hd[0] + this.acc.z * hd[1];
    if (this.wasAir && !up) { this.impact = clamp(-min(fell, vel.y) / 16, .12, 1); this.land = max(this.land, this.impact); this.puff = this.impact; } this.wasAir = up; this.land *= exp(-dt * mix(4.8, 2.9, this.impact)); if (this.land < .004) this.land = 0;
    // ---- which pose, how much
    const want = { idle: 0, walk: 0, run: 0, sprint: 0, surf: 0, jump: 0, hop: 0, fall: 0, glide: 0, dive: 0, ride: 0 }, riding = st === 'ride' ? 1 : on ? ss(6, 10, hypot(cx, cz)) * (1 - ss(.8, 2.4, vh)) : 0;
    if (up) { const dv = st === 'dive' ? 1 : st === 'glide' || st === 'fly' || st === 'flap' ? 0 : ss(-20, -28, vel.y), gl = (st === 'glide' || st === 'fly' || st === 'flap' ? 1 : st === 'jump' || vel.y > -.4 ? 0 : ss(-13, -6, this.ay)) * (1 - dv), r = 1 - dv - gl, j = r * ss(-3.5, 2, vel.y), go = ss(1.5, 6, vh); want.dive = dv; want.glide = gl; want.jump = j * go; want.hop = j * (1 - go); want.fall = r - j; }
    else if (riding > .99) want.ride = 1; else if (st === 'surf' || (st !== 'run' && vh > 14.5)) want.surf = 1; else { const a = ss(.1, .9, vh), b = ss(2.2, 4.4, vh), c = ss(5.6, 9, vh); want.idle = (1 - a) * (1 - riding); want.ride = (1 - a) * riding; want.walk = a * (1 - b); want.run = b * (1 - c); want.sprint = c; }
    let sum = 0; const kw = this.snap ? 1 : follow(dt, up ? want.glide > .5 ? 6 : 13 : want.ride + W.ride > .5 ? 4 : 10); for (const n in W) { W[n] += (want[n] - W[n]) * kw; if (W[n] < 1e-4) W[n] = 0; sum += W[n]; } for (const n in W) W[n] /= sum; this.air += ((up ? 1 : 0) - this.air) * (this.snap ? 1 : follow(dt, up ? 14 : 20)); const air = this.air, gr = 1 - air;
    T.fill(0); for (const n in W) if (W[n]) { const p = POSE[n], w = W[n]; for (let i = 0; i < NP; i++) T[i] += p[i] * w; }
    const over = (p, k, a, b) => { if (k > .001) for (let i = a; i < b; i++) T[i] = mix(T[i], p[i], k); };
    // ---- standing still becomes a picture
    const V = this.vignette, P_ = this.pic, calm = W.idle * gr; let pics = 0; for (const n of PICTURES) { P_[n] += ((V && V.name === n ? clamp(V.k) : 0) - P_[n]) * follow(dt, 3.2); if (P_[n] < 1e-3) P_[n] = 0; const k = P_[n] * calm; pics = max(pics, k); over(POSE[n], k, 0, LG); }
    // ---- gait: arms against legs
    const moving = !up && want.surf + want.ride < .5 && vh > .45, cad = table(CADENCE, vh); this.duty = min(table(DUTY, vh), table(REACH, vh) * cad / 2 / max(vh, .1)); this.steps(dt, vh, yaw, hd, moving, up, W.surf, cad, want.ride > .5);
    const ph = TAU * this.phase, c1 = cos(ph), cs = cos(ph - PI * this.duty), c2 = cos(2 * ph - TAU * this.duty), swing = (s, w, ...a) => { if (!w) return; const [u, f] = arm(...a), q = AR + s * NA; for (let k = 0; k < 3; k++) { T[q + 2 + k] += u[k] * w; T[q + 5 + k] += f[k] * w; } };
    for (const s of [0, 1]) { const a = s ? c1 : -c1; swing(s, W.walk, 1 + 19 * a, 8, 18 + 9 * a, 5); swing(s, W.run, -10 + 35 * a, 13, 74 + 15 * a, 15); swing(s, W.sprint, -57 + 9 * a, 15 + 5 * s, 15 - 6 * a, 4); }
    const lean = clamp(af * .013, -.20, .16) * gr; T[3] -= lean; T[6] -= lean * .5; T[12] += lean * .8;
    // ---- standing still is never still
    const br = sin(t * TAU / 4.4), id = W.idle; this.shift += (this.shiftT - this.shift) * follow(dt, 1.6); if (id > .5 && t > (this.nextShift ||= t + 6)) { this.nextShift = t + 6 + 7 * abs(sin(t * 7.1)); this.shiftT = -this.shiftT * mix(.75, 1, abs(sin(t * 3.3))); }
    const sh = this.shift * id; T[0] += .026 * sh; T[5] += 3.4 * D * sh; T[4] += -5 * D * sh; T[8] -= 4.6 * D * sh; T[7] += 5 * D * sh; T[11] += 1.6 * D * sh; T[1] -= .004 * abs(sh); T[6] += (br * 1.0) * D * (id + .3); for (const s of [0, 1]) { T[AR + s * NA] += (.012 + .012 * br) * id; T[LG + s * NL + 4] += (s ? .16 : .02) * id; }
    // ---- flight: the spine follows the wind
    const desc = atan2(-vel.y, max(vh, .5)), full = ss(.5, 7, vh); T[3] += W.glide * -mix(.26, .92 + clamp(desc, -.5, .8) * .7, full) + W.dive * -min(PI / 2 + desc - .06, 2.75); const fl = st === 'flap' ? sin(clamp((pl.stateTime || 0) / .62) * TAU) : 0;
    for (const s of [0, 1]) { const q = AR + s * NA; T[q + 4] += W.glide * (.60 * fl + .035 * sin(t * 1.7 + s)); T[q + 7] += W.glide * (.82 * fl + .05 * sin(t * 1.7 + s - .7)); T[LG + s * NL + 2] += (W.glide + W.dive) * .025 * sin(t * 2.1 + s * 2.4); T[LG + s * NL] += W.fall * .02 * sin(t * 3 + s); }
    const bank = up ? (abs(pl.roll || 0) > 1e-3 ? pl.roll : clamp(this.rate * .85, -.9, .9) * (W.glide + W.dive)) : clamp(this.rate * vh * .021, -.42, .42); this.bank += (bank - this.bank) * follow(dt, 6);
    // ---- landing folds, calling opens
    over(POSE.land, clamp(this.land * 1.5) * gr, 0, LG);
    const tc = G.uCall.value.w; let ca = tc >= 0 ? ss(0, .26, tc) * (1 - ss(1.2, 2.2, tc)) : 0; if (st === 'call') ca = max(ca, ss(0, .3, pl.stateTime || 0)); this.call = ca; over(POSE.call, ca * mix(1, .35, W.glide + W.dive) * mix(1, .7, W.surf) * mix(1, .8, W.ride), 0, LG); const hold = clamp(this.hold || 0); over(POSE.trail, hold * W.surf * (1 - ca), AR, AR + NA); over(POSE.blade, hold * ca, AR, AR + NA); if (hold > .001) { T[AR + 11] = mix(T[AR + 11], 1, hold); T[AR + 12] = mix(T[AR + 12], .9, hold); } const fla = tc >= 0 ? ss(0, .07, tc) * exp(-tc * 1.5) : st === 'call' ? 1 : 0; this.seam = 1 + .10 * br + 1.7 * fla;
    // ---- eyes: something calls, or a glance now and then
    let ly = 0, lp = 0; if (this.gaze) { const e = sub([this.gaze.x - this.org.x, this.gaze.y - this.org.y, this.gaze.z - this.org.z], this.P[B.head]); ly = clamp(turn(atan2(-e[0], -e[2]) - yaw), -1.15, 1.15); lp = clamp(atan2(e[1], hypot(e[0], e[2])), -.6, .7); } else { const g = this.glance; if ((g[2] -= dt) < 0) { const r = abs(sin(t * 12.9898) * 43758.5) % 1, q = abs(sin(t * 78.233) * 12543.1) % 1; g[0] = r < .4 ? 0 : (q - .5) * 1.7; g[1] = (r - .45) * .34; g[2] = 1.4 + 3.6 * q; } ly = g[0] * id * (1 - ca) * (1 - .75 * pics); lp = g[1] * id * (1 - ca) * (1 - .75 * pics); if (moving) ly += clamp(this.rate * .22, -.5, .5); if (pics > .05) { const q = calm * ss(-.75, -.2, sin(t * .43) + .3 * sin(t * 1.13)); ly += (P_.raven * .34 - P_.moon * .32 + P_.candle * .10) * q; lp += (P_.raven * -.02 - P_.petals * .34 - P_.candle * .12 - P_.moon * .02) * q; } } this.eyes[0] += (clamp(ly - this.look[0], -.55, .55) - this.eyes[0]) * follow(dt, 26); this.eyes[1] += (clamp(lp - this.look[1], -.35, .30) - this.eyes[1]) * follow(dt, 26); this.look[0] += (ly - this.look[0]) * follow(dt, 4.5); this.look[1] += (lp - this.look[1]) * follow(dt, 4.5);
    // ---- springs
    const x = this.x, v = this.v; if (this.snap) { x.set(T); v.fill(0); this.snap = false; } else { const n = ceil(dt * 120), d = dt / max(n, 1); for (let k = 0; k < n; k++) for (let i = 0; i < NP; i++) { const w = TAU * FQ[i]; v[i] += (w * w * (T[i] - x[i]) - 2 * ZT[i] * w * v[i]) * d; x[i] += v[i] * d; } }
    // ---- hips, then everything that hangs from them
    const { P, Q } = this, bob = (W.walk * -.014 + W.run * .038 + W.sprint * .044) * c2, sway = cs * (W.walk * .020 + W.run * .010 + W.sprint * .006), hipYaw = c1 * (W.walk * 5 + W.run * 9 + W.sprint * 11) * D, hipRoll = cs * (W.walk * 3 + W.run * 4 + W.sprint * 4.5) * D;
    const Qy = qaxis(Y, yaw), Qb = qmul(Qy, qaxis(Z, this.bank)), Qp = qmul(Qb, euler(x[3], x[4] + hipYaw, x[5] + hipRoll)), hy = PEL[1] + x[1] - bob * gr, o = [x[0] + sway, hy, x[2] + PEL[2]], pel = mix3(qrot(Qb, o), add(qrot(Qy, [o[0], 0, o[2]]), [0, hy, 0]), air); let lim = 9;
    for (const S of SIDE) { const f = this.feet[S.i], q = qmul(qmul(qaxis(Y, f.yaw), f.tilt), qaxis(X, -f.heel)), a = sub(f.rel, qrot(q, S.ball)), o_ = qrot(Qp, S.hip), dx = a[0] - pel[0] - o_[0], dz = a[2] - pel[2] - o_[2], m = (S.l1 + S.l2) * .996; f.q = q; f.a = a; f.o = o_; lim = min(lim, a[1] + sqrt(max(.03, m * m - dx * dx - dz * dz)) - o_[1] + (1 - f.near) * .6); }
    const need = max(0, pel[1] - lim); this.def += (need - this.def) * follow(dt, need > this.def ? 40 : 14); pel[1] -= min(this.def, .30) * gr; P[B.pelvis] = pel; Q[B.pelvis] = Qp;
    for (const S of SIDE) {
      const f = this.feet[S.i], l = LG + S.i * NL, H = add(pel, f.o), Af = add(H, qrot(Qp, [S.s * x[l], x[l + 1], x[l + 2]])); let a = mix3(f.a, Af, air), d = sub(a, H), L = len(d); const m = (S.l1 + S.l2) * .9985; if (L > m) { a = add(H, d, m / L); d = sub(a, H); L = m; } L = max(L, .12); const E = unit(d);
      const ky = mix(f.yaw, yaw + x[4], .5) - S.s * x[l + 4], lat = mix3(qrot(qaxis(Y, ky), X), qrot(Qp, qrot(qaxis(Y, -S.s * x[l + 4]), X)), air), side = orth(S.i && W.ride > .001 ? unit(mix3(lat, Y, W.ride)) : lat, E), F_ = cross(side, E), ca_ = clamp((S.l1 * S.l1 + L * L - S.l2 * S.l2) / (2 * S.l1 * L), -1, 1), sa = sqrt(1 - ca_ * ca_), K = add(add(H, E, S.l1 * ca_), F_, S.l1 * sa);
      Q[S.thigh] = carry(S.t1, S.x1, unit(sub(K, H)), side); Q[S.shin] = carry(S.t2, S.x2, unit(sub(a, K)), side); Q[S.foot] = qmix(f.q, qmul(Q[S.shin], qaxis(X, -x[l + 3])), air); Q[S.toe] = qmul(Q[S.foot], qaxis(X, mix(min(f.heel, 1.1) * f.flat - .52 * (1 - f.flat), -.55, air))); P[S.thigh] = H; P[S.shin] = K; P[S.foot] = a; P[S.toe] = add(a, qrot(Q[S.foot], S.ball));
      if (up) { f.rel = P[S.toe].slice(); f.lock = f.step = false; f.yaw = yaw; f.heel = .35; f.tilt = [0, 0, 0, 1]; }
    }
    const link = (b, p, q) => { P[b] = add(P[p], qrot(Q[p], sub(bind(b), bind(p)))); Q[b] = q ? qmul(Q[p], q) : Q[p]; }, sw = x[7] - hipYaw * 1.7, sr = x[8] - hipRoll * 1.25; link(B.spine, B.pelvis, euler(x[6] * .30, sw * .30, sr * .3)); link(B.ribs, B.spine, euler(x[6] * .35, sw * .35, sr * .35)); link(B.chest, B.ribs, euler(x[6] * .35, sw * .35, sr * .35)); link(B.neck, B.chest, euler(x[9] + this.look[1] * .4, x[10] + this.look[0] * .42 - sw * .3 - this.x[4] * .1, x[11])); link(B.head, B.neck, euler(x[12] + this.look[1] * .6, x[13] + this.look[0] * .58, x[14] - this.look[0] * .12 - this.bank * .4 * gr));
    const Qc = Q[B.chest]; this.reach(Qy);
    for (const S of SIDE) {
      const q = AR + S.i * NA, U0 = unit([S.s * x[q + 2], x[q + 3], x[q + 4]]), W0 = unit([S.s * x[q + 5], x[q + 6], x[q + 7]]), cu = x[q] + max(0, U0[1] + .1) * .36, tw = (a, r) => qaxis(a, r * S.s); link(S.clav, B.chest, qmul(qaxis(Z, S.s * cu), qaxis(Y, S.s * (x[q + 1] - U0[2] * .10)))); link(S.arm, S.clav); let U = qrot(Qc, U0), Wd = qrot(Qc, W0); const pin = this.pins[S.i]; if (pin.k > .001) { const [u, w] = bend(P[S.arm], pin.T, pin.pole); U = unit(mix3(U, u, pin.k)); Wd = unit(mix3(Wd, w, pin.k)); }
      const ax_ = unit(add(cross(U, Wd), cross(U, qrot(Qc, FW)), .14)); Q[S.arm] = carry(S.d1, S.a1, U, orth(ax_, U)); link(S.fore, S.arm); Q[S.fore] = carry(S.d2, S.a2, Wd, orth(ax_, Wd)); link(S.hand, S.fore, qmul(tw(S.h, x[q + 8]), qmul(tw(S.l, x[q + 9]), tw(S.n_, x[q + 10])))); if (pin.k > .001) { const f = unit(pin.to); Q[S.hand] = qmix(Q[S.hand], carry(S.h, S.n_, f, orth(pin.face, f)), pin.k); }
      const c = x[q + 11]; for (const [a, b, o1, k] of S.fingers) { link(a, S.hand, tw(S.l, o1 + c * k * .85)); link(b, a, tw(S.l, c * k * 1.1)); } link(S.thb[0], S.hand, tw(S.h, -x[q + 12] * .5)); link(S.thb[1], S.thb[0], tw(S.l, x[q + 12] * .35));
    }
    const lift = max(x[AR + 3], x[AR + NA + 3]) ; this.wing += (clamp(ss(-.35, .1, lift) * max(air, ca) * (1 - W.dive)) - this.wing) * follow(dt, 7);
    const dq = this.dq; for (let b = 0; b < NB; b++) { const r = Q[b], p = sub(P[b], qrot(r, bind(b))), i = b * 8; dq[i] = r[0]; dq[i + 1] = r[1]; dq[i + 2] = r[2]; dq[i + 3] = r[3]; dq[i + 4] = .5 * (p[0] * r[3] + p[1] * r[2] - p[2] * r[1]); dq[i + 5] = .5 * (-p[0] * r[2] + p[1] * r[3] + p[2] * r[0]); dq[i + 6] = .5 * (p[0] * r[1] - p[1] * r[0] + p[2] * r[3]); dq[i + 7] = -.5 * (p[0] * r[0] + p[1] * r[1] + p[2] * r[2]); }
  }
  /** hands that must not slide: on the pommel of a planted sword, on the back of a creature, on a knee */
  reach(Qy) {
    const { pins, pic, w: W } = this, calm = W.idle * (1 - this.air) * (1 - this.call), at = v => qrot(Qy, v), set = (i, k, T, pole, to, face) => Object.assign(pins[i], { k, T: at(T), pole: at(pole), to: at(to), face: at(face) }); for (const p of pins) p.k = 0;
    if (pic.planted * calm > .01) { const k = ss(.35, .95, pic.planted * calm), y = clamp(this.under([0, 0, 0]), -.2, .2); set(0, k, [.030, 1.289 + y, -.233], [1, -.42, .1], [-.38, -.32, -.87], [0, -.94, .34]); set(1, k, [-.033, 1.317 + y, -.226], [-1, -.42, .1], [.42, -.34, -.84], [0, -.93, .36]); }
    if (W.ride > .01) { const k = ss(.3, .95, W.ride) * (1 - this.call), K = this.P[SIDE[0].shin], g = this.palm = mix(this.palm ?? 0, clamp(this.under(at([-.36, 0, .07])), -.30, .30), .2); set(1, k, [-.36, g + .050, .07], [-.6, .25, .75], [-.72, -.06, -.69], [0, -1, 0]); if (!this.hold) { const p = qrot([-Qy[0], -Qy[1], -Qy[2], Qy[3]], K); set(0, k, [p[0] + .035, p[1] + .062, p[2] + .075], [1, -.35, .5], [-.16, -.42, -.89], [0, -.90, .42]); } }
  }
  /** height of the ground below a point, relative to the hero */
  under(v) { return this.ctx.world.groundAt(this.org.x + v[0], this.org.z + v[2], this.org.y + .7) - this.org.y; }
  /** where the feet are: planted in the world, on their way, or carried along */
  steps(dt, vh, yaw, hd, moving, up, surf, cad, ride) {
    if (up) { this.stride = false; return; } const w = this.ctx.world, R = [this.org.x + this.trav[0], this.org.y, this.org.z + this.trav[1]], rt = [-hd[1], hd[0]], Qy = qaxis(Y, yaw), run = ss(1.8, 5, vh), duty = this.duty;
    const ground = (x, z) => w.groundAt(x - this.trav[0], z - this.trav[1], R[1] + .7) - R[1], plant = f => { f.lock = true; f.step = false; f.p = add(R, f.rel); const g = ground(f.p[0], f.p[2]); if (abs(g) < .9) f.p[1] = R[1] + g + SOLE; f.rel = sub(f.p, R); const n = w.normalAt?.(f.p[0] - this.trav[0], f.p[2] - this.trav[1], undefined, .12, R[1] + .7); if (n && n.y < .9995) { const c = cross(Y, [n.x, n.y, n.z]), s = len(c), a = min(atan2(s, n.y), .6); f.tilt = s > 1e-4 ? qaxis(c.map(q => q / s), a) : [0, 0, 0, 1]; } else f.tilt = [0, 0, 0, 1]; };
    const Ls = vh * duty * 2 / cad, a0 = -(Ls / 2 - .10), a1 = Ls / 2 + .10, Tw = (1 - duty) * 2 / cad, sl = -min(vh * Tw, 1.3), along = s => curve(KEYS, [a0, mix(mix(a0, a1, .26), a0 - .15, run), mix(mix(a0, a1, .64), .03, run), mix(mix(a0, a1, .97), a1 + .11, run), a1], sl * run, sl * .55, s), high = s => curve(KEYS, [0, mix(.080, .39, run), mix(.045, .33, run), mix(.034, .15, run), 0], mix(.5, 2.6, run), mix(-.2, -.9, run), s);
    if (moving && !this.stride) { const q = i => this.feet[i].rel[0] * hd[0] + this.feet[i].rel[2] * hd[1]; this.phase = q(0) < q(1) ? duty : duty + .5; } if (moving) this.phase = (this.phase + dt * cad / 2) % 1; this.stride = moving;
    this.feet.forEach((f, i) => {
      const s = i ? -1 : 1; let heel = 0, flat = 1, near = 1; if (f.lock) { if (this.on) { const g = ground(f.p[0], f.p[2]); if (abs(g) < .9) f.p[1] = R[1] + g + SOLE; } f.rel = sub(f.p, R); }
      if (ride) { const to = add(qrot(Qy, i ? [.055, 0, -.25] : [.125, 0, -.36]), [0, SOLE, 0]), k = follow(dt, 7); f.lock = f.step = false; f.rel = mix3(f.rel, to, k); f.rel[1] = mix(f.rel[1], clamp(ground(R[0] + f.rel[0], R[2] + f.rel[2]), -.3, .3) + SOLE, k); f.yaw += turn(yaw + (i ? -1.45 : -.10) - f.yaw) * k; }
      else if (surf > .5) { const to = add(qrot(Qy, i ? [-.05, 0, -.40] : [.07, 0, .30]), [0, SOLE, 0]), k = follow(dt, 11); f.lock = false; f.step = false; f.rel = mix3(f.rel, to, k); f.rel[1] = mix(f.rel[1], ground(R[0] + f.rel[0], R[2] + f.rel[2]) + SOLE + .012, k); f.yaw += turn(yaw + (i ? -.95 : -1.30) - f.yaw) * k; heel = i ? .05 : .22; near = .9; }
      else if (moving) { const ph = (this.phase + i * .5) % 1; if (ph < duty) { if (!f.lock) plant(f); const u = ph / duty; heel = curve([0, .45, 1], [mix(-.10, .16, run), mix(0, .06, run), mix(.75, 1.0, run)], 0, 1.2, u); }
        else { const q = (ph - duty) / (1 - duty), b = [hd[0] * along(q) + rt[0] * s * mix(.070, .042, run), 0, hd[1] * along(q) + rt[1] * s * mix(.070, .042, run)]; if (f.lock || f.step || !f.sw) { const z = [hd[0] * a0 + rt[0] * s * .05, ground(R[0] + f.rel[0], R[2] + f.rel[2]) + SOLE, hd[1] * a0 + rt[1] * s * .05]; f.off = q < .5 ? sub(f.rel, z) : sub(f.rel, [b[0], ground(R[0] + b[0], R[2] + b[2]) + SOLE + high(q), b[2]]); f.q0 = q; f.lock = false; f.step = false; f.sw = true; }
          b[1] = ground(R[0] + b[0], R[2] + b[2]); if (abs(b[1]) > .8) b[1] = 0; b[1] += SOLE + high(q); f.rel = add(b, f.off, 1 - ss(f.q0, min(f.q0 + .6, 1), q)); f.yaw += turn(yaw - s * .06 - f.yaw) * follow(dt, 14); heel = curve(KEYS, [mix(.75, 1.0, run), mix(.55, 1.65, run), mix(.12, .95, run), mix(-.18, .42, run), mix(-.10, .16, run)], 1, 0, q); flat = ss(.8, 1, q) + 1 - ss(0, .12, q); near = ss(.8, 1, q); } if (f.lock) f.sw = false; }
      else { f.sw = false; const g = add(qrot(Qy, [REST[i][0], 0, REST[i][1]]), [0, 0, 0]), other = this.feet[1 - i], far = hypot(g[0] - f.rel[0], g[2] - f.rel[2]), dy = turn(yaw + RESTYAW[i] - f.yaw); if (!f.lock && !f.step || f.lock && !other.step && (far > .13 || abs(dy) > .55)) { f.step = true; f.lock = false; f.t = 0; f.from = add(R, f.rel); f.dur = clamp(.20 + far * .5, .22, .42); }
        if (f.step) { f.t = min(1, f.t + dt / f.dur); const k = ss(0, 1, f.t), p = sub(f.from, R); f.rel = [mix(p[0], g[0], k), 0, mix(p[2], g[2], k)]; f.rel[1] = mix(p[1], ground(R[0] + f.rel[0], R[2] + f.rel[2]) + SOLE, k) + .07 * sin(PI * f.t) * ss(0, .15, far + .1); f.yaw += dy * follow(dt, 12); near = ss(.5, 1, f.t); heel = .3 * sin(PI * f.t); if (f.t >= 1) plant(f); } else heel = (i ? .16 : -.05) + .06 * this.shift * s; }
      f.heel += (heel - f.heel) * follow(dt, 32); f.flat += (flat - f.flat) * follow(dt, 26); f.near = near;
    });
  }
}
