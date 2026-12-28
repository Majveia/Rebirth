// The film of the kindling. In the wet street the city has never stopped burning, and there, around the rose, lies something that has no business being alive.
// The wave of light goes over the city, and whatever it wakes sinks back at once: all of it runs into a dead ring around the window. It opens an eye. Then there is nothing. Then it speaks,
// and gives everything back. And whoever rang the last bell it lies down around, as it lay around the rose for a hundred years, and looks at them.
import * as THREE from 'three';
import { G, F } from '../../core/globals.js';
import { LONG } from './way.js';
import { wyrmU } from './neon.js';
import { ROAR } from './dragon.js';
import { NAVE } from './plan.js';

const { sin, cos, atan2, hypot, PI, min, max, exp, abs, floor } = Math, mix = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * k * (k * (k * 6 - 15) + 10); }, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FRONT = NAVE.front, wrap = a => ((a + PI * 3) % (PI * 2) + PI * 2) % (PI * 2) - PI;
/** the last picture at each of the four bells: between which nodes of the ring it may stop to look at the hero (counted from where the lap begins) · its pace · how many nodes before that place we come back to them · what the lens looks for · how far it stands behind them */
const ENDS = {
  court: { stop: [-30, 40], v: 13.5, before: 13, for: [-16, 12, 224], arm: 6 },
  station: { stop: [40, 150], v: 14.5, before: 13, for: [104, 24, -4], arm: 8 },
  garden: { stop: [40, 150], v: 14, before: 13, for: [-78, 63, -14], arm: 9 },
  skyway: { stop: [84, 122], v: 16, before: 14, for: [30, 92, -192], arm: 9 } };

