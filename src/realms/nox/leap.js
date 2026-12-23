// The film of the leap. The wave has just left the last bell; the camera rises, looks down, and there, under the glass and under your feet, is something longer than a cathedral.
// It follows it out into the dark, sinks back to the surface, and is low when the surface breaks.
import * as THREE from 'three';

const { sin, cos, asin, atan2, PI, min, max } = Math, mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * k * (k * (k * 6 - 15) + 10); };
/** world.realm.cine: vista = where the gate is from here, side = the side the whale swings out to, star = the whale */
export function leap({ player, world }, dir) {
  const r = dir.rigCamera(), D = r.pos.clone().sub(r.target), d0 = D.length(), e0 = asin(D.y / d0), a0 = atan2(D.x, D.z), fov = r.fov, { vista: [ax, az], side, star } = world.realm.cine, a1 = atan2(-ax, -az), da = ((a1 - a0 + PI * 3) % (PI * 2) + PI * 2) % (PI * 2) - PI, H = new THREE.Vector3(), to = new THREE.Vector3(), W = new THREE.Vector3(); let hit = -1, now = 0; const off = world.on('breach', () => { if (hit < 0) hit = now; });
  return { dur: 17.5, soft: true, bars: true, handover: [14.4, 17.5], cues: [[13.8, () => dir.veil.bars(false)]], dispose() { off?.(); }, update(t, dt, c) { now = t;
    const up = sm(0, 3.5, t), down = sm(3.4, 9.2, t), a = a0 + da * sm(0, 4.2, t) + side * (.20 * sm(2, 7, t) - .34 * sm(6, 15, t)), e = mix(mix(e0, 1.08, up), .13, down), d = mix(mix(d0, 40, up), 19, down); H.set(player.pos.x, player.pos.y + 1.45, player.pos.z);
    c.pos.set(H.x + sin(a) * cos(e) * d, H.y + sin(e) * d, H.z + cos(a) * cos(e) * d); const g = world.groundAt(c.pos.x, c.pos.z, c.pos.y + 30) + .8; if (c.pos.y < g) c.pos.y = g;
    // first the hero, then what is beneath, then the gate, and more and more the whale
    c.look.copy(H); c.look.x += ax * 13 * up * (1 - down); c.look.z += az * 13 * up * (1 - down); c.look.y -= 7 * up * (1 - down); to.set(H.x + ax * 60, H.y + 15, H.z + az * 60); c.look.lerp(to, down);
    const k = .46 * sm(4.5, 8.5, t); if (k > 0 && star) { star.at(star.head - star.size * .26, W); const l = c.look.distanceTo(c.pos); W.sub(c.pos).setLength(l).add(c.pos); c.look.lerp(W, k); }
    c.fov = mix(fov, mix(60, 64, down), sm(0, 4, t)); c.roll = side * .035 * sm(1, 4, t) * (1 - sm(5, 10, t)); c.up.set(0, 1, 0);
    if (hit >= 0) { const q = t - hit - .38, s = q < 0 ? 0 : Math.exp(-q * 1.7) * .16; c.pos.x += s * sin(t * 41); c.pos.y += s * sin(t * 53 + 1); c.look.y += s * 2.4 * sin(t * 47); c.look.x += s * 1.6 * sin(t * 37 + 2); } } }; // sound needs a moment to get here, and so does the shock
}
