// The Pilgrim's body in the world. Momentum is the whole game: nothing here ever takes speed away without giving something back.
//
// Fixed 120 Hz steps, interpolated when published, so 30 Hz and 165 Hz feel the same. Safe to read every frame:
//   pos vel          feet, world velocity (m/s). Writing to them teleports or throws the Pilgrim; the body notices and carries on.
//   yaw pitch roll   facing (0 looks down -z, + turns left) · nose up + · banking left +     (apply as Euler 'YXZ')
//   state stateTime  idle walk run surf jump air flap glide dive land call swim   (grinding = surf, wall-running = run)
//   grounded speed energy      speed = horizontal, relative to what you stand on · energy 0..1
// For those who animate, score or decorate:
//   flow 0..1 steady running · wing 0..1 cloak open · tuck 0..1 wings folded · carve -1..1 edge pressure (+ left) · skim 0..1 low and fast
//   height metres above ground · kind land|water|solid|mover|void · normal under the feet · stride gait cycles (a foot lands every .5)
//   wall (normal while wall-running) · rail (while grinding) · free (realm reborn: flight costs nothing) · perfect (1 after a perfect landing, fades)
// Events: world.on('hero', e): e.type = jump flap open land launch surf carve step skim rail wall vault updraft empty · e.pos e.speed e.kind + details
// Realms may offer: world.movers · live.updraft(pos) → m/s up or Vector3 · live.rails = [[Vector3, …], …] · realm.voidY
// Films: player.puppet = { pos, vel, yaw, state, pitch?, roll? } takes the body; setting it to null hands control back with that velocity.
//        player.launch(pos, vel, 'glide' | 'dive' | 'air') throws the Pilgrim; a launched glide holds itself until you touch something.
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { Ground } from './ground.js';

const { sin, cos, tan, asin, atan2, hypot, sqrt, abs, min, max, exp, sign } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), sat = x => clamp(x, 0, 1), mix = (a, b, k) => a + (b - a) * k, ease = (rate, h) => 1 - exp(-rate * h), wrap = a => atan2(sin(a), cos(a)), ramp = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const H = 1 / 120, V3 = () => new THREE.Vector3(), A = V3(), B = V3(), N = V3(), Q = V3(), UP = new THREE.Vector3(0, 1, 0);

/** the hand feel, in metres and seconds. Live-tunable: RB.player.tune.cruise = 30 */
const BEND = [.1, .2, .34, .52, .76, 1.05, 1.4];                                       // angles tried around an obstacle
export const TUNE = {
  walk: 3.4, run: 9, sprint: 16, build: 4,                                          // top speeds, and seconds of steady running from run to sprint
  cruise: 28, pull: 20, down: 1.1, up: .58, rub: 3.3, ribbon: 37, grip: 29, bank: .82, slip: .3, // surfing: flat speed, slope gravity (heavy down, light up), friction at 30 m/s, flat speed on a road, edge grip, lean
  jump: 10.4, gravity: 21, fall: 26, coyote: .14, buffer: .18, flap: 9.4, flapCost: .16,
  soar: 17, trim: -.07, load: 4.6, wingBank: 1.0, cruiseAir: 17,                     // gliding: gravity, resting path angle, pull-up strength (g), lean, speed the wing settles at
};

/** rotate v around the unit axis n: + turns left when n points up */
function rot(v, n, a) { const c = cos(a), s = sin(a), d = v.dot(n) * (1 - c), x = v.x, y = v.y, z = v.z; v.set(x * c + (n.y * z - n.z * y) * s + n.x * d, y * c + (n.z * x - n.x * z) * s + n.y * d, z * c + (n.x * y - n.y * x) * s + n.z * d); }
const drag = v => .25 + TUNE.rub * (v / 30) ** 2 + 9 * max(0, (v - 40) / 12) ** 2;   // 26 m/s is easy, 38 is earned, 55 is the edge of the world

export class Player {
  constructor(engine, world, input) {
    F.player = this; Object.assign(this, { engine, world, input, tune: TUNE, ground: new Ground(world), rig: null, puppet: null, mercy: 0, late: 0, frozen: false, paused: false });
    for (const k of ['pos', 'vel', 'p', 'v', 'carry', 'air', 'outP', 'outV', 'wallN', 'safe', 'exit', 'out']) this[k] = V3(); this.normal = new THREE.Vector3(0, 1, 0);
    this.I = { m: 0, x: 0, z: -1, yaw: 0, cam: 0, look: 0, jump: false, heavy: false, dive: false }; this.way = {}; this.was = { p: V3(), yaw: 0, pitch: 0, roll: 0, lift: 0 }; this.reset(0); this.energy = 1; this.pitch = this.roll = 0;
  }
  reset(yaw) {
    Object.assign(this, { acc: 0, sYaw: yaw, sPitch: 0, sRoll: 0, leanV: 0, turn: 0, climb: 0, lift: 0, state: 'idle', stateTime: 0, grounded: true, surfing: false, deep: false, kind: 'land', speed: 0, rel: 0, flow: 0, wing: 0, tuck: 0, loose: 0, carve: 0, skim: 0, height: 0, stride: 0, curve: 0, charge: 0, boost: 0, perfect: 0, free: false,
      tAir: 0, tJump: -1, tCoyote: -1, tHeavy: 9, tKick: 0, tFlap: 0, tLeap: 0, tLand: 0, tCall: 0, tWall: 0, tFloat: 0, tQuiet: 0, stroke: 0, strokeA: 0, cut: false, fresh: false, ran: 0, vault: null, wall: null, rail: null, saved: null, stuck: 0, hops: 0, tSafe: 0, tRail: -9, tSail: 0, tOpen: 0, sink: 0, next: null, wasSkim: false, plunge: false, ribbon: 0, onRoad: false, heave: 0, hem: 0, veer: 0, veerTo: 0, side: 0, tLook: 0, tBump: 0 }); this.normal?.set(0, 1, 0); this.air?.set(0, 0, 0); this.carry?.set(0, 0, 0);
  }
  spawn(p, yaw = 0) {
    const w = this.world; this.reset(yaw); this.p.set(...p); const air = p[1] > 0 && w.realm?.spawnAir; if (!air) this.p.y = max(p[1], w.groundAt(p[0], p[2], p[1] + 3)); this.grounded = !air; if (this.p.y < -9e3) this.p.y = p[1]; this.v.set(0, 0, 0); this.safe.copy(this.p); this.exit.copy(this.p); this.out.set(0, 0, 0); this.snapshot(); this.publish(1);
  }
  /** throw the body: pos, velocity and 'glide' | 'dive' | 'air'. A launched glide keeps its wings open by itself until you touch ground or a button */
  launch(pos, vel, state = 'glide') {
    const yaw = hypot(vel.x, vel.z) > .5 ? atan2(-vel.x, -vel.z) : this.yaw, e = this.energy; this.reset(yaw); this.energy = e; this.puppet = null; this.puppeted = false; this.p.copy(pos); this.v.copy(vel); this.grounded = false; this.tAir = .5; this.exit.copy(pos); this.out.set(-sin(yaw), 0, -cos(yaw)); this.plunge = state === 'dive'; this.tuck = this.plunge ? 1 : 0;
    if (state === 'glide') { this.wing = 1; this.tSail = 9; } this.state = state; this.sPitch = this.pitch; this.sRoll = this.roll; const g = this.world.groundAt(pos.x, pos.z, pos.y); if (g > -9e3) { this.safe.set(pos.x, g, pos.z); } this.snapshot(); this.publish(1);
  }
  call() { if (this.tCall > .35) return; this.tCall = .9; G.uCall.value.set(this.pos.x, this.pos.y + 1.2, this.pos.z, 0); this.input.rumble?.(.25, .5, 260); this.world.emit('call', this.pos.clone()); F.audio?.play?.('call', { pos: this.pos }); }
  /** tell the world, once: sound, particles and hands all hear the same thing */
  say(type, more) {
    const e = { type, pos: this.p.clone(), speed: this.rel, kind: this.kind, ...more }, au = F.audio, fx = F.fx, r = this.input.rumble?.bind(this.input), wet = this.kind === 'water', k = min(1, e.speed / 40); this.world.emit('hero', e);
    if (type === 'step') au?.play?.('step', { pos: e.pos, gain: .4 + k, surface: e.kind }); else if (type === 'jump' || type === 'wall') { au?.play?.('jump', { pos: e.pos, surface: e.kind }); r?.(.1, .3, 60); }
    else if (type === 'flap') { au?.play?.('flap', { pos: e.pos }); fx?.burst?.('feathers', { pos: e.pos, count: 10 }); r?.(.15, .35, 90); } else if (type === 'surf') { au?.play?.('surge', { pos: e.pos, surface: e.kind }); fx?.burst?.(wet ? 'splash' : 'sand', { pos: e.pos, dir: this.v, count: 40, speed: 4 }); r?.(.2, .4, 120); }
    else if (type === 'land') { const i = min(1, e.impact / 24); if (i > .12) { au?.play?.('land', { pos: e.pos, gain: .3 + i, surface: e.kind }); fx?.burst?.(wet ? 'splash' : 'sand', { pos: e.pos, dir: this.v, count: 20 + 120 * i | 0, speed: 2 + 7 * i }); r?.(i, .3, 60 + 160 * i); } if (e.perfect) { au?.play?.('chime', { pos: e.pos, gain: .5 }); fx?.burst?.('spark', { pos: e.pos, dir: this.v, count: 36 }); } }
    else if (type === 'carve') { au?.play?.('surge', { pos: e.pos, gain: .4 * e.power, pitch: 1.25 }); r?.(.1, .5 * e.power, 90); } else if (type === 'launch') r?.(.05, .3, 80);
  }

