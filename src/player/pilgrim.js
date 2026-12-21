// The Pilgrim's visible form. (placeholder; owned by the character builder)
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
export class Pilgrim {
  constructor(engine) { this.group = new THREE.Group(); engine.scene.add(this.group); const s = makeSurface({ name: 'pilgrim', surface: 's.albedo = vec3(.02); s.rough = .25; float seam = smoothstep(.02,.0,abs(fract(vUV.x*3.)-.5)); s.emissive = uEmber.rgb*seam*3.;' }); const b = surfaceMesh(new THREE.CapsuleGeometry(.28, 1.1, 8, 24), s, { dynamic: true }); b.position.y = .85; this.group.add(b); }
  update(dt, player) { this.group.position.copy(player.pos); this.group.rotation.y = player.yaw; }
}
