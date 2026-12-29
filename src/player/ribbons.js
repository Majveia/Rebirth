// What hangs from the bow: two long tails of red silk and one gold cord between them.
// Tails and cords lie on the gown when it is calm and lift off it when the wind comes; every one is drawn from its root outwards, and learns late that the hero has turned.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { B } from './skeleton.js';
import { clamp, mix, ss, qrot } from './anim.js';
import { SKIRT, SLEEVES, TRAIN, id, stream } from './gown.js';
import { hero, dataTex, HERO, VPARS } from './body.js';
import { INK, CLOTH } from './ink.js';
const M = 24, ROW = TRAIN / (SKIRT.R - 1), { sin, cos, hypot, exp, max, min, floor } = Math, TAU = Math.PI * 2;
// kind 0 silk, 1 cord; root in the bind pose (or the tip of a sleeve), length, half width, where on the back of the gown it lies (columns from the middle)
const BANDS = [{ kind: 0, p: [.016, 1.030, .172], len: 1.38, w: .056, col: 1.35, s: 1 }, { kind: 0, p: [-.018, 1.030, .174], len: 1.12, w: .052, col: -1.45, s: -1 }, { kind: 1, p: [-.003, 1.022, .186], len: .98, w: .0030, col: -.06, s: -.3 }];
const K = BANDS.length;
export class Ribbons {
  constructor() {
    this.x = new Float64Array(M * 3 * K); this.e = new Float64Array(M * 3 * K); this.tex = dataTex(M + 2, K * 4); this.ph = 0; this.fresh = true; this.u = { ...hero, tRib: { value: this.tex }, uShow: { value: 1 } };
    const surf = makeSurface({ name: 'ribbon', uniforms: this.u, doubleSided: true, varyings: 'vec4 vR; flat float vKind', alphaTest: true, attributes: 'in float aW;', vertexPars: `${VPARS}uniform highp sampler2D tRib;
      vec3 rib(float g, int row, out vec3 t){ float c = min(floor(g), float(${M - 2})), f = g-c, a = f*f, b = a*f, h = 1.-f; vec4 w = vec4(h*h*h, 3.*b-6.*a+4., -3.*b+3.*a+3.*f+1., b)/6., d = vec4(-h*h, 3.*a-4.*f, -3.*a+2.*f+1., a)*.5; vec3 p = vec3(0); t = vec3(0); for (int k = 0; k < 4; k++){ vec3 q = texelFetch(tRib, ivec2(int(c)+k, row), 0).xyz; p += q*w[k]; t += q*d[k]; } return p; }`,
      vertex: /* glsl */`vec3 t, t1, q_; int z = int(position.z+.5), n = ${K}; vec3 p = rib(position.x, z, t), pp = rib(position.x, z+n*2, t1), e = rib(position.x, z+n, q_), ep = rib(position.x, z+n*3, q_); float u = position.x/float(${M - 1}), px = distance(uCam, uOrg+p)*uProjInfo.y*2.*uRes.w; P = uOrg+p; vKind = uv.x;
        if (uv.x > .5){ vec3 vw = normalize(uCam-P), sd = normalize(cross(t, vw)+vec3(0., 1e-6, 0.)); float w = max(aW*(1.+2.2*smoothstep(.93, .965, u)*smoothstep(1.02, .97, u)), px*.80); P += sd*w*position.y; PP = uOrgPrev+pp+sd*w*position.y; N = normalize(cross(sd, t)*sqrt(max(0., 1.-position.y*position.y))+sd*position.y+vw*1e-3); }
        else { float w = max(aW*mix(.30, 1., smoothstep(0., .22, u))*(1.+.12*u), px*1.7), y = position.y, fold = .17*cos(6.28*y+1.2*u)*mix(2.2, .8, smoothstep(0., .4, u)); vec3 b = normalize(cross(e, t)); P += e*w*y*.94+b*fold*w; PP = uOrgPrev+pp+ep*w*y*.94+b*fold*w; N = normalize(b+e*(.17*6.28*sin(6.28*y+1.2*u)*.55)); }
        vR = vec4(u, position.y, u*uv.y, aW);`,
      fragmentPars: `${HERO}${INK}${CLOTH}uniform float uShow;`, surface: /* glsl */`float px = pxAt(vWP); if (vR.x > uShow) discard;
        if (vKind > .5){ s.albedo = GOLD*.80; s.metal = .9; s.rough = .42; s.N = normalize(s.N+.35*sin(vR.z*2600.+vR.y*2.2)*saturate(1.4-px/.0009)*uCamUp); s.emissive += FIRE*uGlow.x*.05+rimLight(vWP, s.N, V, 30., .4, .8)+vec3(1., .58, .17)*paper()*.62; } // one clear line down the middle of the back
        else { if (vR.x > 1.-.060*(1.-abs(vR.y))) discard; float dip = .5+.5*cos(6.28*vR.y+1.2*vR.x+3.1416); s.ao *= 1.-.30*dip; silk(vec2(vR.y*vR.w, vR.z), px, s, V); float edge = hairline(abs(vR.w*(1.-abs(vR.y))-.003), .0012, px); s.albedo *= 1.-.6*edge; s.emissive += vec3(1., .20, .13)*paper()*.30*edge; }` });
    const P = [], U = [], W = [], T = [], S = (M - 1) * 3; BANDS.forEach((b, k) => { const o = P.length / 3, ys = b.kind ? [-1, 0, 1] : [-1, -.667, -.333, 0, .333, .667, 1], m = ys.length; for (let i = 0; i <= S; i++) for (const y of ys) { P.push(i / 3, y, k); U.push(b.kind, b.len); W.push(b.w); } for (let i = 0; i < S; i++) for (let q = 0; q < m - 1; q++) { const a = o + i * m + q; T.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(T); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9); this.mesh = surfaceMesh(g, surf, { cull: false, name: 'ribbons' });
  }
  update(dt, a, e, gown, show) {
    this.mesh.visible = show > .003; this.u.uShow.value = show * 1.05; if (!this.mesh.visible) { this.fresh = true; return; } if (dt <= 0 && !this.fresh) return;
    const { x, fresh } = this, sp = hypot(...e.wind), wind = ss(1.5, 9, sp), F = stream(a, e.wind, .20, .35, .45 * a.wing + .6 * a.w.dive), { S, R, U } = F, lo = e.floor + .016, gx = gown.x, gn = gown.n; this.ph += dt * TAU * (.16 + .075 * min(sp, 22)); const ph = this.ph;
    BANDS.forEach((b, k) => {
      const o = k * M * 3, seg = b.len / (M - 1), p = b.p ? a.at(B.pelvis, b.p) : [0, 1, 2].map(m => { const S_ = SLEEVES[b.sleeve], g = c => gx[id(S_, c, S_.R - 1) * 3 + m]; return (g(5) + 4 * g(6) + g(7)) / 6; }), q = p.slice(); for (let m = 0; m < 3; m++) x[o + m] = p[m];
      for (let i = 1; i < M; i++) { const j = o + i * 3, y = i * seg, u = i / (M - 1); let tx, ty, tz;
        if (b.p) { // on the back of the gown: the same way down, one finger above the cloth
          const r = min((y + .010) / ROW, SKIRT.R - 1.01), c = SKIRT.C / 2 - .5 + b.col * (1 + .9 * u) + .55 * wind * sin(ph * .8 - 3.1 * y + k * 1.9) * u, r0 = floor(r), c0 = floor(c), fr = r - r0, fc = c - c0, at = (A, m) => (A[id(SKIRT, c0, r0) * 3 + m] * (1 - fc) + A[id(SKIRT, c0 + 1, r0) * 3 + m] * fc) * (1 - fr) + (A[id(SKIRT, c0, r0 + 1) * 3 + m] * (1 - fc) + A[id(SKIRT, c0 + 1, r0 + 1) * 3 + m] * fc) * fr;
          const nx = at(gn, 0), ny = at(gn, 1), nz = at(gn, 2), l = 1 / (hypot(nx, ny, nz) || 1), up = .022 + .006 * (k % 3) + .040 * Math.exp(-y * 9) + Math.pow(u, 1.4) * wind * (b.kind ? .22 : .74) * (1 - .72 * a.wing) * (1 + .42 * sin(ph - 4.6 * y + k * 2.4)); tx = at(gx, 0) + nx * l * up; ty = at(gx, 1) + ny * l * up + (b.kind ? .08 : .34) * u * wind; tz = at(gx, 2) + nz * l * up; if (!b.kind) { const v = b.s * .42 * Math.pow(u, 1.2) * wind * (1 - .8 * a.wing) * (1 + .35 * sin(ph * .6 + k)); tx += R[0] * v; ty += R[1] * v; tz += R[2] * v; } } // in a run they fly apart, one to each side: seen from behind that is what speed looks like
        else { const g = .26 * ss(0, .3, y) * (.25 + wind), w1 = g * sin(ph - 7 * y + k * 2.1), w2 = g * .8 * sin(ph * .77 - 9 * y + k * 4 + 1), d = [0, 1, 2].map(m => S[m] + R[m] * w1 + U[m] * w2), l = seg / (hypot(...d) || 1); for (let m = 0; m < 3; m++) q[m] += d[m] * l; if (q[1] < lo) q[1] = lo; [tx, ty, tz] = q; }
        const f = fresh ? 1 : 1 - exp(-dt * mix(26, b.p ? 9 : 6, u)); let X = x[j] + (tx - x[j]) * f, Y = max(x[j + 1] + (ty - x[j + 1]) * f, lo), Z = x[j + 2] + (tz - x[j + 2]) * f; const vx = X - x[j - 3], vy = Y - x[j - 2], vz = Z - x[j - 1], l = seg / (hypot(vx, vy, vz) || 1); x[j] = x[j - 3] + vx * l; x[j + 1] = max(x[j - 2] + vy * l, lo); x[j + 2] = x[j - 1] + vz * l; }
      if (!b.kind) for (let i = 0; i < M; i++) { const j = o + i * 3, u = i / (M - 1), tw = b.s * .30 * u + (.10 + .75 * wind) * u * sin(ph * .9 - 5 * u + k * 1.7), n0 = i ? j - 3 : j, n1 = i < M - 1 ? j + 3 : j, tx = x[n1] - x[n0], ty = x[n1 + 1] - x[n0 + 1], tz = x[n1 + 2] - x[n0 + 2], side = qrot(a.Q[B.pelvis], [1, 0, 0]), ct = cos(tw), st = sin(tw), tl = hypot(tx, ty, tz) || 1, w = side.map((v, m) => v * ct + F.U[m] * st), dt_ = (w[0] * tx + w[1] * ty + w[2] * tz) / (tl * tl), sx = w[0] - tx * dt_, sy = w[1] - ty * dt_, sz = w[2] - tz * dt_, sl = 1 / (hypot(sx, sy, sz) || 1); this.e[j] = sx * sl; this.e[j + 1] = sy * sl; this.e[j + 2] = sz * sl; }
    }); if (fresh) { this.first = true; this.fresh = false; }
  }
  present() { if (!this.mesh.visible) return; const d = this.tex.image.data, W = (M + 2) * 4, half = W * K * 2; d.copyWithin(half, 0, half); [this.x, this.e].forEach((x, s) => { for (let k = 0; k < K; k++) for (let i = -1; i <= M; i++) { const c = clamp(i, 0, M - 1), j = (k * M + c) * 3, n = (k * M + (i < 0 ? 1 : M - 2)) * 3, q = (s * K + k) * W + (i + 1) * 4; for (let m = 0; m < 3; m++) d[q + m] = i === c ? x[j + m] : 2 * x[j + m] - x[n + m]; } }); if (this.first) { d.copyWithin(half, 0, half); this.first = false; } this.tex.needsUpdate = true; }
}