  // ------------------------------------------------------------------ the clock
  update(dt, camYaw = 0) {
    if (this.puppet) return this.dance(dt); if (this.puppeted) { this.puppeted = false; this.grounded = this.pos.y < this.world.groundAt(this.pos.x, this.pos.z, this.pos.y) + .06; }
    if (this.paused) return; this.adopt(); this.free = this.world.story?.state === 'alive'; this.listen(dt, camYaw);
    for (this.acc = min(max(this.acc + dt, 0), .1); this.acc >= H; this.acc -= H) { this.snapshot(); this.step(H); } this.publish(this.acc / H); this.tick(dt);
  }
  /** someone else moved or threw us (spawn, films, cannons, tests): believe them */
  adopt() {
    A.subVectors(this.pos, this.outP); const d = A.lengthSq(); if (d > 1e-9) { if (d > 9) { this.p.copy(this.pos); this.lift = 0; this.rail = this.saved = this.vault = null; this.grounded = this.p.y < this.world.groundAt(this.p.x, this.p.z, this.p.y) + .1; this.stuck = 0; } else this.p.add(A); this.snapshot(); }
    A.subVectors(this.vel, this.outV); if (A.lengthSq() > 1e-9) { this.v.add(A); if (A.y > 2) { this.grounded = false; this.tAir = .1; } } if (this.yaw !== this.outYaw) this.sYaw = this.was.yaw = this.yaw;
  }
  /** stick, keys and glass → one wish in world space */
  listen(dt, cam) {
    const i = this.input, I = this.I, live = !this.frozen && !i.locked, m = live ? hypot(i.move.x, i.move.y) : 0, s = sin(cam), c = cos(cam); I.m = min(1, m); I.cam = cam; I.look = this.rig?.lookPitch ?? 0;
    if (m > .02) { I.x = (c * i.move.x - s * i.move.y) / m; I.z = (-s * i.move.x - c * i.move.y) / m; I.yaw = atan2(-I.x, -I.z); }
    const was = this.plunge, heavy = live && (i.surge || i.dive); if (heavy && !I.heavy) { this.tHeavy = 0; this.fresh = true; if (!this.grounded) this.plunge = true; } else this.tHeavy += dt; if (!heavy) this.plunge = false; else if (live && i.dive && !this.grounded) this.plunge = true; I.heavy = heavy; I.dive = live && i.dive; I.jump = live && i.jump; if (this.plunge && !was) { if (this.v.y > 0) this.v.y *= .35; this.stroke = this.tFlap = this.tSail = 0; } I.brake = live && !!i.brake; if (live && i.jumpPressed) { this.tJump = TUNE.buffer; this.late = i.late || 0; } if (live && i.callPressed) this.call();
  }
  snapshot() { const w = this.was; w.p.copy(this.p); w.yaw = this.sYaw; w.pitch = this.sPitch; w.roll = this.sRoll; w.lift = this.lift; }
  publish(k) {
    const w = this.was; this.pos.lerpVectors(w.p, this.p, k); this.pos.y += mix(w.lift, this.lift, k); this.vel.copy(this.v).add(this.carry).add(this.air); this.yaw = w.yaw + wrap(this.sYaw - w.yaw) * k; this.pitch = mix(w.pitch, this.sPitch, k); this.roll = mix(w.roll, this.sRoll, k);
    this.speed = this.rel = hypot(this.v.x, this.v.z); this.stamp();
  }
  stamp() { this.outP.copy(this.pos); this.outV.copy(this.vel); this.outYaw = this.yaw; G.uPlayer.value.copy(this.pos); G.uPlayerVel.value.copy(this.vel); }
  /** a film moves the body; we keep every public field true so animation, cloak and sound carry on */
  dance(dt) {
    const u = this.puppet, k = ease(8, dt), s = u.state || 'idle'; if (u.vel) this.vel.copy(u.vel); else if (dt > 1e-5) this.vel.subVectors(u.pos, this.pos).multiplyScalar(this.puppeted ? 1 / dt : 0); this.pos.copy(u.pos); if (u.yaw !== undefined) this.yaw = u.yaw; this.pitch = u.pitch ?? this.pitch * (1 - k); this.roll = u.roll ?? this.roll * (1 - k);
    const g = this.ground.at(this.pos.x, this.pos.z, this.pos.y); this.height = this.pos.y - g.y; this.kind = g.kind; this.normal.copy(g.normal); this.grounded = this.height < .12; this.wing += ((s === 'glide' ? 1 : 0) - this.wing) * k; this.tuck += ((s === 'dive' ? 1 : 0) - this.tuck) * k; this.speed = this.rel = hypot(this.vel.x, this.vel.z);
    if (s !== this.state) { this.state = s; this.stateTime = 0; } else this.stateTime += dt; this.p.copy(this.pos); this.v.copy(this.vel); this.carry.set(0, 0, 0); this.air.set(0, 0, 0); this.sYaw = this.yaw; this.sPitch = this.pitch; this.sRoll = this.roll; this.lift = this.acc = 0; this.puppeted = true; this.snapshot(); this.stamp(); this.walk(dt);
  }

