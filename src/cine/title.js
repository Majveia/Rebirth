// REBIRTH, seven standing letters: broken and black above the water, whole and golden in it, until the gold climbs.
import * as THREE from 'three';
import { kitTitle } from '../kit/title.js';
export class Title {
  /** this.u drives the letters: (lit in the reflection 0..7, lit above 0..7, dust 0..1, seconds) */
  constructor(ctx) { this.ctx = ctx; this.group = this.kit = null; this.gone = false; this.u = new THREE.Vector4(); (ctx.kitTitle || kitTitle)(this); }
  hide() { if (this.group) { this.group.visible = false; this.kit?.update(); } }
  /** k: { reflection 0..7, real 0..7, dust 0..1 } */
  update(t, k, C) { this.u.set(k.reflection, k.real, k.dust, t); if (!this.group) return; this.group.visible = k.dust < .999; this.kit?.update(); }
  dispose() { this.gone = true; this.kit?.dispose(); this.group?.parent?.remove(this.group); this.group = null; }
}
