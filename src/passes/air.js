// Keeps the atmosphere table (glsl/sky/air.js) fresh: marched again only when life, sun or air change.
import * as THREE from 'three';
import { Pass, rt } from '../core/fsq.js';
import { G } from '../core/globals.js';
import { AIR_BAKE, AIR_W, AIR_H } from '../glsl/sky/air.js';
export class Air {
  constructor(engine) {
    const v = () => ({ value: new THREE.Vector4() }); this.engine = engine; this.of = null; this.u = { uRay: v(), uMie: v(), uAbs: v(), uOzo: v(), uGnd: v(), uSunA: v(), uAirK: v() };
    this.table = rt(AIR_W, AIR_H * 2); G.tAir.value = this.table.texture; this.pass = new Pass('air', { uniforms: this.u, frag: AIR_BAKE });
  }
  /** of: life → air parameters, or nothing for realms without air */
  set(of) { this.of = of; this.life = this.high = -9; }
  update() {
    if (!this.of) return; const life = Math.max(G.uLifeSky.value, G.uLifeOverride.value), high = G.uSunDir.value.y; if (Math.abs(life - this.life) < 1e-4 && Math.abs(high - this.high) < 1e-5) return; this.life = life; this.high = high;
    const a = this.of(life), u = this.u, put = (k, [x, y, z, w = 0]) => u[k].value.set(x, y, z, w); put('uRay', a.ray); put('uMie', a.mie); put('uAbs', a.abs); put('uOzo', a.ozo); put('uGnd', a.gnd);
    const e = Math.min(Math.asin(high), a.sun[0] * Math.PI / 180); u.uSunA.value.set(Math.cos(e), Math.sin(e), 0, a.sun[1]); u.uAirK.value.set(high, a.sun[3], 0, 0); G.uAir.value.set(a.sun[2], a.sun[3], 0, 0); this.pass.render(this.engine.renderer, this.table);
  }
}