  // ------------------------------------------------------------------ one step
  step(h) {
    for (const k of ['tJump', 'tCoyote', 'tKick', 'tFlap', 'tLeap', 'tLand', 'tCall', 'tWall', 'tFloat', 'tQuiet', 'tRail', 'tSail', 'tOpen', 'tBump']) this[k] -= h; this.lift *= exp(-13 * h); this.perfect *= exp(-1.6 * h); if (this.tWall <= 0) this.wall = null;
    if (this.saved) this.rise(h); else { if (this.rail) this.grind(h); else if (this.grounded) this.onGround(h); else this.inAir(h); if (!this.rail && !this.saved) { this.walls(h); this.catchRail(h); } }
    this.keep(h); this.shape(h);
  }
  /** point the velocity along the ground */
  head(yaw, sp) { const n = this.normal, x = -sin(yaw), z = -cos(yaw), d = x * n.x + z * n.z; this.v.set(x - n.x * d, -n.y * d, z - n.z * d).setLength(sp); }
  /** critically damped lean: the body tips first, the path follows. That is where the weight lives */
  leanTo(to, w, h) { this.leanV += ((to - this.sRoll) * w * w - 2 * w * this.leanV) * h; this.sRoll += this.leanV * h; }

  onGround(h) {
    const { v, I, normal: n } = this; let sp = v.length(); const hold = I.heavy, fast = sp > (this.surfing ? 15 : 18); this.surfing = hold || fast; this.tAir = 0; this.ran = 0;
    const e = I.m > .04 ? wrap(I.yaw - (sp > .4 ? atan2(-v.x, -v.z) : this.sYaw)) : 0; sp = max(0, this.surfing ? this.surf(h, sp, e, hold) : this.run(h, sp, e)); const l = v.length(); if (l > 1e-5) v.multiplyScalar(sp / l); if (this.dodge(h, sp)) return; if (this.veer) rot(v, n, this.veer * h);
    if (n.y < .64 && !hold) { const k = ramp(.64, .45, n.y) * 28 * h; v.x += n.x * n.y * k; v.y += (n.y * n.y - 1) * k; v.z += n.z * n.y * k; } // too steep to stand: slide, never stick
    if (this.tJump > 0) return this.jump(); this.follow(h);
  }
  run(h, sp, e) {
    const { v, I, normal: n } = this, T = TUNE, wet = this.kind === 'water' && !this.deep, m = I.m; let w = 0;
    if (m > .04) {
      const d = I.x * n.x + I.z * n.z, up = -n.y * d / sqrt(max(1e-4, 1 - d * d)), top = mix(T.run, T.sprint, this.flow) * (1 - .45 * max(0, up) + .3 * max(0, -up)) * (this.deep ? .42 : 1), want = m < .55 ? T.walk * m / .55 : mix(T.walk, top, (m - .55) / .45);
      if (sp < .8) { this.head(I.yaw, 1); sp = .8; } else if (abs(e) > 2.15 && sp > 2.5) { sp -= 46 * h; this.flow = max(0, this.flow - 1.5 * h); if (sp < 2.5) { this.head(I.yaw, 1); sp = 2.5; } } // plant a foot, go the other way
      else { const r = mix(15, wet ? 3.6 : 5.4, sat(sp / T.sprint)); w = e * r; rot(v, n, e * ease(r, h)); }
      const over = sp - want; sp = over < 0 ? min(want, sp + ((wet ? 34 : 50) * (1 - .72 * sat(sp / top)) + 2) * h) : max(want, sp - (over * (wet ? 1.1 : 2.4) + .8) * h);
      this.flow = sat(this.flow + (m > .85 && sp > want * .8 ? h / T.build : -h / 1.2));
    } else { sp -= ((wet ? 1.5 : 6) + (wet ? .34 : .8) * sp) * (sp < 2 ? 2 : 1) * h; this.flow = max(0, this.flow - h / .9); }
    this.turn = w; this.leanTo(clamp(w * sp * .035, -.34, .34), 11, h); this.charge = 0; this.boost *= exp(-6 * h); return sp;
  }
  surf(h, sp, e, hold) {
    const { v, I, normal: n } = this, T = TUNE, m = I.m; if (sp < 1.5) { this.head(m > .04 ? I.yaw : this.sYaw, 1.5); sp = 1.5; e = 0; }
    if (this.fresh && hold) { this.fresh = false; if (sp < 22 && this.tKick <= 0) { this.boost += mix(9, 2.5, sat(sp / 22)); this.tKick = 1; this.say('surf'); } }                    // the first push is felt at once
    const road = this.follows(sp, h), back = m > .1 && abs(e) > 2.3; if (road !== null) e = m > .1 ? clamp(e, -1.2, 1.2) * .75 + road * .5 : road; const seen = m <= .1 && road === null; if (seen) e = clamp(wrap(I.cam - atan2(-v.x, -v.z)), -1.1, 1.1); const steer = m > .1 ? min(1, m * 1.15) : road !== null ? .8 : .8 * ramp(.04, .4, abs(e)); // no hand on the stick: you go where you look
    this.leanTo(clamp(e * 1.9 - this.turn * .16, -1, 1) * steer * T.bank * sat(.42 + sp / 24) + this.ribbon * 1.6, 15, h);
    const edge = tan(this.sRoll - this.ribbon * 1.6) / tan(T.bank); this.turn = T.grip * edge / max(sp, 8) + this.ribbon + this.hem; rot(v, n, this.turn * h); const u = v.length(), s = -v.y / u, k = T.slip * T.pull * h; // s > 0 = downhill
    v.x += (n.x * n.y - s * v.x / u) * k; v.y += (n.y * n.y - 1 - s * v.y / u) * k; v.z += (n.z * n.y - s * v.z / u) * k;                                                                    // the fall line tugs sideways a little
    let a = T.pull * s * (s > 0 ? (hold ? T.down : .85) : (hold ? T.up : .5)) - drag(sp); if (!hold) a -= .5 + .02 * sp; else { const top = this.onRoad ? T.ribbon : T.cruise; if (sp < top) a += min(15, (top - sp) * 1.4 + drag(top)) * (1 + .4 * min(0, s)); if (this.curve > 0) a += min(9, .32 * sp * sp * this.curve); } // heavy in the hollow = pump
    this.loose = m > .1 || hold || this.onRoad ? 0 : this.loose + h; if (this.loose > 2) a -= 16 * ramp(2, 4.5, this.loose); // both hands off for a while: come to rest, wherever the slope would take you
    if (back) a -= 17; else if (I.brake && sp > 9) a -= 13; const c = abs(edge); if (c > .5 && sp > 12) this.charge = min(1, this.charge + 1.2 * c * h); else if (c < .3) { if (this.charge > .4) { this.boost += 4.6 * this.charge * sat(1.9 - sp / 34); this.say('carve', { power: this.charge }); } this.charge = 0; } // a held edge pays out as you roll off it
    const b = this.boost * ease(7, h); this.boost -= b; this.flow = min(1, this.flow + h / 2.5); return sp + a * h + b;
  }
  /** a ribbon of road carries you round its own curves: fills this.ribbon (turn rate) and returns the angle back to its direction, or null. Realms offer live.road = { near(x,z,y) → {s,u}, at(s,out) → {dir} } */
  follows(sp, h) {
    const R = this.world.live?.road, { p, v, way: w } = this; this.onRoad = false; if (!R?.near || !R.at) { this.ribbon = this.hem = 0; return null; } const q = R.near(p.x, p.z, p.y), s = q.s, off = abs(q.u); if (off > 13 || abs(p.y - q.y) > 2.5) { this.ribbon *= exp(-6 * h); this.hem = 0; return null; }
    const d = R.at(s, w).dir, dx = d.x, dz = d.z, al = v.x * dx + v.z * dz >= 0 ? 1 : -1, yaw = atan2(-dx * al, -dz * al), f = R.at(s + 9 * al, w).dir, turn = clamp(wrap(atan2(-f.x * al, -f.z * al) - yaw) / 9 * sp, -1.4, 1.4); this.ribbon += (turn - this.ribbon) * ease(9, h);
    this.onRoad = true; const lat = q.u * al + sin(wrap(yaw - atan2(-v.x, -v.z))) * sp * .38, over = abs(lat) - 9.6; this.hem += ((over > 0 ? sign(lat) * min(over * .55, 3.4) : 0) - this.hem) * ease(18, h); // the curled edge carries you along it; only a leap takes you off
    const home = this.I.m > .1 ? 0 : clamp(q.u * al * .03, -.35, .35); return wrap(yaw + home - atan2(-v.x, -v.z));
  }
  /** move along the ground: hug it, ride up steps, or fly when it falls away faster than we do */
  follow(h) {
    const { p, v, carry: c, ground: g, normal: n } = this, sp = v.length(), x = p.x + (v.x + c.x) * h, y = p.y + (v.y + c.y) * h, z = p.z + (v.z + c.z) * h; g.sink = this.sink; g.at(x, z, y); const gap = y - g.y;
    if (g.kind === 'void' || gap > (sp < 12 ? .62 : .34) || gap > 1e-4 && sp > 11 && this.flies(x, y, z)) return this.leave(x, y, z);
    const step = abs(gap) > .05 + sp * h * .4; if (step) this.lift = clamp(this.lift + gap, -.9, .9); p.set(x, g.y, z); if (g.kind === 'land' && this.kind === 'land') n.copy(g.normal); else n.lerp(g.normal, ease(step ? 60 : 26, h)).normalize(); this.kind = g.kind; this.deep = g.deep; c.copy(g.carry); if (sp < .02) return;
    const was = v.y / sp, into = v.dot(n); v.addScaledVector(n, -into); const kept = v.length(), next = into < -.32 * sp ? mix(kept, sp, .55) : sp; if (kept > 1e-4) v.multiplyScalar(next / kept); this.heave = max(v.y, this.heave * exp(-1.9 * h)); this.curve += ((sp > 3 ? clamp((v.y / next - was) / (sp * h), -.3, .3) : 0) - this.curve) * ease(14, h);
  }
  flies(x, y, z) { const v = this.v, t = .16, b = y + v.y * t - .5 * TUNE.fall * t * t; return b - this.world.groundAt(x + v.x * t, z + v.z * t, b + .5) > .06; }
  leave(x, y, z) {
    const { p, v } = this, sp = v.length(); p.set(x, y, z); this.grounded = false; this.tAir = 0; this.cut = false; this.tCoyote = TUNE.coyote; v.add(this.carry); this.carry.set(0, 0, 0); this.exit.copy(p); this.out.set(v.x, 0, v.z); if (sp > .1) this.out.normalize();
    this.plunge = false; if (this.surfing && sp > 15 && v.y > -.5 * sp) { this.tFloat = .8; v.y = max(v.y, 0) * .15 + (v.y > 0 ? max(v.y, v.y * .4 + this.heave * .85) : v.y + this.heave * .3) + 1 + sp * .05; if (this.tQuiet <= 0) { this.tQuiet = .5; this.say('launch'); } } // crests throw you
  }
  jump() {
    const { v } = this, T = TUNE; if (this.grounded) { this.exit.copy(this.p); this.out.set(v.x, 0, v.z).normalize(); v.add(this.carry); this.carry.set(0, 0, 0); } this.tJump = this.tCoyote = -1; const pop = this.surfing ? min(3.4, v.length() * .07) + max(0, this.heave - max(0, v.y)) * .5 : 0; if (pop) this.tFloat = .75;
    v.y = (v.y > 0 ? v.y * .85 : max(v.y, this.surfing ? -40 : -2)) + T.jump + pop; this.grounded = false; this.tAir = 0; this.cut = true; this.tLeap = .34; this.plunge = false; this.say('jump');
  }

