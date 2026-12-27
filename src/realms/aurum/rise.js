// The film of the rising. The wave crosses the desert, and we are lying in the shade of the highest dune when it arrives there. The sun stands on the crest. It is quiet; a little sand comes down.
// Then the sun that was painted on so many walls comes out of the ground, and it has wings.
import * as THREE from 'three';
import { F, G } from '../../core/globals.js';
import { CREST, WAY, DISC } from './mantas.js';

const { sin, cos, atan2, hypot, PI, min, max, exp, abs } = Math, mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * k * (k * (k * 6 - 15) + 10); };
const LOW = 126; // metres in front of the crest, where the shadow of its edge falls just over the camera

export function rise({ player, world, engine }, dir, { pos } = {}) {
  const m = world.live?.mantas; if (!m || player.kind === 'mover') return null; const T = m.rise(pos) - m.t; if (T < 1 || T > 14) return null;
  const r = dir.rigCamera(), c0 = r.pos.clone(), t0 = r.target.clone(), fov = r.fov, H = new THREE.Vector3(), W = new THREE.Vector3(), E = new THREE.Vector3(), [cx, cz] = CREST, [ux, uz] = WAY, top = m.land(cx, cz), a1 = max(1.4, T - 2.6), b1 = T + 6.5, c1 = b1 + 4.1, end = c1 + 8.6, lead = m.I[0];
  const vx = cx - player.pos.x, vz = cz - player.pos.z, vl = hypot(vx, vz) || 1, s0 = atan2(c0.x - t0.x, c0.z - t0.z), s1 = atan2(-vx / vl, -vz / vl), ds = ((s1 - s0 + PI * 3) % (PI * 2) + PI * 2) % (PI * 2) - PI, d0 = c0.distanceTo(t0), h0 = c0.y - t0.y; let shot = 0, way = WAY, spun = 0;
  const shake = (c, q, a) => { if (q < 0) return; const s = a * exp(-q * 1.15) * min(1, q * 5); c.pos.y += s * sin(q * 33); c.pos.x += s * sin(q * 25 + 1) * .8; c.roll += s * .02 * sin(q * 19); };
  const dry = (c, up, reach) => { const g = max(world.groundAt(c.pos.x, c.pos.z, c.pos.y + reach), G.uWaterY.value) + up; if (c.pos.y < g) c.pos.y = g; };
  return { dur: end, soft: true, bars: true, handover: [end - 3, end], cues: [[end - 3.4, () => dir.veil.bars(false)]], update(t, dt, c) {
    H.set(player.pos.x, player.pos.y + 1.45, player.pos.z); c.up.set(0, 1, 0); c.roll = 0;
    if (t < a1) { // over the shoulder: the light runs towards the highest dune
      const k = sm(0, max(2.2, a1 * .7), t), a = s0 + ds * k, d = mix(d0, 11, k), h = mix(h0, 2.3, k); c.pos.set(H.x + sin(a) * d, H.y + h, H.z + cos(a) * d); dry(c, .8, 20);
      W.set(cx, top, cz).sub(H).normalize(); c.look.copy(H).addScaledVector(W, 60 * k); c.look.y += 2 * k; c.fov = mix(fov, 42, k);
    } else if (t < b1) { // in the lee, on our backs
      if (shot < 1) { shot = 1; engine.cut(); } const q = t - T, k = (t - a1) / (b1 - a1), s = LOW - 7 * k, x = cx + ux * s - uz * 9, z = cz + uz * s + ux * 9; c.pos.set(x, m.land(x, z) + 1.5 + .5 * k, z);
      const f = sm(-.3, 2.2, q); E.set(cx - uz * 3, top + 5, cz + ux * 3); W.copy(lead.pos).addScaledVector(lead.T, 5); W.y -= 5 * (1 - sm(2.5, 5, q)); c.look.copy(E).lerp(W, f); const dx = c.look.x - x, dz = c.look.z - z, l = hypot(dx, dz), near = 26; if (l < near) { c.look.x += (dx / (l || 1) || -ux) * (near - l) * .4; c.look.z += (dz / (l || 1) || -uz) * (near - l) * .4; } // it does not fall over backwards
      c.fov = q < 0 ? mix(44, 38, sm(a1 - T, 0, q)) : mix(38, 76, sm(2.4, 6.3, q)); shake(c, q + .15, .34); shake(c, q - 4.6, .10);
      const fx = F.fx; if (fx && dt > 0 && q > -2.4 && q < 3) for (let n = fx.owed('slip', q < 0 ? 40 + 60 * (q + 2.4) : 260, dt); n-- > 0;) { const e = (Math.random() - .5) * (q < 0 ? 46 : 84), o = 2 + 12 * Math.random(), X = cx + ux * o - uz * e, Z = cz + uz * o + ux * e, y = world.terrain.heightAt(X, Z), v = 3 + 5 * Math.random(); if (Math.random() < .3) fx.put(3, X, y + .4, Z, ux * v, -v * .32, uz * v, 2.4 + 2 * Math.random(), .8 + 1.8 * Math.random(), .5, .25, fx.dust, null); else fx.put(4, X, y + .1, Z, ux * v * 1.2, .5 + Math.random(), uz * v * 1.2, 2 + Math.random(), .02 + .05 * Math.random(), .3, 9.8, fx.dust, null); }
    } else if (t < c1) { // over its back: the sun, and rays of wire running out from it
      if (shot < 2) { shot = 2; engine.cut(); } const k = (t - b1) / (c1 - b1), S = DISC, q = lead, up = mix(.50, .40, k), back = mix(.96, 1.16, k), out = mix(-.42, .30, sm(0, 1, k)); c.pos.copy(q.pos).addScaledVector(q.T, -S * back).addScaledVector(q.H, S * out); c.pos.y += S * up + 1; c.look.copy(q.pos).addScaledVector(q.T, S * .95).addScaledVector(q.H, S * out * .25); c.look.y += 1; c.fov = 60; c.roll = -.05 * out;
    } else { // and it comes to look at who sang
      if (shot < 3) { shot = 3; engine.cut(); way = m.visit(player.pos, 5.3); spun = 1; } const q = t - c1, [px, pz] = way, k = sm(.3, 6.4, q), sx = -pz, sz = px; c.pos.set(H.x + px * mix(8.2, 10.5, k) + sx * 2.4, H.y - .62, H.z + pz * mix(8.2, 10.5, k) + sz * 2.4); dry(c, .38, 3);
      const up = mix(mix(5.2, 14, sm(1.8, 4.9, q)), 5.5, sm(5.2, 8.4, q)); c.look.set(H.x - px * 20, H.y + up, H.z - pz * 20); c.fov = mix(mix(58, 76, sm(1.4, 5, q)), 62, sm(5.6, 8.4, q)); const s = .03 * exp(-(((q - 5.1) / 1.2) ** 2)); c.pos.y += s * sin(t * 37); c.pos.x += s * sin(t * 29);
    } void spun; void abs; void cos; } };
}
