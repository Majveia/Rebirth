// The film of the kindling. In the wet street the city has never stopped burning, and there, around the rose, lies something that has no business being alive.
// The lens lifts from the glass to the wall: a dead ring, a broken sign. Then the light comes down the avenue, and the tubes catch, one after the other, from the tail to the brow.
// It opens an eye, it says so, it lets go of the wall. And whoever rang the last bell it lies down around, as it lay around the rose for a hundred years.
import * as THREE from 'three';
import { G } from '../../core/globals.js';
import { LONG } from './way.js';
import { EYE } from './dragonbody.js';
import { NAVE } from './plan.js';

const { sin, cos, atan2, hypot, PI, min, max, exp, abs, pow } = Math, mix = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * k * (k * (k * 6 - 15) + 10); }, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FRONT = NAVE.front, wrap = a => ((a + PI * 3) % (PI * 2) + PI * 2) % (PI * 2) - PI;
/** a smooth line through points, k from 0 to 1 */
const line = (P, k, out) => { const x = clamp(k) * (P.length - 1), i = min(P.length - 2, Math.floor(x)), t = x - i, at = j => P[clamp(j, 0, P.length - 1)], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (const u of ['x', 'y', 'z']) out[u] = .5 * (2 * b[u] + (c[u] - a[u]) * t + (2 * a[u] - 5 * b[u] + 4 * c[u] - d[u]) * t * t + (3 * b[u] - a[u] - 3 * c[u] + d[u]) * t * t * t); return out; };
/** the last picture at each of the four bells: between which nodes of the ring it may stop to look at the hero (counted from where the lap begins) · its pace · how many nodes before that place we come back to them · what the lens looks for · how far it stands behind them */
const ENDS = {
  court: { stop: [-30, 40], v: 13.5, before: 27, for: [-16, 12, 224], arm: 6 },
  station: { stop: [40, 150], v: 14.5, before: 27, for: [104, 24, -4], arm: 8 },
  garden: { stop: [40, 150], v: 14, before: 27, for: [-78, 63, -14], arm: 9 },
  skyway: { stop: [84, 122], v: 16, before: 30, for: [30, 92, -192], arm: 9 } };

