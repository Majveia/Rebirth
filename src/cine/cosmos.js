// What the Sea of Glass remembers: the living star and its clockwork of worlds, below; and, once worlds are woken, the same above.
import { Star } from './star.js';
import { Orrery } from './orrery.js';
export class Cosmos {
  constructor(fx) { this.star = new Star(fx); this.below = new Star(fx, { below: true }); this.orrery = new Orrery(fx, { below: true }); this.sky = new Orrery(fx, { below: false }); this.star.gain = 0; this.rest(); }
  /** the state while you play: everything sleeps under the glass, quietly turning */
  rest() { this.below.gain = .8; this.below.set({ radius: .115, bloom: 1, heat: .8, point: 0, string: 0 }); const o = this.orrery.u; o.uGain.value = .75; o.uLines.value = .8; o.uPulse.value = 0; for (let i = 0; i < 5; i++) this.orrery.wake(i, .35); }
  update(dt) { this.star.update(dt); this.below.update(dt); this.orrery.update(dt); this.sky.update(dt); }
  dispose() { this.star.dispose(); this.below.dispose(); this.orrery.dispose(); this.sky.dispose(); }
}
