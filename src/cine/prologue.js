// The opening. One breath of 72 seconds, one unbroken camera (it blinks once, under water). Times are seconds; the voice sets the clock.
//   0 a point of light · 9 the star in flower · 14.6 nothing · 24 "Look down." · 27 the galaxy beneath the glass · 33 the sleeping worlds
//   38 the ember falls · 44.5 touch · 48.9 break · 50.5 gold · 53 flight · 59 through the mirror · 60 REBIRTH · 66 dust · 72 yours
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { Track, sat, mix, smooth, smoother, swell, hit } from './tracks.js';
import { Ember } from './ember.js';
import { Title } from './title.js';

const UP = 49, D = new THREE.Vector3(0, Math.sin(UP * Math.PI / 180), -Math.cos(UP * Math.PI / 180)), HOME = new THREE.Vector3(0, 2.6, 26), V = (...a) => new THREE.Vector3(...a);
const elev = (out, pos, deg, az = 0, d = 100) => { const e = deg * Math.PI / 180, a = az * Math.PI / 180; return out.set(pos.x + Math.sin(a) * Math.cos(e) * d, pos.y + Math.sin(e) * d, pos.z - Math.cos(a) * Math.cos(e) * d); };
// a held breath, not a tripod: three slow incommensurate drifts
const breathe = (c, t, k) => { c.pos.x += (Math.sin(t * .43) * .6 + Math.sin(t * .27 + 2) * .4) * .05 * k; c.pos.y += (Math.sin(t * .37 + 1) * .6 + Math.sin(t * .61) * .4) * .035 * k; c.roll += Math.sin(t * .31 + .5) * .0022 * k; };
const cosmosOf = ctx => ctx.world.live?.cosmos;
// the strings of light that hang the bells from the sky wait until the story needs them
const hushBells = (ctx, k) => { for (const b of ctx.world.live?.bells || []) if (b.hush) b.hush.value = k; };

/** the star waits, trembling, until someone touches it */
export function gate(ctx) { const s = cosmosOf(ctx); return { dur: Infinity, bars: false, update(t, dt, c) { c.pos.copy(HOME); elev(c.look, HOME, UP); hushBells(ctx, 0); c.fov = 34; c.roll = 0; if (!s) return; s.star.gain = smooth(0, 2.5, t); s.star.set({ radius: .0005, bloom: 0, heat: .62, point: 1 + .25 * Math.sin(t * .9), tremble: 1 }); s.below.gain = 0; s.orrery.u.uGain.value = 0; }, dispose() {} }; }

/** for those who have been here before: the star falls, and you are home */
export function arrive(ctx, dir) {
  hushBells(ctx, 1);
  const s = cosmosOf(ctx), { rig, player } = ctx; if (s) { s.star.gain = 0; s.rest(); } rig.snap?.(); rig.free = true; const r = dir.rigCamera(), a = r.pos.clone(), f = V().subVectors(r.target, r.pos).normalize(); void player;
  return { dur: 5.2, bars: true, skippable: true, handover: [.6, 5.2], cues: [[3.4, () => dir.veil.bars(false)]], update(t, dt, c) { c.pos.copy(a).addScaledVector(f, -14 * (1 - smoother(0, 5, t))).y += 5 * (1 - smoother(0, 5, t)); c.look.copy(c.pos).add(f).y += .35 * (1 - smoother(0, 4.5, t)); c.fov = mix(30, 50, smoother(0, 5, t)); c.roll = 0; } };
}

