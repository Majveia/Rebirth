// Takes the camera when a story must be told, and gives it back without a cut.
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { LINES } from './lines.js';
import { Veil } from './veil.js';
import { sat, smoother, hit } from './tracks.js';
import { gate, prologue, arrive } from './prologue.js';
import { dive, reveal, Wipe } from './dive.js';
import { finale } from './finale.js';

const FILMS = { gate, prologue, arrive, dive, reveal, finale };
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _f = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export class Director {
  constructor(ctx) {
    this.ctx = ctx; F.director = this; this.veil = new Veil(); this.wipe = new Wipe(ctx.engine); this.active = null; this.line = null; this.voice = 0;
    this.cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fov: 50, roll: 0 }; this.rigPose = { pos: new THREE.Vector3(), target: new THREE.Vector3(), quat: null, fov: 60 };
  }
  /** ids: 'gate', 'prologue', 'arrive', 'dive', 'finale'. resolves when control returns to the player */
  async play(id, opts = {}) {
    const make = FILMS[id]; if (!make) return; const film = await make(this.ctx, this, opts); if (this.active) this.end(film); const { rig, input, player } = this.ctx;
    rig.free = true; if (!film.soft) { input.locked = true; player.frozen = true; } if (film.bars !== undefined) this.veil.bars(film.bars);
    return new Promise(resolve => { this.active = { id, film, t: 0, cue: 0, resolve, last: performance.now(), held: 0 }; (film.cues ||= []).sort((a, b) => a[0] - b[0]); film.update(0, 0, this.cam); });
  }
  /** speak a line: sound, subtitle, and the tremor it leaves in things (this.voice) */
  say(id) { const l = LINES[id]; if (!l) return; this.line = { l, t: 0 }; this.ctx.ui.subtitle(l.text, l.dur + 1.1, l.words); this.ctx.audio.say(id); }
  /** jump to a moment (tests, scrubbing) */
  seek(t) { const a = this.active; if (!a) return; const step = 1 / 30; while (a.t < t - step) { a.t += step; this.runCues(a); a.film.update(a.t, step, this.cam); } }
  runCues(a) { while (a.cue < a.film.cues.length && a.film.cues[a.cue][0] <= a.t) a.film.cues[a.cue++][1](); }
  skip() { const a = this.active; if (!a || a.skipping) return; a.skipping = true; this.ctx.audio.stopVoice(); const done = () => { this.line = null; this.ctx.ui.subtitle('', 0); a.film.finish?.(true); if (this.active === a) this.end(); this.ctx.rig.snap(); this.ctx.engine.cut(); }; if (F.test) return done(); this.veil.black(1, .45).then(() => { done(); this.veil.black(0, 1.1); }); }
  end(next) { const a = this.active; if (!a) return; this.active = null; a.film.dispose?.(next); this.veil.hold(0); const { rig, input, player } = this.ctx; if (!next) { rig.free = false; input.locked = false; player.frozen = false; this.veil.bars(false); } a.resolve(); }
  /** the camera the player would have right now */
  rigCamera() { const { rig, player } = this.ctx, o = this.rigPose; if (rig.pose) { rig.pose(o); return o; } const cp = Math.cos(rig.pitch), d = rig.dist; o.target.set(player.pos.x, player.pos.y + 1.45, player.pos.z); o.pos.set(o.target.x + Math.sin(rig.yaw) * cp * d, o.target.y - Math.sin(rig.pitch) * d, o.target.z + Math.cos(rig.yaw) * cp * d); o.fov = this.ctx.engine.camera.fov0 || 50; return o; }
  update(dt) {
    if (this.line) { const { l } = this.line; this.line.t += dt; const t = this.line.t; let v = 0; for (const w of l.words) v = Math.max(v, hit(w, .16, t)); const live = this.ctx.audio.voiceLevel; this.voice += ((live > 0 ? live : v) - this.voice) * Math.min(1, dt * 18); if (t > l.dur + .5) this.line = null; } else this.voice *= Math.exp(-dt * 5);
    const a = this.active; if (!a) return; const now = performance.now(), real = F.test || window.RB?.hold ? dt : Math.min(.5, (now - a.last) / 1000); a.last = now; a.t += real; this.runCues(a); const c = this.cam; a.film.update(a.t, real, c);
    const cam = this.ctx.engine.camera; cam.position.copy(c.pos); _m.lookAt(c.pos, c.look, c.up); cam.quaternion.setFromRotationMatrix(_m); if (c.roll) cam.rotateZ(c.roll); let fov = c.fov;
    const h = a.film.handover; if (h && a.t > h[0]) { const k = smoother(h[0], h[1], a.t), r = this.rigCamera(); cam.position.lerp(r.pos, k); if (r.quat) _q.copy(r.quat); else { _m.lookAt(r.pos, r.target, UP); _q.setFromRotationMatrix(_m); } cam.quaternion.slerp(_q, k); fov += (r.fov - fov) * k; }
    cam.fov = fov; if (a.film.skippable) { const held = this.ctx.input.holding || 0; a.held = held > .25 ? Math.min(1, a.held + real / .9) : Math.max(0, a.held - real * 3); this.veil.hold(a.held); if (a.held >= 1) return this.skip(); }
    if (a.film.soft && !a.free && a.t > .6) { const i = this.ctx.input; if (Math.abs(i.move.x) + Math.abs(i.move.y) > .15 || Math.abs(i.look.x) + Math.abs(i.look.y) > .004 || i.jump || i.surge) { a.free = true; a.film.handover = [a.t, a.t + 1.5]; a.film.dur = a.t + 1.5; this.veil.bars(false); } }
    if (a.t >= a.film.dur) this.end();
  }
}
