// Particles, trails and bursts. (base API; owned by the VFX builder)
import { F } from '../core/globals.js';
export class FX {
  constructor(engine, world) { F.fx = this; this.engine = engine; this.world = world; }
  /** 'embers','goldDust','petals','splash','sand','shards','spark','ripple','feathers'… opts { pos, dir, count, color, speed, spread, life, size } */
  burst(type, opts) {}
  update(dt) {}
}
