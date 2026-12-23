// The arc of a realm: asleep → each bell adds light, colour, life, music → 1.5 s of nothing → the wave → alive → the Eye opens.
// (base; owned by the story builder)
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { Eye } from '../cine/eye.js';
export class Story {
  constructor(world) { this.world = world; this.state = 'sleep'; this.bells = []; this.t = 0; this.eye = null; this.reborn = new Set(); world.on('call', p => this.hear(p)); }
  /** realm.build may set world.story.bells = [{ pos:Vector3, reach, note, wave:{max,speed}, onRing(){} }] and world.story.eye = { pos, radius, to } */
  begin(realm) { this.iris?.dispose(); this.iris = null; this.state = 'sleep'; this.bells = []; this.eye = this.last = null; this.t = 0; this.realm = realm; }
  /** after the realm is built: put the closed Eye into the ground */
  ready() { this.iris = this.eye && !this.eye.bare ? new Eye(this.world, this.eye) : null; }
  get rung() { return this.bells.filter(b => b.rung).length; }
  hear(p) { if (this.state !== 'sleep') return; for (const b of this.bells) if (!b.rung && b.pos.distanceTo(p) < (b.reach || 26)) { this.ring(b); break; } }
  ring(b) {
    b.rung = true; this.last = b; const n = this.rung, N = this.bells.length, w = this.world; w.wave(b.pos, { max: 120, speed: 30, glow: 1, ...(b.wave || {}) }); b.onRing?.(); w.emit('bell', { bell: b, n, N }); this.sky = n / N * .3; if (n === N) { this.state = 'tension'; this.t = 0; w.emit('tension'); }
  }
  /** skip straight to the climax (tests, replays); it comes from the bell nearest to the hero */
  awaken() { const p = F.player?.pos; if (p) this.last = [...this.bells].sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0]; this.state = 'tension'; this.t = 3.2; this.bells.forEach(b => { b.rung = true; }); }
  update(dt) {
    const w = this.world; this.t += dt; this.iris?.update(dt); if (this.state === 'sleep' || this.state === 'tension') G.uLifeSky.value += ((this.sky || 0) - G.uLifeSky.value) * Math.min(1, dt * .8);
    if (this.state === 'tension' && this.t > 3.5) { this.state = 'silence'; this.t = 0; w.emit('silence'); }
    else if (this.state === 'silence' && this.t > 1.5) { this.state = 'wave'; this.t = 0; const p = (this.last || this.bells.at(-1))?.pos || F.player.pos; // it breaks out of the bell that was rung last
      this.big = w.wave(p, { max: Infinity, speed: 120, glow: 2.2 }); w.emit('climax', { pos: p }); }
    else if (this.state === 'wave') { G.uLifeSky.value += (1 - G.uLifeSky.value) * Math.min(1, dt * .55); if (this.big.r > 3200) { this.state = 'alive'; this.t = 0; G.uLifeBase.value = 1; w.waves.length = 0; G.uWaves.value.forEach(v => v.set(0, 0, 0, 0)); this.reborn.add(this.realm.id); w.emit('reborn', { id: this.realm.id }); } }
    else if (this.state === 'alive') { G.uLifeSky.value += (1 - G.uLifeSky.value) * Math.min(1, dt); if (this.eye && !this.eye.open && this.t > 4) { this.eye.open = true; this.iris?.awaken(); this.eyeT = 0; w.emit('eye', this.eye); } if (this.eye?.open && F.player && !this.eye.used && (this.eyeT += dt) > 4.4 && Math.hypot(F.player.pos.x - this.eye.pos.x, F.player.pos.z - this.eye.pos.z) < this.eye.radius && F.player.pos.y < this.eye.pos.y + 1.5) { this.eye.used = true; w.emit('dive', this.eye); } }
  }
}
