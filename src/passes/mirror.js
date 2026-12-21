// The mirror world: the scene reflected about the water plane, re-lit, with life forced towards "reborn".
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { rt } from '../core/fsq.js';
const R = new THREE.Matrix4(), cam = new THREE.PerspectiveCamera();
export class MirrorPass {
  constructor(engine) { this.engine = engine; this.enabled = false; this.life = 1; this.scale = .5; this.target = null; }
  resize(w, h) { this.target?.dispose(); const W = Math.max(2, w * this.scale | 0), H = Math.max(2, h * this.scale | 0); this.target = rt(W, H, { depthBuffer: true }); }
  render() {
    if (!this.enabled) return; const e = this.engine, r = e.renderer, y = G.uWaterY.value, list = [], hidden = [];
    e.scene.traverseVisible(o => { if (!o.isMesh) return; if (o.userData.mirror) list.push(o); else hidden.push(o); });
    hidden.forEach(o => { o.visible = false; }); list.forEach(o => { o.userData._mat = o.material; o.material = o.userData.surf.mirrorMaterial; });
    const save = { vpj: G.uVPJ.value.clone(), cam: G.uCam.value.clone(), res: G.uRes.value.clone(), life: G.uLifeOverride.value };
    R.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1);
    G.uVPJ.value.multiplyMatrices(save.vpj, R); G.uCam.value.y = 2 * y - save.cam.y; G.uMirrorPass.value = 1; G.uLifeOverride.value = Math.max(save.life, this.life);
    G.uRes.value.set(this.target.width, this.target.height, 1 / this.target.width, 1 / this.target.height);
    cam.copy(e.camera); cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false; // culling camera = true mirrored camera
    cam.projectionMatrix.copy(e.camera.projectionMatrix); cam.matrixWorld.multiplyMatrices(R, e.camera.matrixWorld); cam.matrixWorldInverse.multiplyMatrices(e.camera.matrixWorldInverse, R);
    r.setRenderTarget(this.target); r.setClearColor(0, 0); r.clear(true, true, false); r.render(e.scene, cam);
    G.uVPJ.value.copy(save.vpj); G.uCam.value.copy(save.cam); G.uRes.value.copy(save.res); G.uMirrorPass.value = 0; G.uLifeOverride.value = save.life;
    list.forEach(o => { o.material = o.userData._mat; }); hidden.forEach(o => { o.visible = true; });
  }
}
