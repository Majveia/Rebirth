// The halo: a razor-thin ring that floats behind the head and tells how much light is left. Sixty marks, and a hairline that runs the other way.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { B } from './skeleton.js';
import { add, sub, mix3, qrot, qmix, qmul, qaxis, clamp } from './anim.js';
import { hero, HERO, VPARS } from './body.js';
const TAU = Math.PI * 2, RAD = .238;
export class Halo {
  constructor() {
    this.u = { ...hero, uHQ: { value: new THREE.Vector4(0, 0, 0, 1) }, uHQp: { value: new THREE.Vector4(0, 0, 0, 1) }, uHP: { value: new THREE.Vector3() }, uHPp: { value: new THREE.Vector3() }, uHS: { value: new THREE.Vector4(1, 0, 1, 1) } }; // uHS: scale, spin, lit part, drawn part
    const surf = makeSurface({ name: 'halo', uniforms: this.u, attributes: 'in float aR;', varyings: 'vec2 vA', shadow: false, fragmentPars: `${HERO}uniform vec4 uHS;`, vertexPars: `${VPARS}uniform vec4 uHQ, uHQp, uHS; uniform vec3 uHP, uHPp;`,
      vertex: 'float px = distance(uCam, uOrg+uHP)*uProjInfo.y*2.*uRes.w, R = max(aR, px*(uv.y < .5 ? .60 : uv.y < 1.5 ? .30 : uv.y < 2.5 ? .34 : .85)); vec3 l = position, n = normal; if (uv.y > 1.5){ mat2 m = rot2(uHS.y); l.xy = m*l.xy; n.xy = m*n.xy; } l = l*uHS.x+n*R; P = uOrg+uHP+qr(uHQ, l); PP = uOrgPrev+uHPp+qr(uHQp, l); N = qr(uHQ, n); vA = uv;',
      surface: 'float a = abs(vA.x)*2., lit = vA.y > 1.5 ? .55 : smoothstep(uHS.z+.006, uHS.z-.006, a); if (a > uHS.w*1.01) discard; s.model = M_UNLIT; s.albedo = vec3(0); s.emissive = mix(FIRE*.10, mix(LIGHT, vec3(1., .92, .78), .35)*(vA.y < .5 ? 5.2 : vA.y < 1.5 ? 2.4 : vA.y < 2.5 ? 1.6 : 6.)*(.75+.5*uGlow.y), lit) + LIGHT*9.*exp(-sq((a-uHS.w)*30.))*step(uHS.w, .995);' });
    const P = [], N = [], U = [], R = [], T = [], tube = (pts, dirs, uv, r, closed) => { const o = P.length / 3, m = dirs(0).length; pts.forEach((p, i) => dirs(i).forEach(d => { P.push(...p); N.push(...d); U.push(uv(i), 0); R.push(r); })); const n = closed ? pts.length : pts.length - 1; for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = o + i * m + k, b = o + i * m + (k + 1) % m, c = o + (i + 1) % pts.length * m + k, d = o + (i + 1) % pts.length * m + (k + 1) % m; T.push(a, c, b, b, c, d); } return o; };
    const ring = (rad, seg, r, part) => { const o = U.length, an = i => i / seg * TAU; tube(Array.from({ length: seg + 1 }, (_, i) => [Math.sin(an(i)) * rad, Math.cos(an(i)) * rad, 0]), i => Array.from({ length: 6 }, (_, k) => { const b = k / 6 * TAU, c = Math.cos(b); return [Math.sin(an(i)) * c, Math.cos(an(i)) * c, Math.sin(b)]; }), i => { const q = i / seg; return q > .5 ? q - 1 : q; }, r, false); for (let i = o + 1; i < U.length; i += 2) U[i] = part; };
    ring(RAD, 180, .0022, 0); ring(RAD + .046, 180, .0008, 2);
    for (let i = 0; i < 60; i++) { const q = i / 60, a = q * TAU, s = Math.sin(a), c = Math.cos(a), o = U.length, r0 = RAD + .008, r1 = RAD + (i % 5 ? .019 : .031); tube([[s * r0, c * r0, 0], [s * r1, c * r1, 0]], () => [[c, -s, 0], [0, 0, 1], [-c, s, 0], [0, 0, -1]], () => q > .5 ? q - 1 : q, i % 5 ? .0006 : .0010, false); for (let k = o + 1; k < U.length; k += 2) U[k] = 1; }
    for (const [a, r] of [[0, .0062], [2.6, .0036]]) { const s = new THREE.IcosahedronGeometry(1, 2), p = s.attributes.position, o = P.length / 3; for (let i = 0; i < p.count; i++) { P.push(Math.sin(a) * (RAD + .046), Math.cos(a) * (RAD + .046), 0); N.push(p.getX(i), p.getY(i), p.getZ(i)); U.push(0, 3); R.push(r); T.push(o + i); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 1)); g.setIndex(T); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
    this.mesh = surfaceMesh(g, surf, { cull: false, name: 'halo' }); this.p = null; this.v = [0, 0, 0]; this.spin = 0; this.lit = 1;
  }
  update(dt, a, energy, draw) {
    const to = add(a.at(B.head, [0, 1.748, .020]), qrot(a.Q[B.chest], [0, 0, .118])), q = qmul(qmix(a.Q[B.chest], a.Q[B.head], .5), qaxis([1, 0, 0], .10)); if (!this.p || !(Math.hypot(...sub(to, this.p)) < 1)) { this.p = to.slice(); this.q = q; this.v = [0, 0, 0]; }
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, w = TAU * 5.5; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { this.v[k] += (w * w * (to[k] - this.p[k]) - 1.3 * w * this.v[k] - clamp(a.acc.getComponent(k), -30, 30) * .9) * h; this.p[k] += this.v[k] * h; }
    this.q = qmix(this.q, q, 1 - Math.exp(-dt * 11)); this.spin -= dt * (.12 + .5 * a.call + Math.min(a.vel.length() * .02, .5)); this.lit += (energy - this.lit) * (1 - Math.exp(-dt * 6)); this.mesh.visible = draw > .003; const s = this.u.uHS.value; s.set(1 + .13 * Math.max(a.seam - 1.1, 0), this.spin, this.lit, draw); hero.uHalo.value.set(a.org.x + this.p[0], a.org.y + this.p[1], a.org.z + this.p[2], draw * (.30 + .70 * this.lit) * (.8 + .5 * Math.max(a.seam - .6, 0)));
  }
  present(fresh) { const { uHQ, uHQp, uHP, uHPp } = this.u; if (!this.p) return; uHQp.value.copy(uHQ.value); uHPp.value.copy(uHP.value); uHQ.value.set(...this.q); uHP.value.set(...this.p); if (fresh) { uHQp.value.copy(uHQ.value); uHPp.value.copy(uHP.value); } }
}
