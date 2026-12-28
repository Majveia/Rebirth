// The Pilgrim's visible form: black porcelain mended with gold, a ring of light behind the head, a cloak cut from the night.
//   assemble(k)  0 nothing · .34 shards hang in the air in the shape of a person · .7 closed · .85 mended · 1 whole, lit and cloaked
//   shatter(k)   0 whole … 1 gone      visible   show or hide everything      lookAt(v | null)   something worth looking at
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { B } from './skeleton.js';
import { Dancer, clamp, mix, ss, qrot } from './anim.js';
import { Body, hero } from './body.js';
import { Cloak } from './cloak.js';
import { Halo } from './halo.js';
import { Ribbons } from './ribbons.js';
import { Hair } from './hair.js';
import { Sword } from './sword.js';
const nrm = new THREE.Vector3();
export class Pilgrim {
  constructor(engine, ctx) {
    Object.assign(this, { engine, ctx, k: 1, broken: 0, group: new THREE.Group(), anim: new Dancer(ctx), body: new Body(), cloak: new Cloak(), halo: new Halo(), ribbons: new Ribbons(), light: { pos: new THREE.Vector3(), color: new THREE.Color(1, .62, .28), radius: 4.2, intensity: 0 }, env: { wind: [0, 0, 0], run: [0, 0, 0], slope: [0, 1, 0], floor: -9 } });
    this.group.name = 'pilgrim'; this.group.add(this.body.group, this.cloak.group, this.halo.mesh, this.ribbons.mesh); engine.scene.add(this.group); this.ready = this.body.ready; this.fresh = true; engine.hooks.pre.push(() => this.present()); this.adorn();
  }
  get visible() { return this.group.visible; } set visible(v) { this.group.visible = !!v; }
  assemble(k) { this.k = clamp(k); this.group.visible = this.k > .001; }
  shatter(k) { this.broken = clamp(k); }
  lookAt(v) { this.anim.gaze = v; }
  /** on a treadmill the ground runs instead of the hero (studio only) */
  set tread(v) { this.anim.tread = v; }
  update(dt, player) {
    const a = this.anim, { k, broken } = this, e = this.env, w = G.uWind.value, world = this.ctx.world, energy = clamp(player.energy ?? 1); a.update(dt, player); const t = a.t, vel = a.vel, gust = w.z * (1.5 + .9 * Math.sin(t * .53 + 1) + .6 * Math.sin(t * 1.31));
    e.wind = [w.x * gust - vel.x, -vel.y, w.y * gust - vel.z]; e.run = [vel.x, vel.y, vel.z]; const gr = world.groundAt(player.pos.x, player.pos.z, player.pos.y + .7); e.floor = Math.max(gr - a.org.y, -9); if (world.normalAt) { world.normalAt(player.pos.x, player.pos.z, nrm, .3, player.pos.y + .7); e.slope = nrm.y > .5 ? [nrm.x, nrm.y, nrm.z] : [0, 1, 0]; }
    const whole = 1 - ss(0, .35, broken), glow = hero.uGlow.value; this.body.scatter(k, broken, t, a); this.cloak.update(dt, a, e, ss(.80, 1, k) * whole); this.halo.update(dt, a, energy, ss(.68, .92, k) * whole); this.ribbons.update(dt, a, e, 1.5 + (F.world?.story?.rung || 0) * 1.2, ss(.88, 1, k) * whole);
    this.accompany(dt, player, energy, whole);
    glow.set(mix(.45, 1, energy) * (1 + .5 * a.call + .35 * a.w.surf), a.seam * ss(.84, .92, k) * whole, ss(.60, .85, k), energy); hero.uOrg.value.copy(a.org);
    const L = this.light, h = hero.uHalo.value, b = qrot(a.Q[B.chest], [0, .30, .26]); L.pos.set(h.x + b[0], h.y + b[1], h.z + b[2]); L.intensity = this.group.visible ? .6 * h.w : 0; L.ring = true; if (!this.engine.lights.includes(L)) this.engine.lights.push(L); // seen by fog and water; surfaces get the true ring below (passes/lighting.js)
    const H = this.engine.halo ||= { pos: new THREE.Vector4(), axis: new THREE.Vector4(), head: new THREE.Vector4() }, n = qrot(this.halo.q, [0, 0, 1]), c = a.at(B.head, [0, 1.70, -.01]); H.pos.set(h.x, h.y, h.z, this.group.visible ? .17 * h.w : 0); H.axis.set(n[0], n[1], n[2], .238 * this.halo.u.uHS.value.x); H.head.set(a.org.x + c[0], a.org.y + c[1], a.org.z + c[2], .112);
  }
  present() { // called right before a frame is drawn: what was on screen last becomes "previous", for motion vectors
    this.body.present(this.anim); this.cloak.present(); this.halo.present(this.fresh); this.ribbons.present(); for (const c of this.company) c.present(this.fresh); const o = this.shown ||= new THREE.Vector3(); hero.uOrgPrev.value.copy(this.fresh ? this.anim.org : o); o.copy(this.anim.org); this.fresh = false;
  }
  // ---- hair and companions: hair.js, sword.js, raven.js, keepsakes.js
  adorn() { this.hair = new Hair(); this.sword = new Sword(this.engine); this.company = [this.hair, this.sword]; for (const c of this.company) this.group.add(c.group); }
  accompany(dt, player, energy, whole) { const { anim: a, env: e, k } = this; this.sword.update(dt, a, e, energy, ss(.9, 1, k) * whole, player); this.hair.update(dt, a, e, energy, ss(.64, .97, k) * whole, player); }
}
