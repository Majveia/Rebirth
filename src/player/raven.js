// The raven. It has its own wings: a small flight model steers it towards a place beside the hero, it banks, flaps, glides, overtakes and falls back, and is never on a rail.
// It lands on the left forearm when that is held out (else on the ground beside them, or on the shoulder), hops, turns its head in jerks, looks at the hero and at the world; it leaves when they run and circles up at a call.
//   update(dt, a, e, energy, show, player)   present(fresh)   guide(v | null): flies ahead towards v, waits there, comes back at null   perched, p (Vector3, where it is)
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { B, ARM, cross, dot, unit } from './skeleton.js';
import { clamp, mix, ss, add, sub, mix3, qrot, qmul, qaxis, qmix } from './anim.js';
import { hero, HERO, VPARS } from './body.js';
import { frame, rng } from './sword.js';
import { SUNSEEN } from './hair.js';

const { sin, cos, sqrt, hypot, min, max, abs, floor, exp, atan2, PI } = Math, TAU = PI * 2, SIZE = 1.14, NF = 19;
const NECK = [0, .034, -.128], TAIL = [0, .010, .165], JAW = [0, .0455, -.205], DOWN = [0, -1, 0], UP = [0, 1, 0];
/** turn that looks along f with u above. The bird flies towards −Z */
const look = (f, u) => { const Z = [-f[0], -f[1], -f[2]]; let X = cross(u, Z); const l = hypot(...X); X = l > 1e-3 ? X.map(v => v / l) : [1, 0, 0]; return frame(X, cross(Z, X)); };