export function kindle({ player, world, engine, rig, pilgrim }, dir, { pos } = {}) {
  const s = world.live?.dragon; if (!s || s.state !== 'sleep' || player.kind === 'mover' || !pos) return null;
  const bells = world.story.bells, id = ['court', 'station', 'garden', 'skyway'][bells.reduce((b, x, i) => (x.pos.distanceTo(pos) < bells[b].pos.distanceTo(pos) ? i : b), 0)], E = ENDS[id], ring = s.way.rings.find(r => r.id === id), lap = ring.lap;
  const r = dir.rigCamera(), c0 = r.pos.clone(), t0 = r.target.clone(), fov = r.fov, P = player.pos, H = V(), W = V(), A = V(), B = V(), T = max(.05, hypot(pos.x, pos.z - FRONT) / 120), s0 = atan2(c0.x - t0.x, c0.z - t0.z), d0 = c0.distanceTo(t0), h0 = c0.y - t0.y, ds = wrap(atan2(P.x, P.z - FRONT) - s0);
  const a = clamp(T - 1.45, 1.2, 2.6), b = T + 1.6, b2 = T + 2.95, c_ = T + 4.72, e = T + 6.25, e2 = T + ROAR + 1.05, f_ = e2 + 1.4, g_ = f_ + 4.5, n_ = g_ + 2.2, m_ = n_ + 6.8, end = m_ + 2.95; let shot = 0, back = V(0, 0, 1), arm = 9, swing = 0, hold = null, gone = false, turn_ = 0, pitch_ = 0, face = null, set = null, side = 1, last = 0, sighed = false; const eye = V(), near = V(), bellsLit = world.live.bells || [], cold = { pos: V(0, -99, 0), color: new THREE.Color(.20, .36, 1), radius: 30, intensity: 0 }; engine.lights.push(cold);
  const cut = n => { if (shot >= n) return false; shot = n; engine.cut(); s.quick = true; return true; }, dry = (c, up, reach = 3) => { const g = max(world.groundAt(c.pos.x, c.pos.z, c.pos.y + reach), G.uWaterY.value) + up; if (c.pos.y < g) c.pos.y = g; };
  const shake = (c, q, k) => { if (q < 0) return; const w = k * exp(-q * 1.5) * min(1, q * 7); c.pos.y += w * sin(q * 33); c.pos.x += w * sin(q * 25 + 1) * .7; c.roll += w * .015 * sin(q * 19); };
  /** does a bell that hangs near the hero stand between the lens at p and q? */
  const hides = (p, q) => (world.live.bells || []).some(({ pos: b }) => { if (hypot(b.x - H.x, b.z - H.z) > 26 || abs(b.y - H.y) > 9) return false; const x = b.x - p.x, z = b.z - p.z, l = hypot(x, z), g = hypot(q.x - p.x, q.z - p.z); return l < g && abs(atan2(x * (q.z - p.z) - z * (q.x - p.x), x * (q.x - p.x) + z * (q.z - p.z))) * l < 3.4; });
  /** a place behind the hero from where one sees T_: the first direction with room in it */
  const behind = (T_, want) => { const y0 = atan2(H.x - T_.x, H.z - T_.z); let best = 0, len = -1; for (const k of [.28, -.28, .5, -.5, .75, -.75, .05, 1, -1, 1.35, -1.35]) { const x = sin(y0 + k), z = cos(y0 + k); W.set(H.x + x * want, H.y + .3, H.z + z * want); let l = min(world.castTo(H, W), want); if (hides(W, T_)) l -= 3.5; if (l > want - .5) for (const e of [1.5, -1.5]) { eye.set(W.x + z * e, W.y, W.z - x * e); if (world.castTo(W, eye) < 1.4) l -= 2; } /* nothing right beside the lens */ if (l > len + .8) { len = l; best = k; } if (l >= want) break; } back.set(sin(y0 + best), 0, cos(y0 + best)); swing = 0; for (const k of [.6, .4, .2]) { const y = y0 + best + k * (best < 0 ? 1 : -1); W.set(H.x + sin(y) * want, H.y + .3, H.z + cos(y) * want); if (!hides(W, T_) && world.castTo(H, W) >= want - 1) { swing = k * (best < 0 ? 1 : -1); break; } } arm = max(2.6, min(want, len - .5)); player.yaw = y0; rig?.snap?.(); if (rig) rig.yaw = y0 + best * .5; };
  const SPARKS = [[34, 4, 18], [5, 22, 34], [34, 21, 8], [20, 6, 34]];
  const drink = (rate, dt) => { const fx = F.fx, R = Math.random; if (!fx) return; for (let n = fx.owed('drink', rate, dt); n-- > 0;) { const wall = R() < .6, x = wall ? (R() < .5 ? -1 : 1) * (12 + 26 * R() * R()) : (R() - .5) * 50, z = wall ? FRONT + 6 + 150 * R() : FRONT + 8 + 70 * R(), y = wall ? 3 + 44 * R() : .6 + 2 * R(), at = s.at(clamp(LONG - s.lit + 6 * R(), 1, LONG - 2), 0, 0, 0, near), life = .9 + .8 * R(), up = 6 + 10 * R(); fx.put(0, x, y, z, (at.x - x) / life, (at.y - y) / life + up * .5, (at.z - z) / life, life, .16 + .20 * R(), 0, up / life, SPARKS[floor(R() * 4)], null); } };
  /** the picture of the two: the hero in one third, its head whole in the other two, darkness between them. The lens stands beside the hero and a little behind, where nothing is in the way, on the side where its body trails off behind it */
  const PLACES = [[1.5, 8], [2.4, 7], [3.4, 6], [1.6, 6], [2.6, 4.8], [4.4, 5], [5, 3.6], [2, 3.4]];
  const stage = () => {
    const x = face.x - H.x, z = face.z - H.z, l = hypot(x, z) || 1, ux = x / l, uz = z / l, y = P.y; let best = -1e9;
    for (const j of [1, -1]) for (const [i, [a_, b_]] of PLACES.entries()) {
      const px = -uz * j, pz = ux * j; W.set(H.x - ux * a_ + px * b_, y + 1.05, H.z - uz * a_ + pz * b_); W.y = max(W.y, world.groundAt(W.x, W.z, y + 3) + .5); let q = (px * face.tx + pz * face.tz > 0 ? 1.4 : 0) - i * .8 - abs(W.y - y - 1.05) * 3;
      for (const [k, h, m] of [[0, .1, 9], [l - 9, .8, 5], [l - 5, 2, 4], [l - 2, 4, 2], [l, 2, 2]]) { A.set(H.x + ux * k, y + 1.4 + h, H.z + uz * k); if (world.castTo(W, A) < W.distanceTo(A) - .7) q -= m; }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.castTo(W, A.set(W.x + dx * 1.6, W.y, W.z + dz * 1.6)) < 1.5) q -= 2;
      if (q > best) { best = q; set = { x: W.x, y: W.y, z: W.z, px, pz, ux, uz, a_, b_, l }; }
    }
    // the two angles under which one sees the hero and the end of its head say how wide the lens must be and where it looks
    const wide = engine.camera?.aspect || 1.78, h = atan2(set.b_, set.a_), f = atan2(set.b_, set.a_ + set.l + 1); let T_ = .3; while (T_ < 1.3 && Math.atan(.52 * T_) + Math.atan(.86 * T_) < h - f) T_ += .01; T_ = min(max(T_, .74), Math.tan(.66) * wide);
    const g = h - Math.atan(.52 * T_); set.dx = set.ux * cos(g) - set.px * sin(g); set.dz = set.uz * cos(g) - set.pz * sin(g); set.fov = atan2(T_, wide) * 360 / PI;
  };
  return { dur: end, soft: true, bars: true, cues: [[end - .3, () => dir.veil.bars(false)]], update(t, dt, c) {
    last = t; H.set(P.x, P.y + 1.45, P.z); c.up.set(0, 1, 0); c.roll = 0; if (t >= T) s.rouse(); const q = t - T; for (const x of bellsLit) x.hush.value = shot > 0 ? 0 : 1;
    if (q < 0 && s.state === 'sleep') { s.fed = true; G.uDrain.value.set(0, FRONT, mix(720, -70, clamp((t - .28) / max(T * .62 - .28, .2)) ** .85), t < .05 ? 1 : .045); G.uLifeSky.value = min(G.uLifeSky.value, .35); }
    s.film = true; s.know = 0; wyrmU.uRose.value = shot === 1 && q < 0 ? 2.4 * (1 - sm(a + .15, T - .1, t)) : wyrmU.uRose.value; if (q > -.45 && q < 4.4) drink(q < .6 ? 120 : 210, dt);
    if (t < a) { // over the shoulder: the light runs away down the streets, and is drawn after something
      const k = sm(0, a * .95, t), y = s0 + ds * k, l = mix(d0, 7.2, k); W.set(H.x + sin(y) * l, H.y + mix(h0, 1.5, k), H.z + cos(y) * l); const free = world.castTo(H, W); c.pos.copy(W); if (free < l) c.pos.lerpVectors(H, W, max(.25, (free - .5) / l)); dry(c, .5, 6); c.look.copy(H).lerp(A.set(0, max(H.y, 40), FRONT), .06 * k); c.fov = mix(fov, 58, k);
    } else if (t < b) { // the glass first; then the wall; then the light. It wakes nothing but the window
      cut(1); { const g = world.story.big; if (g) G.uWaveGlow.value *= sm(3, 20, abs(hypot(0 - pos.x, -181 - pos.z) - g.r)); } /* the front goes past the lens as a line, not as a fog */ const k = id === 'skyway' ? sm(a - .6, a + .5, t) : sm(a + .25, T - .05, t), w = sm(a, b, t); c.pos.set(0, mix(.85, 1.0, k), mix(-183, -176, w)); dry(c, .55); c.look.set(0, mix(-27, 47, k), mix(-214, -262, k)); c.fov = mix(52, 57, k); shake(c, q, .05);
    } else if (t < b2) { // its face in the dark before the window
      cut(2); const k = (t - b) / (b2 - b); s.at(0, mix(11.6, 10.2, k), mix(2.6, 2.2, k), mix(6.6, 6.0, k), c.pos); s.at(0, mix(1.2, 1.8, k), mix(.5, .7, k), 0, c.look); c.fov = mix(46, 44, k); c.roll = -.05; shake(c, .3, .012); s.at(0, 4.5, 9.5, 6.5, cold.pos); cold.intensity = 120 * sm(0, .30, k);
    } else if (t < c_) { // tube after tube catches, once around the rose; and the lens comes before it, until the dark ring and the window are an eye
      cut(3); cold.intensity = 0; const k = sm(.08, 1, (t - b2) / (c_ - b2)); c.pos.set(mix(-26, 0, k), mix(47, 65.4, k), mix(-227, -213.5, k)); c.look.set(mix(2, 0, k), mix(66, 66, k), -253); c.fov = mix(58, 48, k); c.roll = mix(.10, 0, k); shake(c, .25, .02);
    } else if (t < e) { // and in the same place, as large as the window was: the eye
      cut(4); const k = sm(-.1, 1.1, (t - c_) / (e - c_)), M = s.eye(1, eye); s.slice(0); c.pos.copy(M).addScaledVector(s.T, mix(.76, 1.12, k)).addScaledVector(s.U, mix(.02, .12, k)).addScaledVector(s.R, mix(1.55, 2.02, k)); c.look.copy(M).addScaledVector(s.T, mix(.05, -.02, k)); c.fov = mix(55, 58, k); c.roll = 0; s.gaze[0] = mix(.02, .10, sm(4.9, 5.3, q)); s.gaze[1] = mix(-.02, .02, sm(4.9, 5.3, q));
    } else if (t < e2) { // nothing. Two eyes. Then it says so, and everything it drank comes back at once
      cut(5); const k = clamp((q - ROAR + .1) / 1.1), w = (t - e) / (e2 - e); c.pos.set(0, mix(2.3, 1.7, w), mix(-201, -197, w)); dry(c, .6); c.look.set(0, mix(47, 53, sm(0, 1, k)), FRONT + 6); c.fov = mix(48, 72, sm(0, .7, k)); shake(c, q - ROAR - .02, .32);
    } else if (t < f_) { // from under its jaw, into the portal of its throat
      cut(6); const k = (t - e2) / (f_ - e2), w = sm(-.1, 1.1, k); s.at(0, mix(9.6, 8.2, w), mix(-4.6, -3.9, w), mix(-4.4, -5.4, w), c.pos); s.at(0, mix(3.2, 2.6, w), mix(.1, .5, w), 0, c.look); c.fov = mix(62, 56, w); c.roll = mix(.10, .04, w); shake(c, q - ROAR - .1, .20);
    } else if (t < g_) { // it lets go. The ring slides off the window, comes down over the square, through the gate, and over us; and goes on, and goes on
      if (cut(7)) { const n = s.way.r.findIndex((w, i) => i > s.way.bed && w.p[2] > -232); s.place(s.way.r, n); s.since = 99; s.v = 22; s.thirst(99, 0); s.blind = true; }
      const u = t - f_, z = -141; s.v += ((side > 0 ? 46 : mix(26, 24, sm(.4, 2, u))) - s.v) * min(1, dt * 6); s.dim = { x: 0, z: -168, r: 14, w: .55 }; s.at(0, 3, 1.2, 0, A); c.pos.set(mix(1.3, .7, u / 4.5), mix(1.15, 1.5, u / 4.5), z); dry(c, .6); if (!hold) { hold = V().copy(A); side = 0; } if (A.z < z - 8) hold.copy(A); else side = min(1, side + dt * 1.1); const w = side * side * (3 - 2 * side); near.set(0, 25, -196); c.look.lerpVectors(hold, near, w); c.look.y = mix(c.look.y, 11, .25 * (1 - w)); c.fov = max(turn_, mix(72, 40, sm(8, 40, A.distanceTo(c.pos)))); turn_ = side > 0 ? 78 : c.fov; shake(c, side > 0 ? side * .9 + .02 : -1, .26); s.jaw = .05 + .55 * sm(1.3, 2.2, u) * (side > 0 ? max(0, 1 - side * 2) : 1);
    } else if (t < n_) { // beside it, under the gates, over the heads of the people
      if (cut(8)) { hold = null; turn_ = 0; s.dim = null; const n = s.way.r.findIndex((w, i) => i > s.way.bed && w.p[2] > -34); s.place(s.way.r, n); s.v = 21; }
      const k = (t - g_) / (n_ - g_), w = .56 * sm(-.04, 1.06, k); /* the eye never leaves the picture */ s.v = 21; s.at(mix(0, 14, w), mix(15.5, 0, w), mix(-1.4, 2.6, w), mix(-5.4, -6.4, w), c.pos); c.pos.x = clamp(c.pos.x, -9.6, 9.6); dry(c, 1.4, 2); s.at(0, mix(2.4, 4.2, w), mix(1.0, .9, w), mix(0, -.6, w), c.look); c.fov = mix(60, 70, w); c.roll = mix(.04, -.05, w);
    } else { // and it comes to whoever woke it
      if (cut(9)) {
        if (id === 'court' && abs(P.z - 224) < 3.4 && P.x > -47) { player.spawn([-46.8, world.groundAt(-46.8, 218.7, 3) + .05, 218.7], -PI / 2); H.set(P.x, P.y + 1.45, P.z); } // while we looked elsewhere they have come out from under the little gates, to the bell
        const m = s.seek(ring, P, lap + E.stop[0], lap + E.stop[1]); s.place(ring, max(113, m - E.before)); s.v = E.v; s.blind = false; hold = null; face = s.hail(P, m, end - n_ + 1.5); if (face) { const g = ring[min(m + 1, ring.length - 1)].p, h = ring[max(m - 1, 0)].p, l = hypot(g[0] - h[0], g[2] - h[2]) || 1; face = { ...face, tx: (g[0] - h[0]) / l, tz: (g[2] - h[2]) / l }; stage(); player.yaw = atan2(H.x - face.x, H.z - face.z); rig?.snap?.(); if (rig) rig.yaw = player.yaw; s.dim = { x: mix(H.x, face.x, .45), z: mix(H.z, face.z, .45), r: 6, w: .10 }; } else behind(A.set(...E.for), E.arm);
      }
      const k = t - n_; if (s.hailed && s.hailed.stop - s.head > 26) s.v += (E.v - s.v) * min(1, dt * 3);
      if (!face) { // no room for it to come down: the lens goes with its head as long as that is before us; when it has passed overhead it stays with the hero, and the body goes on flowing by
        s.at(0, 3, .5, 0, A); const an = swing * sm(.4, 5.4, k), ca = cos(an), sa = sin(an); c.pos.copy(H).addScaledVector(B.set(back.x * ca + back.z * sa, 0, back.z * ca - back.x * sa), arm); c.pos.y = H.y + mix(-.8, .3, sm(3, 8, k)); dry(c, .4); const yh = atan2(H.x - c.pos.x, H.z - c.pos.z), l = hypot(A.x - c.pos.x, A.z - c.pos.z) || 1, off = wrap(atan2(A.x - c.pos.x, A.z - c.pos.z) - yh); c.fov = mix(74, 66, sm(0, 6, k)); if (abs(off) > 1.75 || l < 5) gone = true;
        const wide = engine.camera?.aspect || 1.7, half = Math.tan(c.fov * PI / 360), lim = Math.atan(half * wide * .58), high = Math.atan(half * .60), yaw = gone ? clamp(turn_, -lim, lim) * .45 : clamp(off * .62, -lim, lim), pit = gone ? high * .8 : clamp(atan2(A.y - c.pos.y, l) * .62, -.05, high); if (k < dt * 1.5) { turn_ = yaw; pitch_ = max(pit, .16); } turn_ += (yaw - turn_) * (1 - exp(-dt * 1.5)); pitch_ += (max(pit, .16) - pitch_) * (1 - exp(-dt * 2.6)); c.look.set(c.pos.x + sin(yh + turn_) * 12, c.pos.y + Math.tan(pitch_) * 12, c.pos.z + cos(yh + turn_) * 12);
      } else if (t < m_) { // the two of them. Nobody moves
        const w = .7 * (1 - sm(-.6, 4.2, k)); c.pos.set(set.x - set.dx * w, set.y, set.z - set.dz * w); c.look.set(c.pos.x + set.dx * 10, c.pos.y + 1.7, c.pos.z + set.dz * 10); c.fov = set.fov; G.uLifeSky.value = min(G.uLifeSky.value, mix(.9, .30, sm(0, 1.6, k)) + .55 * sm(3.8, 6.4, k)); s.know = .75 * sm(2.0, 3.4, k); if (s.dim) s.dim.w = mix(.10, .62, sm(3.8, 6.6, k));
        if (k > 2.7 && !sighed) { sighed = true; s.breath = 1.5; if (pilgrim) pilgrim.breathe = [-set.ux * 11, 1.2, -set.uz * 11]; const fx = F.fx, R = Math.random; if (fx) for (let i = 0; i < 46; i++) { const l = 1 + 6 * R(), w_ = (R() - .5) * 4.4; fx.put(5, H.x + set.ux * l - set.uz * w_, H.y - 1.2 + 2.8 * R(), H.z + set.uz * l + set.ux * w_, -set.ux * (4 + 6 * R()) + (R() - .5) * 2, .6 + 1.6 * R(), -set.uz * (4 + 6 * R()) + (R() - .5) * 2, 3 + 3 * R(), .07 + .07 * R(), 1.0, .5, R() < .8 ? [26, 7, 13] : [26, 1.3, .8], null); } }
      } else { // and in the black of its eye: them. It opens for them, as eyes do for those one knows; and closes, as one closes an eye at a friend
        if (cut(10)) { s.slice(0); side = s.R.x * set.px + s.R.z * set.pz > 0 ? 1 : -1; // the eye we have been looking at; the other one if something stands before it
          const barred = d => { const M = s.eye(d, eye); s.slice(0); W.copy(M).addScaledVector(s.T, .84).addScaledVector(s.R, 1.75 * d); let n = 0; for (const [f, u_] of [[0, 0], [1.1, 0], [-1.1, 0], [1, -.7], [-1, -.7], [1, .7], [-1, .7]]) { A.copy(M).addScaledVector(s.T, f).addScaledVector(s.U, u_).addScaledVector(s.R, .35 * d); if (world.castTo(W, A) < W.distanceTo(A) - .05) n++; } if (ring.low && ring.low(W.x, W.z) > -50) n += 4; /* among the little gates */ return n; }; if (barred(side) > barred(-side)) side = -side; } const u = t - m_, w = sm(0, 1.9, u), M = s.eye(side, eye); s.slice(0); s.know = mix(.10, 1, sm(.30, 1.35, u)); c.pos.copy(M).addScaledVector(s.T, mix(.90, .74, w)).addScaledVector(s.U, .03).addScaledVector(s.R, mix(1.85, 1.50, w) * side); c.look.copy(M).addScaledVector(s.T, .04); c.fov = 54; s.sleepy = .24 * sm(1.0, 1.7, u) + .76 * sm(2.05, 2.6, u);
      }
      if (face) { player.yaw = atan2(H.x - face.x, H.z - face.z); if (rig) rig.yaw = player.yaw; }
    } }, dispose() { s.film = false; wyrmU.uRose.value = 0; if (last >= end) engine.cut(); /* the lens is behind them again from one picture to the next */ const i = engine.lights.indexOf(cold); if (i >= 0) engine.lights.splice(i, 1); s.blind = false; s.sleepy = 0; s.dim = null; for (const x of bellsLit) x.hush.value = 1; } };
}
