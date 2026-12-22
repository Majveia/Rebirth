// Two ribbons of light silk. They weigh almost nothing, so they draw the wind; every rung of the story makes them longer.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { B } from './skeleton.js';
import { clamp, mix, ss } from './anim.js';
import { stream } from './cloak.js';
import { hero, dataTex, HERO, VPARS } from './body.js';
const M = 44, { sin, hypot, min, exp } = Math;
export class Ribbons {
  constructor() {
    this.x = new Float64Array(M * 6); this.tex = dataTex(M + 2, 4); this.ph = 0; this.len = 1.5; this.fresh = true; this.u = { ...hero, tRib: { value: this.tex }, uShow: { value: 1 }, uFast: { value: 0 } };
    const surf = makeSurface({ name: 'ribbon', uniforms: this.u, doubleSided: true, varyings: 'vec2 vR', alphaTest: true, vertexPars: `${VPARS}uniform highp sampler2D tRib;
      vec3 rib(float g, int row, out vec3 t){ float c = min(floor(g), float(${M - 2})), f = g-c, a = f*f, b = a*f, h = 1.-f; vec4 w = vec4(h*h*h, 3.*b-6.*a+4., -3.*b+3.*a+3.*f+1., b)/6., d = vec4(-h*h, 3.*a-4.*f, -3.*a+2.*f+1., a)*.5; vec3 p = vec3(0); t = vec3(0); for (int k = 0; k < 4; k++){ vec3 q = texelFetch(tRib, ivec2(int(c)+k, row), 0).xyz; p += q*w[k]; t += q*d[k]; } return p; }`,
      vertex: 'vec3 t, t1; int z = int(position.z+.5); vec3 p = rib(position.x, z, t), pp = rib(position.x, z+2, t1); P = uOrg+p; vec3 vw = normalize(uCam-P), sd = normalize(cross(t, vw)+vec3(0., 1e-6, 0.)); float u = position.x/float(' + (M - 1) + '), nib = abs(dot(sd, normalize(uCamRight*.55+uCamUp*.83))), px = distance(uCam, P)*uProjInfo.y*2.*uRes.w; float w = max(.0120*(.28+.72*nib)*smoothstep(0., .03, u)*pow(1.-u, .5), px*.55)*smoothstep(.35, 1.6, distance(uCam, P))*position.y; P += sd*w; PP = uOrgPrev+pp+sd*w; N = normalize(cross(sd, t)+vw*1e-4); vR = vec2(u, position.y);',
      fragmentPars: `${HERO}uniform float uShow, uFast;`, surface: 'float u = vR.x, e = abs(vR.y); if (u > uShow) discard; s.albedo = mix(vec3(.12, .07, .03), vec3(.03, .03, .06), smoothstep(.1, .9, u)); s.rough = .42; s.model = M_CLOTH; s.param = 1.; s.emissive += rimLight(vWP, s.N, V, 20., .4, .35) + (FIRE*mix(.05, .24, smoothstep(.04, .34, u))*(1.-.75*u) + LIGHT*smoothstep(.60, .95, e)*mix(.8, .3, u)*smoothstep(0., .25, u)*saturate(1.4-pxAt(vWP)/.0035))*uGlow.x*(.7+uFast)*(1.+.6*max(uGlow.y-1., 0.));' });
    const P = [], T = [], S = (M - 1) * 3; for (const k of [0, 1]) { const o = P.length / 3; for (let i = 0; i <= S; i++) for (const y of [-1, 0, 1]) P.push(i / 3, y, k); for (let i = 0; i < S; i++) for (const q of [0, 1]) { const a = o + i * 3 + q; T.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setIndex(T); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9); this.mesh = surfaceMesh(g, surf, { cull: false, name: 'ribbons' });
  }
  update(dt, a, e, length, show) {
    this.mesh.visible = show > .003; this.u.uShow.value = show * 1.05; if (!this.mesh.visible) { this.fresh = true; return; } if (dt <= 0 && !this.fresh) return;
    const { x, fresh } = this, sp = hypot(...e.wind), calm = 1 - ss(2, 8, sp), { S, R, U, back } = stream(a, e.wind, .30, .30, .45 * a.wing + .6 * a.w.dive, mix(4.4, 7.5, calm)), bend = mix(.34, .60, calm), K = mix(4.2, 2.9, calm), floor = e.floor + .03; this.len += (length - this.len) * (fresh ? 1 : 1 - exp(-dt)); this.ph += dt * 6.283 * (.15 + .080 * min(sp, 22)); this.u.uFast.value = .8 * ss(6, 26, sp);
    // each ribbon is drawn as one long line from the shoulder; the further out, the later it learns that the hero has turned
    for (const k of [0, 1]) { const s = k ? -1 : 1, o = k * M * 3, L = this.len * (k ? 1 : .74), seg = L / (M - 1), p = a.at(B.chest, [s * .070, 1.530, .128]); for (let m = 0; m < 3; m++) x[o + m] = p[m];
      for (let i = 1; i < M; i++) { const j = o + i * 3, y = i * seg, g = bend * ss(0, .55, y), b = ss(0, .22, y), w1 = s * mix(.16, .42, calm) * b + g * sin(this.ph - K * y + k * 2.4), w2 = g * .8 * sin(this.ph * .77 - K * 1.37 * y + k * 4 + 1), d = [0, 1, 2].map(m => mix(back[m], S[m], b) + R[m] * w1 + U[m] * w2); if (p[1] + d[1] * seg < floor) d[1] = 0; const l = seg / (hypot(...d) || 1), f = fresh ? 1 : 1 - exp(-dt * mix(28, 5.5, (i / M) ** .6)); let q = 0;
        for (let m = 0; m < 3; m++) { p[m] += d[m] * l; x[j + m] += (p[m] - x[j + m]) * f; q += (x[j + m] - x[j + m - 3]) ** 2; } q = seg / (Math.sqrt(q) || 1); for (let m = 0; m < 3; m++) x[j + m] = x[j + m - 3] + (x[j + m] - x[j + m - 3]) * q; if (x[j + 1] < floor) x[j + 1] = floor; } }
    if (fresh) { this.first = true; this.fresh = false; }
  }
  present() { if (!this.mesh.visible) return; const d = this.tex.image.data, W = (M + 2) * 4, { x } = this; d.copyWithin(W * 2, 0, W * 2); for (const k of [0, 1]) for (let i = -1; i <= M; i++) { const c = clamp(i, 0, M - 1), j = (k * M + c) * 3, n = (k * M + (i < 0 ? 1 : M - 2)) * 3, q = k * W + (i + 1) * 4; for (let m = 0; m < 3; m++) d[q + m] = i === c ? x[j + m] : 2 * x[j + m] - x[n + m]; } if (this.first) { d.copyWithin(W * 2, 0, W * 2); this.first = false; } this.tex.needsUpdate = true; }
}
