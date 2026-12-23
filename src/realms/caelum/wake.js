// The film of the waking. The wave runs out over the sea of clouds, and for once we are there before it: beside a stone eye, in the dark, waiting.
// Then the light arrives. What everybody took for an island remembers how to swim.
import * as THREE from 'three';

const { sin, cos, atan2, hypot, PI, min, max } = Math, mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * k * (k * (k * 6 - 15) + 10); };
export function wake({ player, world, engine }, dir, { pos } = {}) {
  const pod = world.live?.pod, m = pod?.mother; if (!m || !m.asleep || player.kind === 'mover') return null;
  const r = dir.rigCamera(), c0 = r.pos.clone(), fov = r.fov, H = new THREE.Vector3(), W = new THREE.Vector3(), A = new THREE.Vector3(), E = new THREE.Vector3(), far = hypot(m.pos.x - pos.x, m.pos.z - pos.z), T = min(9.5, (far + 14) / 120), a1 = max(1.25, T - 1.9), b1 = T + 4.5, c1 = b1 + 3.6, end = c1 + 8.2, vx = m.pos.x - player.pos.x, vz = m.pos.z - player.pos.z, vl = hypot(vx, vz) || 1, ax = vx / vl, az = vz / vl;
  const t0 = r.target.clone(), s0 = atan2(c0.x - t0.x, c0.z - t0.z), s1 = atan2(-ax, -az), ds = ((s1 - s0 + PI * 3) % (PI * 2) + PI * 2) % (PI * 2) - PI, d0 = c0.distanceTo(t0), h0 = c0.y - t0.y; let shot = 0, u0 = 0, px = ax, pz = az;
  /** the direction of the last shot: towards the pearl, unless we stand under it */
  { const x = 0 - player.pos.x, z = -860 - player.pos.z, l = hypot(x, z); if (l > 220) { px = x / l; pz = z / l; } }
  return { dur: end, soft: true, bars: true, handover: [end - 3, end], cues: [[end - 3.4, () => dir.veil.bars(false)]], update(t, dt, c) {
    H.set(player.pos.x, player.pos.y + 1.45, player.pos.z); c.up.set(0, 1, 0); c.roll = 0;
    if (t < a1) { // over the shoulder: three small dark shapes, far out, and the light running towards them
      const k = sm(0, max(2.4, a1 * .7), t), a = s0 + ds * k, d = mix(d0, 13, k), h = mix(h0, 4.2, k); c.pos.set(H.x + sin(a) * d, H.y + h, H.z + cos(a) * d); const g = world.groundAt(c.pos.x, c.pos.z, c.pos.y + 20) + .8; if (c.pos.y < g) c.pos.y = g;
      W.copy(m.pos).sub(H).normalize(); c.look.copy(H).addScaledVector(W, 60 * k); c.look.y = mix(H.y, H.y + 60 * W.y + 3, k); c.fov = mix(fov, 44, k);
    } else if (t < b1) { // at her eye
      if (shot < 1) { shot = 1; engine.cut(); A.copy(m.d); m.at(m.head - m.size * .205, E); u0 = m.head; } m.at(u0 + (m.head - u0) * mix(1, .8, sm(.6, 1, (t - a1) / (b1 - a1))) - m.size * .205, E); // it keeps pace with her, almost
      const k = (t - a1) / (b1 - a1), S = m.size, X = A.x, Z = A.z, l = hypot(X, Z), rx = -Z / l, rz = X / l, out = S * mix(.245, .178, sm(0, .85, k)), on = S * mix(.070, .012, k); c.pos.set(E.x + rx * out + X * on, E.y - S * mix(.062, .040, k), E.z + rz * out + Z * on);
      c.look.set(E.x + rx * S * .08 - X * S * mix(.002, .014, k), E.y - S * mix(.028, .036, k), E.z + rz * S * .08 - Z * S * mix(.002, .014, k)); c.fov = mix(40, 34, k); const q = t - T - .5, s = q > 0 ? Math.exp(-q * .9) * min(1, q * 4) * .10 : 0; c.pos.y += s * sin(t * 31); c.pos.x += s * sin(t * 23 + 1);
    } else if (t < c1) { // all three of them, for the first time
      if (shot < 2) { shot = 2; engine.cut(); A.copy(m.d); m.at(m.head - m.size * .40, E); }
      const k = (t - b1) / (c1 - b1), S = m.size, l = hypot(A.x, A.z), X = A.x / l, Z = A.z / l; c.pos.set(E.x - Z * S * mix(.60, .66, k) + X * S * mix(.16, .30, k), E.y + S * mix(.02, .075, k), E.z + X * S * mix(.60, .66, k) + Z * S * mix(.16, .30, k)); c.look.set(E.x + X * S * mix(.02, .12, k), E.y + S * .035, E.z + Z * S * mix(.02, .12, k)); c.fov = 62;
    } else { // and over our heads
      if (shot < 3) { shot = 3; engine.cut(); pod.gather([player.pos.x - px * 44 - pz * 15, player.pos.y + 31, player.pos.z - pz * 44 + px * 15], [px, .05, pz], 30); m.next = m.t + .9; }
      const q = t - c1, k = sm(.4, 6, q); c.pos.set(H.x - px * mix(8.6, 11, k) + pz * 2.6, H.y - .70, H.z - pz * mix(8.6, 11, k) - px * 2.6); const g = world.groundAt(c.pos.x, c.pos.z, c.pos.y + 3) + .35; if (c.pos.y < g) c.pos.y = g;
      const up = mix(14.5, 6.5, sm(2.6, 7, q)); c.look.set(H.x + px * 20, H.y + up, H.z + pz * 20); c.fov = mix(78, 60, k); const s = .035 * Math.exp(-(((q - 2) / 1.6) ** 2)); c.pos.y += s * sin(t * 37); c.pos.x += s * sin(t * 29);
      if (q > 4) m.pace = mix(30, 15, sm(4, 8, q));
    } } };
}
