// The Hall of Hands: twenty arms of stone hold up a vault of star-cut tiles. Half the vault has let go: its tiles hang in the air or lie in the sand,
// and when life comes each one flies home. The sun writes the stars on the opposite wall.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../../core/surface.js';
import { BUMP, SEAM } from '../parts/shapes.js';
import { block, arch, merge, stone } from '../parts/stone.js';
import { makeHands } from '../../kit/hand.js';
const TAU = Math.PI * 2, BAY = 27, PAIRS = 10, HAND = 25, W = 19, RAD = W * 1.25, OFF = RAD - W, LEN = Math.acos(OFF / RAD) * RAD, APEX = Math.sqrt(RAD * RAD - OFF * OFF), T = 4.12, NU = Math.round(BAY * (PAIRS - 1) / T) + 2, NV = 8, SPRING = HAND + 3.3;
const h1 = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), q = (a, b) => h1(a * 1.7 + b * 57.3); return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
/** a square tile with an eight-pointed star cut through it. x along the hall, y along the curve, z = 0 inner face … .95 outer face */
function tile(low) {
  const H = T / 2 + .01, sq = (h, z, k = 1) => i => { const a = i * TAU / 16, c = Math.cos(a), s = Math.sin(a), r = h / Math.max(Math.abs(c), Math.abs(s)); return [c * r, s * r * k, z]; }, st = (R, z) => i => { const a = i * TAU / 16, r = R * (i % 2 ? .7654 : 1); return [Math.cos(a) * r, Math.sin(a) * r, z]; };
  const R = low ? [sq(H, 0), st(.98, .06), st(1.20, .95), sq(H, .95, 1.045), sq(H, 0)] : [sq(H, .05), sq(H - .07, 0), sq(H - .27, 0), sq(H - .36, .2), st(1.20, .2), st(1.14, .11), st(1.02, .11), st(.96, .2), st(1.22, .95), sq(H, .95, 1.045), sq(H, .05)];
  const pos = []; for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < 16; i++) { const a = R[k](i), b = R[k](i + 1), c = R[k + 1](i), d = R[k + 1](i + 1); pos.push(...a, ...c, ...b, ...b, ...c, ...d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex([...Array(pos.length / 3).keys()]); return g;
}
const VERT = /* glsl */`
  vec3 qr(vec4 q, vec3 v){ return v+2.*cross(q.xyz, cross(q.xyz, v)+q.w*v); }
  vec4 qa(vec3 a, float t){ return vec4(a*sin(t*.5), cos(t*.5)); }
  void fly(inout vec3 p, inout vec3 n, float k, float t){ float a = 1.-k, sd = iP.w; vec3 ax = normalize(hash33(vec3(sd*977., 3., 5.))-.5+1e-3); float air = step(iO.w, 50.); vec4 r = qa(ax, (mod(iO.w, 50.)+.10*air*sin(t*.31+sd*40.))*a); p = qr(iQ, qr(r, p))+iP.xyz+iO.xyz*a+vec3(0., .55*sin(t*.42+sd*31.)*a*air, 0.); n = qr(iQ, qr(r, n)); }`;
export class Hall {
  constructor(k, center) { Object.assign(this, { k, world: k.world, center }); this.low = k.quality === 'low'; this.t = 0; }
  async build() {
    const { scene, world, terrain } = this.k, y0 = this.center.y - .6, yaw = -.42, g0 = this.group = new THREE.Group(); g0.position.set(this.center.x, y0, this.center.z); g0.rotation.y = yaw; scene.add(g0); g0.updateMatrixWorld(true); const X = i => (i - (PAIRS - 1) / 2) * BAY;
    // the hands: arms outside, palms up, fingers towards the middle
    const at = []; for (let i = 0; i < PAIRS; i++) for (const s of [-1, 1]) at.push([X(i), 0, s * 30, s > 0 ? 0 : 180, (i + (s > 0)) % 2 === 0]); const hands = this.hands = await makeHands({ at, height: HAND }); g0.add(hands.group); g0.updateMatrixWorld(true); hands.solids(world); const l0 = g0.worldToLocal(hands.load(0)), l1 = g0.worldToLocal(hands.load(1)); this.pal = [l0.z, l1.z]; const ZB = (Math.abs(l0.z) + Math.abs(l1.z)) / 2;
    // the beams the palms carry; one has slipped and makes a way up
    const beams = [], solid = [], M = (x, y, z, rz = 0, ry = 0, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)), depth = 2 * Math.abs(ZB - W) + 5.4, b1 = block(BAY - .10, 1.25, depth, .16), b2 = block(BAY - .16, .95, depth - 1.0, .12), b3 = block(BAY - .08, 1.05, depth + .7, .2);
    for (let i = -1; i < PAIRS; i++) for (const s of [-1, 1]) { const x = X(i) + BAY / 2, slip = i === 6 && s === 1; if (i === -1 && s === 1) continue; if (slip) { const a = -Math.atan2(HAND - 1.5, 44); beams.push([block(50, 2.2, depth - 1.5, .2), M(X(6) + 25, HAND / 2 + .6, s * ZB, a)]); continue; } for (const [b, y] of [[b1, .62], [b2, 1.72], [b3, 2.72]]) beams.push([b, M(x + (h1(i * 7 + y + s) - .5) * .25, HAND + y, s * ZB + (h1(i * 3 + y * 5 + s) - .5) * .18)]); }
    // ribs across, from beam to beam: a few are gone
    const rib = arch(W - 1.1, 0, 1.7, { point: (RAD - 1.1) / (W - 1.1) * 1.0, seg: this.low ? 20 : 44, depth: 2.3 }), gone = new Set([4, 8]); for (let i = 0; i < PAIRS; i++) if (!gone.has(i)) beams.push([rib, M(X(i), SPRING - .1, 0, 0, Math.PI / 2)]);
    this.stone = stone({ name: 'hall-stone', pale: [.66, .50, .33], dark: [.40, .27, .17], course: 2.1, crack: 7, few: .56, seam: .03, extra: 'float san = smoothstep(.55, .95, s.N.y+.2*n); s.albedo = mix(s.albedo, vec3(.52,.35,.19), san*.8); s.metal *= 1.-san; s.rough = mix(s.rough, .9, san);' }); const bm = surfaceMesh(merge(beams), this.stone, { cull: false }); g0.add(bm); bm.updateMatrixWorld(true); world.solids.add(bm, { albedo: [.5, .36, .22], rough: .85 });
    // the vault
    const P = [], Q = [], O = [], prox = [], loose = this.loose = [], z3 = new THREE.Vector3(), ex = new THREE.Vector3(1, 0, 0), ey = new THREE.Vector3(), ez = new THREE.Vector3(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), inv = g0.matrixWorld.clone().invert(); let id = 0; this.K = [];
    for (let i = 0; i < NU; i++) for (const s of [-1, 1]) for (let j = 0; j < NV; j++) {
      const x = (i - (NU - 1) / 2) * T, a = (j + .5) * T * (LEN / (NV * T)) / RAD, cy = Math.sin(a) * RAD, cz = -OFF + Math.cos(a) * RAD; ez.set(0, Math.sin(a), s * Math.cos(a)); ey.set(0, Math.cos(a), -s * Math.sin(a)); ex.crossVectors(ey, ez); m4.makeBasis(ex, ey, ez); q4.setFromRotationMatrix(m4); const p = [x, SPRING + cy, s * cz], sd = h1(id * 3.1 + 2);
      // where the vault has let go: three wounds and both ragged ends
      const u = i / NU, v = j / NV, w = n2(i * .33 + 4, j * .4 * s + 9 + (s > 0 ? 40 : 0)); let b = .95 * Math.exp(-(((u - .36) / .085) ** 2) - (((s < 0 ? v : 2 - v) - .72) / .42) ** 2) + .9 * Math.exp(-(((u - .74) / .07) ** 2) - (((s > 0 ? v : 2 - v) - .62) / .40) ** 2) + .8 * sm(.10, 0, u) + .9 * sm(.93, 1, u) + (w - .5) * .55; const off = b > .47 && !(j < 1 && b < .9);
      P.push(...p, sd); Q.push(q4.x, q4.y, q4.z, q4.w); let o = [0, 0, 0, 0], kk = 1;
      if (off) { kk = 0; const r = h1(id * 5.3), fell = r < .34; if (fell) { const fx = x + (h1(id + .3) - .5) * 26, fz = s * cz * .7 + (h1(id + .7) - .5) * 30; z3.set(fx, 0, fz).applyMatrix4(g0.matrixWorld); const gy = terrain.heightAt(z3.x, z3.z) - y0; o = [fx - p[0], gy - .1 - p[1] + h1(id * 2.2) * .5, fz - p[2], 50 + 1 + h1(id * 7.7) * 4]; } else { const up = .4 + 2.2 * h1(id * 9.1); o = [(h1(id * 1.9) - .5) * 9, (h1(id * 4.1) - .62) * 13, (h1(id * 6.7) - .5) * 9, 1 + h1(id * 8.3) * 4.5]; o[1] += Math.sin(a) * up * 2; o[2] += s * Math.cos(a) * up * 3; } z3.set(...p).applyMatrix4(g0.matrixWorld); loose.push({ i: id, x: z3.x, z: z3.z, k: 0, v: 0, wait: h1(id * 11.3) * 1.9 }); }
      else for (const [du, dv] of [[-1, -1], [1, 1], [-1, 1], [-1, -1], [1, -1], [1, 1]]) prox.push(p[0] + du * T / 2 * (ex.x > 0 ? 1 : -1), p[1] + ey.y * dv * T / 2 + ez.y * .5, p[2] + ey.z * dv * T / 2 + ez.z * .5);
      O.push(...o); this.K.push(kk, kk); id++;
    }
    const src = tile(this.low), g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const n in src.attributes) g.setAttribute(n, src.attributes[n]); const A = (n, a, s) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), s)); A('iP', P, 4); A('iQ', Q, 4); A('iO', O, 4); A('iK', this.K, 2); g.instanceCount = id; this.att = g.attributes.iK; this.att.setUsage(THREE.DynamicDrawUsage);
    this.surf = makeSurface({
      name: 'hall-tiles', attributes: 'in vec4 iP, iQ, iO; in vec2 iK;', varyings: 'flat vec2 vI', vertexPars: VERT, fragmentPars: BUMP + SEAM,
      vertex: 'vec3 p1 = position, n1 = normal, p0 = position, n0 = normal; fly(p1, n1, iK.x, uTime); fly(p0, n0, iK.y, uTime-uDt); P = (modelMatrix*vec4(p1, 1.)).xyz; PP = (uPrevModel*vec4(p0, 1.)).xyz; N = normalize(mat3(modelMatrix)*n1); vC = vec4(position, iK.x); vI = vec2(iP.w, iP.y);',
      surface: /* glsl */`
        vec3 L = vC.xyz; float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, sd = vI.x, px = length(fwidth(L.xy)); vec3 dq = vWP*.9; float n = fbm(dq*.55, 4), f = textureLod(tNoise2, vWP.xy*.21+vWP.z*.13, 0.).z-.5;
        vec2 q = abs(L.xy);
        bool in_ = L.z < .5, floor_ = in_ && L.z > .19 && L.z < .21, frame = in_ && L.z < .01, lip = in_ && L.z > .10 && L.z < .14; float edge = max(q.x, q.y);
        // glaze: turquoise at the haunches, lapis under the ridge, every tile its own firing
        float hi = saturate((vI.y-${SPRING.toFixed(1)})/${APEX.toFixed(1)}); vec3 gl = mix(vec3(.012,.330,.320), vec3(.018,.050,.330), smoothstep(.15, .85, hi+.28*(hash11(sd*913.)-.5))); gl *= .72+.6*hash11(sd*377.); if (hash11(sd*131.) > .93) gl = vec3(.46,.075,.045); gl *= .85+.5*n;
        // strapwork: gold lines run from point to point of neighbouring stars
        float st = 1e3, so = max(max(q.x, q.y), (q.x+q.y)*.70711), si = min(max(q.x, q.y), (q.x+q.y)*.70711); { vec2 e = vec2(max(q.x, q.y), min(q.x, q.y)); st = min(st, abs(si-1.26)); st = min(st, abs(e.y-.4142*e.x)+max(0., 1.2-length(L.xy))); st = min(st, abs(e.x+e.y*.4142-1.52)); st = min(st, abs((e.x-e.y)*.70711-.60)+max(0., 1.25-si)); } float strap = lineAA(st, .024, px)*float(floor_);
        if (!in_ && L.z > .9){ float o1 = lineAA(abs(si-1.32), .030, px)+lineAA(abs(so-1.86), .025, px)+lineAA(abs(si-1.44), .012, px); strap = saturate(o1); } // the back is only carved
        float rim = lip ? 1. : 0., fr_ = frame ? lineAA(abs(edge-1.90), .020, px)+lineAA(abs(edge-1.96), .010, px) : 0.; bool back = !in_ && L.z > .9; float gold = saturate((back ? strap*.55 : strap)+rim+fr_);
        float glazed = float(floor_)*(1.-gold); float craq = smoothstep(.020, .006, voroEdge(L.xy*2.6+sd*50.).x)*glazed*saturate(.02/px);
        s.albedo = mix(vec3(.50,.36,.22), vec3(.72,.56,.38), saturate(.5+n+f*.6)); s.rough = .82; if (!in_) s.albedo *= .8;
        s.albedo = mix(s.albedo, gl, glazed); s.albedo = mix(s.albedo, vec3(.40,.27,.12), craq*.6); s.rough = mix(s.rough, .16+.10*(n+.5), glazed); if (glazed > .5){ s.model = M_CLEARCOAT; s.param = .35; }
        // dust sleeps on everything until the light comes
        float dust = saturate((.62+.8*n+.5*f)*(1.-.92*al)+.55*smoothstep(.3, .9, s.N.y)); s.albedo = mix(s.albedo, vec3(.47,.32,.18), dust*.85); s.rough = mix(s.rough, .92, dust); if (dust > .5) s.model = M_LIT;
        float gd = gold*(1.-.75*dust); s.albedo = mix(s.albedo, vec3(1.,.72,.33), gd); s.metal = gd; s.rough = mix(s.rough, .22, gd); s.N = bumpN(s.N, vWP, (n*.02-craq*.004+strap*.012)*saturate(.05/px));
        float home = smoothstep(.985, 1., vC.w); s.emissive = gl*glazed*(1.-dust)*al*(.55+.35*sin(uTime*.35+sd*40.)) + vec3(1.,.52,.15)*(gold*(.015+.55*al)+rim*al*1.1+(rim+strap*.5)*7.*fr+rim*4.*(1.-abs(vC.w*2.-1.))*step(.001, vC.w)*(1.-home)); s.ao = in_ ? mix(.62, 1., saturate(L.z*3.)) : 1.;`,
    });
    this.tiles = surfaceMesh(g, this.surf, { cull: false }); g0.add(this.tiles); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(prox, 3)); this.tiles.updateMatrixWorld(true); world.solids.add(this.tiles, { albedo: [.26, .27, .24], rough: .6 }, { proxy: pg }); this.count = id; return this;
  }
  update(dt, t) {
    this.hands.update(dt, t, this.world); let dirty = false; const K = this.K;
    for (const l of this.loose) { const i = l.i * 2; if (l.k >= 1 && K[i + 1] === 1) continue; const life = this.world.lifeAt(l.x, l.z); if (life > .5) l.wait -= dt; if (l.wait < 0) { l.v = Math.min(l.v + dt * .55, .55); l.k = Math.min(1, l.k + dt * Math.max(.06, l.v)); } const e = l.k < 1 ? l.k * l.k * (3 - 2 * l.k) : 1; if (e !== K[i] || K[i + 1] !== K[i]) { K[i + 1] = K[i]; K[i] = e; dirty = true; } }
    if (dirty) { this.att.array.set(K); this.att.needsUpdate = true; }
  }
  dispose() { this.hands.dispose(); this.stone.dispose(); this.surf.dispose(); }
}
