// The eye that follows. Place and gaze lag separately, breathe with speed, lean a little into every curve, and keep the hero on the lower third.
//
//   rig.yaw rig.pitch   where the player looks (pitch < 0 = down) · rig.dist arm length in metres (wheel) · rig.calm = reduced motion
//   rig.kick(0..1)      trauma: smooth noise through the lens · rig.thump(m/s) a landing felt in the knees · rig.snap() cut to the hero
//   rig.free = true     someone else holds the camera (cinema, harness). The rig keeps solving, so
//   rig.pose(out)       always fills { pos, quat, target, fov } with the shot the rig would take right now, and
//   rig.free = false    gives it back without a cut: from wherever the lens is, over 1.2 s, or call
//   rig.blendFrom(position, quaternion, fov, seconds) for your own timing
//   rig.photo           set by photo mode: { pos, yaw, pitch, roll, fov }
import * as THREE from 'three';
import { G } from '../core/globals.js';

const { sin, cos, tan, atan, atan2, hypot, abs, min, max, exp, PI } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), sat = x => clamp(x, 0, 1), mix = (a, b, k) => a + (b - a) * k, ease = (r, h) => 1 - exp(-r * h), wrap = a => atan2(sin(a), cos(a)), ramp = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const V3 = () => new THREE.Vector3(), A = V3(), B = V3(), D = V3(), R = V3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
const REST = -.13, CHEST = 1.42; // resting tilt; what the lens cares about, metres above the feet
const hash = i => { i = Math.imul(i ^ i >>> 15, 0x2c1b3c6d); i = Math.imul(i ^ i >>> 12, 0x297a2d39); return ((i ^ i >>> 15) >>> 0) / 2147483648 - 1; }, noise = (t, s) => { const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10); return mix(hash(i + s * 7919), hash(i + 1 + s * 7919), u); };

/** trees stand outside the solids: how far a ray flies before it meets a trunk. A trunk never leaves its own cell */
const trunk = (w, F, x, y, z, L) => {
  const T = w.live?.forest, l = hypot(x, z); let best = Infinity; if (!T?.site || F.y > 60 || l < .02) return best; const c = T.cell, X = F.x + x * L, Z = F.z + z * L, i1 = Math.floor(max(F.x, X) / c), j1 = Math.floor(max(F.z, Z) / c);
  for (let j = Math.floor(min(F.z, Z) / c); j <= j1; j++) for (let i = Math.floor(min(F.x, X) / c); i <= i1; i++) { const s = T.site(i, j); if (!s) continue; const px = s[0] - F.x, pz = s[1] - F.z, a = (px * x + pz * z) / l, o = 4.84 - px * px - pz * pz + a * a; if (a > 0 && o > 0) { const t = (a - Math.sqrt(o)) / l; if (t > 0 && t < best) best = t; } } return best;
};
export class CameraRig {
  constructor(engine, player, input) {
    Object.assign(this, { engine, player, input, yaw: 0, pitch: REST, dist: 6, free: false, calm: false, photo: null, blend: null, wasFree: false }); player.rig = this;
    for (const k of ['focus', 'focusV', 'gaze', 'gazeV', 'trust', 'lead', 'last', 'P', 'aim', 'nudge']) this[k] = V3(); this.Q = new THREE.Quaternion(); this.fov = 50; this.rest();
  }
  /** the same for films: how far from F towards (x, z) before a trunk stands in the way */
  trunkAt(F, x, z, L) { return trunk(this.player.world, F, x, 0, z, L); }
  rest() { Object.assign(this, { quiet: 9, swing: 0, auto: 0, zoom: .85, zoomV: 0, wide: 0, wideV: 0, raise: 0, raiseV: 0, shake: 0, fly: 0, low: .3, slipY: 0, slipP: 0, toY: 0, toP: 0, tSeek: 0, arm: 1, blocked: 0, hold: 0, bank: 0, trauma: 0, dip: 0, dipV: 0, t: 0, idle: 0, vista: 0 }); }
  /** how far the player has lifted (+) or lowered (-) the gaze from rest: gliding steers by it */
  get lookPitch() { return this.pitch - REST; }
  kick(k) { this.trauma = min(1, this.trauma + k * (this.calm ? .15 : 1)); }
  thump(v) { v = min(v, 26) * (this.calm ? .3 : 1); this.dipV -= v * .055; if (v > 13) this.kick((v - 13) * .022); }
  snap() { const p = this.player; this.rest(); this.nudge.set(0, 0, 0); this.yaw = p.yaw; this.pitch = REST; this.blend = null; this.focus.copy(p.pos); this.gaze.copy(p.pos); this.last.copy(p.pos); this.trust.copy(p.vel); this.focusV.copy(p.vel); this.gazeV.copy(p.vel); this.lead.set(0, 0, 0); this.solve(0); if (!this.free) this.expose(this.P, this.Q, this.fov); }
  pose(out = {}) { (out.pos ||= V3()).copy(this.P); (out.quat ||= new THREE.Quaternion()).copy(this.Q); (out.target ||= V3()).copy(this.aim); out.fov = this.fov; return out; }
  blendFrom(position, quaternion, fov, seconds = 1.2) { this.blend = { p: position.clone(), q: quaternion.clone(), fov, t: 0, T: max(seconds, .01) }; }
  expose(p, q, fov) { const c = this.engine.camera; c.up.set(0, 1, 0); c.position.copy(p); c.quaternion.copy(q); c.fov = fov; }