function plumage(q) {
  const low = q === 'low', P = [], N = [], U = [], A = [], E = [], T = [], r = rng(31), n = () => P.length / 3, put = (p, m, u, a, e) => { P.push(...p); N.push(...m); U.push(...u); A.push(...a); E.push(...e); };
  const grid = (o, w, h) => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) { const a = o + i * (w + 1) + j, b = a + w + 1; T.push(a, b, a + 1, a + 1, b, b + 1); } };
  // ---- body, neck, head and the long curved beak: z, y, half width, half height, how much of it is head
  const R = [[.200, .013, .004, .003, 0], [.175, .010, .020, .013, 0], [.140, .006, .032, .025, 0], [.095, .001, .046, .042, 0], [.045, -.003, .058, .056, 0], [-.010, -.002, .064, .064, 0], [-.060, .008, .059, .061, 0], [-.098, .021, .049, .052, .06], [-.128, .034, .0385, .042, .35], [-.150, .045, .0325, .036, .75], [-.170, .0525, .0318, .0338, 1], [-.187, .0552, .0295, .0308, 1], [-.201, .0545, .0240, .0252, 1], [-.2105, .0528, .0172, .0200, 1], [-.217, .0515, .0128, .0166, 1], [-.234, .0498, .0098, .0136, 1], [-.254, .0458, .0076, .0106, 1], [-.273, .0392, .0054, .0074, 1], [-.290, .0300, .0033, .0045, 1], [-.303, .0195, .0008, .0012, 1]], W = low ? 8 : 14;
  { const o = n(); R.forEach(([z, y, a, b, w], i) => { const p = R[max(i - 1, 0)], s = R[min(i + 1, R.length - 1)], sl = ((p[2] + p[3]) - (s[2] + s[3])) / 2 / ((p[0] - s[0]) || 1); for (let j = 0; j <= W; j++) { const an = j / W * TAU, c = cos(an), d = sin(an), beak = z < -.214; put([c * a, y + d * b, z], unit([c / a, d / b, -sl / max(a, b)].map((v, k) => k < 2 ? v * min(a, b) : v)), [an / TAU, z], [w, beak && d < -.15 ? 1 : 0, beak ? 0 : 1, beak ? 1 : 0], [0, 0, 0, 0]); } }); grid(o, W, R.length - 1); }
  // a feather is a narrow leaf; `card` lays one on the bird itself, the others are placed by the wing or the tail
  const seg = low ? 2 : 4, leaf = (a, e) => { const o = n(); for (let i = 0; i <= seg; i++) for (const u of [-1, 1]) put([u, i / seg, 0], UP, [u, i / seg], a, e); grid(o, 1, seg); };
  const card = (p, d, s, m, len, w, head, puff) => { const o = n(), sd = r(); for (let i = 0; i <= 2; i++) for (const u of [-1, 1]) { const v = i / 2, q = add(add(p, d, len * v), s, u * w * .5); put(add(q, m, .003 + len * .10 * v), m, [u, v], [head, 0, puff + v, 2 + sd], [0, 0, 0, 0]); } grid(o, 1, 2); };
  const at = (z, an) => { let i = 0; while (i < R.length - 2 && z < R[i + 1][0]) i++; const k = clamp((R[i][0] - z) / (R[i][0] - R[i + 1][0])), q = R[i].map((v, j) => mix(v, R[i + 1][j], k)); return { p: [cos(an) * q[2], q[1] + sin(an) * q[3], z], m: unit([cos(an) / q[2], sin(an) / q[3], 0]), w: q[4] }; };
  for (let i = 0; i < (low ? 14 : 44); i++) { const z = mix(-.205, -.085, r() ** .8), an = -PI / 2 + (r() - .5) * 2.7, h = at(z, an), d = unit(add(add([0, 0, 1], h.m, .28 + .35 * r()), DOWN, .35 * r())), s = unit(cross(d, h.m)); card(h.p, d, s, h.m, .030 + .034 * r(), .0095, h.w, .6); } // the ragged throat
  for (let i = 0; i < (low ? 24 : 116); i++) { const z = mix(-.14, .15, r()), an = r() * TAU, h = at(z, an), d = unit(add([0, 0, 1], h.m, .07 + .10 * r())), s = unit(cross(d, h.m)); card(h.p, d, s, h.m, .032 + .024 * r(), .0165, h.w, .3); }
  for (let i = 0; i < 12; i++) { const x = i / 11 * 2 - 1; leaf([x, .245 - .065 * abs(x) ** 1.5, .0215, 6 - abs(i - 5.5)], [0, r(), 0, 1]); } // tail: twelve, a wedge
  for (const s of [1, -1]) { // aA: place on the arm (bone + fraction), how far it fans towards the hand, length, half width · aE: layer, chance, side, part
    const wing = (count, f) => { for (let i = 0; i < count; i++) { const [t, fan, len, w, layer] = f(i / (count - 1), i); leaf([min(t, 2.999), fan, len, w], [layer, r(), s, 2]); } };
    wing(10, (k, i) => [2.02 + .97 * k, mix(.13, 1.02, k ** .9), [.215, .230, .246, .264, .284, .303, .318, .322, .300, .245][i], .0165 - .004 * k, -i * .10]); wing(low ? 7 : 11, k => [1 + .99 * k, .02 + .10 * k, mix(.190, .206, k), .0215, .2 + k * .5]); wing(5, k => [.08 + .85 * k, 0, mix(.150, .180, k), .0230, 1 + k]);
    wing(low ? 9 : 19, k => [.15 + 2.55 * k, mix(0, .62, max(0, (k - .62) / .38)), .100 - .024 * k, .0165, 2.4]); if (!low) wing(20, k => [.10 + 2.40 * k, mix(0, .5, max(0, (k - .66) / .34)), .066 - .014 * k, .0140, 3.6]); wing(low ? 7 : 17, k => [.05 + 2.20 * k, mix(0, .4, max(0, (k - .7) / .3)), .042, .0125, 4.6]);
    const o = n(), S = low ? 5 : 7; for (let i = 0; i <= 9; i++) for (let j = 0; j <= S; j++) { const an = j / S * TAU, t = i / 9 * 2.999, rad = mix(.0155, .0050, i / 9); put([0, 0, 0], UP, [an, t], [t, an, rad, 0], [0, 0, s, 3]); } grid(o, S, 9);
    const o2 = n(), S2 = low ? 4 : 6; for (const [t, rad] of [[0, .017], [.45, .0125], [.86, .0056], [1, .0040], [1.5, .0034], [2, .0040]]) for (let j = 0; j <= S2; j++) put([0, 0, 0], UP, [j / S2 * TAU, t], [t, j / S2 * TAU, rad, 0], [0, 0, s, 4]); grid(o2, S2, 5);
    for (const [ang, len] of [[-.38, .046], [0, .054], [.38, .046], [PI, .036]]) { const o3 = n(); for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const k = i / 4, an = j / 4 * TAU, rad = mix(.0042, .0010, k); put([0, 0, 0], UP, [an, k], [ang, len * k, rad, -.030 * k ** 2.2], [an, 0, s, 5]); } grid(o3, 4, 4); } }
  const g = new THREE.BufferGeometry(), f = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); f('position', P, 3); f('normal', N, 3); f('uv', U, 2); f('aA', A, 4); f('aE', E, 4); g.setIndex(T); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g;
}
// black drinks light: a trace everywhere, a dull gloss, and across the barbs of every vane a sheen that is blue where it faces you and violet where it turns away
const PLUME = /* glsl */`uniform vec4 uLamp[4];
vec3 plume(vec3 N, vec3 T, vec3 V, vec3 alb, float gloss, float sheen, float ao){
  const vec3 blue = vec3(.10, .27, 1.), plum = vec3(.34, .13, .80); float nv = saturate(dot(N, V)), nl = dot(N, uSunDir)*.9+.1; vec3 c = vec3(0), R = reflect(-V, N), t = mix(plum, blue, smoothstep(.15, .75, nv));
  if (nl > .001){ vec3 H = normalize(uSunDir+V); float th = dot(T, H), nh = saturate(dot(N, H)); c += uSunColor*sunSeen(vWP)*nl*(alb+gloss*pow(nh, 34.)*.026+sheen*pow(max(1.-th*th, 0.), 44.)*mix(plum, blue, smoothstep(.55, .95, nh))*.022)*ao; }
  c += uAmbient*ao*(textureLod(tEnv, N, 5.).rgb*alb*1.3+textureLod(tEnv, normalize(R+vec3(0., .2, 0.)), 3.4).rgb*(gloss*vec3(.7, .82, 1.)*(.006+.050*pow(1.-nv, 4.))+sheen*t*(.007+.022*pow(1.-nv, 2.))));
  { // the same soft light from above that rings the crown of the hair
    vec3 L = normalize(vec3(0., 1., 0.)+V*.55), H = normalize(L+V), E = textureLod(tEnv, L, 4.).rgb*uAmbient+vec3(.40, .56, .90)*.40/(1.+26.*lum(textureLod(tEnv, vec3(0., .35, -1.), 6.).rgb*uAmbient)); float th = dot(T, H); c += E*saturate(.35+.8*N.y)*ao*(sheen*pow(max(1.-th*th, 0.), 20.)*mix(plum, blue, .75)*.027+gloss*pow(saturate(dot(N, H)), 14.)*vec3(.55, .84, 1.)*.034); }
  for (int i = 0; i < 4; i += 2) if (uLamp[i].w > 0.){ vec3 L = uLamp[i].xyz-vWP; float d2 = dot(L, L), at = sq(saturate(1.-sq(d2/sq(uLamp[i].w))))/(d2+.04); L *= inversesqrt(d2+1e-5); vec3 H = normalize(L+V); float th = dot(T, H), nl2 = saturate(dot(N, L)); c += uLamp[i+1].rgb*at*nl2*(alb+gloss*pow(saturate(dot(N, H)), 34.)*.026+sheen*pow(max(1.-th*th, 0.), 44.)*blue*.022)*ao; }
  return c+rimLight(vWP, N, V, 30., .30*ao, .5); }
`;
const v3 = a => `vec3(${a.map(x => x.toFixed(4)).join(', ')})`;
// f[]: 0 place, ruffled · 1 body · 2 head · 3 tail · 4 fan, beak, – , – · then for each side: shoulder (w folded), elbow, wrist (w bend), hand, chord, upper side · 17, 18 feet
const BIRD = (name, f) => /* glsl */`
void ${name}(out vec3 p, out vec3 n){ int part = int(aE.w+.5), k = aE.z > 0. ? 5 : 11; vec3 b = position; float S = ${SIZE.toFixed(3)};
  if (part == 0){ vec3 m = normal; if (aA.y > .5){ float c = cos(${f}[4].y), s = sin(${f}[4].y); vec3 q = b-${v3(JAW)}; b = ${v3(JAW)}+vec3(q.x, c*q.y+s*q.z, c*q.z-s*q.y); } b += m*${f}[0].w*aA.z; p = mix(qr(${f}[1], b), qr(${f}[1], ${v3(NECK)})+qr(${f}[2], b-${v3(NECK)}), aA.x); n = mix(qr(${f}[1], m), qr(${f}[2], m), aA.x); }
  else if (part == 1){ float an = aA.x*${f}[4].x, v = b.y; vec3 d = vec3(sin(an), 0., cos(an)), s = vec3(d.z, 0., -d.x); b = d*aA.y*v+s*b.x*aA.z*(.50+.60*v)+vec3(0., aA.w*.0014-.02*aA.x*aA.x*${f}[4].x-.018*v*v, 0.); p = qr(${f}[1], ${v3(TAIL)})+qr(${f}[3], b); n = qr(${f}[3], normalize(vec3(s.x*position.x*.3, 1., s.z*position.x*.3))); }
  else if (part < 4){ int g = int(aA.x); vec3 J = ${f}[k+g].xyz, K = ${f}[k+g+1].xyz, base = mix(J, K, fract(aA.x)), C = ${f}[k+4].xyz, N = ${f}[k+5].xyz, D = normalize(${f}[k+3].xyz-${f}[k+2].xyz); float F = ${f}[k].w;
    if (part == 3){ vec3 c = normalize(cross(K-J, N)); N = normalize(cross(c, K-J)); n = N*cos(aA.y)+c*sin(aA.y); p = base+n*aA.z-N*.002; }
    else { float v = b.y; vec3 d = normalize(mix(C, D, aA.y*(1.-F))), s = normalize(cross(N, d)); N = normalize(cross(d, s)); float tip = step(.12, aA.y)*step(2., aA.x), w = mix(.62+.45*v, 1.-.52*smoothstep(.42, .68, v), tip); p = base+d*(aA.z*v-.012)+s*b.x*aA.w*w+N*(aE.x*.0021+.0035+aA.z*v*v*(${f}[k+2].w*aA.y-.045)+b.x*.0010); n = normalize(N+s*b.x*.28); } }
  else { int i = aE.z > 0. ? 17 : 18; vec3 foot = ${f}[i].xyz, hip = qr(${f}[1], vec3(.024*aE.z, -.040, .028)), fw = qr(${f}[1], vec3(0., 0., -1.)); fw = normalize(vec3(fw.x, 0., fw.z)+vec3(1e-4)); vec3 sd = vec3(-fw.z, 0., fw.x), heel = mix(hip, foot, .56)-fw*.026;
    if (part == 4){ vec3 a = aA.x < 1. ? hip : heel, c = aA.x < 1. ? heel : foot, d = normalize(c-a+vec3(1e-5)), x = normalize(cross(d, sd)), y = cross(d, x); n = x*cos(aA.y)+y*sin(aA.y); p = mix(a, c, aA.x < 1. ? aA.x : aA.x-1.)+n*aA.z; }
    else { vec3 d = fw*cos(aA.x)+sd*sin(aA.x); n = vec3(0., 1., 0.)*cos(aE.x)+normalize(cross(d, vec3(0., 1., 0.)))*sin(aE.x); p = foot+d*aA.y+vec3(0., aA.w*${f}[i].w+.004, 0.)+n*aA.z; } }
  p = ${f}[0].xyz+p*S; }
`;

