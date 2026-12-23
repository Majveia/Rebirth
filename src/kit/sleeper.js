// The Sleeper: a face the size of a hill, afloat with its lips at the waterline. Above, the lids are shut; in the mirror they are open.
import * as THREE from 'three';
import { surfaceMesh } from '../core/surface.js';
import { loadKit, Lod } from './mesh.js';
import { kitSurface, Rig } from './surf.js';
import { Drift } from './drift.js';
import { RAD } from './geo.js';
import { lidGLSL, LID_VERTEX, LID_EDGE, LidMotion, makeEyes, glf, glv } from './lids.js';

// one long crack from the wound at the temple through the corner of the eye into the sea, and its branches: x, y, x, y, half width (head units)
const CRACK = [[3.9, 4.5, 4.35, 3.3, .034], [4.35, 3.3, 4.75, 2.1, .034], [4.75, 2.1, 5.02, .95, .032], [5.02, .95, 5.2, .32, .03], [5.2, .32, 4.75, -.95, .03], [4.75, -.95, 4.05, -2.05, .03], [4.05, -2.05, 3.72, -3.3, .028], [3.72, -3.3, 3.95, -4.6, .026], [3.95, -4.6, 3.45, -5.6, .024], [3.45, -5.6, 3.35, -8, .022], [4.35, 3.3, 3.2, 3.95, .02], [3.2, 3.95, 2.1, 3.55, .016], [2.1, 3.55, 1.1, 3.95, .010], [4.05, -2.05, 2.95, -2.5, .017], [2.95, -2.5, 2.1, -2.2, .009], [3.95, -4.6, 4.95, -5.3, .016], [4.95, -5.3, 5.7, -6.9, .010]];
const SKIN = /* glsl */`
float gr = grain(vOP*1.6), h_ = vnoise(vOP*14.); bool hair = is(T_RAIL);
if (hair) { s.albedo = mix(vec3(.012,.013,.017), vec3(.026,.027,.033), gr); s.rough = mix(.18, .34, gr); } else { s.albedo = mix(vec3(.49,.475,.455), vec3(.64,.625,.60), gr)*mix(.95, 1.03, h_); s.rough = mix(.24, .42, gr); s.model = M_SSS; s.param = .55; }
if (is(T_CORE)) { s.albedo = vec3(.05,.03,.025); s.rough = .5; s.model = M_LIT; }
`;
const DETAIL = /* glsl */`
float px = pxOf(vUV)*uU, l = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, gold = 0., leaf = 0., rel = 0., halo = 0.; bool brk = is(T_BREAK); vec3 p = vOP;
if (!brk && !is(T_CORE)){
  // it was built, course by course: joints a hand wide between blocks as big as houses
  float cy = p.y/1.22+.06*gnoise(p.xz*.3), c = floor(cy), bu = vUV.x/2.35+.5*mod(c, 2.)+.3*hash12(vec2(c, 7.)), id = hash12(vec2(floor(bu), c)), j = min((.5-abs(fract(cy)-.5))*1.22, (.5-abs(fract(bu)-.5))*2.35)*uU, g = ink(j-.03, .03, px); s.albedo *= (hair ? .85+.3*id : .96+.08*id)*(1.-(hair ? .6 : .40)*g); s.rough += (id-.5)*.08; rel -= .05*(1.-smoothstep(.0, .09, j))*(1.-smoothstep(.1, .5, px)); s.N = normalize(s.N+(vec3(hash12(vec2(id, 1.)), hash12(vec2(id, 2.)), hash12(vec2(id, 3.)))-.5)*(hair ? .03 : .014));
  // fine crackle of the glaze
  vec2 q = vUV*uU, k = cracks(q+c*3., 1.5); s.albedo *= 1.-.45*ink(k.x-.006, .006, px)*smoothstep(.3, .6, k.y)*(1.-smoothstep(.01, .05, px));
  // rain has run down it for longer than there were eyes to see
  float run = vnoise(vec3(vUV.x*5.5, p.y*.32, 2.))*vnoise(vec3(vUV.x*1.7, p.y*.12, 9.)); s.albedo *= 1.-(hair ? .1 : .34)*smoothstep(.22, .62, run)*smoothstep(-8., 5., p.y);
  // gilding that is left: on the lips, in the furrows of the hair
  if (hair) leaf = (1.-smoothstep(.16, .40, vBake.y))*(.25+.75*vnoise(p*.8))*.8;
  else { vec3 m_ = (p-vec3(0.,-6.9,10.2))*vec3(.40,1.05,.6); float n_ = vnoise(p*2.1)*.5+vnoise(p*6.3)*.3+vnoise(p*17.)*.2, w_ = 1.02-.62*exp(-dot(m_, m_))-.05*l; leaf = smoothstep(w_, w_+.05, n_)*.85; }
  // the great crack, from the wound through the corner of the eye into the sea
  float dc = 9., wc = .01; if (p.z > .5 && p.x > .3){ vec2 u = p.xy+vec2(gnoise(p.xy*1.5+3.), gnoise(p.xy*1.5+17.))*.15+vec2(gnoise(p.xy*5.3+9.), gnoise(p.xy*5.3+31.))*.045+vec2(gnoise(p.xy*17.), gnoise(p.xy*17.+5.))*.012; for (int i = 0; i < ${CRACK.length}; i++){ vec4 S = CR[i]; vec2 a = u-S.xy, b = S.zw-S.xy; float e = length(a-b*saturate(dot(a, b)/dot(b, b))); if (e-CW[i] < dc-wc){ dc = e; wc = CW[i]; } } gold = max(gold, ink((dc-wc)*uU, wc*uU, px)); halo = max(halo, exp(-max(dc-wc, 0.)*10.)*wc*16.); rel -= .10*(1.-smoothstep(wc*.3, wc+.03, dc)); }
  // finer veins branch from it; asleep only the nearest show, alive they cross the whole face
  float close_ = max(exp(-max(dc-wc, 0.)*.9), smoothstep(.1, .8, vWound)), far_ = exp(-length(p-vec3(4.5,3.,6.5))*.13); vec2 a1 = cracks(q, 11.), a2 = cracks(q+31., 4.6); float t1 = .93-.26*close_-l*(.30+.34*far_), t2 = 1.02-.28*close_-l*(.22+.36*far_), o1 = smoothstep(t1, t1+.16, a1.y), o2 = smoothstep(t2, t2+.16, a2.y), w1 = mix(.022, .060, l), w2 = w1*.5, pulse = .72+.28*sin(uTime*.8-length(p-vec3(4.5,3.,6.5))*1.1);
  gold = max(gold, max(ink(a1.x-w1, w1, px)*o1, ink(a2.x-w2, w2, px)*o2*.8)); halo = max(halo, (exp(-a1.x*3.)*o1*.30+exp(-a2.x*6.)*o2*.14)*l*pulse);
  if (!hair) { ${LID_EDGE} }
  // the tide: wet, dark, with a line of salt
  float hgt = vWP.y-uWaterY+.5*gnoise(vec2(vUV.x*1.3, uTime*.05)), wet = 1.-smoothstep(.7, 2.6, hgt), salt = (hgt-2.9)*2.6; s.albedo *= 1.-.55*wet; s.rough = mix(s.rough, .10, wet); if (!hair) s.albedo += .10*exp(-salt*salt)*smoothstep(.35, .7, vnoise(p*7.));
}
if (vTag.y > 0. && !brk) { gold = max(gold, smoothstep(.945, .98, vWound)); halo = max(halo, smoothstep(.75, 1., vWound)*.35); }
if (is(T_INLAY)) { vec2 c = p.xy-vec2(0., 4.15); leaf = 1.; halo = 1.3*exp(-dot(c, c)*14.); }
if (brk){ // dark body under a pale skin, with gold that has run through it and never cooled
  float dp = vBake.w, st = vnoise(vec3(p.x*1.3+p.z, p.y*1.3, dp*16.)); s.albedo = mix(vec3(.46,.44,.41), mix(vec3(.055,.036,.028), vec3(.15,.105,.075), st), smoothstep(.015, .06, dp)); s.rough = mix(.35, .75, st); vec2 k = cracks(vec2(p.x+p.z*.8, p.y+dp*2.)*uU, 6.5); float w = .045*(1.+5.*smoothstep(.5, .95, k.y)); gold = max(ink(k.x-w, w, px)*smoothstep(.30, .55, k.y), ink(abs(dp-.05)*1.9*uU-.07, .07, px)*.9); halo = (exp(-k.x*1.1)*smoothstep(.25, .8, k.y)*.5+.10*st)*smoothstep(.04, .3, dp); }
if (rel != 0.) s.N = relief(s.N, vWP, rel);
float me = max(gold, leaf); s.albedo = mix(s.albedo, GOLD, me); s.metal = me; s.rough = mix(s.rough, .25, me); if (me > .5) { s.model = M_LIT; s.param = 0.; }
s.emissive += EMBER*((gold*.9+halo*.30)*(uGlow.x+uGlow.y*l+uGlow.z*fr)+leaf*.05*l);
`;
/**
 * await makeSleeper({ unit: 3.7, tilt: [pitch, yaw, roll]°, hold }) → { group, eye, bell, near, uLids, update(dt, time, world), solids(world), dispose() }
 * Put group at the water level where the lips should lie; it faces +z; turn it with group.rotation.y. The face is 23 × unit high, two thirds of it above the sea.
 * uLids.value: 0 = follow life, above 0 = how far the lids are open (.001 shut … 1 open). In the mirror they are always open. hold = seconds they stay open once life comes
 */
