// REBIRTH: seven letters as tall as houses. Above the water they are black porcelain, broken, pieces adrift; in the water they are whole and fill with gold.
// uTitle = (letters lit in the reflection 0..7, letters lit in the real world 0..7, crumbling to dust 0..1, seconds)
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { surfaceMesh, makeFX } from '../core/surface.js';
import { loadKit } from './mesh.js';
import { kitSurface } from './surf.js';
const POSE = /* glsl */`uniform vec4 uTitle, uTitleP; uniform float uU;
vec3 th3(float n){ return fract(sin(vec3(n*127.1+.3, n*311.7+.7, n*74.7+.1))*43758.5453); }
vec3 turn(vec3 v, vec3 a, float t){ float c = cos(t), s = sin(t); return v*c+cross(a, v)*s+a*dot(a, v)*(1.-c); }
float dustAt(vec3 c, float r, float idx, float z){ return saturate(z*2.05-(.30*r+.42*(1.-c.y)+.055*idx)); }
void shard(inout vec3 p, inout vec3 n, vec4 pv, float idx, vec4 T){ vec3 h = th3(pv.w*91.7+idx*7.); float lit = uMirrorPass > .5 ? 1. : smoothstep(0., 1., saturate((T.y-idx)*1.6-.5*h.x)), away = smoothstep(.46, 1., pv.w)*(1.-lit), d = dustAt(pv.xyz, pv.w, idx, T.z);
  vec3 a = normalize(h-vec3(.5, .5, .49)); float t = away*((h.y-.5)*1.7+.05*sin(T.w*.7+h.z*40.))+d*d*2.6*(h.x-.5); vec3 o = (vec3((h.x-.5)*.17, (h.y-.42)*.24, .05+h.z*.30)+vec3(0., .016, .008)*sin(T.w*vec3(.5,.8,.6)+h*30.))*away; if (pv.w > .90) o.y -= .5*(1.-lit); // one in ten has sunk
  o += vec3(.62, .34+.40*h.y, .30*(h.z-.3))*d*d; p = turn(p-pv.xyz, a, t)*(1.-.45*d)+pv.xyz+o; n = turn(n, a, t); }
`;
const SKIN = /* glsl */`float gr = grain(vOP*uU*.5); s.albedo = mix(vec3(.009,.010,.013), vec3(.020,.021,.026), gr); s.rough = mix(.10, .24, gr);`;
const LOOK = /* glsl */`
float idx = vTag.z, H = vBake.w, px = pxOf(vUV)*uU, p = saturate((uMirrorPass > .5 ? uTitle.x : uTitle.y)-idx), rise = p*1.35-.08+.05*gnoise(vUV*5.+idx), fill = p > 0. ? 1.-smoothstep(rise-.20, rise, H) : 0., hot = p > 0. && p < 1. ? exp(-81.*(H-rise+.05)*(H-rise+.05)) : 0.; bool brk = is(T_BREAK), chan = is(T_INLAY);
vec2 k = cracks(vUV*uU+idx*17., 2.7), k2 = cracks(vUV*uU+idx*9.+50., 1.1); float w = mix(.012, .024, fill), line = max(ink(k.x-w, w, px)*smoothstep(.50-.35*fill, .62-.35*fill, k.y), .7*ink(k2.x-w*.5, w*.5, px)*smoothstep(.72-.25*fill, .84-.25*fill, k2.y)), seam = smoothstep(.62, .80, vWound), gold = brk ? 0. : chan ? 1. : max(line, seam), breath = .85+.15*sin(uTitle.w*1.3-H*4.+idx), flow = grain(vOP*uU*vec3(.55,.30,.55)+vec3(idx*3., -uTitle.w*.45, 0.));
if (brk){ s.albedo = vec3(.030,.024,.022)*(.6+gr); s.rough = .42; vec2 q = cracks(vOP.xy*uU+vOP.z*uU*.7, 1.9); gold = ink(q.x-.022, .022, px)*smoothstep(.42, .62, q.y); s.emissive += EMBER*(.10+fill*1.2)*(exp(-q.x*5.)*smoothstep(.3, .6, q.y)*.7+.03); }
s.albedo = mix(s.albedo, GOLD, max(gold, fill*.80)); s.metal = max(gold, fill*.80); s.rough = mix(s.rough, .23, gold);
s.emissive += EMBER*breath*(gold*(chan ? .16+3.4*fill+9.*hot : .10+1.9*fill+5.*hot)+(1.-gold)*(fill*(.055+.30*flow*flow+.20*exp(-H*4.5)+1.15*smoothstep(.55, .85, vBake.z))+hot*1.5));
if (vDust > 0.) { float n = vnoise(vOP*uU*1.1)*.5+vnoise(vOP*uU*3.7)*.32+vnoise(vOP*uU*11.)*.18, e = n-vDust*1.12+.06; if (e < 0.) discard; s.emissive += EMBER*7.*(1.-smoothstep(0., .07, e)); }
`;
/** await makeTitle({ height, glow }) → { group, dust (goes to the fx scene), u, bind(vec4), update(), dispose() }. Baseline at y = 0, centred, faces +z */
export async function makeTitle({ height = 14 } = {}) {
  const { lods: [geo], meta } = await loadKit('title'), un = { uTitle: { value: new THREE.Vector4() }, uTitleP: { value: new THREE.Vector4() }, uU: { value: height } };
  const surf = kitSurface({ name: 'title', mat: SKIN, uniforms: un, attributes: 'in vec4 aPiv;', varyings: 'float vDust', vertexPars: POSE, vertex: 'vDust = dustAt(aPiv.xyz, aPiv.w, aTag.z, uTitle.z); vec3 n_ = ln; shard(lp, ln, aPiv, aTag.z, uTitle); shard(lq, n_, aPiv, aTag.z, uTitleP);', pars: 'uniform vec4 uTitle; uniform float uU;', after: LOOK });
  const mesh = surfaceMesh(geo, surf, { name: 'title', cull: false }), group = new THREE.Group(); group.add(mesh); group.scale.setScalar(height);
  // what the letters turn into: embers sampled from their faces, carried off by the wind
  const N = 14000, p = geo.attributes.position, tg = geo.attributes.aTag, ix = geo.index, nt = ix.count / 3, A = new Float32Array(nt), pos = new Float32Array(N * 3), sd = new Float32Array(N * 4), v = [0, 1, 2].map(() => new THREE.Vector3()), e = new THREE.Vector3(), q = new THREE.Vector3(); let sum = 0, seed = 7; const rnd = () => (seed = Math.imul(seed ^ seed >>> 15, 1 | seed) + 0x6D2B79F5 | 0, ((seed ^ seed >>> 14) >>> 0) / 4294967296);
  for (let t = 0; t < nt; t++) { v.forEach((a, j) => a.fromBufferAttribute(p, ix.getX(t * 3 + j))); sum += e.subVectors(v[1], v[0]).cross(q.subVectors(v[2], v[0])).length(); A[t] = sum; } for (let i = 0; i < N; i++) { const x = rnd() * sum; let a = 0, b = nt - 1; while (a < b) { const m = a + b >> 1; if (A[m] < x) a = m + 1; else b = m; } v.forEach((c, j) => c.fromBufferAttribute(p, ix.getX(a * 3 + j))); let r = rnd(), s = rnd(); if (r + s > 1) { r = 1 - r; s = 1 - s; } e.copy(v[0]).addScaledVector(q.subVectors(v[1], v[0]), r).addScaledVector(q.subVectors(v[2], v[0]), s); pos.set([e.x, e.y, e.z], i * 3); sd.set([rnd(), rnd(), rnd(), tg.getZ(ix.getX(a * 3))], i * 4); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); pg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2), 2)); pg.setAttribute('aSeed', new THREE.BufferAttribute(sd, 4));
  const fx = makeFX({ name: 'title-dust', uniforms: un, attributes: 'in vec4 aSeed;', varyings: 'float vA; float vHot', vertexPars: 'uniform vec4 uTitle; uniform float uU; float dustAt(vec3 c, float r, float idx, float z){ return saturate(z*2.05-(.30*r+.42*(1.-c.y)+.055*idx)); }',
    vertex: 'float d = dustAt(position, aSeed.x, aSeed.w, uTitle.z), f = max(d-.12*aSeed.y, 0.), T = uTitle.w; vec3 w = vec3(.95+.6*aSeed.z, .20+.55*aSeed.y, .5*(aSeed.x-.35))*f*f*1.5; vec3 c = position*3.1+vec3(0., -T*.25, T*.1); w += vec3(sin(c.y*2.3+aSeed.x*9.), sin(c.z*2.9+c.x*1.7), sin(c.x*2.1+aSeed.z*7.))*.10*f; P += w*uU; vA = smoothstep(.0, .10, f)*(1.-smoothstep(.55, 1.05, f+.35*aSeed.z))*(.35+.65*fract(aSeed.x*17.)); vHot = 1.-smoothstep(.0, .6, f);',
    fragment: 'vec2 c = gl_PointCoord-.5; float a = exp(-dot(c, c)*14.)*smoothstep(.5, .3, length(c)); o = vec4(mix(vec3(1.,.42,.10), vec3(1.,.66,.30), vHot)*a*vA*(.5+3.5*vHot), 0.);' });
  fx.vertexShader = fx.vertexShader.replace(/vZ = gl_Position\.w;/, 'vZ = gl_Position.w; gl_PointSize = clamp(uRes.y*.055*uU/14./max(vZ, .5)*(.5+aSeed.y), 1., 9.);'); const dust = new THREE.Points(pg, fx); dust.frustumCulled = false; dust.visible = false; dust.matrixAutoUpdate = false;
  const it = { group, mesh, dust, surf, meta, height, width: meta.width * height, tris: ix.count / 3, u: un.uTitle.value, bind(u) { un.uTitle.value = it.u = u; return it; }, last: new THREE.Vector4(),
    update() { un.uTitleP.value.copy(it.last); it.last.copy(it.u); group.updateMatrixWorld(true); dust.matrix.copy(mesh.matrixWorld); dust.matrixWorldNeedsUpdate = true; dust.visible = group.visible && it.u.z > .001 && it.u.z < .999; },
    dispose() { group.parent?.remove(group); dust.parent?.remove(dust); surf.dispose(); fx.dispose(); pg.dispose(); } };
  return it;
}
/** the cinema's hook: builds the letters for a Title (src/cine/title.js), lets them stand in the water at z, driven by title.u */
export function kitTitle(title, { z = -27, sink = .3 } = {}) {
  const { world } = title.ctx; makeTitle().then(k => { if (title.gone) return k.dispose(); k.bind(title.u); k.group.position.set(0, (G.uWaterY.value > -9e3 ? G.uWaterY.value : 0) - sink, z); k.group.visible = false; world.root.add(k.group); world.fxRoot.add(k.dust); title.kit = k; title.group = k.group; });
}