export function prologue(ctx, dir) {
  const { world, engine, player, pilgrim, audio, rig, fx } = ctx, s = cosmosOf(ctx), root = world.fxRoot, ember = new Ember(root, engine), title = new Title(ctx), cine = world.realm.cine || {}, C = V(0, G.uWaterY.value > -9e3 ? G.uWaterY.value : 0, 0);
  const ring = cine.ring || V(0, 0, -620), sleeper = cine.sleeper || { eye: V(-150, 26, -760), near: V(-60, 5, -700) }, startYaw = player.yaw;
  if (s) { s.star.gain = 1; s.below.gain = 0; } const show = k => { if (pilgrim.assemble) pilgrim.assemble(k); else if (pilgrim.group) pilgrim.group.visible = k > .55; }; show(0); audio.score?.('prologue');
  // the star
  const radius = new Track([[0, Math.log(.0005)], [2.6, Math.log(.0008)], [6, Math.log(.012)], [9.2, Math.log(.052)], [14.6, Math.log(.066)]]), bloom = new Track([[0, .5], [5.4, .4], [9.3, 1, 1], [10.6, .92], [12.8, .28], [13.9, 0, 1]]), heat = new Track([[0, .62], [6, .86], [9.5, .84], [11.6, .55], [13.6, .2], [14.6, .05]]), core = new Track([[0, 1], [9.6, 1], [12, .5], [13.9, 0, 1]]), life = new Track([[0, 1], [13.95, .95], [14.6, 0, 1]]);
  // the camera
  const tilt = new Track([[0, UP], [24.7, UP, 1], [28.3, -2], [31.6, -36, 1], [36.6, -41, 1], [40.2, -2.2, 1]]), lens = new Track([[0, 34], [11, 24], [24.7, 24, 1], [31.4, 60, 1], [36.8, 66, 1], [40.4, 47, 1], [44.4, 42], [44.9, 46]]), dolly = new Track([[0, [0, 2.6, 26]], [24.7, [0, 2.6, 25], 1], [31.4, [0, 5.4, 22]], [36.6, [0, 9.5, 13], 1], [40.4, [0, 1.25, 12.5], 1], [44.5, [0, 1.05, 10.2]]]);
  const orbit = new Track([[44.5, [0, 1.05, 10.2]], [47.2, [2.6, 1.0, 8.4]], [49.2, [5.9, 1.15, 2.2]], [51.2, [3.3, 1.3, -3.4]], [52.6, [1.5, 1.45, -3.6], 1]]), aim = new Track([[44.5, [0, .85, 0]], [48.6, [0, 1.15, 0]], [52.6, [0, 1.5, 0]]]);
  const fly = new Track([[52.6, [1.5, 1.45, -3.6], 1], [53.6, [1.9, 1.3, -9]], [54.9, [mix(0, ring.x, .4), 3.2, mix(0, ring.z, .42)]], [56.3, [ring.x, 9, ring.z + 20]], [57.7, [sleeper.near.x, sleeper.near.y + 2, sleeper.near.z + 26]], [59.0, [sleeper.near.x - 6, 1.1, sleeper.near.z]], [59.45, [sleeper.near.x - 8, -1.6, sleeper.near.z - 5]]]);
  const flyLook = new Track([[52.6, [0, 1.5, 0], 1], [53.5, [0, 3, -60]], [54.9, [ring.x, 26, ring.z]], [56.4, [mix(ring.x, sleeper.eye.x, .5), 22, mix(ring.z, sleeper.eye.z, .7)]], [57.6, [sleeper.eye.x, sleeper.eye.y, sleeper.eye.z]], [58.7, [sleeper.eye.x, -sleeper.eye.y * .7, sleeper.eye.z]], [59.45, [sleeper.eye.x, -sleeper.eye.y, sleeper.eye.z]]]);
  const wide = new Track([[59.45, [0, -1.4, 66]], [60.3, [0, 1.15, 64]], [66, [0, 2.0, 56]], [71.6, [0, 2.3, 12]]]);
  const HIT = 44.5, home = player.pos.clone(); let cut = 0;
  const cues = [[2.9, 'p01'], [8.9, 'p02'], [11.2, 'p03'], [16.6, 'p04'], [20.2, 'p05'], [24.0, 'p06'], [28.6, 'p07'], [32.6, 'p08'], [39.2, 'p09'], [45.6, 'p10'], [48.6, 'p11'], [53.2, 'p12'], [55.9, 'p13'], [62.6, 'p14'], [70.0, 'p15']].map(([t, id]) => [t, () => dir.say(id)]);
  cues.push([HIT, () => { G.uCall.value.set(C.x, C.y, C.z, 0); fx.burst?.('contact', { pos: C, count: 600 }); }], [66.2, () => dir.veil.bars(false)], [59.45, () => { cut = 1; engine.cut(); }]);
  const end = () => { show(1); hushBells(ctx, 1); if (s) { s.star.gain = 0; s.rest(); } title.dispose(); ember.dispose(); player.pos.copy(home); player.vel.set(0, 0, 0); player.yaw = startYaw; rig.snap(); };
  return {
    dur: 72.2, bars: true, skippable: true, handover: [65.8, 71.9], cues, finish: end, dispose: end,
    update(t, dt, c) {
      c.roll = 0; c.up.set(0, 1, 0);
      if (s) { // above: the star that ends. below: the star that did not
        const { star, below, orrery } = s, v = dir.voice; star.gain = t < 15 ? 1 : 0; const R = Math.exp(radius.at(t)) * (1 + .07 * smooth(13.9, 14.6, t)); star.set({ radius: R, bloom: bloom.at(t), heat: heat.at(t), core: core.at(t) * life.at(t), threads: life.at(t), point: 1 - smooth(.002, .012, R), tremble: 1, string: .03 * v }); star.speed = mix(1, .12, smooth(10.5, 13.8, t)); if (t < 24) star.dir.copy(D);
        star.u.uGhost.value.set(t < 14.6 ? 0 : .55 * Math.exp(-(t - 14.6) / 1.5) * smooth(14.6, 15.1, t), .10 * Math.sin((t - 14.6) * .7), -.05 * (t - 14.6)); star.mesh.visible = t < 22; if (t >= 14.6) star.u.uStar.value.w = 1; if (t >= 22) star.gain = 0;
        const open = smooth(28.6, 33, t); if (G.uOpen) G.uOpen.value = open * (1 - .55 * smooth(38, 41, t)); const fade = 1 - .35 * smooth(38, 40.5, t);
        below.gain = smooth(25.5, 28, t) * fade; below.set({ radius: .115, bloom: mix(.18, 1, smoother(28.4, 32.6, t)), heat: .8, point: 0, string: .035 * v }); below.u.uCalm.value = mix(.05, .008, open); orrery.u.uCalm.value = mix(.05, .008, open);
        orrery.u.uGain.value = smooth(29.5, 32, t) * fade; orrery.u.uLines.value = smooth(30.4, 34, t); orrery.u.uPulse.value = 1.6 * hit(36.75, .7, t); for (let i = 0; i < 5; i++) orrery.wake(i, .06 + .94 * smooth(0, .8, t - 33.75 - i * .42));
      }
      if (t < HIT) { const p = dolly.at(t); c.pos.set(p[0], p[1], p[2]); elev(c.look, c.pos, tilt.at(t)); c.fov = lens.at(t); c.roll = .07 * swell(30, 34, 35, 39.5, t); breathe(c, t, .6 + .8 * smooth(24, 30, t)); }
      else if (t < 52.6) { const p = orbit.at(t); c.pos.set(p[0], p[1], p[2]); const a = aim.at(t); c.look.set(a[0], a[1], a[2]); c.fov = mix(lens.at(t), 33, smooth(47, 51.5, t)); const k = hit(HIT, .28, t); c.pos.y += Math.sin(t * 47) * .035 * k; c.roll = Math.sin(t * 39) * .010 * k; breathe(c, t, 1); }
      else if (!cut) { const p = fly.at(t); c.pos.set(p[0], p[1], p[2]); const a = flyLook.at(t); c.look.set(a[0], a[1], a[2]); c.fov = mix(33, 74, swell(52.6, 54.4, 57.4, 59, t)); c.roll = .16 * swell(55.6, 56.8, 57.2, 58.4, t); }
      else { const p = wide.at(t); c.pos.set(p[0], p[1], p[2]); c.look.set(0, mix(3.2, 2.4, smooth(60, 66, t)), -70); c.fov = mix(31, 36, smooth(60, 66, t)); breathe(c, t, 1.2); }
      // the ember, its twin, and the touch
      const k = sat((t - 38.2) / (HIT - 38.2)), h = 24 * Math.pow(1 - smoother(0, 1, Math.min(1, k * 1.16)), 1.7) + .34 * (1 - smoother(.84, 1, k)), sw = 1.3 * (1 - k) * (1 - k); ember.pos.set(C.x + Math.sin(t * 1.5) * sw, C.y + h + .02 + .05 * Math.sin(t * 2.1) * swell(.8, .86, .95, 1, k), C.z - 6 * Math.pow(1 - k, 2) + Math.cos(t * 1.5) * sw);
      const after = t > HIT ? .55 + .2 * Math.sin((t - HIT) * 4.4) : 1; if (t > HIT) ember.pos.y = C.y + mix(.05, 1.25, smoother(46.8, 49.6, t)); ember.set(smooth(38.2, 39.4, t) * (t > HIT ? after * (1 - smooth(51.2, 52.4, t)) : 1), hit(HIT, .34, t), t > HIT ? hit(HIT, .2, t) : smooth(38.4, 39.6, t), .5);
      const rt = t - HIT; ember.runRing(C, rt > 0 ? 3 * rt + 46 * rt * rt : -1, rt > 0 ? Math.exp(-rt * .42) * 1.4 : 0);
      hushBells(ctx, smooth(66.5, 71, t)); show(smooth(47.2, 48.7, t) * .34 + .66 * smoother(49.1, 52.2, t));
      if (cut) title.update(t - 60, { reflection: 7.5 * sat((t - 60) / 1.9), real: 7.5 * sat((t - 62.7) / 2.2), dust: smooth(66, 69.6, t) }, C); else title.hide();
    },
  };
}