export async function makeSleeper({ unit = 3.7, tilt = [-5, 0, 4], hold = Infinity, glow = [.10, 2.2, 7] } = {}) {
  const { lods, meta } = await loadKit('sleeper'), E = meta.eye, rig = new Rig(6), lids = new LidMotion({ hold }), n = CRACK.length;
  const surf = kitSurface({ name: 'sleeper', mat: SKIN, rig, glow, uniforms: { uU: { value: unit }, uLid: lids.uLid }, vertexPars: lidGLSL(E), vertex: LID_VERTEX, pars: `${lidGLSL(E)} uniform float uU; const vec4 CR[${n}] = vec4[${n}](${CRACK.map(c => glv(c.slice(0, 4)))}); const float CW[${n}] = float[${n}](${CRACK.map(c => glf(c[4]))});`, detail: DETAIL });
  const group = new THREE.Group(), body = new THREE.Group(), eyes = makeEyes(E, lids.uLid); group.add(body); body.scale.setScalar(unit); body.rotation.set(tilt[0] * RAD, tilt[1] * RAD, tilt[2] * RAD); body.position.set(0, meta.water, 9.6).multiplyScalar(unit).applyEuler(body.rotation).negate().setZ(0); const meshes = lods.map((g, i) => surfaceMesh(g, surf, { name: 'sleeper' + i, cull: false })); body.add(...meshes, eyes.mesh);
  const lod = new Lod(meshes, [70 * unit, 260 * unit]), S = meta.sites, drift = new Drift(rig, [{ part: 1, c: S[0], m: [.5, 1.3, 2.0, -14, 16, -10] }, { part: 2, c: S[1], m: [3.5, -26, 5, 60, -40, 70], slow: 1.7 }, { part: 3, c: S[2], m: [2.3, 1.7, .5, 18, 26, -22] }, { part: 4, c: S[3], m: [.7, 3.1, .9, -20, -12, 16] }, { part: 5, c: S[4], m: [2.7, -.4, 1.0, 9, -30, -13] }], { bob: .16, time: 4 });
  const at = (...a) => { group.updateMatrixWorld(true); return body.localToWorld(new THREE.Vector3(...a)); }, tmp = new THREE.Vector3(), lifeAt = (w, v) => { tmp.copy(v).applyMatrix4(body.matrixWorld); return w ? w.lifeAt(tmp.x, tmp.z) : 0; }, FACE = new THREE.Vector3(0, 0, 8);
  const it = { group, body, meshes, surf, rig, drift, lids, uLids: lids.uLids, unit, tris: lods.map(g => g.index.count / 3),
    /** world positions: the hollow of the closed eye on your left, a hook for a bell under its brow, and a place to look from */
    get eye() { return at(-3.2, .1, 8.9); }, get bell() { return at(-3.35, 2.35, 9.15); }, get near() { return at(3, -6, 27).setY(group.position.y + 4); },
    update(dt, time, world) { const cam = world?.engine?.camera?.position; if (cam) lod.update(cam); body.updateWorldMatrix(true, false); eyes.update(body.matrixWorld); drift.update(dt, time, p => lifeAt(world, p.v)); lids.update(dt, time, drift.forced ?? lifeAt(world, FACE)); },
    solids(world, look = {}) { const g = lods[2].clone(), ix = g.index, tg = g.attributes.aTag, keep = []; for (let i = 0; i < ix.count; i += 3) if (tg.getY(ix.getX(i)) === 0) keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); g.setIndex(keep); world.solids.add(meshes[0], { albedo: [.5, .48, .45], rough: .5, ...look }, { proxy: g }); return it; },
    dispose() { surf.dispose(); eyes.dispose(); } };
  it.update(0, 0, null); return it;
}
