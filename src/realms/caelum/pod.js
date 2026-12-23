// Three stones hang over the sea of clouds, moss on their backs; once, somebody built a chapel on the largest. The first bell that reaches them wakes only the small one.
// It swims round its mother, and sings, and waits. Then the great wave comes.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../../core/surface.js';
import { rng } from '../../kit/geo.js';
import { Whale, body, ROAD } from '../parts/whale.js';
import { arch, block, column, merge, stone } from '../parts/stone.js';

const { sin, cos, hypot, min, max, sqrt, PI } = Math, E = new THREE.Euler(), Q = new THREE.Quaternion(), at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)).clone(), new THREE.Vector3(s, s, s));
const NOSE = [104, -18, -424], HEAD = [.93, .07, -.36], SEAT = .335;
/** where they like to pass, once they swim: over the broken road, down into the clouds, up along the garden, round the pearl, past the stair */
const WAY = [[330, 40, -640], [214, 128, -900], [30, 168, -1040], [-190, 128, -930], [-236, 66, -760], [-150, 30, -540], [-20, 42, -330], [6, 52, -90], [30, 58, 90], [190, 20, 190], [330, -96, 90], [430, -128, -90], [420, -40, -300], [410, 70, -470]];

/** tall grass and flowers that stay on a swimming back. A = place on the skin in body lengths, height · B = chance */
function garden(w, { from = .17, to = .60, count = 6000, half = .62, flowers = false }) {
  const R = rng(w.size * 7 + (flowers ? 3 : 0) | 0), A = [], B = [], g = new THREE.InstancedBufferGeometry(); for (let i = 0; i < count; i++) { const s = from + (to - from) * R(), [t, , W] = body(s), q = (R() + R() - 1) * half, edge = min(1, min(s - from, to - s) / .06 + .15) * (1 - Math.abs(q / half) ** 3 * .7); A.push(s, t * sqrt(1 - q * q) - .012 * sin(min(1, s / .5) * PI), q * W, edge); B.push(R(), R(), R(), R()); }
  // a blade of four joints, and on top the four petals that only flowers unfold (z = 1)
  const P = [], I = []; for (let j = 0; j <= 4; j++) for (const x of [-1, 1]) P.push(x * (1 - (j / 4) ** 2 * .96), j / 4, 0); for (let j = 0; j < 4; j++) { const a = j * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } if (flowers) { const o = P.length / 3; P.push(0, 0, 1); for (let i = 0; i < 5; i++) for (const [q, r] of [[-.5, .38], [-.27, .86], [0, 1], [.27, .86]]) { const a = (i + q) / 5 * PI * 2; P.push(cos(a) * r, sin(a) * r, 1); } for (let i = 0; i < 20; i++) I.push(o, o + 1 + i, o + 1 + (i + 1) % 20); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map(() => 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = count;
  const surf = makeSurface({ name: 'back-garden' + (flowers ? '-flowers' : ''), doubleSided: true, shadow: false, mirror: false, uniforms: w.u, attributes: 'in vec4 iA; in vec4 iB;', varyings: 'vec3 vK; vec2 vZ', vertexPars: ROAD + /* glsl */`
    const float uFl = ${flowers ? '1.' : '0.'};
    vec3 stalk(vec3 b, mat3 M, float k, float h, float t, float run){ float g = sin(t*(1.6+iB.z*1.4)+iA.x*70.+iB.y*4.)*.5+.5; return b+normalize(M[1]+vec3(0.,.25,0.))*k*h*(1.-.12*k)-M[0]*k*k*h*(.10+.42*run*(.55+.7*g))+M[2]*k*k*h*(iB.w-.5)*.6; }`, vertex: /* glsl */`
    mat3 M, M2; vec3 b = swim(iA.xyz, vec2(0.), uWhale.x, uWhale.w, M), b2 = swim(iA.xyz, vec2(0.), uWhale.y, uWhale.w-uBeatW, M2); float al = max(lifeAt(b), uWake), fl = uFl, z = distance(b, uCam), near = smoothstep(420., 120., z)*step(iB.z, mix(1., .30, smoothstep(40., 260., z))), h = iA.w*(.34+.75*iB.y*iB.y+.45*fl)*mix(.55, 1., al)*near, an = iB.y*TAU*3.; vec3 sd = normalize(M[0]*cos(an)+M[2]*sin(an));
    if (position.z > .5){ float r = .15*(.55+.7*iB.w*iB.w)*al*max(1., z*.012)*near; vec3 u = sd, v = normalize(cross(M[1], sd)*.8+M[1]*.5); vec3 c = stalk(b, M, 1., h, uTime, uWake); float cup = dot(position.xy, position.xy)*(.35+.3*iB.x); P = c+(u*position.x+v*position.y+M[1]*cup)*r; PP = stalk(b2, M2, 1., h, uTime-uDt, uWake)+(u*position.x+v*position.y+M2[1]*cup)*r; N = normalize(cross(u, v)-(u*position.x+v*position.y)*.7); vK = vec3(1., length(position.xy), iB.w); }
    else { float w_ = max(.018+.022*iB.w, z*uProjInfo.y*uRes.w*1.3); P = stalk(b, M, position.y, h, uTime, uWake)+sd*position.x*w_; PP = stalk(b2, M2, position.y, h, uTime-uDt, uWake)+sd*position.x*w_; N = normalize(M[1]*.8+cross(sd, M[1])*.6); vK = vec3(0., position.y, iB.w); }
    vC = vec4(iB.xyz, al); vZ = vec2(near, 0.);`, surface: /* glsl */`
    if (vZ.x < .01) discard; float al = vC.w, fr = frontAt(vWP)*uWaveGlow; vec3 dry = mix(vec3(.26,.25,.20), vec3(.46,.43,.34), vK.y), live = mix(vec3(.05,.15,.06), vec3(.36,.48,.17), vK.y)*(.8+.5*vC.z); vec3 c = mix(dry, live, al); if (vK.x > .5){ vec3 f = vK.z < .45 ? vec3(.94,.33,.26) : vK.z < .8 ? vec3(.98,.88,.76) : vec3(1.,.66,.22); c = mix(vec3(.95,.62,.14), f*mix(.72, 1.05, smoothstep(.2, .9, vK.y)), smoothstep(.17, .24, vK.y))*mix(.35, 1., al); }
    s.albedo = c; s.rough = .8; s.model = M_FOLIAGE; s.param = .7; s.ao = mix(.45, 1., vK.x > .5 ? 1. : vK.y); s.emissive = c*fr*3.;` });
  const m = surfaceMesh(g, surf, { cull: false, shadow: false, mirror: false, dynamic: true, name: 'back-garden' }); return { mesh: m, surf };
}
export class Pod {
  constructor(k, { isles, pearl, stair }) {
    const { scene, world, engine, wind } = k, q = engine.quality, low = q.id === 'low', balls = [...isles.map(I => [I.x, I.y - I.depth * .35, I.z, max(I.R * 1.2, I.depth * .75)]), [pearl.x, 40, pearl.z, 128]]; this.world = world; this.engine = engine;
    const posts = [[stair.x, stair.z, 118, 250], [0, 6, 34, 46]], avoid = (p, W, d) => { for (const [x, y, z, r] of balls) { const X = x - p.x, Y = y - p.y, Z = z - p.z, on = X * d.x + Y * d.y + Z * d.z; if (on < -r || on > 230) continue; const ox = X - d.x * on, oy = Y - d.y * on, oz = Z - d.z * on, l = hypot(ox, oy, oz) || 1, R = r + 30; if (l > R) continue; const f = (1 - l / R) * min(1, 140 / max(on, 20)) * 2 / l; W.x -= ox * f; W.y -= oy * f * .7; W.z -= oz * f; } };
    const all = { ...k, pearl: true, still: true, posts, avoid, low: -62, hears: 760, hue: [.55, .72, 1], hue2: [1, .62, .26] };
    this.mother = new Whale({ ...all, size: 132, speed: 13, from: NOSE, dir: HEAD, way: null, mind: w => { this.i = ((this.i ?? -1) + 1) % WAY.length; w.go(WAY[this.i], { reach: 60 }); } });
    this.aunt = new Whale({ ...all, size: 94, speed: 13, lead: { whale: this.mother, back: 58, side: -86, up: 27 } });
    let n = 0; this.calf = new Whale({ ...all, size: 40, speed: 12, from: [58, -44, -352], dir: [.96, .10, -.26], mind: w => { // round its mother, close to her eye, and round again
      const m = this.mother, c = m.at(m.head - m.size * .38, w.a), a = n++ * .95; w.go([c.x + 74 * cos(a), c.y + 6 + 26 * sin(a * .7), c.z + 58 * sin(a)], { reach: 24, pace: 11 + 5 * (n % 3 === 0), steep: .6, tight: .8 }); } });
    this.all = [this.mother, this.aunt, this.calf]; this.call = world.on('call', p => { this.mother.answer(p); this.calf.answer(p); });
    let bell = false; this.offs = [this.call, world.on('bell', () => { if (!bell) { bell = true; this.stir = 2.5; } }), world.on('rouse', w => { if (w === this.mother) this.calf.lead = { whale: this.mother, back: 40, side: 42, up: -5 }; })];
    // the great ones sleep on until the great wave: no small bell can lift them
    for (const w of [this.mother, this.aunt]) w.ready = () => world.story.state === 'wave' || world.story.state === 'alive';
    this.gardens = [garden(this.mother, { count: low ? 1500 : 9500 }), garden(this.mother, { count: low ? 260 : 1500, flowers: true, half: .56 }), garden(this.aunt, { count: low ? 700 : 3600, from: .2, to: .52 }), garden(this.aunt, { count: low ? 100 : 500, from: .22, to: .5, flowers: true })]; for (const g of this.gardens) scene.add(g.mesh);
    // the chapel: two arches over the spine, what is left of a wall, and a lamp that somebody still lights
    this.stone = stone({ name: 'chapel', pale: [.72, .67, .60], dark: [.44, .39, .35], course: .62, crack: 2.4, seam: .03, few: .5, moss: [.10, .16, .06], own: true });
    const A = arch(2.6, 3.9, .62, { point: 1.45, seg: 26, depth: .95 }), A2 = arch(1.15, 2.2, .34, { point: 1.45, seg: 16, depth: .55 }), C = column(.36, 4.4, { seg: 40, flutes: 12 }), B = column(.36, 4.4, { seg: 40, flutes: 12, broken: .55, seed: 5 }), T = [], put = (g, ...m) => T.push([g, at(...m)]);
    for (const x of [-4.4, 4.4]) { put(A, x, 0, 0, 0, PI / 2); for (const z of [-3.3, 3.3]) put(block(1.6, 1.5, 1.7, .08), x, .2, z); } for (const [x, z, b] of [[-1.5, -3.3, 0], [1.5, -3.3, 0], [-1.5, 3.3, 1], [1.5, 3.3, 0]]) { put(b ? B : C, x, .6, z); put(block(1.1, .5, 1.1, .06), x, .5, z); }
    put(block(9.6, .5, .95, .07), 0, 5.25, -3.3, 0, 0, .004); put(block(4.2, .5, .95, .07), 2.7, 5.25, 3.3, 0, 0, -.01); put(block(11.4, 1.3, 7.8, .12), 0, -.75, 0); put(block(13.4, .9, 9.2, .12), 0, -1.15, 0); put(block(1.5, .55, .9, .07), -6.9, .1, 2.9, .2, .7, .1); put(block(1.1, .5, .8, .07), -7.9, -.1, -1.8, 0, 1.9, .16); put(A2, 0, 5.4, -3.3, 0, 0, 0, .62);
    put(new THREE.CylinderGeometry(.62, .78, 1.05, 32), 0, .42, 0); put(new THREE.CylinderGeometry(.98, .86, .16, 40), 0, 1.0, 0); // an altar the size of a table for one
    this.chapel = surfaceMesh(merge(T), this.stone, { dynamic: true, mirror: false, name: 'chapel' }); this.flameS = makeSurface({ name: 'chapel-lamp', shadow: false, mirror: false, vertex: 'vC = vec4(position, 0.);', surface: 'vec3 q = vC.xyz; float a = atan(q.z, q.x), rib = smoothstep(.10, .02, abs(fract(a/TAU*6.)-.5)*.32); float cap = step(.30, abs(q.y)); float f = .82+.18*sin(uTime*7.+sin(uTime*3.1)*2.); s.albedo = mix(vec3(.9,.6,.3), vec3(.25,.17,.07), max(rib, cap)); s.metal = max(rib, cap); s.rough = .35; s.emissive = vec3(1.,.50,.16)*(1.-max(rib, cap))*9.*f;' });
    this.lamp = surfaceMesh(new THREE.CylinderGeometry(.24, .30, .72, 6, 5), this.flameS, { dynamic: true, shadow: false, mirror: false }); for (const m of [this.chapel, this.lamp]) { m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); }
    this.light = { pos: new THREE.Vector3(), color: new THREE.Color(1, .56, .22), radius: 26, intensity: 5 }; engine.lights.push(this.light); this.M = new THREE.Matrix4(); this.hang = at(0, 4.5, 0); this.update(0, 0);
  }
  /** its breath carries whoever sang up to its back */
  updraft(p) { let u = 0; for (const w of this.all) u = max(u, w.lift(p)); return u; }
  /** the film may put them where it needs them */
  gather(p, d, v) { const m = this.mother; m.asleep = false; m.wake = 1; m.shake = 0; m.place(p, d); m.v = v; this.i = 1; m.go(WAY[2], { reach: 70, pace: v }); this.calf.lead ||= { whale: m, back: 40, side: 42, up: -5 }; for (const w of [this.aunt, this.calf]) { w.asleep = false; w.wake = 1; w.shake = 0; w.beside(0, w.a); w.place(w.a.toArray(), d); w.v = v; } }
  update(dt, t) { if (this.stir > 0 && (this.stir -= dt) <= 0 && this.calf.asleep) this.calf.rouse(); for (const w of this.all) w.update(dt, t); const M = this.mother.seat(SEAT, this.M, .5), c = this.chapel, l = this.lamp; c.matrix.copy(M); c.matrixWorldNeedsUpdate = true; l.matrix.copy(M).multiply(this.hang); l.matrixWorldNeedsUpdate = true; this.light.pos.setFromMatrixPosition(l.matrix); this.light.intensity = 4.2 + .7 * sin(t * 7 + sin(t * 3.1) * 2); }
  dispose() { this.offs.forEach(f => f?.()); for (const w of this.all) w.dispose(); for (const g of this.gardens) g.surf.dispose(); this.stone.dispose(); this.flameS.dispose(); const L = this.engine.lights, i = L.indexOf(this.light); if (i >= 0) L.splice(i, 1); }
}