  // ------------------------------------------------------------------ air
  inAir(h) {
    const { p, v, I } = this, T = TUNE; this.tAir += h; if (this.tJump > 0) { if (this.tCoyote + this.late > 0) return this.jump(); if (this.wall) this.kick(); else if (v.y < -9 && this.wing < .4 && this.tOpen <= 0) { this.tJump = -1; this.tSail = .4; this.tOpen = 1.4; this.plunge = false; this.wing = max(this.wing, .5); this.say('open'); } else if (this.tAir > .05) this.flap(); }
    if (this.tSail > .4 && (I.jump || this.plunge)) this.tSail = 0; const heavy = this.plunge ? 1 : I.heavy && !I.jump ? .3 * ramp(1, -9, v.y) : 0, open = this.tSail > 0 || I.jump && !this.plunge && this.stroke <= 0 && (this.wing > .3 || v.y < 3.4 && this.tAir > .12); this.wing += ((open ? 1 : 0) - this.wing) * ease(open ? 7 : 11, h); this.tuck += (heavy - this.tuck) * ease(8, h);
    A.copy(v); this.drop(A, h); const k = ramp(0, 1, this.wing); if (k > .002) { B.copy(v); this.soar(B, h); v.lerpVectors(A, B, k); } else { v.copy(A); this.climb = 0; this.turn = 0; this.leanTo(0, 7, h); }
    if (this.stroke > 0) { v.y += this.strokeA * h; this.stroke -= h; } this.dodge(h, v.length()); if (this.veer) rot(v, UP, this.veer * h);
    // rising air also draws you to its heart, so any circle finds the middle
    const live = this.world.live, U = live?.updraft?.(p), lift = mix(.4, 1, this.wing) * (1 - .75 * this.tuck), r = ease(3, h), a = this.air; if (typeof U === 'number' && U > .5) { const at = (x, z) => live.updraft(Q.set(p.x + x, p.y, p.z + z)), gx = at(4, 0) - at(-4, 0), gz = at(0, 4) - at(0, -4), k = min(1.1, 4.5 / max(hypot(gx, gz), .1)) * r; a.x += gx * k; a.z += gz * k; } a.x += ((U?.x || 0) * lift - a.x) * r; a.y += ((typeof U === 'number' ? U : U?.y || 0) * lift - a.y) * r; a.z += ((U?.z || 0) * lift - a.z) * r;
    p.x += (v.x + a.x) * h; p.y += (v.y + a.y) * h; p.z += (v.z + a.z) * h; const g = this.ground; g.sink = 0; g.at(p.x, p.z, p.y); this.kind = g.kind;
    if (p.y <= g.y + .015 && (v.y + a.y <= .5 || v.dot(g.normal) < 0) && g.kind !== 'void') this.touchdown(g); else if (p.y < this.floor()) this.fallen();
  }
  /** falling: quick to answer, light at the top, heavy when folded */
  drop(v, h) {
    const I = this.I, T = TUNE; let g = v.y > 0 ? (this.cut && !I.jump ? 42 : T.gravity) : T.fall; if (I.jump && abs(v.y) < 2.4) g *= .62; if (this.tFloat > 0) g *= .72; if (this.mercy > 0 && this.tuck < .3) { g *= 1 - .86 * this.mercy; if (v.y < -2.5) v.y += (-2.5 - v.y) * ease(5 * this.mercy, h); } g += 7 * this.tuck; if (this.wall) { g *= .2 + .8 * ramp(.7, 1.3, this.ran); if (v.y < -1.5) v.y += (-1.5 - v.y) * ease(9, h) * (1 - ramp(.7, 1.3, this.ran)); }
    v.y -= g * h; const V = v.length(); if (V > 24) v.multiplyScalar(1 - mix(.0066, .0016, this.tuck) * (V - 24) * h * min(1, V / 40)); const vt = mix(44, 60, this.tuck); if (v.y < -vt) v.y += (-vt - v.y) * ease(3, h);
    if (I.m > .05) { const s = hypot(v.x, v.z), cap = max(s, T.run * 1.1); v.x += I.x * 20 * I.m * h; v.z += I.z * 20 * I.m * h; const t = hypot(v.x, v.z); if (t > cap) { v.x *= cap / t; v.z *= cap / t; } }
  }
  /** flying: you go where you look. Down buys speed, up spends it; a wing never lets you hit the ground by accident */
  soar(v, h) {
    const { I, p, world: w } = this, T = TUNE; let V = max(v.length(), 2), hs = hypot(v.x, v.z), yaw = hs > .6 ? atan2(-v.x, -v.z) : this.sYaw, a = asin(clamp(v.y / V, -1, 1));
    const e = wrap((I.m > .1 ? I.yaw : I.cam) - yaw), pull = I.m > .1 ? max(0, -cos(e)) * I.m : 0, bank = clamp((pull > 0 ? sin(e) : clamp(e * 1.5, -1.35, 1.35)) - this.turn * .24, -1, 1) * (I.m > .1 ? I.m : .9); // stick back flares, it does not turn round
    this.leanTo(bank * T.wingBank, 9, h); this.turn = 19 * tan(this.sRoll) / (9 + .55 * V); yaw += this.turn * h;
    const look = sign(I.look) * max(0, abs(I.look) - .05), can = this.free ? 1 : ramp(8, 19, V); let aim = T.trim + look * 1.35 + pull * .9; if (aim > T.trim) aim = mix(T.trim, aim, can);
    if (!this.free) { const slow = T.cruiseAir - V; if (slow > 0) aim = min(aim, T.trim - slow * mix(.012, .055, ramp(5, 16, this.height))); } aim = clamp(aim, -1.25, this.free ? 1.15 : .95); // high and slow: the nose drops until the wing sings
    const turnG = T.load * T.soar, room = this.height - 1.3; let guard = 0; if (V > 7) { const t = .5, f = w.groundAt(p.x + v.x * t, p.z + v.z * t, p.y + 3), need = atan2(f + 1.2 - p.y, max(4, hs * t)), out = a < need ? V * V * (1 - cos(need - a)) / turnG * 1.25 : 0; // height the pull-out will cost
      if (look > -.4 && (aim < need || out > room)) { aim = min(max(aim, need + (out > room ? .12 : 0)), 1); guard = 1; } } // ground effect: skim, don't crash
    const power = (turnG * ramp(3, 14, V) + 6) / V * (1 + guard), want = clamp((aim - a) * 5.2, -2.4, power); this.climb += (want - this.climb) * ease(16, h); a = clamp(a + this.climb * h, -1.5, 1.5);
    V += (-T.soar * sin(a) - (.0030 * V * V + min(2.4, 95 / (V * V))) * (1 - .5 * this.skim)) * h; if (this.free) V += max(0, 26 - V) * 1.8 * h; const c = cos(a) * V; v.set(-sin(yaw) * c, sin(a) * V, -cos(yaw) * c);
  }
  flap() {
    const v = this.v, T = TUNE; this.tJump = -1; this.plunge = false; if (!this.free && this.energy < T.flapCost * .5) { this.stroke = .12; this.strokeA = max(0, 2.2 - v.y) / .12; this.say('empty'); return; }
    if (!this.free) this.energy = max(0, this.energy - T.flapCost); const t = this.stroke = .12 + .14 * sat(-v.y / 40), hs = hypot(v.x, v.z), yaw = this.I.m > .1 ? this.I.yaw : hs > 1 ? atan2(-v.x, -v.z) : this.sYaw; this.strokeA = (max(v.y, 0) * .45 + T.flap - v.y) / t + 10; this.tFlap = .44; this.cut = false; if (hs < 24) { v.x -= sin(yaw) * 2.6; v.z -= cos(yaw) * 2.6; } this.say('flap');
  }
  /** meet the ground. Matching the slope, or folding in the last quarter second, keeps every metre per second */
  touchdown(g) {
    const { p, v, normal: n, I } = this; n.copy(g.normal); p.y = g.y; this.carry.copy(g.carry); v.add(this.air).sub(this.carry); this.air.set(0, 0, 0); const S = v.length(), into = max(0, -v.dot(n)); v.addScaledVector(n, -v.dot(n)); const along = v.length(), steep = S > .1 ? into / S : 1;
    const perfect = S > 9 && this.tAir > .35 && (steep < .3 || I.heavy && this.tHeavy < .25 && steep < .7), full = S > 34 ? 34 + 15 * (1 - exp((34 - S) / 15)) : S, keep = max(min(along, 49), perfect ? full + 1.5 : mix(along, full, I.heavy ? .62 : steep < .5 ? .35 : .1));
    if (along > .3) v.multiplyScalar(keep / along); else if (I.m > .1 || I.heavy) this.head(I.m > .1 ? I.yaw : this.sYaw, min(S * .35, I.heavy ? 16 : 9)); else v.set(0, 0, 0);
    if (perfect) { this.energy = min(1, this.energy + .1 + .18 * min(1, this.tAir / 1.5)); this.flow = this.perfect = 1; } this.grounded = true; this.kind = g.kind; this.deep = false; this.curve = 0; this.climb = 0; this.turn = 0; this.tLand = into > 5 ? .16 + min(.3, into * .012) : 0; this.wall = null; this.plunge = false; this.tSail = 0; this.surfing = I.heavy || v.length() > 17;
    this.rig?.thump?.(into); this.rel = hypot(v.x, v.z); if (this.tAir > .12) this.say('land', { impact: into, perfect, air: this.tAir });
  }

