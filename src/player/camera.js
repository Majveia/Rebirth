// Third-person camera. (base; owned by the movement builder)
import * as THREE from 'three';
export class CameraRig {
  constructor(engine, player, input) { Object.assign(this, { engine, player, input }); this.yaw = 0; this.pitch = -.12; this.dist = 5.5; this.focus = new THREE.Vector3(); this.free = null; }
  update(dt) { const c = this.engine.camera, i = this.input, p = this.player; if (this.free) return; this.yaw -= i.look.x; this.pitch = Math.max(-1.35, Math.min(1.2, this.pitch - i.look.y)); this.focus.lerp(new THREE.Vector3(p.pos.x, p.pos.y + 1.45, p.pos.z), 1 - Math.exp(-dt * 12)); const d = this.dist + p.speed * .09, cp = Math.cos(this.pitch); c.position.set(this.focus.x + Math.sin(this.yaw) * cp * d, this.focus.y - Math.sin(this.pitch) * d, this.focus.z + Math.cos(this.yaw) * cp * d); const g = p.world.groundAt(c.position.x, c.position.z, c.position.y) + .25; if (c.position.y < g) c.position.y = g; c.lookAt(this.focus); }
  /** impact felt through the lens, 0..1 */
  kick(k) {}
  snap() { this.focus.copy(this.player.pos); this.focus.y += 1.45; this.yaw = this.player.yaw; this.update(1); }
}
