// Anything large that swims, through water or through the air. In front of its nose it lays a road, two metres at a time, never turning tighter than its body can; the body bends along that road.
// Sing, and it comes. Stand on its back, and it goes where you look.
import * as THREE from 'three';
import { G } from '../../core/globals.js';
import { dubins } from './road.js';

const { max, min, hypot, exp, sin, cos, abs, sqrt, PI, atan2 } = Math;
export const PN = 512, DS = 2, LOOP = PN * DS, f = x => (x < 0 ? `(${(+x).toFixed(5)})` : (+x).toFixed(5)), mod = (a, n) => ((a % n) + n) % n, clamp = (x, a, b) => min(b, max(a, x));

export const ROAD = /* glsl */`
  uniform sampler2D tRoad; uniform vec4 uWhale; uniform vec3 uHue, uHue2; uniform float uBeatW, uSunk, uWake; // metres along the road now, a frame ago · size · beat of the tail, and how far it beat since the last frame
  vec3 road(float u){ float x = mod(u, ${f(LOOP)})*${f(1 / DS)}, i = floor(x); return mix(texelFetch(tRoad, ivec2(int(i)%${PN}, 0), 0).xyz, texelFetch(tRoad, ivec2((int(i)+1)%${PN}, 0), 0).xyz, x-i); }
  // the frame of the body where it stands on the road: x forward, y up, z right; it leans into its turns
  mat3 stance(float u, out vec3 c){ float d = uWhale.z*.07; vec3 a = road(u-d), b = road(u+d), m = road(u); c = (a+b+m*2.)*.25; vec3 t = normalize(b-a), r = normalize(cross(t, vec3(0.,1.,0.))); float lean = clamp(dot(normalize(road(u+d*2.5)-m)-normalize(m-road(u-d*2.5)), r)*1.3, -.6, .6); vec3 q = cross(r, t); return mat3(t, q*cos(lean)+r*sin(lean), r*cos(lean)-q*sin(lean)); }`;

