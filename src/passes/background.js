// The sky itself, at full internal resolution, behind everything.
import { Pass } from '../core/fsq.js';
import { SkyMap } from './skymap.js';
import { Air } from './air.js';
import { airOf } from '../glsl/sky.js';
export class BackgroundPass {
  constructor(engine) { this.engine = engine; this.pass = null; this.map = new SkyMap(engine); this.air = new Air(engine); this.airPass = this.air.pass; }
  setRealm(realm) {
    this.map.setRealm(realm); this.air.set(airOf(realm)); this.engine.passes.volumetric.setRealm(realm); this.pass?.dispose(); if (!this.hooked) { this.hooked = true; this.engine.hooks.pre.push(() => this.air.update()); }  // before the light probe looks at the sky
    this.pass = new Pass('background', { uniforms: { ...(realm.skyUniforms || {}) }, defines: { SKY_DIRECT: 1 }, blend: 'add', frag: /* glsl */`${realm.skyGLSL}
      void main(){ vec3 rd = viewRay(vUV); vec3 c = max(skyColor(rd, max(uLifeSky, uLifeOverride), 1.), vec3(0)); if (texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).x < 9e4) discard; o = vec4(min(c, vec3(2e3)), skReact); }` });
  }
  render(t) { if (!this.pass) return; this.map.update(); this.pass.render(this.engine.renderer, t.hdr); }
}
