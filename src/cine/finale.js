// The end, which is the beginning. Nox again; the glass and the sky have changed places: everything that slept below now burns above.
//   0 a ring opens on the sea · 3.2 "Look up, little fire." · 5–13 the sky comes on, world by world · 13 the ember leaves you
//   17.6 "Once, there was a first star." · 19.4 it catches · 25 "It was you." · 28 the ring stands behind your head · 31 the word, whole · then the names
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { Track, sat, mix, smooth, smoother, swell, hit } from './tracks.js';
import { Ember } from './ember.js';
import { Title } from './title.js';
const D = new THREE.Vector3(0, .5877, -.809), V = (...a) => new THREE.Vector3(...a);
export const CREDITS = [['REBIRTH', 'a universe you can walk through'], ['written, painted, scored and built', 'in light, by hand, in code'], ['the voice', 'made with ElevenLabs'], ['standing on', 'three.js · three-mesh-bvh'], ['in the light of', 'Journey · Abzû · 2001 · Tarkovsky · Miyazaki · Turrell'], ['and you', 'who looked up']];
export function finale(ctx, dir, { load } = {}) {
  const { world, engine, player, pilgrim, audio, rig, ui } = ctx, wipe = dir.wipe; let s = null, ember = null, title = null, ready = false, T0 = 0, phase = 'load', cred = -1; const C = V(), hold = V(0, 1.45, 0);
  dir.veil.busy(true); wipe.set(.085, 1, .9, 1); (async () => { if (load) await load(); s = world.live?.cosmos; ready = true; })();
  const begin = () => {
    player.pos.set(0, 0, 0); player.vel.set(0, 0, 0); player.yaw = 0; pilgrim.assemble?.(1); C.set(0, G.uWaterY.value > -9e3 ? G.uWaterY.value : 0, 0); ember = new Ember(world.fxRoot, engine); title = new Title(ctx); world.story.state = 'finale'; G.uLifeBase.value = 0; G.uLifeSky.value = 0; world.story.sky = 0; audio.score?.('finale');
    if (s) { s.star.dir.copy(D); s.star.gain = 0; s.below.gain = 0; s.orrery.u.uGain.value = 0; const o = s.sky.u; o.uDir.value.copy(D); o.uGain.value = 0; o.uLines.value = 0; for (let i = 0; i < 5; i++) s.sky.wake(i, 0); } dir.veil.busy(false); engine.cut();
  };
  const cues = []; let ci = 0; for (const [t, id] of [[3.2, 'f01'], [17.6, 'f02'], [25, 'f03']]) cues.push([t, () => dir.say(id)]); cues.push([19.45, () => { world.wave(C, { max: Infinity, speed: 150, glow: 2.4 }); audio.play('wave', { pos: C }); G.uCall.value.set(C.x, C.y, C.z, 0); }]);
  const tilt = new Track([[0, -7], [3.4, -6, 1], [8.6, 34, 1], [16.5, 36], [23.5, 33, 1], [29.2, 6.5, 1], [60, 8]]), lens = new Track([[0, 38], [3.4, 40, 1], [9, 64, 1], [18.5, 52], [19.6, 62], [28.5, 40, 1], [60, 36]]), back = new Track([[0, [0, 1.7, 7.4]], [8.6, [0, 1.2, 5.6]], [19, [0, 1.0, 6.4]], [28.5, [0, 1.25, 8.6], 1], [60, [0, 1.6, 15]]]);
  const film = {
    dur: 1e9, bars: true, skippable: true, handover: null, finish() { end(); },
    update(t, dt, c) {
      c.up.set(0, 1, 0); c.roll = 0; if (phase === 'load') { c.pos.set(0, 1.7, 7.4); c.look.set(0, .8, 0); c.fov = 38; wipe.set(.085, 1, .9, 1); if (ready) { begin(); phase = 'play'; T0 = t; } return; }
      const k = t - T0; while (ci < cues.length && cues[ci][0] <= k) cues[ci++][1](); wipe.set(.085 + 3.4 * Math.pow(smooth(0, 2.4, k), 2.4), 1, 1 - smooth(1.2, 2.3, k), 1 - smooth(0, .5, k)); if (k > 2.5) wipe.set(3, 0, 0);
      const p = back.at(k), e = tilt.at(k) * Math.PI / 180; c.pos.set(p[0] + Math.sin(k * .21) * .06, C.y + p[1] + Math.sin(k * .33) * .03, p[2]); c.look.set(0, c.pos.y + Math.sin(e) * 100, c.pos.z - Math.cos(e) * 100); c.fov = lens.at(k); const shake = hit(19.45, .35, k); c.pos.y += Math.sin(k * 45) * .03 * shake; c.roll = Math.sin(k * 37) * .008 * shake;
      G.uLifeSky.value = world.story.sky = Math.max(smoother(4.6, 13, k) * .92, smooth(19.4, 21, k)); if (k > 19.45 + 22) G.uLifeBase.value = 1;
      const down = smoother(24.2, 29.2, k), el = mix(Math.asin(D.y), Math.atan2(1.74 - (c.pos.y - C.y), c.pos.z), down), SD = V(0, Math.sin(el), -Math.cos(el));
      if (s) { // the clockwork stands in the real sky now; the star returns to its centre, then comes down to stand behind your head
        s.star.dir.copy(SD); s.sky.u.uDir.value.copy(SD);
        const o = s.sky, up = smooth(5.2, 9, k); o.u.uGain.value = up * (1 - .45 * smooth(27, 30, k)); o.u.uLines.value = smooth(7, 12, k); o.u.uPulse.value = 1.8 * hit(19.5, .9, k) + .5 * hit(25.2, .6, k); for (let i = 0; i < 5; i++) o.wake(i, smooth(0, .9, k - 6.2 - i * 1.25));
        const on = smooth(19.4, 19.9, k), b = smoother(19.4, 23, k); s.star.gain = on * (1 - .25 * smooth(28, 31, k)); s.star.set({ radius: Math.exp(mix(mix(Math.log(.004), Math.log(.115), smoother(19.3, 21.4, k)), Math.log(.092), down)), bloom: b * (1 - .72 * smooth(26.5, 30, k)), heat: mix(.95, .7, smooth(20, 28, k)), core: 1, threads: 1, point: 1 - smooth(19.5, 20.2, k), tremble: .4, string: .03 * dir.voice }); s.below.gain = .75 * on; s.below.set({ radius: .115, bloom: b, heat: .8, point: 0 });
      }
      // what the star could not bear to spend, going home
      const a = sat((k - 13) / 6.4), q = smoother(0, 1, a), far = V().copy(D).multiplyScalar(3000).add(c.pos); hold.set(0, C.y + 1.42, .1); ember.pos.lerpVectors(hold, far, Math.pow(q, 5)); ember.pos.y += Math.sin(a * Math.PI) * 9 * q; ember.pos.x += Math.sin(a * 5) * 2.2 * q * (1 - q); ember.set(smooth(13, 13.8, k) * (1 - smooth(19.4, 19.7, k)), hit(19.45, .3, k) * .0, smooth(13.4, 14.5, k) * (1 - smooth(18.6, 19.4, k)), mix(.4, 14, Math.pow(q, 5))); const rt = k - 19.45; ember.runRing(C, rt > 0 ? 4 * rt + 60 * rt * rt : -1, rt > 0 ? Math.exp(-rt * .4) * 1.5 : 0);
      if (k > 30) title.update(k - 30, { reflection: 7.5 * sat((k - 30.6) / 2.4), real: 7.5 * sat((k - 30.6) / 2.4), dust: smooth(56, 61, k) }, C); else title.hide();
      const n = Math.floor((k - 34) / 3.6); if (n !== cred && k > 34 && n < CREDITS.length) { cred = n; dir.veil.credit(...CREDITS[n], 3.3); }
      if (k > 34 + CREDITS.length * 3.6 + 1 && !film.handover) { film.handover = [t, t + 3]; film.dur = t + 3; dir.veil.bars(false); }
    }, dispose: () => end(),
  };
  const end = () => { if (film.over) return; film.over = true; dir.veil.credit(); wipe.set(3, 0, 0); dir.veil.busy(false); ember?.dispose(); title?.dispose(); if (s) { s.star.gain = .8; s.star.set({ bloom: .6, heat: .75, point: 0, radius: .10, core: 1, threads: 1 }); s.sky.u.uGain.value = .8; s.sky.u.uLines.value = .8; for (let i = 0; i < 5; i++) s.sky.wake(i, 1); } G.uLifeBase.value = G.uLifeSky.value = 1; world.story.sky = 1; world.story.state = 'alive'; world.story.t = 0; ui.hint?.('free'); rig.snap?.(); };
  void swell; return film;
}