export class Swimmer {
  /** way: places it likes to pass, [x, y, z], again and again · or mind(whale): asked for the next place each time it has reached one, answers with whale.go(…)
   *  from, dir: where it begins · glass: it may swim below the black mirror · posts: [[x, z, radius, height]…] to stay clear of · avoid(p, want): the realm's own rules
   *  hue, hue2: the light on its edges and in its songs · pearl: a living stone instead of a night
   *  lead: { whale, back, side, up } it keeps beside another, so many metres behind, to the right, above · still: it sleeps where it hangs, a stone, until life reaches it
   *  low: how deep whoever rides it may take it · hears: how far away it can hear you */
  constructor({ engine, world, audio, player, way = null, mind = null, from = null, dir = [0, 0, -1], size = 104, speed = 11.5, hue = [.30, .62, 1], hue2 = [1, .66, .28], glass = false, posts = [], avoid = null, lead = null, still = false, low = -1e4, hears = 520, shore = null, rock = null }) {
    const D = this.D = new Float32Array(PN * 4), tex = this.tex = new THREE.DataTexture(D, PN, 1, THREE.RGBAFormat, THREE.FloatType), V = () => new THREE.Vector3();
    Object.assign(this, { world, engine, audio, player, way, mind, glass, posts, avoid, size, speed, pace: speed, v: speed, head: 0, laid: 0, t: 0, next: 6, pos: V(), head3: V(), p: V(), d: V(), bend: V(), goal: V(), reach: 40, left: 1e9, stop: -1, touched: -9, called: -99, steered: -9, tight: .85, lead, low, hears, shore, rock, pass: null, asleep: still, wake: still ? 0 : 1, shake: 0, out: { y: 0, normal: V().set(0, 1, 0), vel: V() }, a: V(), b: V(), W: V(), K: V(), n: 0, fT: V(), fR: V(), fQ: V(), fC: V(), fa: V(), fb: V(), fm: V() });
    const u = this.u = { tRoad: { value: tex }, uWhale: { value: new THREE.Vector4(0, 0, size, 0) }, uSong: { value: 0 }, uGlow: { value: 1 }, uHue: { value: new THREE.Vector3(...hue) }, uHue2: { value: new THREE.Vector3(...hue2) }, uBeatW: { value: 0 }, uSunk: { value: 0 }, uWake: { value: this.wake } }; this.beat = .145 * sqrt(104 / size); this.girth = .085 * size;
    if (way) { // it has been on its way for a while: swim in from three places back, and stop where it comes closest to where it should be seen first
      const N = way.length, F0 = V().set(...(from || way[0])), near = way.reduce((m, q, i) => (F0.distanceTo(this.a.set(...q)) < F0.distanceTo(this.b.set(...way[m])) ? i : m), 0), i = (near + N - 3) % N, swim = n => { this.head = 0; this.stop = i; this.place(way[i], way[(i + 1) % N].map((x, j) => x - way[i][j])); this.go(way[(i + 1) % N]); let best = 1e9, at = 0; for (let k = 0; k < n; k++) { this.head += DS; while (this.laid < this.head + 40) this.lay(); const q = this.at(this.head, this.a).distanceTo(F0); if (q < best) { best = q; at = k + 1; } } return at; };
      swim(swim(420)); this.u.uWhale.value.x = this.u.uWhale.value.y = this.head;
    } else if (lead) { this.beside(0, this.a); this.place(this.a.toArray(), lead.whale.d.toArray()); } else { this.place(from, dir); mind?.(this); } if (still) this.v = 0;
    this.mover = { ground: (x, z, y) => this.ground(x, z, y) }; world.movers.push(this.mover);
  }
  /** put it down here, facing there: behind it the road lies straight */
  place(p, dir) { this.p.set(...p); this.d.set(...dir).normalize(); this.bend.set(0, 0, 0); this.laid = Math.ceil((this.head + 40) / DS) * DS; this.p.addScaledVector(this.d, 40); const n = this.laid / DS; for (let i = 0; i < PN; i++) { const b = i * DS, j = mod(n - i, PN) * 4; this.D[j] = this.p.x - this.d.x * b; this.D[j + 1] = this.p.y - this.d.y * b; this.D[j + 2] = this.p.z - this.d.z * b; this.D[j + 3] = 1; } this.tex.needsUpdate = true; this.u.uWhale.value.y = this.u.uWhale.value.x = this.head; }
  /** a road that is decided already: path(s) → [x, y, z], s metres over ground from s0 to s1. It will be at s = 0 in so many seconds. Answers where on the road that is */
  pave(path, s0, s1, when, pace) {
    const { D, a, b } = this, U = (Math.ceil(this.head / LOOP) + 1) * LOOP; let s = s0, n = 0, here = 0; a.set(...path(s)); for (; s < s1 && n < PN; n++) { const j = mod(n, PN) * 4; D[j] = a.x; D[j + 1] = a.y; D[j + 2] = a.z; D[j + 3] = 1; if (s <= 0) here = U + n * DS - s; b.set(...path(s + DS)); const l = b.distanceTo(a); s += DS * DS / l; this.d.subVectors(b, a).normalize(); this.p.copy(a); a.set(...path(s)); }
    this.laid = U + (n - 1) * DS; this.bend.set(0, 0, 0); this.pass = null; this.head = here - pace * when; this.v = this.pace = pace; const v = this.u.uWhale.value; v.x = v.y = this.head; this.tex.needsUpdate = true; return here;
  }
  /** swim to a place. reach: how near is there · pace: metres a second · steep: how steeply it may climb (sine) · blind: nothing stands in the way */
  go(p, { reach = 40, pace = this.speed, steep = .42, tight = .85, blind = false } = {}) { this.blind = blind; this.goal.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]); this.reach = reach; this.pace = pace; this.steep = steep; this.tight = tight; this.left = this.goal.distanceTo(this.p) * 2.4 + 260; return this; }
  /** the lowest its spine may be over this spot: over land it clears it, in a lake it keeps its back dry */
  floor(x, z) { const T = this.world.terrain, w = this.glass ? -1e4 : G.uWaterY.value, S = this.size; if (!T) return w > -1e3 ? w - .035 * S : -1e4; const h = T.heightAt(x, z), k = min(1, max(0, (w - h - 1) / 4)); return (h + .1 * S + 4) * (1 - k) + (w - .035 * S) * k; }
  /** where it belongs, beside the one it follows, u metres farther on than its nose */
  beside(u, o) { const { whale: w, back, side, up } = this.lead, K = this.K, s = w.head - back + u, t = this.t; if (s < w.laid - 4) { w.at(s, o); w.at(s - 4, K); K.subVectors(o, K).normalize(); } else { K.copy(w.d); o.copy(w.p).addScaledVector(w.d, s - w.laid); } const l = hypot(K.x, K.z) || 1, sd = side * (1 + .28 * sin(t * .11 + side)) / l; o.x -= K.z * sd; o.z += K.x * sd; o.y += up + (this.asleep ? 0 : 6 * sin(t * .17 + up)); return o; }
  /** the frame of the body u metres along the road, as the shader has it: fT forward, fQ up, fR right, fC centre; answers how far it leans */
  frame(u) { const { fT: T, fR: R, fQ: Q, fC: C, fa: a, fb: b, fm: m } = this, d = this.size * .07; this.at(u, m); this.at(u + d * 2.5, a).sub(m).normalize(); this.at(u - d * 2.5, b).sub(m).normalize(); T.addVectors(a, b); const bx = T.x, bz = T.z; this.at(u - d, a); this.at(u + d, b); C.copy(m).multiplyScalar(2).add(a).add(b).multiplyScalar(.25); T.subVectors(b, a).normalize(); const l = hypot(T.x, T.z) || 1; R.set(-T.z / l, 0, T.x / l); Q.crossVectors(R, T); return clamp((bx * R.x + bz * R.z) * 1.3, -.6, .6); }
  /** two more metres of road */
  lay() {
    const { p, d, W, K, bend, goal, size: S } = this; if (this.lead) { this.beside(this.laid - this.head + 40, goal); this.left = 1e9; } W.subVectors(goal, p); let far = W.length(); this.left -= DS;
    const plan = this.lead || this.ridden ? null : this.pass; if (plan) { const P = plan.P; while (plan.i < P.length - 1 && W.set(...P[plan.i]).distanceTo(p) < 30) plan.i++; goal.set(...P[plan.i]); W.subVectors(goal, p); far = W.length(); }
    if (!this.lead && !this.ridden && (plan ? plan.i === plan.P.length - 1 && far < 40 : far < this.reach || this.left < 0)) { this.pass = null; this.tight = .85; this.steep = .42; if (this.way) { this.stop = (this.stop + 1) % this.way.length; this.go(this.way[(this.stop + 1) % this.way.length]); } else if (this.mind) this.mind(this); W.subVectors(goal, p); far = W.length(); }
    W.multiplyScalar(1 / (far || 1)); const flat = hypot(d.x, d.z) || 1, fx = d.x / flat, fz = d.z / flat; let up = -9; for (const q of [12, 40, 80, 130]) { const need = (this.floor(p.x + fx * q, p.z + fz * q) - p.y) / q; if (q < 20 || need > .2) up = max(up, need); } if (up > W.y) W.y = up * 1.15 + .03; // it climbs late: it likes to be near things
    if (!this.blind && !plan) for (const [x, z, r, h] of this.posts) { const ox = x - p.x, oz = z - p.z, on = ox * fx + oz * fz, R = r + .12 * S; if (abs(p.y) > h + .1 * S || on < -R || on > 260) continue; const side = ox * -fz + oz * fx; if (abs(side) < R) { const k = (1 - abs(side) / R) * min(1, 150 / max(on, 20)) * 1.6 * (side > 0 ? -1 : 1); W.x += -fz * k; W.z += fx * k; } }
    if (!this.blind && !plan) this.avoid?.(p, W, d); const st = plan ? plan.steep || .5 : this.ridden ? .45 : this.steep, wl = hypot(W.x, W.z) || 1e-4, c0 = W.y / hypot(wl, W.y); if (abs(c0) > st) W.y = Math.sign(c0) * wl * st / sqrt(1 - st * st); W.normalize();
    const c = W.dot(d); K.copy(W).addScaledVector(d, -c); let kl = K.length(); if (kl < .02 && c < 0) { K.set(-fz, 0, fx); kl = 1; } const turn = Math.atan2(kl, c), k = plan ? min(2 * sin(min(turn, 1.57)) / max(far, 14), 1 / (S * .48)) : min(turn / 38, 1 / (S * this.tight)); if (kl > 1e-5) K.multiplyScalar(k / kl); else K.set(0, 0, 0);
    bend.lerp(K, 1 - exp(-DS / (S * .13))); d.addScaledVector(bend, DS).normalize(); p.addScaledVector(d, DS); this.laid += DS; const j = mod(this.laid / DS, PN) * 4; this.D[j] = p.x; this.D[j + 1] = p.y; this.D[j + 2] = p.z; this.tex.needsUpdate = true;
  }
  /** a point of the road, metres along it */
  at(u, o = new THREE.Vector3()) { const D = this.D, x = mod(u, LOOP) / DS, i = Math.floor(x) % PN, j = (i + 1) % PN, k = x - Math.floor(x); return o.set(D[i * 4] + (D[j * 4] - D[i * 4]) * k, D[i * 4 + 1] + (D[j * 4 + 1] - D[i * 4 + 1]) * k, D[i * 4 + 2] + (D[j * 4 + 2] - D[i * 4 + 2]) * k); }
  /** move on: where to, how fast, and the road that takes */
  swim(dt, t) {
    this.t = t; const v = this.u.uWhale.value, P = this.player, wy = G.uWaterY.value, wet = wy > -1e3; v.y = v.x;
    // whoever stands on it steers with their eyes
    const mine = !!P && P.kind === 'mover' && t - this.touched < .4; if (mine && this.lead) this.lead.whale.steered = t; const up = !this.lead && !this.asleep && (mine || t - this.steered < .4);
    if (this.asleep && this.world.lifeAt(this.pos.x, this.pos.z) > .5 && (this.ready?.() ?? true)) this.rouse(); else if (!this.asleep && this.wake < 1) this.wake = min(1, this.wake + dt / 5); if (up !== !!this.ridden) { this.ridden = up; if (!up) { this.left = 0; } else this.world.emit('ride', this); }
    if (up) { const q = this.engine.camera.getWorldDirection(this.W); this.goal.copy(this.p).addScaledVector(q, 170); this.goal.y += 14; const lo = max(this.floor(this.p.x, this.p.z), wet ? wy + 3 : this.low); this.goal.y = min(max(this.goal.y, lo), 190); if (hypot(this.p.x, this.p.z) > 1500) this.goal.set(0, this.p.y, 0); this.pace = this.speed * 1.7; this.tight = .62; }
    if (up) this.pass = null; else if (this.pass) { const a = this.pass, q = hypot(this.pos.x - a.c.x, this.pos.z - a.c.z), S = this.size, k = clamp((q - .45 * S - 10) / (S + 40), 0, 1); this.called = t; this.pace = a.pace || this.speed * (.46 + (q > 360 ? 2.3 : q > 200 ? 1.6 : 1.1) * k * k * (3 - 2 * k)); if (t - a.t > 130) { this.pass = null; this.left = 0; } } else if (this.t - this.called < 3) this.pace = this.speed; // it hurries, and then it takes its time
    if (this.lead) { const w = this.lead.whale; this.beside(0, this.a).sub(this.head3); this.pace = w.v * clamp(1 + this.a.dot(this.d) / 70, .5, 1.7); }
    this.v += ((this.asleep ? 0 : this.pace) - this.v) * min(1, dt * (.18 + .37 * this.wake)); this.u.uWake.value = this.wake; this.head += dt * this.v; while (this.laid < this.head + 40) this.lay();
    v.x = this.head; if (!dt) v.y = v.x; this.at(this.head - this.size * .45, this.pos); this.at(this.head, this.head3);
  }
  /** life has reached it */
  rouse() { this.asleep = false; if (this.t < 1) { this.wake = 1; this.v = this.pace; return; } this.stir?.(); this.world.emit('rouse', this); }
  /** somebody sings to it: it sings back, if it is near enough to hear, comes in fast, and passes slowly at their side: its back where their feet are, one leap away.
   * berths(p, x, z, run) → [[x, y, z, what it costs]…]: where it could pass somebody at p when it comes from there. rock(x, y, z, r): is something in the way? */
  answer(p) {
    if (this.asleep || this.ridden || p.distanceTo(this.pos) > this.hears) return; this.next = min(this.next, this.t + 1.6); if (this.pass && this.t - this.pass.t < 90 && p.distanceTo(this.pass.c) < 30) return; this.called = this.t;
    const S = this.size, o = this.p, a0 = atan2(this.d.z, this.d.x), run = .9 * S; let best = null;
    for (let i = 0; i < 24; i++) { const a = a0 + i / 12 * PI, ux = cos(a), uz = sin(a); for (const [x, y, z, extra] of this.berths(p, ux, uz, run)) {
      for (const e of [0, 80, 200]) for (const bow of this.rock ? [0, 42, -42, 90] : [0]) { const q = dubins(o.x + cos(a0) * e, o.z + sin(a0) * e, a0, x - ux * run, z - uz * run, a, .72 * S), len = e + q.len, ease = u => o.y + (y - o.y) * (u = min(1, u / (len * .94 + 1)), u * u * (3 - 2 * u)) + bow * sin(PI * u) ** 2; let cost = len + abs(bow) * .8 + max(0, abs(y - o.y) / .27 - len) * 5 + extra; if (best && cost >= best.cost) continue;
        const P = []; let u = e, hit = 0; if (e) P.push([o.x + cos(a0) * e * .5, ease(e * .5), o.z + sin(a0) * e * .5]); q.trace(9, (X, Z) => { u += 9; P.push([X, ease(u), Z]); }); for (let k = -run; k <= run * 1.3; k += 9) P.push([x + ux * k, y, z + uz * k]);
        for (const [X, Y, Z] of P) if (this.rock?.(X, Y, Z, this.girth) || this.posts.some(([a, b, r, h]) => Y < h + 1.2 * this.girth && hypot(X - a, Z - b) < r + this.girth)) hit++; cost += hit * 260; if (!best || cost < best.cost) best = { cost, P, len }; } } }
    this.pass = { c: p.clone(), t: this.t, P: best.P, i: 0 };
  }
  dispose() { this.tex.dispose(); const i = this.world.movers.indexOf(this.mover); if (i >= 0) this.world.movers.splice(i, 1); }
}
