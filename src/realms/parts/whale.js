// The night whale. A piece of the night that got loose: a hundred metres of dark water with stars in it, swimming through somebody's morning.
// It follows a closed road through the sky that dips once into the lake. Its body bends along that road, its back carries whoever dares to stand on it, and behind it hangs the dust of the stars it lost.
import * as THREE from 'three';
import { makeSurface, surfaceMesh, makeFX } from '../../core/surface.js';
import { rng } from '../../kit/geo.js';

const f = x => (x < 0 ? `(${(+x).toFixed(5)})` : (+x).toFixed(5)), v3 = a => `vec3(${a.map(f)})`, mod = (a, n) => ((a % n) + n) % n, PN = 512;
/** the body in body lengths, nose 0 to tail 1: [s, height above the axis, depth below it, half width] */
const BODY = [[0, .004, .006, .006], [.012, .013, .017, .020], [.04, .023, .034, .039], [.08, .033, .053, .058], [.14, .046, .074, .077], [.21, .060, .092, .091], [.29, .069, .101, .098], [.38, .072, .097, .098], [.48, .069, .083, .089], [.58, .060, .064, .073], [.68, .048, .047, .054], [.77, .037, .034, .036], [.85, .028, .026, .022], [.92, .021, .020, .013], [.97, .014, .013, .010], [1.0, .004, .004, .004]];
const body = s => { let i = 0; while (i < BODY.length - 2 && BODY[i + 1][0] < s) i++; const P = k => BODY[Math.min(BODY.length - 1, Math.max(0, k))], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), t = Math.min(1, Math.max(0, (s - b[0]) / (c[0] - b[0]))); return [1, 2, 3].map(k => { const m1 = (c[k] - a[k]) / Math.max(c[0] - a[0], 1e-4) * (c[0] - b[0]), m2 = (d[k] - b[k]) / Math.max(d[0] - b[0], 1e-4) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t; return Math.max(.001, (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m2); }); };

/** skin first, then two long arms and the fluke. position = (s, y, z) in body lengths, uv = (angle or chord, s), aW = (how far out on an arm, part: 0 body 1 arm 2 fluke) */
function shape() {
  const P = [], U = [], W = [], I = []; const grid = (nu, nv, at) => { const o = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, u, w] = at(i / nu, j / nv); P.push(...p); U.push(...u); W.push(...w); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } };
  grid(48, 84, (u, v) => { const s = v < .2 ? v * v * 2.2 + v * .06 : .1 + (v - .2) * 1.125, [t, d, w] = body(s), a = u * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), k = Math.abs(q) ** .92 * Math.sign(q), fin = .026 * Math.max(0, 1 - ((s - .665) / .052) ** 2) ** 1.2 * Math.max(0, q) ** 40 * (s < .665 ? 1 : 1), y = (q > 0 ? t : d) * k + fin; return [[s + fin * 1.1, y - .012 * Math.sin(Math.min(1, s / .5) * Math.PI), w * Math.abs(c) ** .94 * Math.sign(c)], [u, s], [0, 0]]; });
  for (const z of [1, -1]) { // arms: a third of the body, knobbed in front
    grid(20, 30, (u, v) => { const t = v * .999, a = u * Math.PI * 2 * z, c0 = .066 * (1 - .30 * t) * (1 - t ** 7) ** .5 + .002, knob = .0045 * Math.abs(Math.sin(t * 19)) * (1 - t), le = .235 + .20 * t + .055 * t * t - knob, x = (1 - Math.cos(a)) / 2, th = (.0125 * (1 - t * .8)) * Math.sin(a) * (1 - x) ** .45; return [[le + (c0 + knob) * x, -.040 - .115 * t + th - .02 * t * t, z * (.066 + .262 * t - .035 * t * t)], [x, t], [t + .001, 1]]; });
    grid(18, 22, (u, v) => { const t = v * .999, a = u * Math.PI * 2 * z, le = .945 + .092 * t ** 1.3, te = 1.012 + .040 * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) + .052 * t ** 2.4 - .012 * Math.max(0, 1 - t * 9), c0 = Math.max(te - le, .001) * (1 - t ** 9), x = (1 - Math.cos(a)) / 2, th = .0085 * (1 - t * .85) * Math.sin(a) * (1 - x) ** .4; return [[le + c0 * x, th + .010 * t * t, z * (.004 + .168 * t)], [x, t], [t + .001, 2]]; });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i <= 84; i++) { const a = i * 49, b = a + 48, n = [0, 1, 2].map(k => N.array[a * 3 + k] + N.array[b * 3 + k]), l = Math.hypot(...n) || 1; for (const q of [a, b]) for (let k = 0; k < 3; k++) N.array[q * 3 + k] = n[k] / l; } // close the seam of the skin
  for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; // s runs from nose to tail, the world the other way: what the winding calls inside is outside
  return g;
}

