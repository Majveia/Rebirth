// The Pilgrim's visible form: an ink drawing that stepped out of its page. A pale face with a mended crack, a black gown lined with the night, a red sash, a sun drawn behind the head.
//   assemble(k)  0 nothing · .34 shards hang in the air in the shape of a person · .7 closed · .85 mended · 1 whole, lit and dressed
//   shatter(k)   0 whole … 1 gone      visible   show or hide everything      lookAt(v | null)   something worth looking at
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { room } from '../core/room.js';
import { B } from './skeleton.js';
import { Dancer, clamp, mix, ss, qrot } from './anim.js';
import { Body, hero } from './body.js';
import { Gown } from './gown.js';
import { Halo } from './halo.js';
import { Ribbons } from './ribbons.js';
import { Hair } from './hair.js';
import { Sword } from './sword.js';
import { Raven } from './raven.js';
import { Keepsakes } from './keepsakes.js';
const nrm = new THREE.Vector3();
export class Pilgrim {
  constructor(engine, ctx) {
    Object.assign(this, { engine, ctx, k: 1, broken: 0, group: new THREE.Group(), anim: new Dancer(ctx), body: new Body(), gown: new Gown(engine.quality?.id), halo: new Halo(engine), ribbons: new Ribbons(), light: { pos: new THREE.Vector3(), color: new THREE.Color(1, .62, .28), radius: 4.2, intensity: 0 }, env: { wind: [0, 0, 0], run: [0, 0, 0], slope: [0, 1, 0], floor: -9 } });
    this.group.name = 'pilgrim'; this.group.add(this.body.group, this.gown.group, this.halo.mesh, this.ribbons.mesh); engine.scene.add(this.group); this.ready = this.body.ready; this.fresh = true; engine.hooks.pre.push(() => this.present()); this.adorn(); this.fit(engine.quality?.id);
  }
  /** small machines get the light copy of the body and a coarser cloth */
  fit(tier) { if (this.tier !== undefined) this.gown.tier(tier); this.tier = tier; this.body.plain(tier === 'low'); }
  get visible() { return this.group.visible; } set visible(v) { this.group.visible = !!v; }
  assemble(k) { this.k = clamp(k); this.group.visible = this.k > .001; }
  shatter(k) { this.broken = clamp(k); }
  lookAt(v) { this.anim.gaze = v; }
  /** on a treadmill the ground runs instead of the hero (studio only) */
  set tread(v) { this.anim.tread = v; }
  update(dt, player) {
    if (this.engine.quality?.id !== this.tier) this.fit(this.engine.quality.id); if (room.glsl !== this.room) { this.room = room.glsl; hero.uStain.value = room.glsl.includes('ROOM_TINT') ? 1 : 0; }
    const a = this.anim, { k, broken } = this, e = this.env, w = G.uWind.value, world = this.ctx.world, energy = clamp(player.energy ?? 1); a.update(dt, player); const t = a.t, vel = a.vel, gust = w.z * (1.5 + .9 * Math.sin(t * .53 + 1) + .6 * Math.sin(t * 1.31));
    e.wind = [w.x * gust - vel.x, -vel.y, w.y * gust - vel.z]; { const b = this.breathe; if (b) { const f = Math.exp(-dt * 1.3); for (let i = 0; i < 3; i++) { e.wind[i] += b[i]; b[i] *= f; } if (Math.hypot(...b) < .2) this.breathe = null; } } /* something large has breathed on them */ e.run = [vel.x, vel.y, vel.z]; if (a.on) { e.run[0] -= player.carry.x; e.run[1] -= player.carry.y; e.run[2] -= player.carry.z; } // over the ground, or over the creature they stand on
    const gr = world.groundAt(player.pos.x, player.pos.z, player.pos.y + .7); e.floor = Math.max(gr - a.org.y, -9); if (world.normalAt) { world.normalAt(player.pos.x, player.pos.z, nrm, .3, player.pos.y + .7); e.slope = nrm.y > .5 ? [nrm.x, nrm.y, nrm.z] : [0, 1, 0]; }
    if (e.floor > -1) { const bx = Math.sin(player.yaw), bz = Math.cos(player.yaw), n = e.slope, d = -(n[0] * bx + n[2] * bz) / n[1], s = clamp((world.groundAt(player.pos.x + bx * 1.5, player.pos.z + bz * 1.5, player.pos.y + .9) - gr) / 1.5, -.7, .7) - d, gx = -n[0] / n[1] + bx * s, gz = -n[2] / n[1] + bz * s, l = 1 / Math.hypot(gx, 1, gz); e.slope = [-gx * l, l, -gz * l]; } // the train lies a step and a half behind: that is the ground it has to know
   
    const whole = 1 - ss(0, .35, broken), glow = hero.uGlow.value; this.body.scatter(k, broken, t, a); this.gown.update(dt, a, e, ss(.60, .95, k) * whole); /* the cloth pours down while the body still closes */ this.halo.update(dt, a, energy * (1 - .88 * (this.keepsakes?.s.moon || 0)), ss(.68, .92, k) * whole, this.group.visible); /* while they hold the red moon their sun has set */ this.ribbons.update(dt, a, e, this.gown, ss(.90, 1, k) * whole);
    this.accompany(dt, player, energy, whole);
    this.blink(dt, a); hero.uHair.value = 1 - .85 * ss(7, 18, Math.hypot(...e.wind)) * (1 - .5 * a.w.dive); hero.uLive.value.set(a.call, 1 - ss(.92, 1, k), -a.eyes[0], a.eyes[1]); { // when they look at you, they look at you: into the lens, whatever head and neck are doing
      const m = this.engine.camera?.matrixWorld.elements, st = a.stare || 0; if (m && st > .01) { const q = a.Q[B.head], o = a.at(B.head, [0, 1.7285, -.055]), v = qrot([-q[0], -q[1], -q[2], q[3]], [m[12] - a.org.x - o[0], m[13] - a.org.y - o[1], m[14] - a.org.z - o[2]]), f = Math.max(-v[2], .25), k = st * st * (3 - 2 * st), u = hero.uLive.value; u.z = mix(u.z, clamp(v[0] / f, -.62, .62), k); u.w = mix(u.w, clamp(v[1] / f + .03, -.40, .38), k); } }
    glow.set(mix(.45, 1, energy) * (1 + .5 * a.call + .35 * a.w.surf), a.seam * ss(.84, .92, k) * whole, ss(.60, .85, k), energy); hero.uOrg.value.copy(a.org);
    const L = this.light, h = hero.uHalo.value, b = qrot(a.Q[B.chest], [0, .30, .26]); L.pos.set(h.x + b[0], h.y + b[1], h.z + b[2]); L.intensity = this.group.visible ? .6 * h.w : 0; L.ring = true; if (!this.engine.lights.includes(L)) this.engine.lights.push(L); // seen by fog and water; surfaces get the true ring below (passes/lighting.js)
    const H = this.engine.halo ||= { pos: new THREE.Vector4(), axis: new THREE.Vector4(), head: new THREE.Vector4() }, n = qrot(this.halo.q, [0, 0, 1]), c = a.at(B.head, [0, 1.70, -.01]); H.pos.set(h.x, h.y, h.z, this.group.visible ? .080 * h.w : 0); H.axis.set(n[0], n[1], n[2], .250 * this.halo.u.uHS.value.x); H.head.set(a.org.x + c[0], a.org.y + c[1], a.org.z + c[2], .132);
  }
  /** heavy lids: they fall slowly, rise slower, and open when they call */
  blink(dt, a) { const L = this.lid ||= { o: 1, next: 2.5, t: 9, was: 1 }; L.next -= dt; L.t += dt; if (Math.abs(a.eyes[0] - (L.at ?? 0)) > .30 && L.t > 1.2) L.next = Math.min(L.next, 0); L.at = a.eyes[0]; if (L.next < 0) { L.next = 2.2 + 4.6 * Math.abs(Math.sin((L.n = (L.n || 0) + 1) * 78.233) * 43758.5453 % 1); L.t = 0; } const c = L.t < .10 ? ss(0, .10, L.t) : 1 - ss(.13, .38, L.t); L.o = (1.30 + .18 * a.call - .10 * ss(8, 24, a.vel.length())) * (1 - .97 * c); }
  present() { // called right before a frame is drawn: what was on screen last becomes "previous", for motion vectors
    this.body.present(this.anim); this.gown.present(); this.halo.present(this.fresh); this.ribbons.present(); for (const c of this.company) c.present(this.fresh); const o = this.shown ||= new THREE.Vector3(); hero.uOrgPrev.value.copy(this.fresh ? this.anim.org : o); o.copy(this.anim.org); if (this.lid) { hero.uLid.value.set(this.lid.o, this.lid.was); this.lid.was = this.lid.o; } this.fresh = false;
  }
  // ---- hair and companions: hair.js, sword.js, raven.js, keepsakes.js
  adorn() { this.hair = new Hair(); this.sword = new Sword(this.engine); this.raven = new Raven(this.hair); this.keepsakes = new Keepsakes(this.engine); this.company = [this.hair, this.sword, this.raven, this.keepsakes]; for (const c of this.company) this.group.add(c.group); }
  accompany(dt, player, energy, whole) { const { anim: a, env: e, k } = this; this.keepsakes.update(dt, a, e, energy, ss(.98, 1, k) * whole, player); this.sword.update(dt, a, e, energy, ss(.9, 1, k) * whole, player); this.raven.update(dt, a, e, energy, ss(.96, 1, k) * whole, player); this.hair.guest = this.raven.lap(a); this.hair.update(dt, a, e, energy, ss(.64, .97, k) * whole, player); }
}
