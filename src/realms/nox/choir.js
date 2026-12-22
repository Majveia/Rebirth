// The Drowned Choir: hooded figures of pale porcelain, knee-deep, in circles around a bell. Here they bow and are silent; in the glass they lift their heads and sing.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../../core/surface.js';
const cr = (pts, v) => { let i = 0; while (i < pts.length - 2 && v > pts[i + 1][0]) i++; const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], t = Math.min(1, Math.max(0, (v - p1[0]) / (p2[0] - p1[0]))), m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0]), m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0]), a = t * t, b = a * t; return (2 * b - 3 * a + 1) * p1[1] + (b - 2 * a + t) * m1 + (-2 * b + 3 * a) * p2[1] + (b - a) * m2; };
const RX = [[0, .70], [.12, .60], [.34, .47], [.5, .43], [.62, .47], [.70, .47], [.75, .425], [.795, .355], [.83, .312], [.875, .298], [.92, .262], [.962, .165], [.985, .085], [1, .012]], RZ = [[0, .66], [.12, .55], [.34, .42], [.5, .36], [.62, .37], [.70, .345], [.75, .32], [.795, .295], [.83, .292], [.875, .318], [.92, .305], [.962, .205], [.985, .105], [1, .012]];
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** one hooded singer, 1 unit tall-ish (scaled later). uv.x around, uv.y height, vC.w = how deep inside the hood */
function singer(nu, nv) {
  const pos = [], uv = [], hood = [], idx = [], H = 3.3; const P = (u, v) => {
    const th = u * Math.PI * 2, s = Math.sin(th), c = Math.cos(th); let rx = cr(RX, v), rz = cr(RZ, v); // th = 0 faces +z
    const wob = .55 * Math.sin(v * 3.1 + 1.2) + .3 * Math.sin(v * 7.3 + th), f1 = 1 - Math.abs(Math.sin(th * 5.5 + wob + .4)), f2 = 1 - Math.abs(Math.sin(th * 9.5 - wob * 1.7 + 2.1)); const fa = (1 - sst(.60, .78, v)) * (.055 + .10 * (1 - v)); let k = 1 + fa * (Math.pow(f1, 1.6) * .9 + Math.pow(f2, 2.2) * .45 - .42); k += .035 * Math.pow(Math.max(0, Math.cos(th * 2 + 3.1)), 3) * sst(.55, .68, v) * (1 - sst(.72, .79, v)); // folds, shoulder drape
    let x = s * rx * k, z = c * rz * k, y = v * H; const front = Math.atan2(s, c); // -PI..PI, 0 = front
    z += .10 * Math.exp(-(((v - .575) / .05) ** 2)) * Math.exp(-((front / .75) ** 2)); // sleeves meet over the hands
    z += .05 * Math.exp(-(((v - .935) / .04) ** 2)) * Math.exp(-((front / 1.1) ** 2)) - .16 * Math.pow(sst(.90, 1, v), 1.5); // the cowl leans over the brow, its point falls back
    y += .05 * sst(.95, 1, v); const cape = Math.exp(-(((v - .735) / .022) ** 2)) * .030 * (1 + .5 * Math.sin(th * 7 + 1)); x += s * cape; z += c * cape; // a short cape over the shoulders
    const b = (v - .888) / .068, a = front / (.86 - .22 * Math.max(0, b)), e = a * a + b * b, inn = 1 - sst(.42, 1.0, e), rim = Math.exp(-(((e - 1.12) / .16) ** 2)); if (c > 0) { z += rim * .018; z -= inn * .40; x *= 1 - inn * .12; }
    return [x, y, z, c > 0 ? inn : 0]; };
  for (let j = 0; j <= nv; j++) { const vv = j / nv, v = vv < .42 ? vv / .42 * .74 : vv < .90 ? .74 + (vv - .42) / .48 * .235 : .975 + (vv - .90) * .25; for (let i = 0; i <= nu; i++) { const t = i / nu * 2 - 1, u = .5 * (t * .62 + t * t * t * .38); const p = P(u, Math.min(1, v)); pos.push(p[0], p[1], p[2]); uv.push(u + .5, v); hood.push(p[3]); } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aHood', new THREE.Float32BufferAttribute(hood, 1)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } return g;
}
const VS = /* glsl */`
  float seed = iB.y, size = iB.x, al = lifeAt(iA.xyz); float sing = al*(.75+.25*sin(uTime*.9+iB.z*.5)); float t = uTime;
  vec3 l = position*size; float w = smoothstep(.70, .85, uv.y), wb = smoothstep(.05, .8, uv.y); float bow = mix(.60+.12*sin(seed*17.), -.20-.10*sin(t*.8-iB.z*.35), al); // heads bow asleep, lift when alive; a slow wave of breath passes through the circles
  float py = .775*3.3*size; { vec2 q = vec2(l.y-py, l.z-.02); vec2 r = rot2(-bow*w)*q; l.y = mix(l.y, r.x+py, w); l.z = mix(l.z, r.y+.02, w); }
  vec3 n = normal; { vec2 r = rot2(-bow*w)*n.yz; n.yz = r; }
  float lean = .035*sin(seed*31.)+.03*sin(t*.55-iB.z*.35+seed*2.)*(.25+al); l.z += lean*l.y*wb; l.x += .03*sin(seed*57.)*l.y+.02*sin(t*.4+seed*9.)*l.y*al;
  float c = cos(iA.w), s = sin(iA.w); mat2 R = mat2(c, -s, s, c); vec3 q = vec3(l.x*c+l.z*s, l.y, -l.x*s+l.z*c); P = iA.xyz+q; N = normalize(vec3(n.x*c+n.z*s, n.y, -n.x*s+n.z*c)); PP = P; vC = vec4(l, aHood); vUV = uv; vSeed = vec2(seed, al);`;
const FS = /* glsl */`
  float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, th = (vUV.x-.5)*TAU, y = vUV.y, in_ = saturate(vC.w); float sd = vSeed.x*91.;
  vec2 c = voroEdge(vec2(th*1.25+sd, y*5.2+sd*.37)+.35*vec2(gnoise(vec2(th*2., y*8.)+sd), gnoise(vec2(y*8., th*2.)+sd))); float far = saturate(1.-length(uCam-vWP)*.004); float keep = step(.42, fbm(vec2(th*.8+sd, y*2.1), 3)+.55); float w = .010+.012*(1.-far); float crack = smoothstep(w, w*.35, c.x)*keep*(1.-in_);
  float stain = fbm(vec3(vC.xyz*1.7+sd), 4); s.albedo = mix(vec3(.60,.585,.56), vec3(.74,.725,.70), stain+.5)*(1.-.35*smoothstep(1.1, .55, vC.y)*(.5+stain)); s.rough = .24+.12*vnoise(vC.xyz*6.); s.model = M_SSS; s.param = .35;
  float craze = smoothstep(.02, .0, voroEdge(vec2(th*9., y*36.)+sd).x)*.10*far; s.albedo *= 1.-craze; float gold = crack; s.albedo = mix(s.albedo, vec3(1.,.70,.31), gold); s.metal = gold; s.rough = mix(s.rough, .2, gold); if (gold > .5) s.model = M_LIT;
  float hem = smoothstep(.05, .02, abs(in_-.16))*step(.02, in_)*step(in_, .4)+smoothstep(.004, .0015, abs(y-.7335+.004*sin(th*7.)))*(1.-in_); s.albedo = mix(s.albedo, vec3(1.,.70,.31), hem*.9); s.metal = max(s.metal, hem*.9);
  s.albedo *= 1.-in_*.97; s.ao = (1.-.92*in_)*mix(.55, 1., smoothstep(0., .25, y));
  float voice = .55+.45*sin(uTime*2.3-vC.y*3.+sd)*sin(uTime*.9+sd); float seam = exp(-sq(vC.x/.012))*smoothstep(.3, .9, in_); s.emissive = vec3(1.,.55,.17)*(crack*(.03+1.9*al+8.*fr)+hem*(.01+.5*al))+al*in_*in_*(mix(vec3(1.,.30,.05), vec3(1.,.60,.22), in_)*(.02+.05*voice)*in_*in_+vec3(1.,.80,.52)*seam*(2.4+5.*voice)+vec3(1.,.50,.16)*exp(-abs(vC.x)*16.)*(.35+.6*voice))+vec3(1.,.55,.17)*in_*seam*.06;`;
export class Choir {
  constructor({ engine, scene, world, center, rings = [[13, 14], [21, 24], [30, 34], [40, 46], [52, 58]] }) {
    this.engine = engine; this.center = center; const list = []; let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    rings.forEach(([r, n], k) => { const gap = k === rings.length - 1 ? .20 : .14; for (let i = 0; i < n; i++) { const a = (i + .5 * (k & 1)) / n * Math.PI * 2, d = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2 - .5), Math.cos(a - Math.PI / 2 - .5))); if (d < gap * 26 / r) continue; /* an aisle you walk in through */ const j = .35 * (rnd() - .5); if (rnd() < .05) continue; list.push([center.x + Math.cos(a) * (r + j), -.75 - rnd() * .55 - (rnd() < .06 ? .9 : 0), center.z + Math.sin(a) * (r + j), Math.atan2(-Math.cos(a), -Math.sin(a)) + .10 * (rnd() - .5), .92 + .2 * rnd() + k * .05, rnd(), r]); } });
    for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, r = 70 + 160 * rnd() * rnd(); list.push([center.x + Math.cos(a) * r, -.9 - rnd() * 1.6, center.z + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a)) + (rnd() - .5) * .3, .95 + .3 * rnd(), rnd(), r]); } // the late ones, still walking in
    this.list = list; this.surf = makeSurface({ name: 'choir', attributes: 'in vec4 iA; in vec3 iB; in float aHood;', varyings: 'vec2 vSeed', vertex: VS, surface: FS, doubleSided: true });
    const make = (nu, nv) => { const b = singer(nu, nv), g = new THREE.InstancedBufferGeometry(); g.index = b.index; for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.boundingSphere = new THREE.Sphere(center.clone(), 240); const m = surfaceMesh(g, this.surf, { mirror: true }); scene.add(m); return m; };
    const fine = engine.quality.id === 'low' ? 0 : 1; this.lod = [make(112, 150), fine ? make(52, 78) : make(34, 44), make(20, 30)]; this.last = new THREE.Vector3(1e9, 0, 0); this.sort();
    const cyl = new THREE.CylinderGeometry(.42, .62, 3.4, 7, 1), P = []; const I = []; const p = cyl.attributes.position, ix = cyl.index; for (const s of list) { const o = P.length / 3; for (let i = 0; i < p.count; i++) P.push(p.getX(i) * s[4] + s[0], p.getY(i) * s[4] + 1.7 + s[1], p.getZ(i) * s[4] + s[2]); for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + o); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); world.solids.add(new THREE.Mesh(g), { albedo: [.62, .6, .58], emissive: [.25, .14, .05], rough: .3 });
  }
  sort() { const c = this.engine.camera.position; if (this.last.distanceToSquared(c) < 9) return; this.last.copy(c); const n = [0, 0, 0]; for (const s of this.list) { const d = Math.hypot(s[0] - c.x, s[2] - c.z, c.y - 2), l = d < 26 ? 0 : d < 85 ? 1 : 2, g = this.lod[l].geometry, i = n[l]++; g.attributes.iA.array.set(s.slice(0, 4), i * 4); g.attributes.iB.array.set([s[4], s[5], s[6]], i * 3); } this.lod.forEach((m, l) => { m.geometry.instanceCount = n[l]; m.visible = n[l] > 0; m.geometry.attributes.iA.needsUpdate = m.geometry.attributes.iB.needsUpdate = true; }); }
  update() { this.sort(); }
  dispose() { this.surf.dispose(); }
}
