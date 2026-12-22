// The sky itself, at full internal resolution, behind everything.
import { Pass } from '../core/fsq.js';
import { SkyMap } from './skymap.js';
export class BackgroundPass {
  constructor(engine) { this.engine = engine; this.pass = null; this.map = new SkyMap(engine); }
  setRealm(realm) {
    this.map.setRealm(realm); this.pass?.dispose();
    this.pass = new Pass('background', { uniforms: { ...(realm.skyUniforms || {}) }, defines: { SKY_DIRECT: 1 }, blend: 'add', frag: /* glsl */`${realm.skyGLSL}
      void main(){ vec3 rd = viewRay(vUV); vec3 c = max(skyColor(rd, max(uLifeSky, uLifeOverride), 1.), vec3(0)); if (texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).x < 9e4) discard; o = vec4(min(c, vec3(2e3)), skReact); }` });
  }
  render(t) { if (!this.pass) return; this.map.update(); this.pass.render(this.engine.renderer, t.hdr); }
}