const gx_ = R => R[2].x - 6;
export function kindle({ player, world, engine, rig }, dir, { pos } = {}) {
  const s = world.live?.dragon; if (!s || s.state !== 'sleep' || player.kind === 'mover' || !pos) return null;
  const bells = world.story.bells, id = ['court', 'station', 'garden', 'skyway'][bells.reduce((b, x, i) => (x.pos.distanceTo(pos) < bells[b].pos.distanceTo(pos) ? i : b), 0)], E = ENDS[id], ring = s.way.rings.find(r => r.id === id), lap = ring.findIndex((q, i) => i > 100 && (id === 'skyway' ? q.wall > .97 : id === 'court' ? q.p[2] > 212 : q.pace <= { station: 14.05, garden: 13.55 }[id]));
  const r = dir.rigCamera(), c0 = r.pos.clone(), t0 = r.target.clone(), fov = r.fov, P = player.pos, H = V(), W = V(), A = V(), B = V(), T = max(.05, hypot(pos.x, pos.z - FRONT) / 120), s0 = atan2(c0.x - t0.x, c0.z - t0.z), d0 = c0.distanceTo(t0), h0 = c0.y - t0.y, ds = wrap(atan2(P.x, P.z - FRONT) - s0);
  const a = clamp(T - 1.75, 1.1, 2.4), b = T + 1.75, b2 = T + 2.95, c_ = T + 4.2, e = T + 6.05, e2 = T + 7.8, f_ = T + 9.2, g_ = T + 11.3, n_ = T + 13.8, end = n_ + 9.0; let shot = 0, back = V(0, 0, 1), arm = 9, swing = 0, hold = null, gone = false, turn_ = 0, pitch_ = 0, road = null, face = null, was_ = null; const eye = V(), mid = V(), near = V();
  const cut = n => { if (shot >= n) return false; shot = n; engine.cut(); s.quick = true; return true; }, dry = (c, up, reach = 3) => { const g = max(world.groundAt(c.pos.x, c.pos.z, c.pos.y + reach), G.uWaterY.value) + up; if (c.pos.y < g) c.pos.y = g; };
  const shake = (c, q, k) => { if (q < 0) return; const w = k * exp(-q * 1.5) * min(1, q * 7); c.pos.y += w * sin(q * 33); c.pos.x += w * sin(q * 25 + 1) * .7; c.roll += w * .015 * sin(q * 19); };
  /** does a bell that hangs near the hero stand between the lens at p and q? */
  const hides = (p, q) => (world.live.bells || []).some(({ pos: b }) => { if (hypot(b.x - H.x, b.z - H.z) > 26 || abs(b.y - H.y) > 9) return false; const x = b.x - p.x, z = b.z - p.z, l = hypot(x, z), g = hypot(q.x - p.x, q.z - p.z); return l < g && abs(atan2(x * (q.z - p.z) - z * (q.x - p.x), x * (q.x - p.x) + z * (q.z - p.z))) * l < 3.4; });
  /** a place behind the hero from where one sees T_: the first direction with room in it */
  const behind = (T_, want) => { const y0 = atan2(H.x - T_.x, H.z - T_.z); let best = 0, len = -1; for (const k of [.28, -.28, .5, -.5, .75, -.75, .05, 1, -1, 1.35, -1.35]) { const x = sin(y0 + k), z = cos(y0 + k); W.set(H.x + x * want, H.y + .3, H.z + z * want); let l = min(world.castTo(H, W), want); if (hides(W, T_)) l -= 3.5; if (l > want - .5) for (const e of [1.5, -1.5]) { eye.set(W.x + z * e, W.y, W.z - x * e); if (world.castTo(W, eye) < 1.4) l -= 2; } /* nothing right beside the lens */ if (l > len + .8) { len = l; best = k; } if (l >= want) break; } back.set(sin(y0 + best), 0, cos(y0 + best)); swing = 0; for (const k of [.6, .4, .2]) { const y = y0 + best + k * (best < 0 ? 1 : -1); W.set(H.x + sin(y) * want, H.y + .3, H.z + cos(y) * want); if (!hides(W, T_) && world.castTo(H, W) >= want - 1) { swing = k * (best < 0 ? 1 : -1); break; } } arm = max(2.6, min(want, len - .5)); player.yaw = y0; rig?.snap?.(); if (rig) rig.yaw = y0 + best * .5; };
  return { dur: end, soft: true, bars: true, handover: [end - 2.8, end], cues: [[end - 3.2, () => dir.veil.bars(false)]], update(t, dt, c) {
    H.set(P.x, P.y + 1.45, P.z); c.up.set(0, 1, 0); c.roll = 0; if (t >= T) s.rouse(); const q = t - T;
    if (t < a) { // over the shoulder: the light runs away down the streets
      const k = sm(0, a * .95, t), y = s0 + ds * k, l = mix(d0, 7.2, k); W.set(H.x + sin(y) * l, H.y + mix(h0, 1.5, k), H.z + cos(y) * l); const free = world.castTo(H, W); c.pos.copy(W); if (free < l) c.pos.lerpVectors(H, W, max(.25, (free - .5) / l)); dry(c, .5, 6); c.look.copy(H).lerp(A.set(0, max(H.y, 40), FRONT), .06 * k); c.fov = mix(fov, 58, k);
    } else if (t < b) { // the glass first; then the wall; then the light
      cut(1); const k = id === 'skyway' ? 1 : sm(a + .45, T + .25, t), w = sm(a, b, t); c.pos.set(0, mix(.85, 1.5, k), mix(-183, -178, w)); dry(c, .55); c.look.set(0, mix(-15, 47, k), mix(-214, -262, k)); c.fov = mix(74, 68, k); shake(c, q, .05);
    } else if (t < b2) { // from below, close to the wall: tube after tube catches, once around the rose
      cut(2); const k = (t - b) / (b2 - b); c.pos.set(mix(-27, -22, k), mix(49, 45, k), mix(-227, -231, k)); c.look.set(mix(2, 1, k), mix(67, 65, k), -253); c.fov = mix(56, 60, k); c.roll = mix(.10, .03, k); shake(c, .25, .03);
    } else if (t < c_) { // its face in the dark; and the light comes up the neck
      cut(3); const k = sm(-.15, 1.1, (t - b2) / (c_ - b2)); s.at(0, mix(11.2, 9.0, k), mix(2.6, 2.0, k), mix(6.4, 5.6, k), c.pos); s.at(0, mix(1.2, 2.4, k), mix(.5, .8, k), 0, c.look); c.fov = mix(46, 42, k); c.roll = -.05; shake(c, .3, .015);
    } else if (t < e) { // the eye
      cut(4); const k = sm(0, 1.05, (t - c_) / (e - c_)), M = s.eye(1, eye); s.slice(0); c.pos.copy(M).addScaledVector(s.T, mix(1.95, .80, k)).addScaledVector(s.U, mix(.42, .02, k)).addScaledVector(s.R, mix(2.25, 1.62, k)); c.look.copy(M).addScaledVector(s.T, mix(-.16, .06, k)).addScaledVector(s.U, mix(-.10, .0, k)); c.fov = mix(60, 55, k); c.roll = mix(-.16, .0, k); s.gaze[0] = mix(-.17, .10, sm(4.95, 5.25, q)); s.gaze[1] = mix(-.07, .02, sm(4.95, 5.25, q));
    } else if (t < e2) { // nothing. Two eyes. Then it says so, and everything it drank comes back at once
      cut(5); const k = (t - e) / (e2 - e); c.pos.set(0, mix(2.3, 1.7, k), mix(-201, -197, k)); dry(c, .6); c.look.set(0, mix(47, 52, sm(.3, 1, k)), FRONT + 6); c.fov = mix(48, 68, sm(.42, .75, k)); shake(c, q - 6.82, .30);
    } else if (t < f_) { // from under its jaw
      cut(6); const k = (t - e2) / (f_ - e2), w = sm(-.1, 1.1, k); s.at(0, mix(9.6, 8.2, w), mix(-4.6, -3.9, w), mix(-4.4, -5.4, w), c.pos); s.at(0, mix(3.2, 2.6, w), mix(.1, .5, w), 0, c.look); c.fov = mix(62, 56, w); c.roll = mix(.10, .04, w); shake(c, q - 6.9, .20);
    } else if (t < g_) { // it lets go of the wall. Down over the square, through the gate, over us
      if (cut(7)) { const n = s.way.r.findIndex((w, i) => i > s.way.bed && w.p[2] > -187); s.place(s.way.r, n); s.since = 12; s.v = 13; s.thirst(99, 0); }
      const k = (t - f_) / (g_ - f_); s.v += (mix(13, 23, k) - s.v) * min(1, dt * 5); s.blind = true; s.at(0, 3, 1.2, 0, A); const z = -146; c.pos.set(mix(1.5, .8, k), mix(1.2, 1.6, k), z); dry(c, .6); if (!hold) hold = V().copy(A); if (A.z < z - 9) hold.copy(A); c.look.copy(hold); c.look.y = mix(c.look.y, 9, .2); c.fov = mix(44, 80, sm(.35, .9, k)); shake(c, t - g_ + .8, .2); s.jaw = .05 + .55 * sm(.25, .45, k) * (1 - sm(.85, 1, k));
    } else if (t < n_) { // beside it, under the gates, over the heads of the people
      if (cut(8)) { hold = null; const n = s.way.r.findIndex((w, i) => i > s.way.bed && w.p[2] > -34); s.place(s.way.r, n); s.v = 21; }
      const k = (t - g_) / (n_ - g_), w = .56 * sm(-.04, 1.06, k); /* the eye never leaves the picture */ s.v = 21; s.at(mix(0, 14, w), mix(15.5, 0, w), mix(-1.4, 2.6, w), mix(-5.4, -6.4, w), c.pos); c.pos.x = clamp(c.pos.x, -9.6, 9.6); dry(c, 1.4, 2); s.at(0, mix(2.4, 4.2, w), mix(1.0, .9, w), mix(0, -.6, w), c.look); c.fov = mix(60, 70, w); c.roll = mix(.04, -.05, w);
    } else { // and it lies down around you
      if (cut(9)) { if (id === 'court' && abs(P.z - 224) < 3.4 && P.x > -47) { player.spawn([-46.8, world.groundAt(-46.8, 218.7, 3) + .05, 218.7], -PI / 2); H.set(P.x, P.y + 1.45, P.z); } /* while we looked elsewhere they have come out from under the little gates, to the bell */ const m = s.seek(ring, P, lap + E.stop[0], lap + E.stop[1]); s.place(ring, max(113, m - E.before)); s.v = E.v; s.blind = false; hold = null; face = s.hail(P, m, end - n_ - 3.2);
        if (id === 'skyway' && hypot(H.z + 192) < 9) { const gx = H.x + 3 > 9.75 ? 16.25 : 3.25; road = [V(gx + 15, 87, -147), V(gx + 8, 88.5, -161), V(gx, max(H.y + 2, 89), -174.5), V(mix(gx, H.x, .7), H.y + 1.6, H.z + 8)]; } else behind(A.set(...E.for), E.arm); if (face) { player.yaw = atan2(H.x - face.x, H.z - face.z); rig?.snap?.(); } }
      const k = t - n_; if (s.hailed && s.hailed.stop - s.head > 26) s.v += (E.v - s.v) * min(1, dt * 3); const w = face ? sm(2.4, 5.4, k) : 0; s.at(0, 3, .5, 0, A);
      if (road) { const u = sm(.2, 4.4, k); line(road, u, c.pos); c.look.set(mix(gx_(road), H.x, sm(.3, .95, u)), mix(92, H.y + 2.2, sm(.3, .95, u)), mix(-196, H.z - 4, sm(.3, .95, u))); c.fov = mix(60, 66, u); c.roll = -.05 * sin(PI * u); }
      else { const an = swing * sm(.4, 5.4, k), ca = cos(an), sa = sin(an); c.pos.copy(H).addScaledVector(B.set(back.x * ca + back.z * sa, 0, back.z * ca - back.x * sa), arm); c.pos.y = H.y + mix(-.8, .3, sm(3, 8, k)); dry(c, .4);
        // the lens goes with its head as long as that is before us; when it has passed overhead it stays with the hero, and the body goes on flowing by
        const yh = atan2(H.x - c.pos.x, H.z - c.pos.z), l = hypot(A.x - c.pos.x, A.z - c.pos.z) || 1, off = wrap(atan2(A.x - c.pos.x, A.z - c.pos.z) - yh); c.fov = mix(74, 66, sm(0, 6, k)); if (!face && (abs(off) > 1.75 || l < 5)) gone = true;
        const wide = engine.camera?.aspect || 1.7, half = Math.tan(c.fov * PI / 360), lim = Math.atan(half * wide * .58), high = Math.atan(half * .60), yaw = gone ? clamp(turn_, -lim, lim) * .45 : clamp(off * .62, -lim, lim), pit = gone ? high * .8 : clamp(atan2(A.y - c.pos.y, l) * .62, -.05, high); if (k < dt * 1.5) { turn_ = yaw; pitch_ = max(pit, .16); } turn_ += (yaw - turn_) * (1 - exp(-dt * 1.5)); pitch_ += (max(pit, .16) - pitch_) * (1 - exp(-dt * 2.6));
        c.look.set(c.pos.x + sin(yh + turn_) * 12, c.pos.y + Math.tan(pitch_) * 12, c.pos.z + cos(yh + turn_) * 12); }
      if (w > 0) { // the two of them. It has come down out of its ring, and looks. The lens goes around the hero, never through
        const yb = atan2(H.x - face.x, H.z - face.z), y0 = atan2(c.pos.x - H.x, c.pos.z - H.z); if (!was_) { const see = j => { near.set(H.x + sin(yb + j * .6) * 5.6, H.y - .1, H.z + cos(yb + j * .6) * 5.6); const a = min(world.castTo(H, near), 5.6), b = world.castTo(near, mid.set(face.x, face.y + 1.6, face.z)); return a + min(b, 16); }, l = see(-1), r = see(1); was_ = { sd: abs(l - r) < 1 ? (wrap(y0 - yb) < 0 ? -1 : 1) : l > r ? -1 : 1 }; } /* from the side where nothing stands between the two and us */ const sd = was_.sd, yc = yb + .60 * sd, y = y0 + wrap(yc - y0) * w, r0 = hypot(c.pos.x - H.x, c.pos.z - H.z), R_ = 5.6; near.set(H.x + sin(yc) * R_, H.y - .2, H.z + cos(yc) * R_); const free = min(R_, world.castTo(H, near) - .4), r_ = mix(r0, max(2.2, free), w); c.pos.set(H.x + sin(y) * r_, mix(c.pos.y, H.y - .2, w), H.z + cos(y) * r_); dry(c, .35);
        s.eye(1, eye); s.eye(-1, mid); mid.add(eye).multiplyScalar(.5); /* first she, then both */ const g = sm(.25, 1, w); mid.lerp(H, mix(.75, .32, g)); c.look.lerp(mid, sm(0, .8, w)); c.fov = mix(c.fov, 56, w); c.roll *= 1 - w; player.yaw = yb; if (rig) rig.yaw = yb; }
    } }, dispose() { s.blind = false; } };
}
