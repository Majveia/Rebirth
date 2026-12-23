// The film of the waking. The wave runs out over the sea of clouds, and for once we are there before it: beside a stone eye, in the dark, waiting.
// Then the light arrives. What everybody took for an island remembers how to swim.
import * as THREE from 'three';

const { sin, cos, atan2, hypot, PI, min, max } = Math, mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * k * (k * (k * 6 - 15) + 10); };
export function wake({ player, world, engine }, dir, { pos } = {}) {
  const pod = world.live?.pod, m = pod?.mother; if (!m || !m.asleep || player.kind === 'mover') return null;
  const r = dir.rigCamera(), c0 = r.pos.clone(), fov = r.fov, H = new THREE.Vector3(), W = new THREE.Vector3(), A = new THREE.Vector3(), E = new THREE.Vector3(), far = hypot(m.pos.x - pos.x, m.pos.z - pos.z), T = min(9.5, max(3.2, far / 120)), a1 = T - 1.9, b1 = T + 5.2, end = b1 + 8.4, vx = m.pos.x - player.pos.x, vz = m.pos.z - player.pos.z, vl = hypot(vx, vz) || 1, ax = vx / vl, az = vz / vl;
  const t0 = r.target.clone(), s0 = atan2(c0.x - t0.x, c0.z - t0.z), s1 = atan2(-ax, -az), ds = ((s1 - s0 + PI * 3) % (PI * 2) + PI * 2) % (PI * 2) - PI, d0 = c0.distanceTo(t0), h0 = c0.y - t0.y; let shot = 0, px = ax, pz = az;
  /** the direction of the last shot: towards the pearl, unless we stand under it */
  { const x = 0 - player.pos.x, z = -860 - player.pos.z, l = hypot(x, z); if (l > 220) { px = x / l; pz = z / l; } }
  return { dur: end, soft: true, bars: true, handover: [end - 3, end], cues: [[end - 3.4, () => dir.veil.bars(false)]], update(t, dt, c) {
    H.set(player.pos.x, player.pos.y + 1.45, player.pos.z); c.up.set(0, 1, 0); c.roll = 0;
    if (t < a1) { // over the shoulder: three small dark shapes, far out, and the light running towards them
      const k = sm(0, max(2.4, a1 * .7), t), a = s0 + ds * k, d = mix(d0, 13, k), h = mix(h0, 4.2, k); c.pos.set(H.x + sin(a) * d, H.y + h, H.z + cos(a) * d); const g = world.groundAt(c.pos.x, c.pos.z, c.pos.y + 20) + .8; if (c.pos.y < g) c.pos.y = g;
      W.copy(m.pos).sub(H).normalize(); c.look.copy(H).addScaledVector(W, 60 * k); c.look.y = mix(H.y, H.y + 60 * W.y + 3, k); c.fov = mix(fov, 44, k);
    } else if (t < b1) { // at her eye
      if (shot < 1) { shot = 1; engine.cut(); A.copy(m.d); m.at(m.head - m.size * .205, E); }
      const k = (t - a1) / (b1 - a1), S = m.size, X = A.x, Z = A.z, l = hypot(X, Z), rx = -Z / l, rz = X / l, out = S * mix(.27, .215, sm(0, .8, k)), on = S * mix(.075, .015, k); c.pos.set(E.x + rx * out + X * on, E.y - S * mix(.040, .012, k), E.z + rz * out + Z * on);
      c.look.set(E.x + rx * S * .06 + X * S * mix(-.005, -.022, k), E.y - S * .012, E.z + rz * S * .06 + Z * S * mix(-.005, -.022, k)); c.fov = mix(38, 34, k); const q = t - T - .5, s = q > 0 ? Math.exp(-q * .9) * min(1, q * 4) * .10 : 0; c.pos.y += s * sin(t * 31); c.pos.x += s * sin(t * 23 + 1);
    } else { // and over our heads
      if (shot < 2) { shot = 2; engine.cut(); pod.gather([player.pos.x - px * 118 - pz * 20, player.pos.y + 39, player.pos.z - pz * 118 + px * 20], [px, .035, pz], 34); m.next = m.t + 1.2; }
      const q = t - b1, k = sm(.6, 6, q); c.pos.set(H.x - px * mix(8.4, 10.5, k) + pz * 2.2, H.y - .75, H.z - pz * mix(8.4, 10.5, k) - px * 2.2); const g = world.groundAt(c.pos.x, c.pos.z, c.pos.y + 3) + .35; if (c.pos.y < g) c.pos.y = g;
      const up = mix(26, 8.5, sm(1.6, 6.5, q)); c.look.set(H.x + px * 20, H.y + up, H.z + pz * 20); c.fov = mix(74, 62, k); const s = .035 * Math.exp(-(((q - 3.2) / 1.6) ** 2)); c.pos.y += s * sin(t * 37); c.pos.x += s * sin(t * 29);
      m.pace += (15 - m.pace) * min(1, dt * .25) * sm(5, 6, q);
    } } };
}
