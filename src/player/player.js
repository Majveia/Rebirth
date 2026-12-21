// The Pilgrim's body in the world. (base; owned by the movement builder)
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
export class Player {
  constructor(engine, world, input) { F.player = this; Object.assign(this, { engine, world, input }); this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.roll = 0; this.state = 'idle'; this.grounded = true; this.energy = 1; this.speed = 0; this.frozen = false; this.stateTime = 0; }
  spawn(p, yaw = 0) { this.pos.set(...p); this.pos.y = p[1] > 0 && this.world.realm?.spawnAir ? p[1] : Math.max(p[1], this.world.groundAt(p[0], p[2], p[1] + 200)); this.vel.set(0, 0, 0); this.yaw = yaw; }
  call() { G.uCall.value.set(this.pos.x, this.pos.y + 1.2, this.pos.z, 0); this.world.emit('call', this.pos.clone()); }
  update(dt, camYaw) {
    const i = this.input; if (!this.frozen) { const m = Math.hypot(i.move.x, i.move.y); if (m > .05) { const a = camYaw + Math.atan2(-i.move.x, i.move.y); const sp = (i.surge ? 26 : 9) * Math.min(1, m); this.vel.x += (-Math.sin(a) * sp - this.vel.x) * Math.min(1, dt * 5); this.vel.z += (-Math.cos(a) * sp - this.vel.z) * Math.min(1, dt * 5); let d = a - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 9); } else { this.vel.x *= Math.exp(-dt * 5); this.vel.z *= Math.exp(-dt * 5); }
      if (i.jumpPressed && this.grounded) { this.vel.y = 8; this.grounded = false; } if (i.callPressed) this.call(); }
    this.vel.y -= 18 * dt * (i.jump && this.vel.y < 0 ? .15 : 1); this.pos.addScaledVector(this.vel, dt); this.world.solids.pushOut(this.pos, .35, 1.8); const h = this.world.groundAt(this.pos.x, this.pos.z, this.pos.y); if (this.pos.y <= h + (this.grounded && this.vel.y <= 0 ? .35 : 0)) { this.pos.y = h; this.vel.y = 0; this.grounded = true; } else this.grounded = false; if (this.pos.y < -400) this.spawn(this.world.realm.spawn || [0, 0, 0], this.yaw); this.speed = Math.hypot(this.vel.x, this.vel.z);
    const s = !this.grounded ? 'air' : this.speed > 14 ? 'surf' : this.speed > .4 ? 'run' : 'idle'; if (s !== this.state) { this.state = s; this.stateTime = 0; } this.stateTime += dt; G.uPlayer.value.copy(this.pos); G.uPlayerVel.value.copy(this.vel);
  }
}
