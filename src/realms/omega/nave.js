// The last cathedral. Its ribs drift in pieces; ahead of you they fly together, behind you they let go again. Five rose windows, one for each world.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../../core/surface.js';
import { HALF, HOLE } from './road.js';
const W = 19, SPRING = 17, RHO = 2 * W, ARC = Math.acos((RHO - W) / RHO) * RHO, LEN = SPRING + 5 + ARC; // half arch: pier + pointed arc
const along = u => { const d = Math.abs(u) * LEN, sg = Math.sign(u) || 1; /* u -1 (left foot) .. 0 (crown) .. 1 */ const e = LEN - d; if (e < SPRING + 5) return [sg * W, e - 5, 0, 1]; const a = (e - SPRING - 5) / RHO; return [sg * (W - RHO + RHO * Math.cos(a)), SPRING + RHO * Math.sin(a), -sg * Math.sin(a), Math.cos(a)]; };
function blockGeometry() { // one voussoir: a clustered shaft, stepped at both ends
  const M = 40, prof = []; for (let i = 0; i < M; i++) { const a = i / M * Math.PI * 2, c = Math.abs(Math.cos(a * 2)), r = .62 + .36 * Math.pow(c, .42) - .10 * Math.exp(-Math.pow((c - .42) * 9, 2)) + .05 * Math.cos(a * 16) * (1 - c); prof.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const Z = [[-.5, .0], [-.5, .86], [-.485, .90], [-.44, .90], [-.425, 1], [.425, 1], [.44, .90], [.485, .90], [.5, .86], [.5, .0]], pos = [], uv = [], idx = []; for (const [z, s] of Z) for (let i = 0; i <= M; i++) { const p = prof[i % M]; pos.push(p[0] * s, z, p[1] * s); uv.push(i / M, z + .5); }
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + M + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const NAVE_VS = /* glsl */`
  // iA: arch origin, its place on the road; iB: right, hash; iC: forward, hash; iD: along-arch position (x,y), tangent (z,w); iE: size, length, z offset, lean
  vec3 R = iB.xyz, F = iC.xyz, U = normalize(cross(R, F)); float h1 = iB.w, h2 = iC.w, h3 = fract(h1*7.31+h2*3.17);
  float come = smoothstep(iA.w-330.-90.*h1, iA.w-95.-60.*h3, uRide.x), go = smoothstep(iA.w+45.+40.*h2, iA.w+330.+90.*h1, uRide.x); float whole = max(come*(1.-go), uRide.y); whole = whole*whole*(3.-2.*whole); float loose = 1.-whole;
  vec3 T = R*iD.z+U*iD.w+F*iE.w; T = normalize(T); vec3 X = normalize(cross(T, F)), Z = cross(X, T); vec3 l = vec3(position.x*iE.x, position.y*iE.y, position.z*iE.x);
  float t = uRide.z; vec3 ax = normalize(vec3(h1-.5, h2-.5, h3-.5)+.001); float an = loose*(1.4+4.*h3+t*(.05+.16*h1)); mat3 Q = rotAxis(ax, an);
  vec3 c = iA.xyz+R*iD.x+U*iD.y+F*iE.z; float str = h1*2.-1.; vec3 away = R*(sign(iD.x)*(10.+26.*h2*h2)+6.*sin(t*.11+h3*TAU))+F*(60.*str*abs(str))+U*(12.*(h3-.35)+4.*sin(t*.23+h1*TAU)); // they hang in two slow streams on either side of the road
  vec3 pull = normalize(uHoleP-c)*(150.*go*go*(.4+h2)); c += away*loose+pull*(1.-uRide.y); float land = exp(-pow((whole-.93)/.05, 2.))*step(go, .5); vLock = vec2(whole, land);
  P = c+Q*(X*l.x+T*l.y+Z*l.z); vec3 nl = normal; N = normalize(Q*(X*nl.x+T*nl.y+Z*nl.z)); PP = P; vC = vec4(uv, h1, iD.y);`;
const ROT = 'mat3 rotAxis(vec3 a, float t){ float c = cos(t), s = sin(t), k = 1.-c; return mat3(k*a.x*a.x+c, k*a.x*a.y+s*a.z, k*a.x*a.z-s*a.y, k*a.x*a.y-s*a.z, k*a.y*a.y+c, k*a.y*a.z+s*a.x, k*a.x*a.z+s*a.y, k*a.y*a.z-s*a.x, k*a.z*a.z+c); }';
export class Nave {
  constructor(road, scene, gates) {
    this.uRide = { value: new THREE.Vector4(0, 0, 0, 0) }; const u = { uRide: this.uRide, uHoleP: { value: HOLE.clone() } }; const ATTR = 'in vec4 iA, iB, iC, iD, iE;';
    this.stone = makeSurface({ name: 'omega-rib', uniforms: u, attributes: ATTR, varyings: 'vec2 vLock', vertexPars: 'uniform vec4 uRide; uniform vec3 uHoleP;' + ROT, vertex: NAVE_VS, fragmentPars: 'uniform vec4 uRide;', surface: /* glsl */`
      float e = min(vC.y, 1.-vC.y); vec3 q = vWP*.16+vC.z*40.; float n = fbm(q, 4), v = 1.-abs(fbm(q*1.7+n*1.3, 4)); float vein = smoothstep(.955, .995, v); s.albedo = mix(vec3(.80,.76,.70), vec3(.93,.91,.88), n+.5)*(.90+.10*vnoise(vWP*2.3)); s.rough = .30+.16*vnoise(vWP*1.1);
      float joint = smoothstep(.055, .02, e), worn = smoothstep(.86, 1., abs(sin(vC.x*TAU*2.)))*.0; float g = max(joint, vein*.9); s.albedo = mix(s.albedo, vec3(1.,.74,.36), g); s.metal = g; s.rough = mix(s.rough, .2, g); s.model = M_CLEARCOAT; s.param = .5*(1.-g); float lobe = abs(cos(vC.x*TAU*2.)); s.ao = mix(.6, 1., smoothstep(0., .1, e))*mix(.42, 1., smoothstep(.15, .7, lobe))+worn; s.albedo *= mix(.72, 1., smoothstep(.1,.6,lobe)); float gg = smoothstep(.05, .015, abs(lobe-.36))*step(.08, e); s.albedo = mix(s.albedo, vec3(1.,.74,.36), gg*.85); s.metal = max(s.metal, gg*.85);
      float al = max(lifeAt(vWP), vLock.x*.8); s.emissive = vec3(1.,.56,.17)*(joint*(.10+1.5*al+14.*vLock.y)+vein*al*.8)+vec3(1.,.62,.3)*vLock.y*.35;` });
    const base = blockGeometry(), bays = []; let s = 330; while (s < road.length - 230) { const near = gates.find(g => Math.abs(g - s - 45) < 140); if (near !== undefined) { bays.push({ s: near - 45, n: 4, gate: true }); s = near + 190; } else { bays.push({ s, n: 3 + (bays.length % 3 === 1 ? 2 : 0) }); s += 250 + 60 * Math.sin(bays.length * 2.1); } }
    this.meshes = []; const q = {}, rnd = (() => { let a = 7; return () => (a = Math.imul(a ^ a >>> 15, 2246822519) + 1013904223 | 0, ((a ^ a >>> 13) >>> 0) / 4294967296); })();
    for (const b of bays) {
      const A = [], B = [], C = [], D = [], E = [], gap = 24, put = (o, u, x, y, tx, ty, size, len, z = 0, lean = 0) => { A.push(o.pos.x, o.pos.y, o.pos.z, o.s); B.push(o.right.x, o.right.y, o.right.z, rnd()); C.push(o.dir.x, o.dir.y * .0, o.dir.z, rnd()); D.push(x, y, tx, ty); E.push(size, len, z, lean); };
      for (let j = 0; j < b.n; j++) { const f = road.at(b.s + j * gap, q), o = { pos: f.pos.clone(), right: f.right.clone(), dir: f.dir.clone().setY(0).normalize(), s: b.s + j * gap }; const K = 15; for (let i = 0; i < K; i++) for (const sg of [-1, 1]) { const u = sg * (i + .5) / K, [x, y, tx, ty] = along(u); put(o, u, x, y, tx, ty, i > 9 ? 2.0 : 1.45, LEN / K * .985); } put(o, 0, 0, SPRING + Math.sqrt(RHO * RHO - (RHO - W) ** 2) + .6, 0, 1, 2.6, 4.6);
        for (const sg of [-1, 1]) put(o, 0, sg * W, 0 + 15.4, 0, 1, 2.75, 1.8); // capitals
        if (j < b.n - 1) for (const sg of [-1, 1]) for (const end of [0, 1]) for (let i = 0; i < 8; i++) { const k = (i + .5) / 8, a = k * Math.acos((RHO - W) / RHO), x = sg * (W - RHO + RHO * Math.cos(a)), y = SPRING + RHO * Math.sin(a) * 1.02, z = end ? gap - k * gap / 2 : k * gap / 2, L = Math.hypot(ARC, gap / 2), l = (end ? -1 : 1) * gap / 2 / L; put(o, 0, x, y, -sg * Math.sin(a) * ARC / L, Math.cos(a) * ARC / L, .85, L / 8 * .985, z, l); } }
      const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, base.attributes[k]); for (const [k, v] of Object.entries({ iA: A, iB: B, iC: C, iD: D, iE: E })) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), 4)); g.instanceCount = A.length / 4; const c = road.at(b.s + gap * 1.5, q); g.boundingSphere = new THREE.Sphere(c.pos.clone().setY(c.pos.y + 20), 210);
      const m = surfaceMesh(g, this.stone, { mirror: false }); m.userData.s = b.s; scene.add(m); this.meshes.push(m);
    }
    this.roses = gates.map((s, i) => new Rose(road, s, i, scene));
  }
  update(ride, all, t) { this.uRide.value.set(ride, all, t, 0); for (const m of this.meshes) m.visible = all > .01 || Math.abs(m.userData.s - ride) < 1150; for (const r of this.roses) r.update(ride, all, t); }
  dispose() { this.stone.dispose(); this.roses.forEach(r => r.dispose()); }
}
const HUE = [[.45, .62, 1], [1, .52, .14], [.10, 1, .45], [1, .50, .46], [1, .08, .62]];
class Rose {
  constructor(road, s, i, scene) {
    const f = road.at(s, {}); this.s = s; this.i = i; this.lit = 0; this.u = { uRose: { value: new THREE.Vector4(0, 0, 0, i) }, uHue: { value: new THREE.Vector3(...HUE[i]) } };
    this.surf = makeSurface({ name: 'rose', uniforms: this.u, doubleSided: true, alphaTest: true, varyings: 'vec2 vQ', fragmentPars: `uniform vec4 uRose; uniform vec3 uHue;
      float ring(vec2 p, float r, float w){ return abs(length(p)-r)-w; }
      // stone tracery of a rose window: > 0 is glass. id = pane
      float tracery(vec2 p, out float id){ float r = length(p), a = atan(p.y, p.x), d = 1e3; id = 0.; float k = .075; float g = r-.17; id = 1.; // the eye
        vec2 q; float n = 12., c = floor(a/TAU*n+.5), aa = a-c*TAU/n; q = r*vec2(cos(aa), sin(aa)); float petal = max(length(q-vec2(.36,-.085))-.205, length(q-vec2(.36,.085))-.205); if (petal < g){ g = petal; id = 2.+c; } float t1 = length(q-vec2(.575,0.))-.062; if (t1 < g){ g = t1; id = 20.+c; }
        n = 24.; c = floor(a/TAU*n+.5); aa = a-c*TAU/n; q = r*vec2(cos(aa), sin(aa)); float p2 = max(length(q-vec2(.735,-.075))-.138, length(q-vec2(.735,.075))-.138); if (p2 < g){ g = p2; id = 40.+c; } c = floor(a/TAU*n); aa = a-(c+.5)*TAU/n; q = r*vec2(cos(aa), sin(aa)); float t2 = length(q-vec2(.875,0.))-.052; if (t2 < g){ g = t2; id = 70.+c; } return -g; }`,
      vertex: 'vQ = position.xy/12.5; ', surface: /* glsl */`
      float r = length(vQ), id, g = tracery(vQ, id); if (r > 1.) discard; vec2 e = vec2(.004, 0.); float i2, gx = tracery(vQ+e.xy, i2)-g, gy = tracery(vQ+e.yx, i2)-g; float w = max(fwidth(g), 1e-4);
      if (g < 0.){ float bev = smoothstep(-.030, 0., g); vec3 T = normalize(dFdx(vWP)*dFdy(vQ.y)-dFdy(vWP)*dFdx(vQ.y)+1e-6), B = normalize(cross(s.N, T)); s.N = normalize(s.N-(T*gx+B*gy)/.004*bev*.9); s.albedo = vec3(.88,.84,.78)*(.85+.15*vnoise(vWP*3.)); s.rough = .34; float gl = smoothstep(.010, .004, abs(g+.016)); s.albedo = mix(s.albedo, vec3(1.,.72,.33), gl); s.metal = gl; s.emissive = vec3(1.,.55,.16)*gl*(.12+2.4*uRose.x); s.ao = .75+.25*bev; }
      else { vec3 h = vec3(hash11(id), hash11(id+31.), hash11(id+77.)); vec3 c = mix(uHue, uHue.zxy, .55*h.x*h.x); c = mix(c, vec3(1.,.85,.6), step(.82, h.y)*.7); float lead = smoothstep(.010, .004, g-.004); float bub = .72+.5*fbm(vec3(vQ*21., id), 3); float cell = voroEdge(vec3(vQ*13., id).xy).x; float came = smoothstep(.07, .03, cell); s.model = M_UNLIT; s.albedo = vec3(0); float pulse = .8+.2*sin(uRose.z*1.7-r*9.+h.z*5.); s.emissive = c*bub*(.05+uRose.x*(1.4+2.6*h.z)*pulse)*(1.-.85*lead)*(1.-.75*came)+vec3(1.,.8,.5)*uRose.y*3.*exp(-r*2.); }` });
    const m = this.mesh = surfaceMesh(new THREE.CircleGeometry(12.5, 96), this.surf, { mirror: false }); m.position.copy(f.pos); m.position.y += 30; m.lookAt(f.pos.x + f.dir.x * 100, m.position.y, f.pos.z + f.dir.z * 100); scene.add(m);
    const rim = this.rim = surfaceMesh(new THREE.TorusGeometry(12.6, .75, 16, 128), (this.rimS = makeSurface({ name: 'rose-rim', uniforms: this.u, fragmentPars: 'uniform vec4 uRose; uniform vec3 uHue;', surface: 'float k = abs(fract(vUV.x*96.)-.5); float g = smoothstep(.12,.02,k)*step(abs(vUV.y-.5), .3)+smoothstep(.03,.0,abs(vUV.y-.5)); g = saturate(g); s.albedo = mix(vec3(.86,.82,.76), vec3(1.,.72,.33), g); s.metal = g; s.rough = .28; s.emissive = vec3(1.,.55,.16)*g*(.1+2.*uRose.x);' })), { mirror: false }); rim.position.copy(m.position); rim.quaternion.copy(m.quaternion); scene.add(rim); this.pos = m.position.clone(); void HALF;
  }
  update(ride, all, t) { this.u.uRose.value.x += (this.lit - this.u.uRose.value.x) * .04; this.u.uRose.value.y *= .965; this.u.uRose.value.z = t; this.mesh.visible = this.rim.visible = all > .01 || Math.abs(this.s - ride) < 1400; }
  ring() { this.lit = 1; this.u.uRose.value.y = 1; }
  dispose() { this.surf.dispose(); this.rimS.dispose(); }
}