  // ------------------------------------------------------------------ solid things
  walls(h) {
    const S = this.world.solids, L = this.world.live, who = L?.collide ? L : L?.forest?.collide ? L.forest : null; if (who) { Q.copy(this.p); who.collide(this.p); if (Q.distanceToSquared(this.p) > 1e-8) { Q.sub(this.p).negate().setY(0); if (Q.lengthSq() > 1e-9) this.bump(Q.normalize()); } } if (!S.bvh) return; const { p, v, was } = this, up = this.grounded ? .55 : .15; Q.subVectors(p, was.p); const d = Q.length();
    if (d > .2) { Q.multiplyScalar(1 / d); const hit = S.raycast(was.p.x, was.p.y + .95, was.p.z, Q.x, Q.y, Q.z, d + .35); if (hit && hit.normal.y < .55) { const t = max(0, hit.distance - .37); p.x = was.p.x + Q.x * t; p.z = was.p.z + Q.z * t; this.bump(hit.normal); } } // fast bodies cannot step over thin walls
    Q.set(p.x, p.y + up, p.z); const n = S.pushOut(Q, .35, 1.8 - up, N); if (n) { if (n.y < -.6 && (this.grounded || this.height < .5)) { const l = hypot(n.x, n.z), deep = hypot(Q.x - p.x, Q.y - p.y - up, Q.z - p.z), k = l > .08 ? 1 / l : 0, x = k ? n.x * k : -v.x / (d / H + 1e-3), z = k ? n.z * k : -v.z / (d / H + 1e-3), m = min(deep / max(l, .35), .5); p.x += x * m; p.z += z * m; this.bump(N.set(x, 0, z)); } // a ceiling too low to pass: out, not down
      else if (n.y < -.6) { p.y = Q.y - up; v.y = min(v.y, 0); } else if (n.y < .6) { p.x = Q.x; p.z = Q.z; this.bump(n); } else if (!this.grounded) p.set(Q.x, Q.y - up, Q.z); }
    const j = this.vault; if (j && ((j.t -= h) < 0 || p.y > j.y)) { if (j.t >= 0) { v.x += j.x * j.sp; v.z += j.z * j.sp; } this.vault = null; }
  }
  /** eyes ahead: a wall you would meet within half a second bends your path by the smallest angle that clears it, to the side you lean to */
  dodge(h, sp) {
    const S = this.world.solids, { p, v, I } = this; if (!S.bvh || sp < 7 || this.vault) { this.veer = this.veerTo = this.side = 0; return; }
    if ((this.tLook -= h) <= 0) {
      this.tLook = .03; const far = 2.5 + sp * .62, x = v.x / sp, y = v.y / sp, z = v.z / sp, y0 = p.y + .95; if (this.grounded && (I.m > .3 || this.surfing)) { // a ledge up to the chest: be over it when you get there
        const q = S.raycast(p.x, p.y + .57, p.z, x, y, z, sp * .19 + .45, false); if (q && q.normal.y < .55) { const r = q.distance + .4, top = this.world.groundAt(p.x + x * r, p.z + z * r, p.y + .6) - p.y; if (top > .5 && top < 1.35) return this.hop(top, max((q.distance - .4) / sp, .05)); }
      }
      const ray = (a, w) => { const c = cos(a), s = sin(a), dx = x * c + z * s, dz = z * c - x * s, hit = S.raycast(p.x - dz * w, y0 + (w ? 0 : .72), p.z + dx * w, dx, y, dz, far, false); return hit && hit.normal.y < .55 ? hit.distance : Infinity; }, free = a => min(ray(a, .42), ray(a, -.42), ray(a, 0)), d = free(0);
      const top = d < far ? this.world.groundAt(p.x + x * (d + .5), p.z + z * (d + .5), p.y + .6) - p.y : 0; if (d > far || top > .3 && top < 1.35) this.veerTo = this.side = 0; // nothing there, or low enough to vault
      else { const e = I.m > .3 ? wrap(I.yaw - atan2(-x, -z)) : 0, first = this.side || (abs(e) > .12 ? sign(e) : ray(.5, 0) >= ray(-.5, 0) ? 1 : -1); let best = first * BEND.at(-1), far_ = d; seek: for (const a of BEND) for (const s of [first, -first]) { const f = free(a * s); if (f > far_) { far_ = f; best = a * s; if (f === Infinity) break seek; } } this.side = sign(best); this.veerTo = clamp((best + .06 * this.side) / (max(d - .7, .4) / sp * .7), -7, 7); }
    }
    this.veer += (this.veerTo - this.veer) * ease(16, h); if (abs(this.veer) < 1e-3) this.veer = 0;
  }
  hop(top, t) { const { p, v } = this; v.add(this.carry); this.carry.set(0, 0, 0); this.exit.copy(p); this.out.set(v.x, 0, v.z).normalize(); v.y = min(10, (top + .12) / t + .5 * TUNE.gravity * t); this.grounded = false; this.tAir = 0; this.cut = this.plunge = false; this.tCoyote = -1; this.tLeap = .2; this.say('vault'); return true; }
  /** walls turn you, they never stop you: what you brought goes along them */
  bump(n) {
    const l = hypot(n.x, n.z) || 1, x = n.x / l, z = n.z / l, { v, p, I } = this, vn = v.x * x + v.z * z; if (vn > -.05) return; const sp = hypot(v.x, v.z); v.x -= x * vn; v.z -= z * vn; const sl = hypot(v.x, v.z), graze = sl / max(sp, .1); this.wallN.set(x, 0, z);
    if (!this.vault && I.m > .3 && I.x * x + I.z * z < -.3) { const top = this.world.groundAt(p.x - x * .6, p.z - z * .6, p.y + .55), r = top - p.y; if (r > .3 && r < 1.35) { v.y = max(v.y, sqrt(2 * TUNE.gravity * (r + .3))); this.vault = { x: -x, z: -z, sp: max(-vn * .9, 3.5), y: top + .02, t: .45 }; if (this.grounded) { this.grounded = false; this.cut = false; this.tAir = 0; } return; } } // hands on the ledge
    if (graze > .8) { const k = min(1.14, sp / sl); v.x *= k; v.z *= k; } else if (sp > 7) { const s = sl > 1.5 ? sign(z * -v.x + x * v.z) : this.side || sign(x * I.z - z * I.x) || 1, out = max(sl, sp * (this.tBump > 0 ? .97 : .66)); this.tBump = .2; v.x = -z * s * out; v.z = x * s * out; } else this.flow *= .6;
    if (!this.grounded && sl > 6 && I.m > .3 && this.ran < 1.6 && I.x * x + I.z * z < .35 && !I.heavy) { this.wall = this.wallN; this.tWall = .1; this.ran += H; v.x -= x * .6; v.z -= z * .6; if (v.y > 6) v.y = 6; }
  }
  kick() { const { v, wallN: n } = this, d = v.x * n.x + v.z * n.z; this.tJump = -1; v.x += n.x * (8 - d); v.z += n.z * (8 - d); v.y = 10.4; this.wall = null; this.tWall = 0; this.ran = 0; this.cut = true; this.tLeap = .34; this.say('wall'); }
  /** polylines the realm calls rails: fall near one with some speed and you are on it */
  rails() { const R = this.world.live?.rails; if (!R || R === this._src) return this._rails; this._src = R; return this._rails = R.map(r => { const q = r.points || r, L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i - 1] + q[i].distanceTo(q[i - 1])); return { q, L, len: L.at(-1), box: new THREE.Box3().setFromPoints(q).expandByScalar(3.2) }; }); }
  catchRail(h) {
    if (!this.world.live?.rails || this.tKick > .6 || this.grounded && this.kind !== 'solid' && this.rel < 5) return; const { p, v } = this; if (v.y > 2.5 || hypot(v.x, v.z) < 4 || this.tRail > 0) return;
    for (const r of this.rails()) { if (!r.box.containsPoint(p)) continue; for (let i = 0; i < r.q.length - 1; i++) { const a = r.q[i], b = r.q[i + 1], l = r.L[i + 1] - r.L[i]; Q.subVectors(b, a).multiplyScalar(1 / l); const t = clamp((p.x - a.x) * Q.x + (p.y - a.y) * Q.y + (p.z - a.z) * Q.z, 0, l), dx = p.x - a.x - Q.x * t, dy = p.y - a.y - Q.y * t, dz = p.z - a.z - Q.z * t, al = v.dot(Q) / v.length(); if (hypot(dx, dz) < .95 && dy > -.7 && dy < 1 && abs(al) > .45) { this.rail = { r, s: r.L[i] + t, dir: sign(al), i }; this.lift += dy; this.boost = 0; const u = max(v.length() * .98, 12); v.copy(Q).multiplyScalar(sign(al) * u); this.grounded = true; this.surfing = true; this.kind = 'solid'; this.say('rail'); return; } const far = hypot(dx, dy, dz); if (!this.grounded && this.tRail < -.6 && far < 3.2 && dy > -1.6 && abs(al) > .8) { const s = sign(al) * v.length(), k = ease(5, h), m = min(1, 7 * h / far); v.x += (Q.x * s - v.x) * k; v.y += (Q.y * s - v.y) * k; v.z += (Q.z * s - v.z) * k; p.x -= dx * m; p.y -= dy * m; p.z -= dz * m; return; } } }
  }
  grind(h) {
    const R = this.rail, { v, p, I } = this, { q, L, len } = R.r; let u = v.length(); this.wing *= exp(-9 * h); u += (-v.y / max(u, .1) * TUNE.pull * (v.y < 0 ? 1 : .55) - drag(u) + (u < 20 ? (20 - u) * .9 + 1 : 0)) * h; R.s += u * h * R.dir; if (this.tJump > 0) { this.off(); return this.jump(); }
    if (R.s <= 0 || R.s >= len) { this.off(); return this.leave(p.x, p.y, p.z); } while (R.i < q.length - 2 && R.s > L[R.i + 1]) R.i++; while (R.i > 0 && R.s < L[R.i]) R.i--; const a = q[R.i], b = q[R.i + 1], l = L[R.i + 1] - L[R.i], t = (R.s - L[R.i]) / l; p.lerpVectors(a, b, t);
    Q.subVectors(b, a).multiplyScalar(R.dir / l); v.normalize().lerp(Q, ease(22, h)).setLength(max(u, 4)); this.normal.lerp(UP, ease(10, h)); this.leanTo(I.m > .1 ? clamp(wrap(I.yaw - atan2(-v.x, -v.z)), -1, 1) * .35 * I.m : 0, 9, h); this.turn = 0;
  }
  off() { this.rail = null; this.tRail = .35; this.surfing = true; }

  // ------------------------------------------------------------------ never lost, never stuck
  floor() { const w = this.world, r = w.realm; return r?.voidY ?? (w.terrain || r?.walkWater ? -1e9 : this.safe.y - 42); }
  fallen() {
    const { p, v } = this, home = this.world.realm?.spawn; if (home && this.safe.y < this.floor() + 8) this.safe.set(...home); if (hypot(p.x - this.safe.x, p.z - this.safe.z) > 110) { // far from any edge: the deep breathes out and you fly on
      const S = this.world.solids, top = max(this.safe.y + 20, this.floor() + 150), rise = top - p.y, yaw = hypot(v.x, v.z) > 1 ? atan2(-v.x, -v.z) : this.sYaw; let go = yaw; if (S.bvh) for (const a of [0, .4, -.4, .8, -.8, 1.4, -1.4, 2.2, -2.2, 3.1]) { const x = -sin(yaw + a) * .42, z = -cos(yaw + a) * .42, l = hypot(x, 1, z); if (!S.raycast(p.x, p.y, p.z, x / l, 1 / l, z / l, rise * 1.2 + 12, false)) { go = yaw + a; break; } }
      this.saved = { t: 0, fly: true, top, yaw: go }; this.wing = 1; this.say('updraft'); return;
    }
    this.saved = { t: 0, x: this.exit.x + this.out.x * 7, z: this.exit.z + this.out.z * 7, top: this.safe.y + 11, home: false }; this.wing = 1; this.say('updraft');
  }
  /** the wind that will not let you fall: up beside the edge you left, then home over it */
  rise(h) {
    const S = this.saved, { p, v, safe } = this; S.t += h; const up = S.top - p.y; if (S.fly) { const k = ease(2.2, h); v.x += (-sin(S.yaw) * 18 - v.x) * k; v.z += (-cos(S.yaw) * 18 - v.z) * k; v.y += clamp((clamp(up * 1.3, 3, 44) - v.y) * 4, -90, 90) * h; p.addScaledVector(v, h); this.wing = 1; this.tuck = 0; this.leanTo(0, 6, h); this.walls(h); if (up < 2 || S.t > 14) { this.saved = null; this.grounded = false; this.tAir = .5; this.tSail = 99; } return; } if (up < 5) S.home = true; const x = (S.home ? safe.x : S.x) - p.x, z = (S.home ? safe.z : S.z) - p.z, d = hypot(x, z), T_ = max(.55, S.home ? d / 16 : up / 34), k = ease(3.2, h);
    v.x += (x / T_ - v.x) * k; v.z += (z / T_ - v.z) * k; v.y += clamp((clamp(up * 1.5, -4, 44) - v.y) * 4, -90, 90) * h; p.addScaledVector(v, h); this.wing = 1; this.tuck = 0; this.leanTo(0, 6, h); if (S.home && d < 3.5 || S.t > 14) { if (S.t > 14) { p.copy(safe); p.y += 3; v.set(0, 0, 0); } this.saved = null; this.grounded = false; this.tAir = .5; v.y = min(v.y, 2); }
  }
  /** breath, memory of safe ground, and a nudge if something has us cornered */
  keep(h) {
    const { p, v, I, world: w } = this, sp = this.rel = hypot(v.x, v.z); this.skim += ((!this.grounded && this.wing > .5 && this.height < 2.6 && sp > 13 ? 1 : 0) - this.skim) * ease(5, h); if (this.skim > .6 && !this.wasSkim) { this.wasSkim = true; this.say('skim'); } else if (this.skim < .2) this.wasSkim = false;
    let gain = this.free ? 2 : this.grounded ? (this.surfing ? .5 : .36) : this.skim * .3 + (this.air.y > 1 ? .3 : this.wing > .5 ? .045 : 0); const st = w.story, bells = st?.bells || []; for (let j = 0; j < bells.length; j++) { const b = bells[j], d = b.pos.distanceToSquared(p); if (d > 900) continue; gain += .8; if (!b.rung && st.state === 'sleep' && this.vel.lengthSq() > 36 && st.ring) { const r = 1.2 * (b.size || w.live?.bells?.[j]?.size || 2.6) + .5, y = p.y + .9 - b.pos.y; if (hypot(b.pos.x - p.x, y, b.pos.z - p.z) < r) st.ring(b); } break; } this.energy = sat(this.energy + gain * h);
    if (this.deep || this.kind === 'water' && this.grounded && !w.realm?.walkWater) this.sink = mix(this.sink, sp > 11 || I.heavy ? 0 : .95, ease(3, h)); else this.sink = 0;
    if (this.grounded && !this.rail) { this.height = 0; if ((this.tSafe -= h) < 0 && this.kind !== 'mover' && this.normal.y > .75 && !this.deep && p.y > this.floor() + 8) { this.tSafe = .35; this.safe.copy(this.next || (this.next = p.clone())); this.next.copy(p); } } else this.height = max(0, p.y - (this.rail ? w.groundAt(p.x, p.z, p.y - 1) : this.ground.y));
    if (I.m > .5 && !this.saved && p.distanceToSquared(this.was.p) < (1.1 * h) ** 2) { if ((this.stuck += h) > .8) { this.stuck = 0; v.x += this.wallN.x * 4 - sin(this.sYaw) * 1; v.z += this.wallN.z * 4 - cos(this.sYaw) * 1; v.y = 8; this.grounded = false; this.tAir = 0; if (++this.hops > 3) { this.hops = 0; this.exit.copy(p); this.out.copy(this.wallN); this.fallen(); } } } else { this.stuck = max(0, this.stuck - h * 2); if (sp > 5) this.hops = 0; }
    if (!(p.x + p.y + p.z + v.x + v.y + v.z < 1e9)) { p.copy(this.safe); p.y += 2; v.set(0, 0, 0); this.grounded = false; }
  }

  // ------------------------------------------------------------------ what the body shows
  shape(h) {
    const { v, I } = this, sp = this.rel, fly = !this.grounded && this.wing > .4, hd = sp > .7 ? atan2(-v.x, -v.z) : I.m > .05 && this.grounded ? I.yaw : this.sYaw, r = this.surfing || fly ? 16 : 13; this.sYaw += wrap(hd - this.sYaw) * ease(r, h);
    const tilt = this.grounded ? (sp > 1 ? atan2(v.y, sp) * (this.surfing ? .95 : .4) : 0) : this.saved ? .2 : mix(clamp(v.y * .012, -.35, .2), atan2(v.y, max(sp, 1)), max(this.wing, this.tuck)); this.sPitch += (tilt - this.sPitch) * ease(this.grounded ? 14 : 9, h);
    this.carve = this.surfing || fly ? clamp(this.sRoll / TUNE.bank, -1, 1) : 0; if (this.grounded) { this.wing *= exp(-10 * h); this.tuck += ((this.surfing && I.heavy ? .35 : 0) - this.tuck) * ease(8, h); } if (this.wall) { this.leanTo((this.wallN.x * cos(this.sYaw) - this.wallN.z * sin(this.sYaw)) * .4 * -1, 10, h); }
  }
  tick(dt) {
    const v = this.v, sp = this.rel, g = this.grounded; let s;
    if (this.saved) s = 'glide'; else if (this.rail) s = 'surf'; else if (this.wall) s = 'run'; else if (!g) s = this.tFlap > 0 ? 'flap' : this.tuck > .5 ? 'dive' : this.wing > .45 ? 'glide' : this.tLeap > 0 && v.y > 0 ? 'jump' : this.tAir < .1 && !this.cut ? this.state : 'air';
    else if (this.deep && !this.surfing) s = 'swim'; else if (this.surfing) s = 'surf'; else if (this.tLand > 0 && sp < 7) s = 'land'; else if (this.tCall > 0 && sp < 1.2) s = 'call'; else s = sp > (this.state === 'run' ? 4 : 4.7) ? 'run' : sp > .25 ? 'walk' : 'idle';
    if (s !== this.state) { this.state = s; this.stateTime = 0; } else this.stateTime += dt; this.walk(dt);
  }
  /** gait phase driven by distance: feet never slide, and everyone hears the same step */
  walk(dt) { const sp = this.speed; if (!(this.state === 'run' || this.state === 'walk')) return; const was = this.stride * 2 | 0; this.stride += sp * dt / mix(1.5, 4.6, sat(sp / 16)); if ((this.stride * 2 | 0) !== was) this.say('step', { foot: (this.stride * 2 | 0) & 1 }); }
}