  update(dt) {
    const c = this.engine.camera; if (this.photo) return this.shoot(dt); this.solve(dt); if (this.free) { this.wasFree = true; return; }
    if (this.wasFree) { this.wasFree = false; if (!this.blend && c.position.distanceToSquared(this.P) > .0025) this.blendFrom(c.position, c.quaternion, c.fov, 1.2); }
    const b = this.blend; if (!b) return this.expose(this.P, this.Q, this.fov); b.t += dt; let k = sat(b.t / b.T); k = k * k * k * (k * (k * 6 - 15) + 10); this.expose(A.lerpVectors(b.p, this.P, k), R4.slerpQuaternions(b.q, this.Q, k), mix(b.fov, this.fov, k)); if (b.t >= b.T) this.blend = null;
  }
  /** where the lens should be. dt = real seconds; internal steps keep 30 Hz and 165 Hz alike */
  solve(dt) {
    const p = this.player, i = this.input, w = p.world, own = !this.free && !i.locked, mouse = i.device === 'mouse', n = max(1, Math.ceil(dt * 120 - .01)), h = dt / n; this.t += dt;
    if (own) { const lx = i.look.x, ly = i.look.y; this.yaw -= lx; this.pitch = clamp(this.pitch - ly, -1.32, 1.2); if (i.wheel) this.dist = clamp(this.dist * exp(i.wheel), 3.2, 15); this.quiet = i.looking || abs(lx) + abs(ly) > 1e-5 ? 0 : this.quiet + dt; } else this.quiet += dt;
    if (this.last.distanceToSquared(p.pos) > 900) { A.subVectors(p.pos, this.last); this.focus.add(A); this.gaze.add(A); this.last.copy(p.pos); } // teleported: come along
    const s = p.state, sp = p.speed, V = hypot(sp, p.vel.y), surf = s === 'surf', fly = this.fly += (max(p.wing || 0, p.tuck || 0) * (p.grounded ? 0 : 1) - this.fly) * ease(4.5, dt), fast = sat((V - 9) / 41), still = s === 'idle' || s === 'call' || s === 'swim' && sp < 1, delay = mouse ? 1.5 : .4, hd = sp > 1.5 ? atan2(-p.vel.x, -p.vel.z) : this.yaw;
    this.idle = still ? this.idle + dt : 0; if (still && this.idle > 2 && !this._probe--) { this._probe = 30; let drop = 0; for (const d of [50, 110, 200]) drop += p.pos.y - max(p.pos.y - 60, w.groundAt(p.pos.x - sin(this.yaw) * d, p.pos.z - cos(this.yaw) * d, p.pos.y + 40)); this.see = ramp(12, 36, drop / 3); } else if (!still) { this._probe = 0; this.see = 0; }
    this.vista += ((this.see || 0) * (still ? ramp(2, 6, this.idle) : 0) - this.vista) * ease(.7, dt); // standing before something enormous: step back and let it in
    const zoom = (still ? .92 : mix(1, 1.14, sat(sp / 16))) + .52 * fast ** .8 + .3 * fly + .75 * this.vista + (p.world?.live?.whale?.ridden ? p.world.live.whale.view ?? .62 : 0), wide = this.calm ? fast * 4 : 14 * fast ** 1.15 + 3 * fly + 5 * this.vista, slope = p.grounded ? (sp > 4 ? clamp(atan2(p.vel.y, sp), -.6, .6) * (surf ? .5 : .3) : 0) : fly > .3 ? clamp(atan2(p.vel.y, max(sp, 4)), -1, 1) * .34 : clamp(p.vel.y * .01, -.26, .08), lean = still ? .12 * (1 - this.vista) : 0;
    const pull = (surf ? 2.3 : fly > .4 ? 2.4 : s === 'run' ? .8 : 0) * (mouse ? .75 : 1) * ramp(delay, delay + .8, this.quiet) * sat((sp - 3) / 7), err = wrap(hd - this.yaw), swing = s === 'run' && abs(err) > 2.1 ? 0 : pull * clamp(err, -1.3, 1.3);
    const level = this.quiet > delay + .8 ? (mouse ? (surf || s === 'run' ? .3 : 0) : fly > .4 ? .8 : sp > 3 ? 1 : .15) : 0;
    for (let j = 1; j <= n; j++) {
      A.lerpVectors(this.last, p.pos, j / n); this.trust.lerp(p.vel, ease(7, h)); const ey = abs(A.y - this.focus.y), wy = 8.5 + 11 * sat((ey - .35) * (p.grounded ? 1.4 : .5)); // stiffer the further it is left behind
      this.chase(this.focus, this.focusV, 10, wy, h); this.chase(this.gaze, this.gazeV, 17, 13 + 8 * sat(ey - .4), h);
      this.swing += (swing - this.swing) * ease(5, h); this.yaw += this.swing * h; this.pitch += (REST - this.pitch) * ease(level, h); this.auto += (slope + lean - this.auto) * ease(2.6, h);
      this.zoomV += ((zoom - this.zoom) * 6.8 - 2 * 2.6 * this.zoomV) * h; this.zoom += this.zoomV * h; this.wideV += ((wide - this.wide) * 6.8 - 2 * 2.6 * this.wideV) * h; this.wide += this.wideV * h;
      this.bank += ((this.calm ? 0 : (p.roll || 0) * (fly > .4 ? .085 : .07)) - this.bank) * ease(5, h); this.dipV += (-this.dip * 170 - 15 * this.dipV) * h; this.dip += this.dipV * h; this.trauma = max(0, this.trauma - 1.25 * h); this.shake += (this.trauma * this.trauma - this.shake) * ease(28, h);
    }
    const lead = this.calm ? 0 : min(.085, 3 / max(sp, 1)); A.set(p.vel.x * lead, clamp(p.vel.y * .03, -1.2, .6) * (p.grounded ? 0 : 1), p.vel.z * lead); this.lead.lerp(A, ease(2.6, dt)); this.last.copy(p.pos);
    // the arm
    const a = this.engine.camera.aspect || 1.78, tall = a < 1.2 ? (1.2 / a) ** .55 : 1, turn = this.yaw + this.slipY, th = clamp(this.pitch + this.auto + this.slipP, -1.45, 1.3), L0 = this.dist * this.zoom * (a < 1 ? 1.12 : 1), cp = cos(th); D.set(sin(turn) * cp, -sin(th), cos(turn) * cp); this.fov = min(100, 2 * atan(tan((50 + this.wide) * PI / 360) * tall) * 180 / PI);
    const C = this.P, F = B.copy(this.focus); F.y += CHEST; C.copy(F).addScaledVector(D, L0);
    let need = 0; for (const k of ARM) for (const t of k === 1 ? AHEAD : NOW) { const x = F.x + D.x * L0 * k + p.vel.x * t, z = F.z + D.z * L0 * k + p.vel.z * t, y = F.y + D.y * L0 * k + p.vel.y * t; need = max(need, (w.groundAt(x, z, y - .6) + .45 + .35 * k - y) / k * (1 - t)); }
    need = min(need, L0 * .9); const wr = need > this.raise ? 9.5 : 3; for (let j = 0; j < n; j++) { this.raiseV += ((need - this.raise) * wr * wr - 2 * wr * this.raiseV) * h; this.raise += this.raiseV * h; } C.y += this.raise; // rise over a crest instead of ducking through it
    this.seek(F, L0, th - this.slipP, w, dt); this.reach(F, C, w, dt); C.y += this.dip; const low_ = w.groundAt(C.x, C.z, C.y - .6) + .3 - C.y; if (low_ > 0) { C.y += low_; this.raise += low_; this.raiseV = max(this.raiseV, 0); }
    // the gaze
    const aim = this.aim.copy(this.gaze).add(this.lead); aim.y += CHEST + this.dip * .5; A.subVectors(aim, C); const g = max(hypot(A.x, A.z), .01), gl = A.length(), low = (a < 1 ? .24 : mix(this.low += ((still ? .30 : .36) - this.low) * ease(1.6, dt), .24, max(fly, this.vista * .4))) * (1 - ramp(.75, 1.2, abs(th))) * sat(gl / 3), up = atan(low * tan(this.fov * PI / 360)), q = this.shake, buzz = this.calm ? 0 : .0011 * fast * fast;
    const near = ramp(1.4, 4, gl), lookP = mix(th, atan2(A.y, g), near), lookY = turn + wrap(atan2(-A.x, -A.z) - turn) * near; // an arm's length away, aiming at a point would whip the view: hold the direction instead
    E.set(lookP + up + (q * .016 + buzz) * noise(this.t * 11, 1), lookY + (q * .016 + buzz) * noise(this.t * 11, 2), this.bank + (q * .02 + buzz) * noise(this.t * 9, 3)); this.Q.setFromEuler(E);
  }
  /** critically damped pursuit that also trusts the hero's (smoothed) velocity: no lag at a steady speed, a soft pull when it changes */
  chase(x, v, wh, wy, h) { const t = this.trust; v.x += (wh * wh * (A.x - x.x) + 2 * wh * (t.x - v.x)) * h; v.z += (wh * wh * (A.z - x.z) + 2 * wh * (t.z - v.z)) * h; v.y += (wy * wy * (A.y - x.y) + 2 * wy * (t.y - v.y)) * h; x.addScaledVector(v, h); }
  /** when something would come between, drift to the nearest place that sees the hero: under a lip, over a wall, beside a pillar */
  seek(F, L, th, w, dt) {
    const S = w.solids; if (!S?.bvh) return; if ((this.tSeek -= dt) <= 0) {
      this.tSeek = .05; const free = (y, p) => { const t = clamp(th + p, -1.45, 1.3), c = cos(t), X = sin(this.yaw + y) * c, Y = -sin(t), Z = cos(this.yaw + y) * c, h = S.raycast(F.x, F.y, F.z, X, Y, Z, L + .3, false), d = h ? h.distance / L : 1; return min(d, trunk(w, F, X, Y, Z, L + .3) / L); }, d = free(0, 0); let best = d + .1; const was = this.toY || this.toP; this.toY = this.toP = 0;
      if (d < .95 || was && free(0, 0) < 1) for (const [y, p, cost] of PLACES) { const f = free(y, p) - cost; if (f > best) { best = f; this.toY = y; this.toP = p; } }
    }
    const k = ease(3.6, dt); this.slipY += (this.toY - this.slipY) * k; this.slipP += (this.toP - this.slipP) * k;
  }
  /** solid things between lens and hero. Whiskers feel walls before they arrive; a passing pillar is let pass; a wall draws the arm in, never pops it */
  reach(F, C, w, dt) {
    const S = w.solids; D.subVectors(C, F); const L = D.length(); if (!S?.bvh || L < .1) { this.arm += (1 - this.arm) * ease(3, dt); return; } D.multiplyScalar(1 / L); const cast = (x, y, z) => { const l = hypot(x, y, z), hit = S.raycast(F.x, F.y, F.z, x / l, y / l, z / l, L + .35, false), d = hit ? hit.distance : Infinity; return min(d, trunk(w, F, x / l, y / l, z / l, L + .35)); };
    let clear = cast(D.x, D.y, D.z) - .32; const mid = clear < L; R.set(D.z, 0, -D.x).normalize(); for (const [r, u] of WHISKERS) { const d = cast(D.x + R.x * r, D.y + u, D.z + R.z * r); if (d < L) clear = min(clear, mix(L, d, .55)); } const to = sat(max(.55, clear) / L);
    if (to < this.arm - 1e-3) { this.blocked = min(.3, this.blocked + dt); this.hold = .3; this.arm += (to - this.arm) * ease(mid ? mix(4, 24, sat(this.blocked / .2)) : 5, dt); } else { this.blocked = max(0, this.blocked - dt); if ((this.hold -= dt) < 0) this.arm += (to - this.arm) * ease(2.4, dt); }
    C.copy(F).addScaledVector(D, L * this.arm); A.set(C.x, C.y - .2, C.z);
    if (S.pushOut(A, .22, .4, R)) { const q = cast(D.x, D.y, D.z); if (q < L * this.arm + .5) { const s = max(.5, q - .34) / L; if (s < this.arm && s > this.arm * .6) { this.arm = s; this.hold = .3; C.copy(F).addScaledVector(D, L * s); } } } // something passes exactly here: come in front of it along the same line of sight
    A.set(C.x, C.y - .32, C.z); const hit = S.pushOut(A, .32, .64, R), k = ease(hit ? 22 : 7, dt), t = this.nudge; t.x += ((hit ? A.x - C.x : 0) - t.x) * k; t.y += ((hit ? A.y + .32 - C.y : 0) - t.y) * k; t.z += ((hit ? A.z - C.z : 0) - t.z) * k; C.add(t); A.set(C.x, C.y - .2, C.z); if (S.pushOut(A, .2, .4, R)) C.set(A.x, A.y + .2, A.z); // eased off a surface, and never through it
  }
  /** photo mode: a camera in the hand */
  shoot(dt) {
    const f = this.photo, i = this.input, z = f.fov / 50, k = ease(9, dt); f.yaw -= i.look.x * z; f.pitch = clamp(f.pitch - i.look.y * z, -1.5, 1.5); f.v ||= V3(); const s = sin(f.yaw), c = cos(f.yaw), cp = cos(f.pitch), v = (i.surge ? 22 : 5.5), m = i.move;
    A.set((c * m.x - s * cp * m.y) * v, (sin(f.pitch) * m.y + (i.lift || 0)) * v, (-s * m.x - c * cp * m.y) * v); f.v.lerp(A, k); f.pos.addScaledVector(f.v, dt); f.pos.y = max(f.pos.y, this.player.world.groundAt(f.pos.x, f.pos.z, f.pos.y) + .12); E.set(f.pitch, f.yaw, f.roll || 0); this.expose(f.pos, R4.setFromEuler(E), f.fov);
  }
}
const R4 = new THREE.Quaternion(), ARM = [.4, .7, 1], NOW = [0], AHEAD = [0, .2, .42], PLACES = [[0, .26, .06], [0, -.34, .08], [0, .46, .14], [.42, 0, .12], [-.42, 0, .12], [0, -.68, .16], [.42, .24, .18], [-.42, .24, .18], [.7, -.2, .24], [-.7, -.2, .24]], WHISKERS = [[.3, 0], [-.3, 0], [.14, .16], [-.14, .16]];
