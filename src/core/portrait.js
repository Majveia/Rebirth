// Somebody seen through other eyes: one group of the scene alone, lit the way mirrors light things, drawn into a small picture with nothing behind it.
// Left and right are changed over, as they are in every reflection; that also turns the triangles round, which is how the mirror materials expect them.
import * as THREE from 'three';
import { G } from './globals.js';
import { rt } from './fsq.js';

const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1), KEEP = ['uVPJ', 'uVP', 'uPrevVP', 'uRes', 'uCam', 'uPrevCam', 'uCamFwd', 'uCamRight', 'uCamUp'];
export class Portrait {
  constructor(engine, size = 512) { this.engine = engine; this.size = size; this.cam = new THREE.PerspectiveCamera(30, 1, .05, 400); this.cam.matrixWorldAutoUpdate = false; this.rt = null; this.u = { value: null }; this.kept = Object.fromEntries(KEEP.map(k => [k, G[k].value.clone()])); this.hidden = []; this.list = []; }
  /** who: a group of the scene · also: names of things in the fx scene that belong to them and stand behind · eye: from where · at: the middle of the picture · high: how many metres of the world it shows there */
  draw(who, also, eye, at, high) {
    const e = this.engine, r = e.renderer, c = this.cam, { hidden, list, kept, size } = this, far = e.passes.mirror.far; if (!who || !far) return;
    if (!this.rt) { this.rt = rt(size, size, { depthBuffer: true, samples: 4 }); this.u.value = this.rt.texture; } hidden.length = list.length = 0; const hide = o => { if (o.visible) { o.visible = false; hidden.push(o); } };
    for (const o of e.scene.children) if (o !== who) hide(o); for (const o of e.fx.children) if (!also.includes(o.name)) hide(o);
    who.traverseVisible(o => { if (!o.isMesh) return; if (o.userData.mirror) list.push(o); else hidden.push(o); }); for (const o of hidden) o.visible = false; for (const o of list) { o.userData._mat = o.material; o.material = o.userData.surf.mirrorMaterial; }
    c.position.copy(eye); c.up.set(0, 1, 0); c.lookAt(at); c.fov = 2 * Math.atan(high / 2 / Math.max(eye.distanceTo(at), .5)) * 180 / Math.PI; c.updateProjectionMatrix(); c.projectionMatrix.premultiply(FLIP); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrix(); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    for (const k of KEEP) kept[k].copy(G[k].value); const dep = G.tDepth.value, wasPass = G.uMirrorPass.value, m = c.matrixWorld.elements;
    G.uVPJ.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); G.uVP.value.copy(G.uVPJ.value); G.uPrevVP.value.copy(G.uVPJ.value); G.uRes.value.set(size, size, 1 / size, 1 / size); G.uCam.value.copy(eye); G.uPrevCam.value.copy(eye); G.uCamRight.value.set(m[0], m[1], m[2]); G.uCamUp.value.set(m[4], m[5], m[6]); G.uCamFwd.value.set(-m[8], -m[9], -m[10]); G.uMirrorPass.value = 1; G.tDepth.value = far;
    r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(true, true, false); r.render(e.fx, c); r.render(e.scene, c);
    for (const k of KEEP) G[k].value.copy(kept[k]); G.tDepth.value = dep; G.uMirrorPass.value = wasPass; for (const o of list) o.material = o.userData._mat; for (const o of hidden) o.visible = true;
  }
  dispose() { this.rt?.dispose(); this.rt = null; }
}
