// Surfaces for the kit. Each kit geometry carries aBake (ao, cavity, wear, height) and aTag (band, part, random, wound);
// kitSurface() turns a material body plus an optional detail body into a makeSurface(), with rigid parts or instancing if asked.
import * as THREE from 'three';
import { makeSurface } from '../core/surface.js';
import { GLYPH_GLSL } from './glyphs.js';
import { TAG } from './geo.js';

export const KIT_GLSL = /* glsl */`
${Object.entries(TAG).map(([k, v]) => `#define T_${k} ${v}.`).join('\n')}
const vec3 GOLD = vec3(1., .70, .32), EMBER = vec3(1., .50, .13);
bool is(float t){ return abs(vTag.x-t) < .5; }
// metres of surface under one pixel
float pxOf(vec2 uv){ vec2 a = dFdx(uv), b = dFdy(uv); return max(sqrt(max(dot(a,a), dot(b,b))), 1e-4); }
// coverage of a shape of half width w from its signed distance d, never thinner than the pixel, never brighter than its area
float ink(float d, float w, float px){ return saturate(.5-d/px)*min(1., 2.*w/px); }
// normal from a height in metres (Mikkelsen), slope limited
vec3 relief(vec3 N, vec3 P, float h){ vec3 sx = dFdx(P), sy = dFdy(P), a = cross(sy, N), b = cross(N, sx); float det = dot(sx, a); vec3 g = (dFdx(h)*a + dFdy(h)*b)*sign(det)/max(abs(det), 1e-9); float l = length(g); g *= min(1., 1.4/max(l, 1e-4)); return normalize(N-g); }
// hairline cracks in surface metres: jagged noise isolines that come and go. x = distance (m), y = 0..1 presence
vec2 cracks(vec2 p, float size){ vec2 q = p/size; vec2 w = vec2(gnoise(q*2.1+7.3), gnoise(q*2.1+31.9))*.26 + vec2(gnoise(q*8.7+3.1), gnoise(q*8.7+57.2))*.04; vec3 a = gnoised(q+w), b = gnoised(q*1.37-w.yx+41.7); float da = abs(a.x)/max(length(a.yz), .3), db = abs(b.x)/max(length(b.yz), .3)/1.37; float m = gnoise(q*.6+13.)*.5+.5; return vec2(min(da, db)*size, da < db ? m : 1.-m); }
// along-surface gradient of a scalar that varies smoothly over the surface
vec3 surfGrad(vec3 N, vec3 P, float h){ vec3 sx = dFdx(P), sy = dFdy(P), a = cross(sy, N), b = cross(N, sx); float det = dot(sx, a); return (dFdx(h)*a + dFdy(h)*b)*sign(det)/max(abs(det), 1e-9); }
// lathe-turned metal: concentric grooves around r (metres) at whatever scale the pixel can still show
vec3 turned(vec3 N, vec3 P, float r, float px, float k){ float l = log2(max(px*3.5, .012)), f = fract(l), e = exp2(-floor(l)); float n = mix(vnoise(vec3(r*e, 3., e)), vnoise(vec3(r*e*.5, 3., e*.5)), f)-.5; vec3 g = surfGrad(N, P, r); return normalize(N+g*n*k/max(length(g), .2)); }
float grain(vec3 p){ return vnoise(p)*.5+vnoise(p*2.7+9.)*.3+vnoise(p*7.1+3.)*.2; }
`;
/** material bodies: read vOP (object metres), vUV, vBake, vTag; fill s. Override with your own GLSL string of the same shape */
export const MATS = {
  porcelain: 'float g_ = grain(vOP*.35); s.albedo = mix(vec3(.010,.011,.014), vec3(.020,.021,.025), g_); s.rough = mix(.15, .30, g_);',
  bone: 'float g_ = grain(vOP*.6); s.albedo = mix(vec3(.62,.60,.56), vec3(.80,.78,.73), g_); s.rough = mix(.30, .5, g_); s.model = M_CLEARCOAT; s.param = .36; s.param2 = .012;',
  basalt: 'float g_ = grain(vOP*1.1), h_ = vnoise(vOP*9.); s.albedo = mix(vec3(.030,.030,.033), vec3(.075,.072,.070), g_*.7+h_*.3); s.rough = mix(.62, .9, h_);',
  limestone: 'float g_ = grain(vOP*.8), h_ = vnoise(vOP*13.); s.albedo = mix(vec3(.40,.35,.28), vec3(.60,.54,.45), g_)*mix(.86, 1.05, h_); s.rough = mix(.72, .92, h_);',
  sandstone: 'float g_ = grain(vOP*vec3(.35, 2.2, .35)), h_ = vnoise(vOP*17.); s.albedo = mix(vec3(.30,.175,.095), vec3(.52,.34,.20), g_)*mix(.85, 1.08, h_); s.rough = mix(.76, .95, h_);',
  marble: 'float g_ = grain(vOP*.5), v_ = 1.-abs(vnoise(vOP*.7+g_*3.)*2.-1.); s.albedo = mix(vec3(.78,.77,.75), vec3(.34,.36,.40), pow(v_, 9.)*.8); s.rough = mix(.24, .42, g_);',
  bronze: 'float g_ = grain(vOP*.7), h_ = vnoise(vOP*11.); vec3 b_ = mix(vec3(.55,.33,.14), vec3(.72,.46,.20), h_), v_ = mix(vec3(.05,.17,.14), vec3(.12,.30,.24), h_); float p_ = smoothstep(.42, .78, g_*.8+(1.-vBake.y)*.55-(vBake.z-.5)*.9); s.albedo = mix(b_, v_, p_); s.metal = 1.-p_; s.rough = mix(.28+.14*h_, .82, p_);',
  concrete: 'float g_ = grain(vOP*.5), h_ = vnoise(vOP*21.); s.albedo = mix(vec3(.09,.09,.095), vec3(.17,.168,.165), g_)*mix(.9, 1.06, h_); s.rough = mix(.55, .85, g_);',
  gold: 's.albedo = GOLD; s.metal = 1.; s.rough = .22+.16*grain(vOP*2.);',
};
/** worn edges, dirty hollows, raw stone in the wounds. Runs after every material */
const WEATHER = /* glsl */`
s.ao = min(s.ao, mix(1., vBake.x, .85)); float edge_ = saturate(vBake.z*2.-1.); s.albedo = mix(s.albedo, s.albedo*1.7+.012, edge_*.55); s.albedo *= mix(.72, 1., vBake.y);
if (is(T_BREAK)){ float r_ = vnoise(vOP*1.3)*.5+vnoise(vOP*4.1)*.3+vnoise(vOP*13.)*.2; s.albedo = s.albedo*(1.3+1.5*r_)+.010*r_; s.rough = mix(.5, .95, r_); s.model = M_LIT; s.param = s.param2 = 0.; s.N = relief(s.N, vWP, r_*.22*uGrit); }
`;
/** gold mending: seams where broken parts meet (vWound), and hairlines around them */
export const KINTSUGI = /* glsl */`
{ float px_ = pxOf(vUV); vec2 c_ = cracks(vUV, uCrack.x); float near_ = smoothstep(.0, .75, vWound), w_ = uCrack.y*(.35+near_)*(.5+c_.y); float hair_ = ink(c_.x-w_, w_, px_)*smoothstep(uCrack.z, uCrack.z+.22, c_.y*.5+near_*.75);
  float seam_ = smoothstep(1.-uCrack.w*1.6, 1.-uCrack.w*.7, vWound); float k_ = max(hair_, seam_); if (is(T_BREAK)){ vec2 i_ = cracks(vUV+3.7, uCrack.x*.42); float wd_ = uCrack.y*(1.+5.*smoothstep(.45, .9, i_.y)); k_ = ink(i_.x-wd_, wd_, px_)*smoothstep(.22, .5, i_.y); s.emissive += EMBER*exp(-i_.x/(uCrack.y*14.))*.35*smoothstep(.2, .7, i_.y)*(uGlow.x*.5+uGlow.y*lifeAt(vWP)); }
  float l_ = lifeAt(vWP), f_ = frontAt(vWP)*uWaveGlow; s.albedo = mix(s.albedo, GOLD, k_); s.metal = mix(s.metal, 1., k_); s.rough = mix(s.rough, .24, k_); if (k_ > .5) s.model = M_LIT; s.emissive += EMBER*k_*(uGlow.x+uGlow.y*l_+uGlow.z*f_)*(.75+.25*sin(uTime*.7+vUV.x*.05)); }
