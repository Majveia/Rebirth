// Water: one far-reaching sheet that carries the mirror world. Realms choose its temper (glass, sea, river-pool).
import * as THREE from 'three';
import { G, G_DECL } from '../core/globals.js';
import { rt, Pass } from '../core/fsq.js';
import { PRECISION, COMMON, SH_EVAL, FOG, BRDF } from '../glsl/common.js';

export class WaterPass {
  constructor(engine) {
    this.engine = engine; this.enabled = false; this.scene = new THREE.Scene();
    this.u = { tMirror: { value: null }, tScene: { value: null }, uWaves2: { value: new THREE.Vector4(.02, .12, .5, 0) }, uDeep: { value: new THREE.Color(0, 0, 0) }, uShallow: { value: new THREE.Color(.0, .02, .03) }, uAbsorb: { value: new THREE.Vector4(.6, .25, .18, 1) }, uMirrorLife: { value: 1 } };
    const g = new THREE.CircleGeometry(1, 96, 0, Math.PI * 2); g.rotateX(-Math.PI / 2); // radial fan, rescaled exponentially in the vertex shader
    const rings = 140, seg = 128, pos = [], idx = []; for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2; pos.push(Math.cos(a), i / rings, Math.sin(a)); } for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.geo.setIndex(idx); g.dispose();
    this.copy = new Pass('copy', { uniforms: { tS: { value: null } }, frag: 'uniform sampler2D tS; void main(){ o = textureLod(tS, vUV, 0.); }' });
  }
  resize(w, h) { this.grab?.dispose(); this.grab = rt(w, h); }
  setRealm(realm) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.material.dispose(); this.mesh = null; } const w = realm.water; this.enabled = !!w; this.engine.passes.mirror.enabled = !!w && w.mirror !== false; G.uWaterY.value = w ? (w.y ?? 0) : -1e4; if (!w) return;
    this.u.uWaves2.value.set(w.amp ?? .02, w.freq ?? .12, w.speed ?? .5, w.chop ?? 0); this.u.uDeep.value.setRGB(...(w.deep || [0, 0, 0])); this.u.uShallow.value.setRGB(...(w.shallow || [0, .02, .03])); this.u.uMirrorLife.value = w.mirrorLife ?? 1; this.engine.passes.mirror.life = w.mirrorLife ?? 1;
    const mat = new THREE.RawShaderMaterial({ name: 'water', glslVersion: THREE.GLSL3, uniforms: { ...G, ...this.u, ...(realm.skyUniforms || {}) }, side: THREE.DoubleSide, depthWrite: true, transparent: true, blending: THREE.NoBlending,
      vertexShader: `${PRECISION}${G_DECL}${COMMON}\nin vec3 position; out vec3 vWP; out float vZ; void main(){ float r = 12000.*pow(position.y, 4.5); vec3 P = vec3(uCam.x+position.x*r, uWaterY, uCam.z+position.z*r); vWP = P; gl_Position = uVPJ*vec4(P,1.); vZ = gl_Position.w; }`,
      fragmentShader: `${PRECISION}${G_DECL}${COMMON}${SH_EVAL}${FOG}${BRDF}\nin vec3 vWP; in float vZ; layout(location=0) out vec4 o; uniform sampler2D tMirror, tScene; uniform vec4 uWaves2, uAbsorb; uniform vec3 uDeep, uShallow; uniform float uMirrorLife;\n${realm.skyGLSL}\n${realm.waterGLSL || 'vec3 waterExtra(vec3 P, vec3 N, vec3 V, float dist, float F){ return vec3(0); }'}
        vec2 ripple(vec2 p, float t){ vec2 g = vec2(0); float a = 1., f = uWaves2.y; mat2 m = rot2(.7); for (int i=0;i<5;i++){ vec3 n = gnoised(p*f + vec2(t*.31, -t*.17)*(1.+float(i)*.23)); g += n.yz*a*f; p = m*p; f *= 1.93; a *= .5; } return g; }
        void main(){
          vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 V = normalize(uCam-vWP); float dist = distance(uCam, vWP); vec2 g = ripple(vWP.xz, uTime*uWaves2.z)*uWaves2.x;
          float d = distance(vWP.xz, uPlayer.xz); float near = exp(-d*.35)*smoothstep(3.5, .0, uPlayer.y-uWaterY); vec2 rd2 = (vWP.xz-uPlayer.xz)/max(d, .05); g += rd2*cos(d*7.-uTime*9.)*near*.055*(.35+.65*saturate(length(uPlayerVel)*.15)); if (uCall.w >= 0.){ float cd = distance(vWP.xz, uCall.xz); float q = cd-uCall.w*34.; g += (vWP.xz-uCall.xz)/max(cd,.1)*exp(-q*q*.35)*sin(q*3.)*.12*exp(-uCall.w*.8); }
          g *= 1./(1.+dist*.004); vec3 N = normalize(vec3(-g.x, 1., -g.y)); float nv = max(dot(N, V), .001); vec3 R = reflect(-V, N); R.y = abs(R.y);
          float F = .02+.98*pow5(1.-nv); vec4 m = textureLod(tMirror, clamp(uv+vec2(N.x, -N.z)*.35*vec2(1.,1.)/(1.+vZ*.02), .001, .999), 0.);
          vec3 sky = skyColor(R, max(max(uLifeSky, uLifeOverride), uMirrorLife), 1.); vec3 refl = mix(fogRadiance(R)*0.+sky, m.rgb, m.a);
          float z = linZ(uv), under = max(z-vZ, 0.)/max(vZ, .1)*dist; vec2 ruv = clamp(uv - N.xz*.05*saturate(under)/(1.+vZ*.05), .001, .999); if (linZ(ruv) < vZ) ruv = uv; float ud = max(linZ(ruv)-vZ, 0.)/max(vZ,.1)*dist; vec3 tr = exp(-ud*uAbsorb.rgb*uAbsorb.w); vec3 below = z > 9e4 ? uDeep : textureLod(tScene, ruv, 0.).rgb*tr + uDeep*(1.-tr);
          vec3 c = mix(below, refl, F); float a = .0012; vec3 H = normalize(uSunDir+V); c += uSunColor*terrainSun(vWP)*PI*D_GGX(saturate(dot(N,H)), a)*V_Smith(nv, saturate(dot(N,uSunDir))+1e-4, a)*F*saturate(dot(N,uSunDir));
          c += waterExtra(vWP, N, V, dist, F); o = vec4(applyFog(c, uCam, vWP), .35); }` });
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  render(t) { if (!this.enabled) return; const r = this.engine.renderer; this.copy.uniforms.tS.value = t.hdr.texture; this.copy.material.uniforms.tS.value = t.hdr.texture; this.copy.render(r, this.grab); this.u.tScene.value = this.grab.texture; this.u.tMirror.value = this.engine.passes.mirror.target.texture; r.setRenderTarget(t.hdrd); r.render(this.scene, this.engine.camera); }
}