const ROAD = L => /* glsl */`
  uniform sampler2D tRoad; uniform vec4 uWhale; // metres along the road now, a frame ago · size · beat of the tail
  vec3 road(float u){ float x = mod(u, ${f(L)})/${f(L)}*${PN}., i = floor(x); return mix(texelFetch(tRoad, ivec2(int(i)%${PN}, 0), 0).xyz, texelFetch(tRoad, ivec2((int(i)+1)%${PN}, 0), 0).xyz, x-i); }
  // the frame of the body where it stands on the road: x forward, y up, z right; it leans into its turns
  mat3 stance(float u, out vec3 c){ float d = uWhale.z*.07; vec3 a = road(u-d), b = road(u+d), m = road(u); c = (a+b+m*2.)*.25; vec3 t = normalize(b-a), r = normalize(cross(t, vec3(0.,1.,0.))); float lean = clamp(dot(normalize(road(u+d*2.5)-m)-normalize(m-road(u-d*2.5)), r)*1.3, -.6, .6); vec3 q = cross(r, t); return mat3(t, q*cos(lean)+r*sin(lean), r*cos(lean)-q*sin(lean)); }
  float stroke(float s, float ph){ return .038*pow(max(s, 0.), 1.7)*sin(TAU*(ph-s*.92))+.006*sin(TAU*(ph-.15)); }
  vec3 swim(vec3 l, vec2 w, float u0, float ph, out mat3 M){ vec3 c; M = stance(u0-l.x*uWhale.z, c); if (w.y > .5 && w.y < 1.5){ float k = w.x*w.x*(1.4-.4*w.x); l.y += (.070*sin(TAU*(ph*.5+.1-w.x*.10))+.018)*k; l.x += .030*k*cos(TAU*(ph*.5-.05)); l.z *= 1.-.05*k; } l.y += stroke(l.x, ph); return c+M*vec3(0., l.y, l.z)*uWhale.z; }`;

