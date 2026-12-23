// Four camera-centred cascades in one depth atlas (2x2), texel-snapped so nothing crawls.
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { rt, NEAREST } from '../core/fsq.js';

const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4();
export class ShadowPass {
  constructor(engine, size = 2048) { this.engine = engine; this.radii = [9, 38, 170, 760]; this.cams = this.radii.map(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); this.setSize(size); }
  setSize(size) {
    this.size = size; this.target?.dispose();
    this.target = rt(size * 2, size * 2, { type: THREE.UnsignedByteType, format: THREE.RedFormat, depthBuffer: true, ...NEAREST });
    const d = new THREE.DepthTexture(size * 2, size * 2, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; this.target.depthTexture = d;
    G.tShadow.value = d; G.uShadowInfo.value.set(1 / (size * 2), size, .012, 0); this.valid = 0;
  }
  fit(i) {
    const cam = this.cams[i], r = this.radii[i], e = this.engine, L = G.uSunDir.value;
    _c.copy(e.camera.position).addScaledVector(G.uCamFwd.value, r * .62);
    const depth = r * 4 + 500; cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 0; cam.far = depth * 2;
    cam.up.set(Math.abs(L.y) > .99 ? 1 : 0, Math.abs(L.y) > .99 ? 0 : 1, 0); cam.position.copy(L).multiplyScalar(depth); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
    const t = 2 * r / this.size; _v.copy(_c).applyMatrix4(cam.matrixWorldInverse); // snap in light space
    _v.x = Math.round(_v.x / t) * t; _v.y = Math.round(_v.y / t) * t; _v.z = Math.round(_v.z / 4) * 4;
    _v.z += depth; _v.applyMatrix4(cam.matrixWorld); cam.position.copy(_v); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    G.uShadowVP.value[i].makeScale(.5, .5, .5).setPosition(.5, .5, .5).multiply(_m);
    return _m;
  }
  render() {
    const e = this.engine, r = e.renderer, casters = []; if (e.look?.noShadows) return;
    e.scene.traverseVisible(o => { if (o.isMesh && o.userData.shadow) casters.push(o); });
    const hidden = []; e.scene.traverseVisible(o => { if (o.isMesh && !o.userData.shadow) hidden.push(o); });
    hidden.forEach(o => { o.visible = false; }); casters.forEach(o => { o.userData._mat = o.material; o.material = o.userData.surf.shadowMaterial; });
    G.uShadowSplit.value.set(...this.radii); const s = this.size, save = G.uVPJ.value.clone();
    for (let i = 0; i < 4; i++) {
      if (this.valid >= 4 && !F.test) { if (i === 2 && F.frame % 2) continue; if (i === 3 && F.frame % 6) continue; }
      const vp = this.fit(i); G.uVPJ.value.copy(vp);
      const x = (i & 1) * s, y = (i >> 1) * s; this.target.viewport.set(x, y, s, s); this.target.scissor.set(x, y, s, s); this.target.scissorTest = true;
      r.setRenderTarget(this.target); r.clear(false, true, false); r.render(e.scene, this.cams[i]); this.valid++;
    }
    G.uVPJ.value.copy(save); casters.forEach(o => { o.material = o.userData._mat; }); hidden.forEach(o => { o.visible = true; });
  }
}
export const SHADOW_GLSL = /* glsl */`
float smRaw(vec2 uv, int c){ return texelFetch(tShadow, ivec2((uv + vec2(c&1, c>>1))*uShadowInfo.y), 0).x; }
// single tap, for fog and particles
float sunShadowFast(vec3 P){ for (int c = 1; c < 4; c++){ vec3 q = (uShadowVP[c]*vec4(P, 1.)).xyz; if (all(greaterThan(q.xy, vec2(.01))) && all(lessThan(q.xy, vec2(.99))) && q.z < 1.) return step(q.z-.0004, smRaw(q.xy, c)); } return 1.; }
`;
/** The full-screen sun mask in lighting.js: percentage-closer soft shadows, include after SHADOW_GLSL.
 *  Every tap is compared with the plane of the surface it falls on, at the middle of the texel that answers: grazing light on a dune needs no thick bias and leaves no speckle.
 *  No filter is ever narrower than a few pixels' worth of distance, and the outer rim of each cascade is handed to the next by blue noise: the four maps read as one. */
export const SUN_GLSL = /* glsl */`
float smPlane(vec3 q, vec2 slope, vec2 uv, int c){ ivec2 t = ivec2(clamp(uv, .0005, .9995)*uShadowInfo.y); vec2 e = (vec2(t)+.5)/uShadowInfo.y-q.xy; return texelFetch(tShadow, t+ivec2(c&1, c>>1)*int(uShadowInfo.y), 0).x-q.z-dot(slope, e)+.4*length(slope)*length(e); } // the last term forgives what bumps and curves add to a flat plane
vec2 sunSoft(vec3 P, vec3 N, float z, vec2 n){ // N: normal of the surface, z: distance to the eye, n: noise. x: how much of the sun is seen, y: width of the soft edge in metres
  float nl = saturate(dot(N, uSunDir)), phi = n.x*TAU;
  for (int c = 0; c < 4; c++){
    float d = 2.*uShadowSplit[c], texel = d/uShadowInfo.y, zr = d*4.+1000.; vec3 q = (uShadowVP[c]*vec4(P+N*texel*(1.1+1.9*(1.-nl))+uSunDir*texel*.6, 1.)).xyz; vec2 m = abs(q.xy*2.-1.); float edge = max(m.x, m.y); if (edge > (c < 3 ? .78+.19*n.y : .985) || q.z > 1.) continue;
    vec2 slope = vec2(dot(N, vec3(uShadowVP[c][0][0], uShadowVP[c][1][0], uShadowVP[c][2][0])), dot(N, vec3(uShadowVP[c][0][1], uShadowVP[c][1][1], uShadowVP[c][2][1])))*(d*d/zr)/max(nl, .14);
    float search = min(uShadowInfo.z*14./d, .03), zb = 0., nb = 0.; for (int i = 0; i < 8; i++){ float k = smPlane(q, slope, q.xy+vogel(i, 8, phi)*search, c); if (k < 0.){ zb -= k; nb++; } }
    if (nb < .5) return vec2(1., 0.);
    float pen = clamp(zb/nb*zr*uShadowInfo.z, max(texel*(1.5+1.2*(1.-nl)), .0035*z), .03*d), s = 0.; for (int i = 0; i < 16; i++) s += step(0., smPlane(q, slope, q.xy+vogel(i, 16, phi+1.3)*(pen/d), c));
    s /= 16.; return vec2(c == 3 ? mix(1., s, smoothstep(.985, .85, edge)) : s, pen);
  }
  return vec2(1., 0.); }
`;