`;
const RIG = n => /* glsl */`uniform vec4 uRq[${n}], uRt[${n}], uRpq[${n}], uRpt[${n}], uRmq[${n}], uRmt[${n}]; vec3 qrot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v)+q.w*v); }`;
/** rigid parts of one mesh, moved by the CPU with true motion vectors. Part index = aTag.y. The mirror world has its own poses (default: at rest, assembled); same:true shows the real ones there too */
export class Rig {
  constructor(n, { same = false } = {}) { const a = w => ({ value: Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, w)) }); this.n = n; const q = a(1), t = a(0); this.uniforms = { uRq: q, uRt: t, uRpq: a(1), uRpt: a(0), uRmq: same ? q : a(1), uRmt: same ? t : a(0) }; }
  /** call once per frame before set() */
  begin() { const u = this.uniforms; for (let i = 0; i < this.n; i++) { u.uRpq.value[i].copy(u.uRq.value[i]); u.uRpt.value[i].copy(u.uRt.value[i]); } }
  /** part i: rotate by quaternion q about pivot c, then move by o. mirror:true sets the pose of the mirror world */
  set(i, q, c, o, mirror = false) { const v = _v.copy(c).applyQuaternion(q), u = this.uniforms; (mirror ? u.uRmq : u.uRq).value[i].set(q.x, q.y, q.z, q.w); (mirror ? u.uRmt : u.uRt).value[i].set(c.x - v.x + o.x, c.y - v.y + o.y, c.z - v.z + o.z, 0); }
  get glsl() { return RIG(this.n); }
}
const _v = new THREE.Vector3();
export const INSTANCE_ATTR = 'in vec4 iM0, iM1, iM2, iSeed;';
/**
 * kitSurface({ name, mat: 'porcelain' | GLSL, detail: GLSL, pars: GLSL, uniforms, vertex, attributes, varyings, rig: Rig, instanced: bool,
 *   kintsugi: [crack size m, hairline m, threshold, seam width 0..1] | null, glow: [asleep, alive, front], grit })
 */
export function kitSurface(o = {}) {
  const { rig, instanced, kintsugi = null, glow = [.12, 2.6, 7], grit = 1 } = o, mat = MATS[o.mat] ?? o.mat ?? MATS.porcelain;
  return makeSurface({
    name: o.name || 'kit', side: o.side, doubleSided: o.doubleSided, alphaTest: o.alphaTest, shadowSide: o.shadowSide, defines: o.defines, mirror: o.mirror, shadow: o.shadow,
    attributes: `in vec4 aBake, aTag;${instanced ? INSTANCE_ATTR : ''}${o.attributes || ''}`, varyings: `vec4 vBake; flat vec4 vTag; float vWound; vec3 vOP${instanced ? '; flat vec4 vSeed' : ''}${o.varyings ? '; ' + o.varyings : ''}`,
    uniforms: { uCrack: { value: new THREE.Vector4(...(kintsugi || [8, .03, 2, 0])) }, uGlow: { value: new THREE.Vector3(...glow) }, uGrit: { value: grit }, ...(rig?.uniforms || {}), ...(o.uniforms || {}) },
    vertexPars: `${rig ? rig.glsl : ''}${o.vertexPars || ''}`,
    vertex: /* glsl */`vec3 lp = position, ln = normal, lq = position; vBake = aBake; vTag = aTag; vWound = aTag.w/255.; vOP = position;
      ${rig ? '{ int i_ = int(aTag.y+.5); vec4 q_ = uMirrorPass > .5 ? uRmq[i_] : uRq[i_]; lp = qrot(q_, position)+(uMirrorPass > .5 ? uRmt[i_] : uRt[i_]).xyz; ln = qrot(q_, normal); lq = qrot(uRpq[i_], position)+uRpt[i_].xyz; }' : ''}
      ${o.vertex || ''}
      ${instanced ? 'vSeed = iSeed; lp = vec3(dot(iM0, vec4(lp,1.)), dot(iM1, vec4(lp,1.)), dot(iM2, vec4(lp,1.))); lq = vec3(dot(iM0, vec4(lq,1.)), dot(iM1, vec4(lq,1.)), dot(iM2, vec4(lq,1.))); ln = vec3(dot(iM0.xyz, ln), dot(iM1.xyz, ln), dot(iM2.xyz, ln)); vOP += iSeed.xyz*37.;' : ''}
      P = (modelMatrix*vec4(lp, 1.)).xyz; N = normalize(mat3(modelMatrix)*ln); PP = (uPrevModel*vec4(lq, 1.)).xyz;`,
    fragmentPars: `uniform vec4 uCrack; uniform vec3 uGlow; uniform float uGrit;\n${KIT_GLSL}${GLYPH_GLSL}${o.pars || ''}`,
    surface: `${mat}\n${WEATHER}\n${o.detail || ''}\n${kintsugi ? KINTSUGI : ''}\n${o.after || ''}`,
  });
}
/** many copies of one geometry in one draw. items: [{ m: Matrix4, seed?: [4] }]. The surface must be made with instanced:true */
export function instance(geometry, items) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geometry.index; for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]); const n = items.length, a = [0, 1, 2].map(() => new Float32Array(n * 4)), s = new Float32Array(n * 4), box = new THREE.Sphere(), all = new THREE.Box3(); geometry.boundingSphere || geometry.computeBoundingSphere();
  items.forEach((it, i) => { const e = it.m.elements; for (let r = 0; r < 3; r++) a[r].set([e[r], e[4 + r], e[8 + r], e[12 + r]], i * 4); s.set(it.seed || [(i * .7548776) % 1, (i * .5698403) % 1, (i * .3819) % 1, i], i * 4); box.copy(geometry.boundingSphere).applyMatrix4(it.m); all.expandByPoint(_v.copy(box.center).addScalar(box.radius)); all.expandByPoint(_v.copy(box.center).addScalar(-box.radius)); });
  for (let r = 0; r < 3; r++) g.setAttribute('iM' + r, new THREE.InstancedBufferAttribute(a[r], 4)); g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n; g.boundingBox = all; g.boundingSphere = all.getBoundingSphere(new THREE.Sphere()); return g;
}
/** all copies of a light proxy merged into one, for world.solids */
export function instanceProxy(proxy, items) { const p = proxy.attributes.position, ix = proxy.index, P = new Float32Array(p.count * 3 * items.length), I = new Uint32Array(ix.count * items.length); items.forEach((it, k) => { for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i).applyMatrix4(it.m); P.set([_v.x, _v.y, _v.z], (k * p.count + i) * 3); } const f = it.m.determinant() < 0; for (let i = 0; i < ix.count; i += 3) { const o = k * ix.count + i, b = k * p.count; I[o] = ix.getX(i) + b; I[o + 1] = ix.getX(i + (f ? 2 : 1)) + b; I[o + 2] = ix.getX(i + (f ? 1 : 2)) + b; } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; }
