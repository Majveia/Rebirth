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
/** how the last picture is taken at each of the four bells: the node of the ring where its neck is when we come back to the hero · seconds · what the lens looks for · how far it stands behind the hero */
const ENDS = {
  court: { at: q => q.p[0] < 1 && q.p[2] > 210, v: 13, for: [-16, 12, 224], arm: 6 },
  station: { at: (q, i, lap) => i > lap + 60, v: 14, for: [104, 24, -4], arm: 8 },
  garden: { at: (q, i, lap) => i > lap + 52, v: 13.5, for: [-78, 63, -14], arm: 9 },
  skyway: { at: (q, i, lap) => i > lap + 56, v: 17, for: [-30, 104, -192], arm: 9 } };

export function kindle({ player, world, engine, rig }, dir, { pos } = {}) {
  const s = world.live?.dragon; if (!s || s.state !== 'sleep' || player.kind === 'mover' || !pos) return null;
  const bells = world.story.bells, id = ['court', 'station', 'garden', 'skyway'][bells.reduce((b, x, i) => (x.pos.distanceTo(pos) < bells[b].pos.distanceTo(pos) ? i : b), 0)], E = ENDS[id], ring = s.way.rings.find(r => r.id === id), lap = ring.findIndex((q, i) => i > 100 && (id === 'skyway' ? q.wall > .97 : q.pace <= E.v + .05));
  const r = dir.rigCamera(), c0 = r.pos.clone(), t0 = r.target.clone(), fov = r.fov, P = player.pos, H = V(), W = V(), A = V(), B = V(), T = max(.05, hypot(pos.x, pos.z - FRONT) / 120), s0 = atan2(c0.x - t0.x, c0.z - t0.z), d0 = c0.distanceTo(t0), h0 = c0.y - t0.y, ds = wrap(atan2(P.x, P.z - FRONT) - s0);
  const a = clamp(T - 1.75, 1.1, 2.4), b = T + 1.75, b2 = T + 2.95, c_ = T + 4.2, e = T + 6.15, e2 = T + 7.75, f_ = T + 9.1, g_ = T + 12.7, n_ = T + 17.0, end = n_ + 8.6; let shot = 0, back = V(0, 0, 1), arm = 9, swing = 0, hold = null, gone = false, turn_ = 0, pitch_ = 0, road = null; const eye = V();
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
      cut(4); const k = sm(0, 1.05, (t - c_) / (e - c_)), M = s.eye(1, eye); s.slice(0); c.pos.copy(M).addScaledVector(s.T, mix(1.45, .74, k)).addScaledVector(s.U, mix(.36, .02, k)).addScaledVector(s.R, mix(1.72, 1.42, k)); c.look.copy(M).addScaledVector(s.T, mix(-.16, .06, k)).addScaledVector(s.U, mix(-.10, .0, k)); c.fov = mix(60, 55, k); c.roll = mix(-.16, .0, k); s.gaze[0] = mix(-.17, .10, sm(4.95, 5.25, q)); s.gaze[1] = mix(-.07, .02, sm(4.95, 5.25, q));
    } else if (t < e2) { // it says so
      cut(5); const k = (t - e) / (e2 - e), w = sm(-.2, 1.2, k); s.at(0, mix(15.5, 13.5, w), mix(-1.5, .8, w), mix(-7.6, -6.2, w), c.pos); s.at(0, mix(3.2, 2.2, w), mix(.5, 1.6, w), 0, c.look); c.fov = mix(50, 58, sm(6.7, 7.4, q)); c.roll = .05; shake(c, q - 6.82, .22);
    } else if (t < f_) { // and its voice runs once around the rose, as light
      cut(6); const k = (t - e2) / (f_ - e2); c.pos.set(0, mix(2.0, 1.6, k), mix(-199, -196, k)); dry(c, .6); c.look.set(0, mix(59, 57, k), FRONT); c.fov = mix(66, 63, k); shake(c, q - 7.6, .10);
    } else if (t < g_) { // it lets go. Out of the ring, down over the square, at us
      if (cut(7)) { const n = s.way.r.findIndex((w, i) => i > s.way.bed && w.p[1] < 24); s.place(s.way.r, n); s.since = 12; s.v = 14; }
      const k = (t - f_) / (g_ - f_); s.v += (mix(15, 21, k) - s.v) * min(1, dt * 4); s.blind = true; s.at(0, 3, 1.2, 0, A); const z = -139; c.pos.set(mix(1.6, .9, k), mix(1.25, 1.7, k), z); dry(c, .6); if (!hold) hold = V().copy(A); if (A.z < z - 9) hold.copy(A); c.look.copy(hold); c.look.y = mix(c.look.y, 9, .25); c.fov = mix(46, 78, sm(.25, .85, k)); shake(c, t - g_ + .8, .16); s.jaw = .05 + .5 * sm(.35, .5, k) * (1 - sm(.85, 1, k));
    } else if (t < n_) { // beside it, under the gates, over the heads of the people
      if (cut(8)) { const n = s.way.r.findIndex((w, i) => i > s.way.bed && w.p[2] > -34); s.place(s.way.r, n); s.v = 21; }
      const k = (t - g_) / (n_ - g_), w = sm(.1, 1, k); s.v = 21; s.at(mix(0, 14, w), mix(17.5, 0, w), mix(-1.5, 3.0, w), mix(-5.8, -6.6, w), c.pos); c.pos.x = clamp(c.pos.x, -9.6, 9.6); dry(c, 1.4, 2); s.at(mix(0, 5, w), mix(2, 6, w), mix(1.2, .8, w), 0, c.look); c.fov = mix(62, 74, w); c.roll = mix(.04, -.05, w);
    } else { // and it lies down around you
      if (cut(9)) { const n = ring.findIndex((w, i) => i > 112 && E.at(w, i, lap)); s.place(ring, n); s.v = E.v; s.blind = false; if (id === 'skyway' && hypot(H.z + 192) < 9) { // on the road of glass: from the side, the whole coil before the rose; then in, along the road, to the hero's back
        const e_ = H.x > -20 ? 1 : -1; road = [V(30 * e_, 86.5, -149), V(38 * e_, 87.5, -171), V(H.x + 24 * e_, max(H.y, world.groundAt(H.x + 24 * e_, -192, H.y + 14)) + 2.4, -190.5), V(H.x + 9.5 * e_, max(H.y - .2, world.groundAt(H.x + 9.5 * e_, H.z, H.y + 6) + 1.7), H.z)]; player.yaw = atan2(H.x - (H.x - e_), 0); rig?.snap?.(); } else behind(A.set(...E.for), E.arm); }
      const k = t - n_; s.v += (E.v - s.v) * min(1, dt * 3); if (road) { const w = sm(.6, 7.4, k); line(road, w * w * .35 + w * .65, c.pos); c.look.set(mix(3, H.x, sm(.35, .95, w)), mix(93, H.y + 2.6, sm(.35, .95, w)), mix(-192, H.z, sm(.35, .95, w))); c.fov = mix(62, 70, w); c.roll = .06 * sin(PI * w); return; }
      const an = swing * sm(.4, 5.4, k), ca = cos(an), sa = sin(an); c.pos.copy(H).addScaledVector(B.set(back.x * ca + back.z * sa, 0, back.z * ca - back.x * sa), arm); c.pos.y = H.y + mix(-.8, .3, sm(3, 8, k)); dry(c, .4); s.at(0, 3, .5, 0, A);
      // the lens goes with its head as long as that is before us; when it has passed overhead it stays with the hero, and the body goes on flowing by
      const yh = atan2(H.x - c.pos.x, H.z - c.pos.z), l = hypot(A.x - c.pos.x, A.z - c.pos.z) || 1, off = wrap(atan2(A.x - c.pos.x, A.z - c.pos.z) - yh); c.fov = mix(74, 66, sm(0, 6, k)); if (abs(off) > 1.75 || l < 5) gone = true;
      const wide = engine.camera?.aspect || 1.7, half = Math.tan(c.fov * PI / 360), lim = Math.atan(half * wide * .58), high = Math.atan(half * .60), yaw = gone ? clamp(turn_, -lim, lim) * .45 : clamp(off * .62, -lim, lim), pit = gone ? high * .8 : clamp(atan2(A.y - c.pos.y, l) * .62, -.05, high); if (k < dt * 1.5) { turn_ = yaw; pitch_ = max(pit, .16); } turn_ += (yaw - turn_) * (1 - exp(-dt * 1.5)); pitch_ += (max(pit, .16) - pitch_) * (1 - exp(-dt * 2.6));
      c.look.set(c.pos.x + sin(yh + turn_) * 12, c.pos.y + Math.tan(pitch_) * 12, c.pos.z + cos(yh + turn_) * 12);
    } }, dispose() { s.blind = false; } };
}
