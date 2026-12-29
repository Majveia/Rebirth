// Something enormous follows you, under the glass. While the world sleeps it exists only in the mirror: it crosses beneath your feet and turns away into the dark, closer after every bell.
// In the silence before the wave it gathers itself behind you. Then it comes through.
import { Whale } from '../parts/whale.js';
import { leap } from './leap.js';

const { sin, cos, hypot, min, max, sign, abs } = Math, clamp = (x, a, b) => min(b, max(a, x));
export function below(k, { ring, posts }) {
  const { world, player } = k, story = world.story, P = () => player.pos; let n = 0, turn = 0, plan = [];
  /** straight at the gate from here, so that it leaps where you look */
  const ahead = () => { const p = P(), x = ring.x - p.x, z = ring.z - p.z, l = hypot(x, z) || 1; return [x / l, z / l, l]; };
  /** through the gate, from whichever side it happens to be, well above the Eye */
  const gate = w => { const s = sign(w.p.z - ring.z) || 1, x = ring.x + 46 * sin(n * 2.1); return [[[x, 104, ring.z + s * 170], { reach: 46 }], [[x, 128, ring.z], { reach: 34 }], [[x * .6 + 20, 124, ring.z - s * 170], { reach: 46 }]]; };
  const mind = w => {
    const p = P(), v = player.vel; n++;
    if (story.state !== 'alive' && story.state !== 'wave') { // asleep: beneath you, and away
      const deep = [27, 24, 20, 17, 14][min(4, story.bells?.filter(b => b.rung).length || 0)]; if (n & 1) return w.go([p.x + v.x * 5, -deep, p.z + v.z * 5], { reach: 26, pace: w.speed * 1.1, tight: .72 });
      turn += 2.2 + .7 * sin(n); return w.go([p.x + 205 * cos(turn), -deep - 9, p.z + 205 * sin(turn)], { reach: 60, tight: .72 });
    }
    if (!plan.length) { const [dx, dz] = ahead(), c = n % 3, side = n & 1 ? 1 : -1;
      if (c === 0) plan = [...gate(w), [[ring.x + side * 420, 92, ring.z + 60], { reach: 70 }]];
      else if (c === 1) plan = [[[p.x + dx * 40 - dz * 16, 30, p.z + dz * 40 + dx * 16], { reach: 34 }], [[p.x + dx * 240 - dz * side * 210, 74, p.z + dz * 240 + dx * side * 210], { reach: 70 }]]; // low over your head
      else plan = [[[p.x - dx * 300 + dz * side * 130, 24, p.z - dz * 300 - dx * side * 130], { reach: 60 }], [[p.x - dx * 190, -26, p.z - dz * 190], { reach: 34 }], [[p.x, -21, p.z], { reach: 30, pace: 17 }], [[p.x + dx * 118, -11, p.z + dz * 118], { reach: 20, pace: 23, steep: .7, tight: .6 }], [[p.x + dx * 260, 84, p.z + dz * 260], { reach: 40, pace: 24, steep: .74, tight: .7 }]]; } // down, beneath you, and up again
    const [to, how] = plan.shift(); w.go(to, how);
  };
  const w = new Whale({ ...k, size: 128, speed: 12, hue: [.34, .58, 1], hue2: [1, .60, .24], glass: true, from: [118, -30, -260], dir: [-.42, 0, .9], mind, posts, avoid(p, W, d) { // the rim of the gate is solid, and so is its picture
    const dz = ring.z - p.z; if (abs(d.z) < .08 || dz * d.z < 0 || abs(dz) > 230) return; const t = dz / d.z, x = p.x + d.x * t - ring.x, y = p.y + d.y * t, r = hypot(x, y); if (r < 158 || r > 285) return; const s = r < 216 ? -1 : 1, q = (1 - abs(r - 216) / 72) * 1.2 * s / r; W.x += x * q; W.y += y * q; } });
  let dim = 1; world.realm.cine.star = w; world.realm.cine.reveal = leap;
  const off = [world.on('call', p => w.answer(p)),
    world.on('tension', () => { dim = 0; }),
    world.on('silence', () => { // out of the dark behind you, beneath your feet, round under the glass and up across the gate: you see all of it, from the side
      const p = P(), [ax, az] = ahead(), room = s => min(...posts.map(([x, z, r]) => { const dx = x - p.x, dz = z - p.z, a = dx * ax + dz * az, q = (dx * -az + dz * ax) * s; return hypot(a - clamp(a, 0, 190), q - clamp(q, -120, 70)) - r; })), s = room(1) >= room(-1) ? 1 : -1, at = (a, r, y) => [p.x + ax * a - az * r * s, y, p.z + az * a + ax * r * s];
      const from = at(-30, -21, -25), to = at(0, 0, -25), dir = to.map((x, i) => x - from[i]), B = { blind: true }, G = gate({ p }).map(([q, how]) => [q, { ...how, pace: 19, tight: .62 }]); w.place(from, dir); w.v = 27; dim = 1;
      plan = [[at(66, 46, -24), { ...B, reach: 22, pace: 27, steep: .7, tight: .6 }], [at(128, 34, -6), { ...B, reach: 20, pace: 27, steep: .8, tight: .56 }], [at(150, -40, 44), { ...B, reach: 24, pace: 26, steep: .8, tight: .56 }], [at(178, -108, 72), { reach: 30, pace: 22, steep: .7, tight: .62 }], ...G, [[ring.x + 330, 118, ring.z - 150], { reach: 80 }], [[ring.x + 420, 90, ring.z + 230], { reach: 80 }], [[p.x + 60, 36, p.z], { reach: 40 }]];
      Object.assign(world.realm.cine, { vista: [ax, az], side: s }); const [g, how] = plan.shift(); w.go(g, how); w.next = 1e9; }),
    world.on('climax', () => { w.next = 1e9; }), world.on('breach', q => { if (q === w && story.state === 'wave') { world.emit('whale', w); } })];
  return { whale: w, update(dt, t) { const g = w.u.uGlow; g.value += (dim - g.value) * min(1, dt * (dim ? 1.6 : 1.1)); w.update(dt, t); }, dispose() { off.forEach(f => f?.()); w.dispose(); } };
}
