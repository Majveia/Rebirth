// The sky itself, at full internal resolution, behind everything.
import { Pass } from '../core/fsq.js';
export class BackgroundPass {
  constructor(engine) { this.engine = engine; this.pass = null; }
  setRealm(realm) {
    this.pass?.dispose();
    this.pass = new Pass('background', { uniforms: { ...(realm.skyUniforms || {}) }, blend: 'add', frag: /* glsl */`${realm.skyGLSL}
      void main(){ float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).x; if (z < 9e4) discard; o = vec4(max(skyColor(viewRay(vUV), max(uLifeSky, uLifeOverride), 1.), vec3(0)), 0.); }` });
  }
  render(t) { this.pass?.render(this.engine.renderer, t.hdr); }
}
