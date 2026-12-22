// REBIRTH, seven standing letters: broken and black above the water, whole and golden in it, until the gold climbs.
import * as THREE from 'three';
import { G } from '../core/globals.js';
export class Title {
  constructor(ctx) { this.ctx = ctx; this.group = null; this.u = new THREE.Vector4(); ctx.kitTitle?.(this); }
  hide() { if (this.group) this.group.visible = false; }
  /** k: { reflection 0..7, real 0..7, dust 0..1 } */
  update(t, k, C) { if (!this.group) return; this.group.visible = k.dust < .999; this.u.set(k.reflection, k.real, k.dust, t); }
  dispose() { this.group?.parent?.remove(this.group); }
}
