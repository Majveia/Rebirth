// The film of the waking in the forest. The last bell hangs in the antlers of a dead tree, and when the wave comes through there the dead tree opens an eye.
// Somebody carved it, somebody glazed it, somebody went away. Now it gets up like any deer: hindquarters first, the head low as a counterweight.
// Then it walks through the nave towards the Rose, a cathedral inside a cathedral, until the sun of coloured glass stands between its horns.
import * as THREE from 'three';
import { F, G } from '../../core/globals.js';
import { ROAD } from './stag.js';
import { PLACES, POOL } from './plan.js';

const { sin, cos, atan2, hypot, PI, min, max, exp, abs } = Math, mix = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => min(b, max(a, x)), sm = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * k * (k * (k * 6 - 15) + 10); };
const [CX, CZ] = PLACES.clearing, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function wakes({ player, world, engine, rig }, dir, { pos } = {}) {
  const s = world.live?.stag; if (!s || s.state !== 'sleep' || player.kind === 'mover') return null;
  const r = dir.rigCamera(), c0 = r.pos.clone(), t0 = r.target.clone(), fov = r.fov, H = V(), W = V(), A = V(), B = V(), P = player.pos, here = hypot(P.x - CX, P.z - CZ) < 50 && P.y < 12, T = max(.05, hypot(pos.x - s.head.x, pos.z - s.head.z) / 120);
  const hall = !here && abs(P.x) < 32 && P.z < 66 && P.z > -246 && !(P.y > 18 && abs(P.x) > 16.5) /* the gallery runs outside the glass */, high = hall && P.y > 18, o = s.pos.clone().setY(0), d = s.dir.clone(), at = (f, k, u, q) => q.set(o.x + d.x * f - d.z * k, u, o.z + d.z * f + d.x * k);
  const s0 = atan2(c0.x - t0.x, c0.z - t0.z), d0 = c0.distanceTo(t0), h0 = c0.y - t0.y, s1 = atan2(P.x - o.x - d.x * 12, P.z - o.z - d.z * 12), ds = ((s1 - s0 + PI * 3) % (PI * 2) + PI * 2) % (PI * 2) - PI;
  const a = here ? 0 : clamp(T - .9, 1.15, 3.2), b = T + 1.95, c_ = T + 4.05, e = T + 6.5, f_ = T + 11.6, g_ = T + 13.5, n_ = here ? g_ : g_ + 6.6, end = n_ + (here ? 8.2 : hall ? 7.6 : 3.6); const side = ds < 0 ? -1 : 1; let shot = 0, m = 1, back = V(0, 0, 1), arm = 9, swing = 0;
  const dry = (c, up, reach = 3) => { const g = max(world.groundAt(c.pos.x, c.pos.z, c.pos.y + reach), G.uWaterY.value) + up; if (c.pos.y < g) c.pos.y = g; }, cut = n => { if (shot >= n) return false; shot = n; engine.cut(); return true; };
  const shake = (c, q, k) => { if (q < 0) return; const w = k * exp(-q * 1.5) * min(1, q * 7); c.pos.y += w * sin(q * 33); c.pos.x += w * sin(q * 25 + 1) * .7; c.roll += w * .015 * sin(q * 19); };
  /** does a bell that hangs near the hero stand between the lens at p and the crown over q? */
  const hides = (p, q) => (world.live.bells || []).some(({ pos: b }) => { if (hypot(b.x - H.x, b.z - H.z) > 26) return false; const x = b.x - p.x, z = b.z - p.z, l = hypot(x, z), g = hypot(q.x - p.x, q.z - p.z); return l < g && abs(atan2(x * (q.z - p.z) - z * (q.x - p.x), x * (q.x - p.x) + z * (q.z - p.z))) * l < 4.2; });
  /** a place behind the hero from where one sees T_: the first direction with room in it */
  const behind = (T_, want = 9) => { const h0 = atan2(H.x - T_.x, H.z - T_.z); let best = 0, len = -1; for (const k of [.30, -.30, .55, -.55, .8, -.8, .05, 1.1, -1.1, 1.4, -1.4]) { const x = sin(h0 + k), z = cos(h0 + k); W.set(H.x + x * want, H.y + .4, H.z + z * want); let l = min(world.castTo(H, W), rig?.trunkAt?.(H, x, z, want) ?? 1e9, want); if (hides(W, T_)) l -= 3.5; if (l > len + .8) { len = l; best = k; } if (l >= want) break; } back.set(sin(h0 + best), 0, cos(h0 + best)); swing = 0; for (const k of [.95, .7, .45, .25]) { const y = h0 + best + k * (best < 0 ? -1 : 1), x = sin(y), z = cos(y); W.set(H.x + x * want, H.y + .4, H.z + z * want); if (hides(W, T_)) continue; if (min(world.castTo(H, W), rig?.trunkAt?.(H, x, z, want) ?? 1e9) >= want - 1) { swing = k * (best < 0 ? -1 : 1); break; } } arm = max(2.6, min(want, len - .5)); player.yaw = h0; rig?.snap?.(); if (rig) rig.yaw = h0 + best * .4; };
  return { dur: end, soft: true, bars: true, handover: [end - 2.8, end], cues: [[end - 3.2, () => dir.veil.bars(false)]], update(t, dt, c) {
    H.set(P.x, P.y + 1.45, P.z); c.up.set(0, 1, 0); c.roll = 0; if (t >= T) s.rouse(); const q = t - T; s.watch = null;
    if (t < a) { // over the shoulder: the light runs away between the trees
      const k = sm(0, max(1.6, a * .9), t), y = s0 + ds * k, l = mix(d0, 7.5, k); W.set(H.x + sin(y) * l, H.y + mix(h0, 1.6, k), H.z + cos(y) * l); const free = min(world.castTo(H, W), rig?.trunkAt?.(H, sin(y), cos(y), l) ?? 1e9); c.pos.copy(W); if (free < l) c.pos.lerpVectors(H, W, max(.25, (free - .5) / l)); dry(c, .6, 12);
      c.look.copy(H).lerp(at(12, 0, 9, A), .5 * k); c.fov = mix(fov, 50, k);
    } else if (t < b && here) { // it stands before us, and the light comes down into it
      const k = sm(0, 1.7, t), y = s0 + (ds + side * .34) * k; c.pos.set(H.x + sin(y) * mix(d0, 7.2, k), H.y + mix(h0, -.35, k), H.z + cos(y) * mix(d0, 7.2, k)); dry(c, .45, 12); at(12, 0, 10.5, A); c.look.copy(H).lerp(A, .85 * k); c.fov = mix(fov, 62, k); shake(c, q, .10);
    } else if (t < b) { // across the pool: a dead tree and its image, and the light coming down into both
      cut(1); const k = sm(a - 1, b + .6, t); at(mix(37, 33, k), 1.2, 1.0, c.pos); dry(c, .55); at(13, 0, mix(7.4, 8.6, k), c.look); c.fov = 52; shake(c, q, .06);
    } else if (t < c_) { // from the water, up through the branches: glass, leaf after leaf
      cut(2); const k = (t - b) / (c_ - b), w = sm(-.2, 1.1, k); at(mix(20.2, 18.6, w), mix(4.4, 1.6, w), .75, c.pos); at(12.4, mix(-.6, .4, w), mix(15, 19, w), c.look); c.fov = mix(82, 74, w); c.roll = mix(.16, -.05, w);
    } else if (t < e) { // the eye. The Rose is in it
      cut(3); const k = sm(0, 1.15, (t - c_) / (e - c_)), M = s.B[6]; A.set(.80, 20.16, -12.42).applyMatrix4(M); B.set(.86, .10, -.50).normalize().transformDirection(M); c.pos.copy(A).addScaledVector(B, mix(3.5, 2.35, k)); c.pos.y += mix(.55, .22, k); dry(c, .25); c.look.copy(A).addScaledVector(B, .2); c.look.y += .02; c.fov = mix(31, 27, k); c.roll = -.04 * (1 - k); s.watch = q < 5.45 ? [.10, -.10] : [0, .03];
    } else if (t < f_) { // it gets up
      cut(4); const k = (t - e) / (f_ - e), w = sm(-.15, 1.1, k); if (here) { const x = P.x - o.x, z = P.z - o.z, l = hypot(x, z) || 1; let y = atan2(x * -d.z + z * d.x, x * d.x + z * d.z); y = clamp(abs(y), .62, 1.9) * (y < 0 ? -1 : 1); at(cos(y) * mix(33, 36, w), sin(y) * mix(33, 36, w), mix(1.3, 2.6, w), c.pos); void l; } else at(mix(9, 3, w), mix(33, 35, w), mix(1.0, 2.6, w), c.pos);
      dry(c, .6, 6); at(mix(8.5, 5.5, sm(.5, 1, k)) + 3.2 * sm(.12, .4, k) * (1 - sm(.6, .9, k)), 0, mix(7.4, 16.2, sm(.05, 1, k)), c.look); c.fov = mix(54, 70, sm(.1, .9, k)); shake(c, q - 9.2, .05); shake(c, q - 11.0, .07);
    } else if (t < g_) { // and shakes the winter off
      cut(5); const k = (t - f_) / (g_ - f_); at(mix(29.5, 28.5, k), mix(8.4, 7.4, k), 1.3, c.pos); dry(c, .6, 6); c.look.copy(s.head).setY(s.head.y + mix(4.4, 5.2, k)); c.fov = 56; c.roll = .03;
    } else if (t < n_) { // the nave. A hoof comes down on the black glass; it goes on over us, and up there the sun of glass comes to stand between its horns
      if (cut(6)) { s.state = 'walk'; s.shake = 0; let u = ROAD.near(0, -128, 0, ROAD.n)[0]; u -= (u - .28 * 8.8) % 8.8; s.place(u - 4.0, { v: 5.6, settle: 0, lie: [0, 0], neck: [4, 2, -2, -10], pour: 1, grow: 1, lid: 1, goal: null }); s.look.yaw = s.look.pitch = 0; m = s.pos.z; }
      s.v = 5.6; s.blind = true; const k = t - g_, up = sm(2.75, 6.1, k), z = m - 7.0; c.pos.set(mix(.35, 0, up) + 7.2 * sin(PI * sm(2.5, 5.9, k)), mix(.42, 31.2, up), z + 6.5 * sm(2.6, 6.4, k) - 1.6 * sm(0, 2.2, k)); c.look.set(0, mix(mix(11, 5.6, sm(0, 1.4, k)), 33.4, sm(2.7, 6.0, k)), mix(z - 17, s.head.z, sm(1.2, 3.4, k))); c.fov = mix(76, 38, sm(2.6, 6.4, k)); c.roll = .02 * (1 - up); shake(c, k - .42, .07); shake(c, k - 2.0, .05);
    } else { // and it bows
      if (cut(7)) { s.blind = false; if (here) { s.state = 'walk'; s.settle = 1; s.v = 0; s.goal = { u: s.u_, stay: 17, at: .15 }; }
        else if (hall) { const [u] = ROAD.near(0, high ? P.z : P.z, 0, 900); s.place(u - (abs(P.x) < 7 ? 26 : 18), { v: high ? 2 : 3.4, settle: .2 }); s.goal = { u: u - (abs(P.x) < 7 ? 22 : 14), stay: high ? 0 : 17, at: 0 }; s.look.yaw = 0; if (high) { s.goal = null; s.rest = 14; } }
        A.copy(hall || here ? s.pos : A.set(0, 0, POOL.z)); behind(A, high ? 6 : 9); }
      const k = t - n_, w = sm(0, 7, k), an = (high ? 0 : swing) * sm(.6, 4.8, k), ca = cos(an), sa = sin(an); c.pos.copy(H).addScaledVector(B.set(back.x * ca + back.z * sa, 0, back.z * ca - back.x * sa), arm * mix(1, .92, w)); c.pos.y = H.y + (high ? .5 : here || hall ? mix(-.55, .35, w) : .9); dry(c, .45);
      if (here || hall) { const y = high ? s.head.y + 3 : mix(12.5, 4.2, sm(1.0, 4.6, k)); A.copy(s.pos).lerp(s.head, .62); c.look.set(mix(H.x, A.x, .72), y, mix(H.z, A.z, .72)); c.fov = high ? 66 : mix(72, 58, sm(.8, 5, k));
        const yh = atan2(H.x - c.pos.x, H.z - c.pos.z), dx = c.look.x - c.pos.x, dz = c.look.z - c.pos.z, yl = atan2(dx, dz), lim = Math.atan(Math.tan(c.fov * PI / 360) * (engine.camera?.aspect || 1.7) * .56), off = ((yl - yh + PI * 3) % (PI * 2) + PI * 2) % (PI * 2) - PI; if (abs(off) > lim) { const y = yh + lim * (off < 0 ? -1 : 1), l = hypot(dx, dz); c.look.x = c.pos.x + sin(y) * l; c.look.z = c.pos.z + cos(y) * l; } } // the hero never leaves the picture else { c.look.copy(H).addScaledVector(back, -20); c.look.y += 4; c.fov = 56; }
    } }, dispose() { s.watch = null; s.blind = false; } };
}