const va = new THREE.Vector3(), vb = new THREE.Vector3();
export class Raven {
  /** hair: whoever knows which lamps are near */
  constructor(hair) {
    const q = F.quality?.id || 'high'; Object.assign(this, { group: new THREE.Group(), p: new THREE.Vector3(), v: [0, 0, 0], state: null, t: 0, calm: 0, sit: 0, fold: 0, amp: 1, ph: 0, bank: 0, side: -1, turn: 8, qB: [0, 0, 0, 1], qH: [0, 0, 0, 1], qT: [0, 0, 0, 1], fan: .3, flare: 0, jaw: 0, puff: 0, s: 0, eye: { t: 0, dir: [0, 0, -1] }, hop: { t: 9, next: 3, from: 0, to: 0, x: 0 }, lead: null, give: 0, first: true, rnd: rng(99), swing: 0, circle: 0 }); this.group.name = 'raven';
    const arr = () => Array.from({ length: NF }, () => new THREE.Vector4(0, 0, 0, 1)), u = this.u = { ...hero, uB: { value: arr() }, uBp: { value: arr() }, uLamp: hair?.u.uLamp || { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } }; this.now = arr();
    const surf = makeSurface({ name: 'raven', uniforms: u, doubleSided: true, alphaTest: true, attributes: 'in vec4 aA, aE;', varyings: 'vec2 vF; flat vec4 vK', vertexPars: `${VPARS}uniform vec4 uB[${NF}], uBp[${NF}];${BIRD('bird', 'uB')}${BIRD('birdWas', 'uBp')}`, vertex: 'vec3 n1; bird(P, N); birdWas(PP, n1); vF = uv; vK = vec4(aE.w, aA.w, aE.y, aE.w > 1.5 ? aA.z : aA.x);', fragmentPars: HERO + SUNSEEN + PLUME, surface: /* glsl */`
      int part = int(vK.x+.5); float px = pxAt(vWP); vec3 N = s.N; if (dot(N, V) < 0.) N = -N; vec3 X = dFdx(vWP)*dFdy(vF.x)-dFdy(vWP)*dFdx(vF.x), Y; X = dot(X, X) > 1e-20 ? normalize(X-N*dot(X, N)) : normalize(cross(N, vec3(.3, .9, .2))); Y = cross(N, X);
      bool card = part == 0 && vK.y > 1.5, beak = part == 0 && vK.y > .5 && !card, leaf = part == 1 || part == 2 || card, coat = part == 3 || (part == 0 && !card && !beak); float u = vF.x, v = vF.y, h = card ? fract(vK.y) : vK.z, len = part == 1 ? .24 : part == 2 ? vK.w : .048, wide = card ? .010 : .018, root = 1.;
      if (coat){ // tiles of small feathers, those nearer to the head lie on top of those behind
        float ROW = part == 3 ? .0090 : .0128, ROUND = part == 3 ? 10. : 26., x0 = part == 3 ? vF.x/6.28318 : vF.x, z = part == 3 ? vF.y*.11 : vF.y+.34, k = floor(z/ROW); for (int i = 1; i >= 0; i--){ float j = k-float(i), x = x0*ROUND+.5*mod(j, 2.), c = floor(x), id = hash12(vec2(mod(c, ROUND), j)+7.), a = (fract(x)-.5)*2.2, d = (z-j*ROW)/ROW+(id-.5)*.35, tip = 1.95-.75*a*a; if (d < tip){ if (i == 1) root = 1.; u = a; v = saturate(d/1.95); h = id; break; } root = smoothstep(0., .42, d-tip); }
        float seen = smoothstep(ROW*.42, ROW*.16, px); u *= seen; v = mix(.7, v, seen); root = mix(.72, root, seen); wide = .008; len = .025; }
      if (leaf || coat){ float barb = v*len*1100.-abs(u)*9.+h*40., near = smoothstep(.0021, .0007, px), ink = (.5+.5*sin(barb))*near, fray = hash12(vec2(floor(barb*.75), h*61.+step(0., u)));
        if (leaf){ float tear = smoothstep(.62, .9, vnoise(vec2(v*13.+h*50., sign(u)*3.+h*9.)))*smoothstep(.45, 1., abs(u)), edge = card ? sqrt(max(1.-pow(v, 2.6), 0.))*mix(1., .55+.45*fray, .8*v) : sqrt(saturate((1.-v)*(part == 1 ? 7. : 9.)))*(1.-.10*fray*near)-tear*.5; if (abs(u) > edge) discard; root = smoothstep(0., card ? .5 : .22, v+.08); }
        float rib = 1.-smoothstep(.045, .045+px/wide*.8, abs(u)), side = u < 0. ? -1. : 1.; N = normalize(N+X*(u*.42+(ink-.5)*.22*side)*mix(.35, 1., near)+Y*(v-.5)*.22); vec3 T = normalize(X*side*.86+Y*.52);
        float brim = 1.-.75*smoothstep(.55, 1., abs(u)); vec3 alb = mix(vec3(.0062, .0064, .0084), vec3(.024, .023, .026), rib*near*.6)*mix(.85, 1.15, h)*(1.-.45*ink)*mix(.35, 1., root)*brim; s.emissive = plume(N, T, V, alb, .8, (1.-.55*ink)*mix(.85, 1.15, h), mix(.30, 1., root)*brim); }
      else s.emissive = plume(N, Y, V, vec3(.0060, .0057, .0062)*(beak ? 1.-.6*(1.-smoothstep(0., .012+px/.012, abs(fract(vF.x*2.)-.02))) : .9+.5*vnoise(vec2(vF.x*46., vF.y*210.))), beak ? 1.5 : .6, 0., 1.);
      if (coat && vF.y < -.176){ float a = vF.x*6.28318; a = min(abs(a-.22), abs(a-2.92)); float d = length(vec2(vF.y+.1885, a*.030)), r0 = .0053; if (d < r0*1.28+px*.4){ float lid = smoothstep(r0*.93, r0*1.02, d), pup = 1.-smoothstep(r0*.50, r0*.56, d); vec3 up = textureLod(tEnv, vec3(0., 1., 0.), 5.).rgb*uAmbient, e = mix(vec3(.030, .014, .007), vec3(.002), pup)*(up+uSunColor*.2+.05)+(1.-smoothstep(.0007, .0013+px*.4, length(vec2(vF.y+.1903, a*.030-.0012))))*(uSunColor*.012+up*.35+.012); s.emissive = mix(e, s.emissive*.8, lid); } }
      s.N = N; s.albedo = vec3(0); s.metal = 0.; s.rough = .6; s.ao = 1.; s.model = M_UNLIT; s.param = 0.;
    ` }); this.mesh = surfaceMesh(plumage(q), surf, { cull: false, name: 'raven' }); this.group.add(this.mesh); this.tris = this.mesh.geometry.index.count / 3;
  }
  guide(v) { this.lead = v ? { x: v.x, y: v.y, z: v.z } : null; }
  get perched() { return this.state === 'perch'; }
  /** the room it takes while it sits on them, for the hair: two points relative to the hero */
  lap(a) { if (this.state !== 'perch' || this.kind === 'ground' || !this.face) return null; const f = this.face, o = a.org, p = [this.p.x - o.x, this.p.y - o.y + .13, this.p.z - o.z]; return [add(p, f, -.05), add(add(p, f, .07), UP, .12)]; }
  /** where it can sit: on the forearm if that is held out, on the ground beside them while they are busy with another picture, else on the shoulder */
  seat(a) {
    const L = v => [-v[0], v[1], v[2]], yaw = a.yaw || 0, R = [cos(yaw), 0, -sin(yaw)], f = [-sin(yaw), 0, -cos(yaw)], o = a.org, V = a.vignette, j = this.hop.x;
    if (V && V.name !== 'raven') { const x = o.x + f[0] * 1.02 - R[0] * (.92 + j * 2), z = o.z + f[2] * 1.02 - R[2] * (.92 + j * 2), y = F.world?.groundAt?.(x, z, o.y + .7) ?? o.y; if (abs(y - o.y) < .7 && y > G.uWaterY.value + .02) return { kind: 'ground', p: [x, y + .004, z], f: unit([o.x - x + f[0] * .5, 0, o.z - z + f[2] * .5]), across: unit(cross(UP, [o.x - x, 0, o.z - z])) }; }
    const e = a.at(B.foreL, L(ARM.e)), w = a.at(B.foreL, L(ARM.w)), d = unit(sub(w, e));
    if (V?.name === 'raven' && abs(d[1]) < .62) { const up = unit(sub(UP, d.map(v => v * d[1]))), p = add(mix3(e, w, .15 + j * .3), up, .046), g = unit(add([d[0], 0, d[2]], f, .45)); return { kind: 'arm', p: [p[0] + o.x, p[1] + o.y, p[2] + o.z], f: g, across: unit(cross(UP, g)) }; } // along the arm, its head beside theirs
    const p = a.at(B.chest, [-.176 - j * .08, 1.532, .012]); return { kind: 'shoulder', p: [p[0] + o.x, p[1] + o.y, p[2] + o.z], f: unit(add(f, R, -.34)), across: R };
  }
  arrive(a) { const yaw = a.yaw || 0; this.p.set(a.org.x + sin(yaw) * 5 - cos(yaw) * 3, a.org.y + 4.5, a.org.z + cos(yaw) * 5 + sin(yaw) * 3); this.v = [a.vel.x, 0, a.vel.z]; if (a.tread) this.v = [0, 0, 0]; this.state = 'fly'; this.sit = 0; this.first = true; this.qB = look(unit([-sin(yaw), 0, -cos(yaw)]), UP); this.qH = this.qB; this.qT = this.qB; }
  update(dt, a, e, energy, show, player) {
    const on = show > .5; this.group.visible = on; if (!on) { this.state = null; return; } if (dt <= 0) return; this.t += dt; const { t, rnd } = this, H = [a.org.x, a.org.y, a.org.z], V = a.tread ? [0, 0, 0] : [a.vel.x, a.vel.y, a.vel.z], sp = hypot(a.vel.x, a.vel.y, a.vel.z), yaw = a.yaw || 0, R = [cos(yaw), 0, -sin(yaw)], f = [-sin(yaw), 0, -cos(yaw)], tc = G.uCall.value.w;
    let P = this.p.toArray(); if (!this.state || hypot(...sub(P, H)) > 70 + sp * 1.5) { this.arrive(a); P = this.p.toArray(); }
    this.calm = sp < .6 && player.grounded !== false && !(tc >= 0 && tc < 4) ? this.calm + dt : 0; const want = this.lead ? 'guide' : tc >= 0 && tc < 5 ? 'circle' : this.calm > 1.6 ? 'seat' : 'follow';
    this.give = clamp(this.give + dt * (want === 'seat' ? .9 : -1.8)); const seat = this.seat(a), moved = this.kind && seat.kind !== this.kind; let acc = [0, 0, 0];
    if (this.state === 'perch') {
      const h = this.hop; h.t += dt; h.next -= dt; if (h.next < 0) { h.next = 3.5 + 6 * rnd(); h.t = 0; h.from = h.x; h.to = (rnd() - .5) * .30; } const k = ss(0, .26, h.t); h.x = mix(h.from, h.to, k); const jump = h.t < .26 ? sin(PI * h.t / .26) * .035 : 0; this.p.set(seat.p[0], seat.p[1] + jump, seat.p[2]); this.face = seat.f; this.across = seat.across; this.v = V.slice();
      if (want !== 'seat' || moved) { this.kind = null; this.state = 'fly'; this.v = add(add(V, UP, seat.kind === 'arm' ? 2.2 : 3.0), R, moved ? -.9 : -1.6); this.p.y += .12 * SIZE; this.amp = 1.25; this.ph = 1.2; this.off = 0; this.beats = 3; }
    } else if (this.state === 'land') { const h = this.hop; h.x += (0 - h.x) * dt; this.s = min(1, this.s + dt / this.T); const s = this.s, s2 = s * s, s3 = s2 * s, T = this.T, g = add(seat.p, UP, .005), m1 = [0, -.9, 0], q = [0, 1, 2].map(i => (2 * s3 - 3 * s2 + 1) * this.from[i] + (s3 - 2 * s2 + s) * T * this.v0[i] + (3 * s2 - 2 * s3) * g[i] + (s3 - s2) * T * m1[i]); this.v = sub(q, P).map(v => v / dt); this.p.set(...q); this.face = seat.f; this.across = seat.across;
      if (want !== 'seat' || moved) { this.state = 'fly'; this.kind = null; } else if (s >= 1) { this.state = 'perch'; this.hop.t = 9; this.hop.next = 2 + 3 * rnd(); this.dip = 1; this.tone('wing', .30); this.knock = this.kind === 'arm' ? 3 + 5 * rnd() : 0; }
    } else {
      // ---- where it would like to be
      this.off = (this.off || 0) + dt; this.turn -= dt; if (this.turn < 0) { this.turn = 7 + 9 * rnd(); this.side = -this.side; } this.swing += (this.side - this.swing) * (1 - exp(-dt * .9)); let T, W = V.slice();
      if (want === 'follow') { const cr = 1 - abs(this.swing); T = add(add(add(H, R, this.swing * (2.1 + .7 * sin(t * .31))), UP, 1.95 + .45 * sin(t * .47 + 1) + 1.1 * cr + .25 * sin(t * 1.3)), f, 1.3 + 1.2 * sin(t * .23) + min(sp, 20) * .05); }
      else if (want === 'circle') { this.circle += dt * 1.9; const c = this.circle, rr = 2.6 + .28 * tc; T = [H[0] + cos(c) * rr, H[1] + 2.2 + min(tc, 5) * 1.5, H[2] + sin(c) * rr]; W = add(W, [-sin(c), 0, cos(c)], rr * 1.9); }
      else if (want === 'guide') { const L = [this.lead.x, this.lead.y, this.lead.z], d = sub(L, H), l = hypot(d[0], d[2]) || 1, ahead = min(l, 7 + sp * .8), g = [H[0] + d[0] / l * ahead, 0, H[2] + d[2] / l * ahead], gy = F.world?.groundAt?.(g[0], g[2], H[1] + 6) ?? H[1], c = t * 1.25; if (hypot(P[0] - g[0], P[2] - g[2]) < 3 && sp < 2) { T = [g[0] + cos(c) * 1.9, max(gy, H[1] - 3) + 2.3 + .4 * sin(t * .8), g[2] + sin(c) * 1.9]; W = [-sin(c) * 2.4, 0, cos(c) * 2.4]; } else { T = [g[0], max(gy + 2.4, H[1] + 1.9), g[2]]; W = add(W, unit([d[0], 0, d[2]].map(x => x || 1e-4)), 1.5); } }
      else { const far = hypot(...sub(P, seat.p)), out = unit(add(R.map(v => -v), f, .55)); T = add(add(seat.p, UP, .55), seat.kind === 'ground' ? seat.f : out, seat.kind === 'ground' ? -.7 : 1.1); if (far < 2.4 && this.off > .5 && this.give > .75) { this.state = 'land'; this.kind = seat.kind; this.s = 0; this.from = P; this.v0 = this.v.slice(); this.T = clamp(far / 2.6, .5, .95); } }
      if (want !== 'seat' && F.world?.castTo) { // between walls it keeps closer: a look now and then is enough
        const C = add(H, UP, 1.5), o = sub(T, C), l = hypot(...o); if ((this.peek = (this.peek || 0) - 1) < 0) { this.peek = 9; const h = F.world.castTo(va.set(...C), vb.set(...add(C, o, 1 + .5 / (l + .01)))); this.open = h < l + .5 ? clamp((h - .5) / (l + .01), .12, 1) : 1; } this.room = (this.room ?? 1) + ((this.open ?? 1) - (this.room ?? 1)) * (1 - exp(-dt * 3)); T = add(C, o, this.room); }
      const d = sub(T, P), dl = hypot(...d), reach = min(1, (5 + sp * .5) / (dl + .01)); acc = [0, 1, 2].map(i => d[i] * reach * 5.2 + (W[i] - this.v[i]) * 3.4); acc = add(acc, [sin(t * 1.9), .7 * sin(t * 2.7 + 1), cos(t * 1.6 + 2)], 1.3); const A = hypot(...acc), top = 24 + sp * .9; if (A > top) acc = acc.map(v => v * top / A);
      const c = sub(P, add(H, UP, 1.25)), cl = hypot(c[0], c[1] * .6, c[2]); if (cl < .95 && want !== 'seat') acc = add(acc, unit(c), (0.95 - cl) * 40); const gy = F.world?.groundAt?.(P[0], P[2], P[1] + .5); if (gy !== undefined && P[1] < gy + .9) acc[1] += (gy + .9 - P[1]) * 40; this.v = add(this.v, acc, dt); this.p.set(...add(P, this.v, dt)); }
    // what one hears of it: the first beats of its wings, a call when the hero sings, and now and then, on their arm, the hollow knock ravens keep for those they like
    if (this.beats > 0 && this.off > (3 - this.beats) * .17) { this.tone('wing', .5 - .1 * (3 - this.beats)); this.beats--; }
    if (tc >= .5 && this.tcWas < .5) this.tone('raven', .6, { twice: true }); this.tcWas = tc; if (this.knock > 0 && this.state === 'perch' && (this.knock -= dt) <= 0) { this.tone('raven', .4, { knock: true }); this.knock = 14 + 22 * rnd(); }
    this.pose(dt, a, acc, e, tc);
  }
  tone(name, gain, o) { F.audio?.play?.(name, { pos: this.p, gain, ...o }); }
  pose(dt, a, acc, e, tc) {
    const { state, rnd, t } = this, sit = state === 'perch', land = state === 'land' ? ss(.15, .75, this.s) : 0, to = (k, v, r) => { this[k] += (v - this[k]) * (1 - exp(-dt * r)); }; to('sit', sit ? 1 : 0, sit ? 11 : 16); to('flare', land, 14); this.dip = (this.dip || 0) * exp(-dt * 7);
    const air = a.tread ? [this.v[0] + a.vel.x, this.v[1] + a.vel.y, this.v[2] + a.vel.z] : this.v, S = hypot(...air), yaw = a.yaw || 0; let f = S > 1.2 ? air.map(v => v / S) : this.f || [-sin(yaw), 0, -cos(yaw)]; f = unit([f[0], clamp(f[1], -.75, .75) * (1 - .4 * this.flare), f[2]]); this.f = f; const X = unit(cross(f, UP).map(v => v || 1e-5)); to('bank', clamp(atan2(dot(acc, X), 11 + max(acc[1], 0)) * 1.05, -1.25, 1.25) * (1 - this.flare), 6);
    // ---- the body
    let qf = look(f, unit(add(UP, X, Math.tan(clamp(this.bank, -1.2, 1.2))))); qf = qmul(qf, qaxis([1, 0, 0], .06 + .85 * this.flare + .10 * ss(6, 1, S))); if (this.face) { const F_ = this.face, n = unit(add([F_[0] * .74, 0, F_[2] * .74], UP, .66 - .25 * this.dip)); qf = qmix(qf, look(n, unit(add(UP, F_, -1))), max(this.sit, ss(.7, 1, land) * .6)); }
    this.qB = this.first ? qf : qmix(this.qB, qf, 1 - exp(-dt * mix(10, 18, max(this.sit, land)))); const qB = this.qB, w = (v, s = 1) => qrot(qB, v).map(x => x * s);
    // ---- wings: down in one pull, up with the hands folded
    const climb = acc[1] * .055 + .045 * dot(acc, f), lazy = .62 + .38 * sin(t * .83 + 2 * sin(t * .31)), effort = state === 'fly' ? clamp((S < 5 ? 1.05 : .50 - .018 * (S - 5)) * lazy + climb, S > 6 ? 0 : .7, 1.25) : land > 0 || state === 'land' ? 1.05 : 0; to('amp', effort, 7); this.ph += dt * TAU * (2.7 + 1.9 * this.amp); const ph = this.ph, A = this.amp, up = max(0, cos(ph)); to('fold', sit ? 1 : clamp(ss(16, 46, S) * .50 * (1 - A) + .02), sit ? 9 : 15);
    const Fo = this.fold, el = .10 + A * (.66 * sin(ph) + .08) + .10 * (1 - A), e2 = A * .34 * sin(ph - .75) - .05, e3 = A * .62 * sin(ph - 1.35), fu = A * .62 * up, B_ = this.now; const set = (i, v, k = 0) => B_[i].set(v[0], v[1], v[2], k), rise = (v, th, s) => { const c = cos(th), q = sin(th) * s; return [v[0] * c - v[1] * q, v[0] * q + v[1] * c, v[2]]; };
    for (const s of [1, -1]) { const k = s > 0 ? 5 : 11, th = el * (1 - Fo), d1 = rise(unit(mix3([.90 * s, 0, .42 + fu * .25], [.24 * s, -.14, .96], Fo)), th, s), d2 = rise(unit(mix3([.91 * s, 0, -.40 - fu * .45], [.06 * s, .22, -.97], Fo)), th + e2 * (1 - Fo), s), d3 = rise(unit(mix3([.95 * s, 0, .24 + fu * 1.25], [-.02 * s, -.13, .99], Fo)), th + (e2 + e3) * (1 - Fo), s), S0 = mix3([.040 * s, .030, -.062], [.050 * s, .014, -.070], Fo), E = add(S0, d1, .118), W = add(E, d2, .148), Hn = add(W, d3, .108), tw = -.42 * A * cos(ph) * (1 - Fo), n = unit(mix3(rise([0, 1, 0], th + e2 * .6 + e3 * .3, s), [.78 * s, .62, 0], Fo)), c = unit(mix3([0, tw, 1], [-.115 * s, -.085, 1], Fo)); set(k, w(S0), Fo); set(k + 1, w(E)); set(k + 2, w(W), .34 * A * -cos(ph) + .10 * (1 - A)); set(k + 3, w(Hn)); set(k + 4, w(c)); set(k + 5, w(n)); }
    // ---- tail: a rudder, a brake
    to('fan', sit ? .13 : .26 + .25 * abs(this.bank) + .62 * this.flare + .12 * A, 9); const qt = qmul(qmul(qB, qaxis([1, 0, 0], sit ? .10 - .16 * this.dip : -.05 - .62 * this.flare - .02 * clamp(acc[1], -8, 8))), qaxis([0, 0, 1], -this.bank * .45)); this.qT = this.first ? qt : qmix(this.qT, qt, 1 - exp(-dt * 13));
    // ---- the head keeps still while the body moves, and turns in jerks
    const E = this.eye; E.t -= dt; const head = [this.p.x, this.p.y + .1, this.p.z]; if (E.t < 0) { E.t = sit ? .5 + 2 * rnd() ** 2 : .8 + 2 * rnd(); const r = rnd(); E.kind = sit ? (r < .42 ? 'hero' : r < .55 && a.gaze ? 'gaze' : 'wild') : r < .25 ? 'hero' : 'way'; E.wild = [(rnd() - .5) * 2.6, (rnd() - .45) * .5]; E.tilt = (rnd() - .5) * (sit ? .55 : .1); }
    const face = this.sit > .5 ? this.face : f, base = unit([face[0], this.sit > .5 ? 0 : f[1], face[2]]), RR = unit(cross(base, UP)); let L = base; if (E.kind === 'hero') { const h = a.at(B.head, [0, 1.73, -.24]); // past the face, not into it
      L = unit([h[0] + a.org.x - head[0], h[1] + a.org.y - head[1], h[2] + a.org.z - head[2]]); } else if (E.kind === 'gaze' && a.gaze) { const z = a.gaze; L = unit([z.x - head[0], z.y - head[1], z.z - head[2]].map(x => x || 1e-4)); } else if (E.kind === 'wild') L = unit(add(add(base, RR, Math.tan(clamp(E.wild[0], -1.2, 1.2))), UP, E.wild[1]));
    const c = dot(L, base), lim = sit ? -.15 : .55; if (c < lim) { const sd = unit(sub(L, base.map(v => v * c))); L = unit(add(base.map(v => v * lim), sd, sqrt(1 - lim * lim))); } E.dir = unit(mix3(E.dir, L, 1 - exp(-dt * 24)).map(v => v || 1e-5)); const qh = qmul(look(E.dir, unit(add(UP, X, this.sit > .5 ? 0 : Math.tan(this.bank) * .3))), qaxis([0, 0, 1], (E.tilt || 0) * this.sit)); this.qH = this.first ? qh : qmix(this.qH, qh, 1 - exp(-dt * 30));
    // ---- legs, beak, ruffled feathers
    const caw = tc > .5 && tc < 1.9 ? max(0, sin((tc - .5) * 9)) : 0; to('jaw', caw * .42, 20); to('puff', sit ? .004 + .003 * sin(t * 1.7) + .010 * ss(.4, 0, abs(t % 11 - 5)) : -.002, 6);
    const stand = .128, body = add(this.p.toArray(), UP, stand * SIZE * this.sit * (1 - .22 * this.dip)); set(0, body, this.puff); B_[1].set(...qB); B_[2].set(...this.qH); B_[3].set(...this.qT); B_[4].set(this.fan, this.jaw, 0, 0); const ac = this.across || RR;
    for (const s of [1, -1]) { const tuck = w([.022 * s, -.052, .070]), reach = w([.024 * s, -.120, -.075]), hold = add([0, -stand * (1 - .22 * this.dip), 0], ac, .024 * s * (dot(ac, w([1, 0, 0])) < 0 ? -1 : 1)); set(s > 0 ? 17 : 18, mix3(mix3(tuck, reach, max(this.flare, 0)), hold, this.sit), this.sit); }
  }
  present(fresh) { if (!this.group.visible) { this.first = true; return; } const { u, now } = this, a = u.uB.value, b = u.uBp.value; for (let i = 0; i < NF; i++) { b[i].copy(a[i]); a[i].copy(now[i]); if (fresh || this.first) b[i].copy(a[i]); } this.first = false; }
}