export class Whale {
  /** road: control points of a closed loop, metres, in the order it swims. hue, hue2: the light on its edges and in its songs. pearl: a living stone instead of a night */
  constructor({ scene, fx, engine, world, audio, road, size = 104, speed = 11.5, hue = [.30, .62, 1], hue2 = [1, .66, .28], from = null, pearl = false }) {
    const C = new THREE.CatmullRomCurve3(road.map(p => new THREE.Vector3(...p)), true, 'centripetal'); C.arcLengthDivisions = 1200; const L = this.L = C.getLength(), D = this.D = new Float32Array(PN * 4); for (let i = 0; i < PN; i++) { const p = C.getPointAt(i / PN); D.set([p.x, p.y, p.z, 1], i * 4); }
    const tex = this.tex = new THREE.DataTexture(D, PN, 1, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; Object.assign(this, { world, audio, size, speed, head: from ? (() => { let b = 0, m = 1e9; for (let i = 0; i < PN; i++) { const d = Math.hypot(D[i * 4] - from[0], D[i * 4 + 1] - from[1], D[i * 4 + 2] - from[2]); if (d < m) { m = d; b = i; } } return b / PN * L; })() : 0, t: 0, next: 6, pos: new THREE.Vector3(), out: { y: 0, normal: new THREE.Vector3(0, 1, 0), vel: new THREE.Vector3() }, fx });
    const u = this.u = { tRoad: { value: tex }, uWhale: { value: new THREE.Vector4(0, 0, size, 0) }, uSong: { value: 0 } }, beat = this.beat = .145;
    this.surf = makeSurface({ name: 'whale' + (pearl ? '-pearl' : ''), attributes: 'in vec2 aW;', varyings: 'vec3 vL; vec3 vT; vec3 vR; vec2 vW', uniforms: u, defines: pearl ? { PEARL: 1 } : {}, vertexPars: ROAD(L), vertex: /* glsl */`mat3 M, M2; vec3 l = position; P = swim(l, aW, uWhale.x, uWhale.w, M); N = normalize(M*vec3(-normal.x, normal.y, normal.z)); vL = vec3(-l.x, l.y, l.z); vT = M[0]; vR = M[2]; vW = aW;
      #ifdef SHADOW_PASS
      PP = P;
      #else
      PP = swim(l, aW, uWhale.y, uWhale.w-uDt*${f(beat)}, M2);
      #endif`, fragmentPars: 'uniform float uSong;', surface: /* glsl */`
        float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, NV = saturate(dot(s.N, V)), px = max(length(fwidth(vL)), 1e-5), body = 1.-step(.5, vW.y), S = body > .5 ? vUV.y : .28+vUV.y*.3, a = vUV.x*TAU; vec3 H = ${v3(hue)}, H2 = ${v3(hue2)};
        vec3 rd = vec3(-dot(V, vT), -dot(V, cross(vR, vT)), -dot(V, vR)); float song = uSong*exp(-sq((S-fract(uTime*.21)*1.7+.3)*7.))+.25*uAudio.y*exp(-sq((S-fract(uTime*.13)*1.6+.25)*5.));
        float n = fbm(vL*7.+3., 4)+.5, belly = smoothstep(-.10, -.55, sin(a))*body, gr = abs(fract(a*7.2)-.5), groove = belly*smoothstep(.50, .44, S)*smoothstep(.05, .14, S)*smoothstep(.42-px*60., .5, gr)*saturate(1.6-px*260.);
        #ifdef PEARL
        s.albedo = mix(vec3(.80,.76,.72), vec3(.62,.64,.70), n)*(1.-.5*groove); s.rough = .30+.2*n; s.model = M_SSS; s.param = .5; s.param2 = .5; s.emissive = H2*(groove*.25+song*.35)*al+H*pow5(1.-NV)*.25;
        #else
        // looking in: four sheets of stars, one behind the other, and the mist they were made from
        vec3 st = vec3(0); float slant = 1./max(NV, .30), crowd = smoothstep(-.22, .30, fbm(vL*vec3(6., 11., 11.)+9., 3));
        for (int i = 0; i < 4; i++){ float fi = float(i), F = 38.+15.*fi; vec3 q = vL+rd*(.006+.022*fi)*slant, c = q*F+fi*17., id = floor(c), g = fract(c)-.5, h = hash33(id); vec3 o_ = g-(h-.5)*.40; float d = length(o_-rd*dot(o_, rd)), w = max(.012+.034*h.x*h.x*h.x, px*F*.75), k = step(mix(.90, .50, crowd), h.y)*(exp(-sq(d/w))+.06*exp(-d/w*.6))*min(sq(.05/w), 6.)*smoothstep(.5, .34, max3(abs(g))); st += mix(vec3(.72,.85,1.), mix(H, H2, h.z), .45)*k*(.28+4.2*pow(h.x, 6.))*(.75+.25*sin(uTime*(1.+2.*h.z)+h.x*40.))*(1.-.13*fi); }
        vec3 q = vL+rd*.05*slant; float m = fbm(q*9.+vec3(uTime*.02,0.,0.), 4)+.5, m2 = fbm(q*21.+m*2., 3)+.5; vec3 mist = mix(H*vec3(.55,.40,.95), H2*vec3(1.,.75,.8), smoothstep(.50, .78, m2))*sq(smoothstep(.46, .90, m))*(.10+.55*smoothstep(.35, .0, abs(vL.y+.004)*9.));
        vec2 ce = voroEdge(vec2(a*2.3, S*17.)+body*3.); float line = smoothstep(.030+px*8., .004, ce.x)*(.05+2.2*song)*body*saturate(1.3-px*150.);
        // not lit like a thing, for it is not one: only a wet gleam on its back tells you it is there
        vec3 Hv = normalize(uSunDir+V); s.model = M_UNLIT; s.param = .82; s.albedo = vec3(0.); s.emissive = uSunColor*(pow(saturate(dot(s.N, Hv)), 70.)*.10+.010*saturate(dot(s.N, uSunDir)+.2)*(.3+n))+vec3(.0016,.0022,.0085)*(1.+1.5*saturate(s.N.y))+(st*8.+mist*.80)*(.25+.75*al)+H*(line+groove*(.05+1.2*song))+mix(H, vec3(1.), .25)*(pow(1.-NV, 9.)*(.05+.13*al)+pow5(1.-NV)*.55*song)+H2*fr*2.;
        #endif
        // the eye, and the line of the mouth that runs to it
        if (body > .5){ float side = cos(a) > 0. ? a : PI-a; side = atan(sin(side), cos(side)); vec2 e = vec2((S-.205)*1.0, (side+.32)*.090); float r = length(e); float ring = exp(-sq((r-.0062)/.0012))+exp(-sq(r/.0028))*1.6; s.emissive += H2*ring*(.6+1.5*song); float mo = side+.10+.24*sq(S/.205)+.03*sin(S*38.); s.emissive += H*exp(-sq(mo*.09/(.0011+px*.7)))*smoothstep(.20, .16, S)*smoothstep(.0, .03, S)*.35; }
        s.emissive += mix(H, vec3(1.), .3)*exp(-abs(vWP.y-uWaterY)*2.2)*step(uWaterY-.2, vWP.y)*.7;` });
    this.mesh = surfaceMesh(shape(), this.surf, { shadow: true, cull: false, dynamic: true, name: 'whale' }); scene.add(this.mesh);
    // the dust it leaves: every grain waits where the tail passed, and slowly forgets the place
    const n = Math.round(1500 * (engine.quality.particles || 1)), R = rng(77), A = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) A[i] = R(); const q = new THREE.PlaneGeometry(2, 2), g = this.dg = new THREE.InstancedBufferGeometry(); g.index = q.index; for (const k in q.attributes) g.setAttribute(k, q.attributes[k]); g.setAttribute('iD', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    this.dust = makeFX({ name: 'whale-dust', uniforms: u, attributes: 'in vec4 iD;', varyings: 'vec2 vQ; float vA; float vK', vertexPars: ROAD(L), vertex: /* glsl */`float D = ${f(size * 4.4)}, o_ = iD.x*D, u0 = floor((uWhale.x-o_)/D)*D+o_, back = (uWhale.x-u0)/uWhale.z; float k = smoothstep(.25+.5*iD.y, .55+.5*iD.y, back)*smoothstep(4.4, 1.6, back); vec3 c; mat3 M = stance(u0, c); float an = iD.y*TAU, rr = uWhale.z*(.030+.075*iD.z+.022*back*iD.w); c += M*vec3(0., sin(an)*rr, cos(an)*rr*1.25)+vec3(uWind.x, -.12, uWind.y)*back*1.2+.8*vec3(sin(uTime*.31+iD.w*30.), sin(uTime*.23+iD.z*40.), cos(uTime*.27+iD.y*50.));
      float d = distance(uCam, c), px = d*uProjInfo.y*2.*uRes.w, sz = max(.05+.17*pow(iD.w, 6.), px*.9), tw = .55+.45*sin(uTime*(1.5+3.*iD.z)+iD.w*60.); vA = k*tw*min(1., sq(.10/sz)*3.+.10)*step(uWaterY-.3, c.y); vQ = position.xy; vK = iD.z; P = vA < .004 ? vec3(0., -1e4, 0.) : c+(uCamRight*position.x+uCamUp*position.y)*sz;`,
      fragment: `float r = dot(vQ, vQ); float a = exp(-r*4.5)*(1.-r)*vA; if (a < .002) discard; o = vec4(mix(${v3(hue)}, ${v3(hue2)}, smoothstep(.55, .75, vK))*a*3.2, 0.);` }); const dm = this.dm = new THREE.Mesh(g, this.dust); dm.frustumCulled = false; dm.name = 'whale-dust'; fx.add(dm);
    this.mover = { ground: (x, z, y) => this.ground(x, z, y) }; world.movers.push(this.mover); this.update(0, 0);
  }
  /** a point of the road, metres along it */
  at(u, o = new THREE.Vector3()) { const D = this.D, x = mod(u, this.L) / this.L * PN, i = Math.floor(x) % PN, j = (i + 1) % PN, k = x - Math.floor(x); return o.set(D[i * 4] + (D[j * 4] - D[i * 4]) * k, D[i * 4 + 1] + (D[j * 4 + 1] - D[i * 4 + 1]) * k, D[i * 4 + 2] + (D[j * 4 + 2] - D[i * 4 + 2]) * k); }
  stroke(s, ph) { return .038 * Math.max(s, 0) ** 1.7 * Math.sin(6.28318 * (ph - s * .92)) + .006 * Math.sin(6.28318 * (ph - .15)); }
  /** its back under (x, z), seen from height y */
  ground(x, z, y) {
    const S = this.size; if (Math.hypot(x - this.pos.x, z - this.pos.z) > S * .75) return null; const a = this.a || (this.a = new THREE.Vector3()), b = this.b || (this.b = new THREE.Vector3()); let best = 1e9, bs = 0, bl = 0, by = 0, tx = 0, ty = 0, tz = 0;
    for (let i = 0; i < 22; i++) { const s0 = i / 22 * .93, s1 = (i + 1) / 22 * .93; this.at(this.head - s0 * S, a); this.at(this.head - s1 * S, b); const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz || 1, k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / q)), ex = x - a.x - dx * k, ez = z - a.z - dz * k, d = Math.hypot(ex, ez); if (d < best) { best = d; bs = s0 + (s1 - s0) * k; by = a.y + (b.y - a.y) * k; const l = a.distanceTo(b) || 1; tx = -(b.x - a.x) / l; ty = -(b.y - a.y) / l; tz = -(b.z - a.z) / l; } }
    const [t, , w] = body(bs), W = w * S; if (best > W * .94) return null; const q = best / W, up = Math.sqrt(Math.max(0, 1 - ty * ty)), o = this.out, rise = (this.stroke(bs, this.ph) - this.stroke(bs, this.ph - .02 * this.beat)) / .02 * S; void bl;
    o.y = by + (t * Math.sqrt(1 - q * q) + this.stroke(bs, this.ph) - .012 * Math.sin(Math.min(1, bs / .5) * Math.PI)) * S / Math.max(up, .5); if (o.y < y - 14) return null; o.normal.set(-tx * ty, up, -tz * ty).normalize(); o.vel.set(tx * this.speed, ty * this.speed + rise, tz * this.speed); return o;
  }
  update(dt, t) {
    this.t = t; const v = this.u.uWhale.value; v.y = v.x; this.head += dt * this.speed; if (this.head > this.L * 4096) this.head -= this.L * 4096; v.x = this.head; if (!dt) v.y = v.x; this.ph = t * this.beat; v.w = this.ph; this.at(this.head - this.size * .45, this.pos); this.head3 = this.at(this.head, this.head3);
    const s = this.u.uSong; s.value *= Math.exp(-dt * .28); if (dt > 0 && t > this.next && this.world.lifeAt(this.pos.x, this.pos.z) > .5) { this.next = t + 26 + 14 * Math.sin(t * 7.1); s.value = 1; this.audio?.play?.('whale', { pos: this.head3 }); }
  }
  /** somebody sings to it: it sings back, if it is near enough to hear */
  answer(p) { if (p.distanceTo(this.pos) < 420) this.next = Math.min(this.next, this.t + 1.6); }
  dispose() { this.surf.dispose(); this.dust.dispose(); this.tex.dispose(); const i = this.world.movers.indexOf(this.mover); if (i >= 0) this.world.movers.splice(i, 1); }
}
