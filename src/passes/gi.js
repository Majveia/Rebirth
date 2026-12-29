// World-space global illumination: nested, camera-centred boxes of light probes.
// Every probe owns sixty fixed rays. They are traced once, when the probe is born (the geometry of a realm stands still), and what they hit is remembered. From then on only
// the light on those hits is asked again, for a part of the probes each frame. So a wave of rebirth changes the light of a whole street without one new ray, and as nothing is random, nothing flickers.
//   rays → tHits (distance, normal, material) → sun, sky, lamps, glow × life and last frame's probes on what they hit → tRad → tGI (four texels per probe)
// A probe gives its light as mean + direction per colour (SH L1) and how far it sees along six axes: a surface asks the eight probes around it and believes those that can see it.
// Realms that shape their own soft light (ROOM_IRR in core/room.js) keep it: there the probes hold only what surfaces send back, and it is added on top.
import * as THREE from 'three';
import { rt, NEAREST } from '../core/fsq.js';
import { G, F, G_DECL } from '../core/globals.js';
import { PRECISION, COMMON, SH_EVAL, FOG, BRDF, MODEL_DEFS } from '../glsl/common.js';
import { RAY_GLSL, MATS_GLSL, RAY_UNIFORMS } from './rayscene.js';
import { SHADOW_GLSL } from './shadows.js';
import { room, ROOM_GLSL } from '../core/room.js';

const RAYS = 60, ROW = 128, LAMPS = 12, BURST = 2400, REACH = 600, FRESH = 1, GROWN = 4, DEAD = 255; // BURST: probes per frame while a test or a cut fills the boxes
/** by quality.gi. n: probes per axis, cells: metres between them per level, rays: traced per frame at most */
const CONF = [null, { n: [16, 10, 16], cells: [3, 10], rays: 1500 }, { n: [20, 12, 20], cells: [2, 6, 18], rays: 6000 }, { n: [24, 14, 24], cells: [1.6, 4.8, 14.4], rays: 14000 }];
const vec4s = n => Array.from({ length: n }, () => new THREE.Vector4()), mod = (a, n) => (a % n + n) % n;

/** uniforms every shader that includes GI_GLSL must merge in */
export const GI_UNIFORMS = { tGI: { value: null }, uGIvol: { value: new THREE.Vector4() }, uGIorg: { value: vec4s(3) }, uGIctr: { value: vec4s(3) } };
/** Include after SH_EVAL.
 *  vec3 giIrr(P, N, V)      soft light arriving at a surface (irradiance / PI): sky + bounce, walls respected. In realms with ROOM_IRR use softLight() below
 *  Field f = giField(P, N, V); giOf(f, n)   the same for several directions at the price of one · giSpec(f, sky, R)   what a rough reflection sees · giMean(P)   for particles · giMist(P, dice)   for mist */
export const GI_GLSL = /* glsl */`
uniform sampler2D tGI; uniform vec4 uGIvol, uGIorg[3], uGIctr[3]; // probes per axis + levels (0 = off) · first cell + metres per cell · centre
struct Field { vec3 m, x, y, z; float k; }; // mean radiance, mean radiance × direction, and how much of it the probes know (the rest is open sky)
ivec2 giAt(int l, vec3 s){ int i = int(dot(s, vec3(1., uGIvol.x, uGIvol.x*uGIvol.y))+.5)+l*int(uGIvol.x*uGIvol.y*uGIvol.z+.5); return ivec2((i & ${ROW - 1})*4, i >> ${Math.log2(ROW)}); }
void giLevel(int l, vec3 P, vec3 N, vec3 V, inout Field f, inout float left){
  vec4 o_ = uGIorg[l]; float cell = o_.w; vec3 n = uGIvol.xyz, e = smoothstep(n*.5-2.75, n*.5-1.5, abs(P-uGIctr[l].xyz)/cell); float in_ = (1.-e.x)*(1.-e.y)*(1.-e.z); if (in_ < .004) return;
  vec3 Q = P+(N*.26+V*.10)*min(cell, 1.5+.2*cell), g = Q/cell-.5-o_.xyz, b = floor(g), t = g-b, s0 = mod(b+o_.xyz, n); Field q = Field(vec3(0), vec3(0), vec3(0), vec3(0), 0.); float W = 0.;
  for (int i = 0; i < 8; i++){
    vec3 c = vec3(i & 1, (i >> 1) & 1, i >> 2), w3 = mix(1.-t, t, c); float tri = w3.x*w3.y*w3.z; if (tri < .003) continue;
    vec3 s = s0+c; s -= n*step(n-.5, s); ivec2 a = giAt(l, s); vec4 m = texelFetch(tGI, a, 0); float ok = fract(m.a)*1.0526; if (ok < .02) continue;
    vec4 x = texelFetch(tGI, a+ivec2(1, 0), 0), y = texelFetch(tGI, a+ivec2(2, 0), 0), z = texelFetch(tGI, a+ivec2(3, 0), 0);
    vec3 pp = (b+c+o_.xyz+.5)*cell; pp.y += floor(m.a)*.03125*cell; vec3 d = Q-pp; float r = length(d); d /= max(r, 1e-3);
    vec3 pk = vec3(x.a, y.a, z.a), far = mix(fract(pk)*1.0417, floor(pk)*.015873, step(vec3(0), d)); float D = dot(far, d*d)*2.2*cell; // how far this probe sees towards us
    float face = dot(normalize(pp-P), N)*.5+.5, w = (1.-smoothstep(D+.08*cell, D+.50*cell, r))*(face*face+.04); w *= w < .2 ? w*w*25. : 1.; w = max(w, 1e-5)*tri*ok;
    q.m += m.rgb*w; q.x += x.rgb*w; q.y += y.rgb*w; q.z += z.rgb*w; W += w; q.k += tri*ok; }
  if (W <= 0.) return; float a_ = left*in_*saturate(q.k*3.), k = a_/W; f.m += q.m*k; f.x += q.x*k; f.y += q.y*k; f.z += q.z*k; f.k += a_; left -= a_; }
Field giField(vec3 P, vec3 N, vec3 V){ Field f = Field(vec3(0), vec3(0), vec3(0), vec3(0), 0.); float left = 1.; int L = int(uGIvol.w+.5); for (int l = 0; l < 3; l++){ if (l >= L || left < .01) break; giLevel(l, P, N, V, f, left); } return f; }
// irradiance / PI towards n: exact where light fills half spaces (sky above, ground below), and never negative
vec3 giCos(vec3 m, vec3 x, vec3 y, vec3 z, vec3 n){ vec3 e = m+2.*(x*n.x+y*n.y+z*n.z); return .5*(e+sqrt(e*e+.004*m*m)); }
vec3 giGlow(Field f, vec3 n){ return giCos(f.m, f.x, f.y, f.z, n); }
vec3 giOf(Field f, vec3 n){ return giGlow(f, n)+(f.k > .995 ? vec3(0) : (1.-f.k)*shIrr(n)*uAmbient); }
vec3 giIrr(vec3 P, vec3 N, vec3 V){ return giOf(giField(P, N, V), N); }
// a reflection of the sky keeps only as much of it as the probes see that way; what glows or is lit there takes its place
vec3 giSpec(Field f, vec3 sky, vec3 R){ if (f.k < .01) return sky; vec3 H = giGlow(f, R)/f.k, O = max((texelFetch(tSH, ivec2(0), 0).rgb*.282095+.325735*(texelFetch(tSH, ivec2(1, 0), 0).rgb*R.y+texelFetch(tSH, ivec2(2, 0), 0).rgb*R.z+texelFetch(tSH, ivec2(3, 0), 0).rgb*R.x))*uAmbient, vec3(1e-4));
  return mix(sky, sky*min(H/O, vec3(1))+max(H-O, vec3(0))*.8, f.k); }
// one probe, no questions: mean radiance around P
vec3 giMean(vec3 P){ vec3 n = uGIvol.xyz; int L = int(uGIvol.w+.5); for (int l = 0; l < 3; l++){ if (l >= L) break; vec3 c = floor(P/uGIorg[l].w)-uGIorg[l].xyz; if (any(lessThan(c, vec3(0)))||any(greaterThan(c, n-1.))) continue; vec4 m = texelFetch(tGI, giAt(l, mod(c+uGIorg[l].xyz, n)), 0); if (fract(m.a) > .3) return m.rgb; } return texelFetch(tSH, ivec2(0), 0).rgb*.282095*uAmbient; }
// the same for mist: dice (0..1) spread the borders between probes over neighbouring pixels. Nothing where no probe is near
vec3 giMist(vec3 P, vec3 dice){ vec3 n = uGIvol.xyz; int L = int(uGIvol.w+.5); for (int l = 0; l < 3; l++){ if (l >= L) break; vec3 c = floor(P/uGIorg[l].w+dice-.5)-uGIorg[l].xyz; if (any(lessThan(c, vec3(0)))||any(greaterThan(c, n-1.))) continue; vec4 m = texelFetch(tGI, giAt(l, mod(c+uGIorg[l].xyz, n)), 0); if (fract(m.a) > .3) return m.rgb; } return vec3(0); }
`;
/** Include after GI_GLSL and ROOM_GLSL(). softLight(f, P, n): everything soft that arrives at P, the realm's own rooms included */
export const SOFT_GLSL = /* glsl */`
vec3 softLight(Field f, vec3 P, vec3 n){
#ifdef ROOM_IRR
  return roomIrr(shIrr(n)*uAmbient, P, n)+giGlow(f, n);
#else
  return giOf(f, n);
#endif
}`;

const DIRS = /* glsl */`
#define RAYS ${RAYS}
// sixty directions spread evenly over the sphere. Each of the eight corners of a cell looks along its own set, so what a surface sees comes from 480
vec3 giDir(int k, vec3 cell){ float v = 1.-(float(k)+.5)*(2./float(RAYS)), r = sqrt(max(0., 1.-v*v)), a = float(k)*2.39996323; vec3 d = vec3(r*cos(a), v, r*sin(a)), q = mod(cell, 2.); float j = q.x+2.*q.y+4.*q.z; d.xz = rot2(j*.83)*d.xz; d.xy = rot2(j*1.31)*d.xy; return d; }
flat in vec3 vO, vCell, vB; flat in float vSize; flat in ivec2 vAt; layout(location=0) out vec4 o;
`;
const VS = w => /* glsl */`${PRECISION}
in vec3 position; in vec4 iA; in vec3 iB; uniform vec4 uGIvol, uGIorg[3]; uniform vec2 uAtlas; flat out vec3 vO, vCell, vB; flat out float vSize; flat out ivec2 vAt; // iA: level, cell · iB: lift, trust (< 0: forget this probe), how much of the new light to take
void main(){ vec3 n = uGIvol.xyz, s = mod(iA.yzw, n); int l = int(iA.x+.5), i = int(dot(s, vec3(1., n.x, n.x*n.y))+.5)+l*int(n.x*n.y*n.z+.5); vAt = ivec2(i & ${ROW - 1}, i >> ${Math.log2(ROW)}); vec2 S = vec2(${w}), p = (vec2(vAt)+position.xy*.5+.5)*S;
  gl_Position = vec4(p/uAtlas*2.-1., 0., 1.); ${w === '8., 8.' ? 'if (iB.y < 0.) gl_Position = vec4(2., 2., 2., 1.);' : ''} vSize = uGIorg[l].w; vCell = iA.yzw; vO = (iA.yzw+.5)*vSize+vec3(0., iB.x, 0.); vB = iB; }`;

// uGlassy: how much of the healed world the water gives back (0 = there is none) · how much of its sky · how high above the water the ground still mirrors · which of the two worlds is being lit
const UNDER = /* glsl */`uniform vec4 uGlassy;
bool under(vec3 rd, float t){ return uGlassy.x > 0. && uWaterY > -9e3 && vO.y > uWaterY && rd.y < -1e-4 && vO.y+rd.y*abs(t) < uWaterY-.02; }
`;
const TRACE = /* glsl */`${RAY_GLSL}${UNDER}
void main(){ ivec2 q = ivec2(gl_FragCoord.xy) & 7; int k = q.x+q.y*8; if (k >= RAYS){ o = vec4(0); return; } vec3 rd = giDir(k, vCell), N; float t, m, back; bool hit = traceHit(vO, rd, ${REACH}., t, N, m, back);
  if (uWaterY > -9e3 && rd.y < -1e-4 && vO.y > uWaterY && uGlassy.x > 0.){ float w = (uWaterY-vO.y)/rd.y; bool wet = hit && m < .5 && N.y > .9 && w-t < uGlassy.z/-rd.y; // still water, or a street the rain has turned into a mirror: from here the ray goes on upwards, and what it finds stands in the healed world. The way is kept unfolded, as if that world lay beneath
    if (w < t || wet){ w = min(w, t); vec3 Q = vO+rd*w; Q.y = max(Q.y, uWaterY)+.03; rd.y = -rd.y; hit = traceHit(Q, rd, ${REACH}., t, N, m, back); o = vec4(w+max(t, .01), octE(N), !hit ? -1. : back > .5 ? -3. : m); return; } }
  t = max(t, .01); o = hit ? vec4(back > .5 ? -t : t, octE(N), m) : vec4(${REACH}., 0., 0., -1.); }`;

const LIGHT = () => /* glsl */`${UNDER}${MODEL_DEFS}${SH_EVAL}${FOG}${BRDF}${SHADOW_GLSL}${MATS_GLSL}${GI_GLSL}${ROOM_GLSL()}
uniform sampler2D tHits; uniform vec4 uLampP[${LAMPS}], uLampC[${LAMPS}]; uniform float uLampN;
// light bounces for ever: a hit asks one probe near it, picked by a fixed dice so that many hits together ask all of them
vec3 softAt(vec3 P, vec3 N, vec3 dice){ vec3 n = uGIvol.xyz, b = vec3(0); bool got = false; int L = int(uGIvol.w+.5);
  for (int l = 0; l < 3 && !got; l++){ if (l >= L) break; vec4 o_ = uGIorg[l]; vec3 g = (P+N*.45*o_.w)/o_.w-.5-o_.xyz; if (any(lessThan(g, vec3(0)))||any(greaterThan(g, n-1.))) continue;
    for (int j = 0; j < 2; j++){ vec3 c = min(floor(g+(j == 0 ? dice : 1.-dice)), n-1.); if (dot((c+o_.xyz+.5)*o_.w-P, N) < 0.) continue; ivec2 a = giAt(l, mod(c+o_.xyz, n)); vec4 m = texelFetch(tGI, a, 0); if (fract(m.a) < .3) continue; b = giCos(m.rgb, texelFetch(tGI, a+ivec2(1, 0), 0).rgb, texelFetch(tGI, a+ivec2(2, 0), 0).rgb, texelFetch(tGI, a+ivec2(3, 0), 0).rgb, N); got = true; break; } }
#ifdef ROOM_IRR
  return roomIrr(shIrr(N)*uAmbient, P, N)+b;
#else
  return got ? b : shIrr(N)*uAmbient;
#endif
}
// the healed world has no probes of its own: it knows its sky, and its rooms
vec3 healed(vec3 P, vec3 N){
#ifdef ROOM_IRR
  return roomIrr(shIrr(N)*uAmbient, P, N);
#else
  return shIrr(N)*uAmbient;
#endif
}
void main(){ ivec2 px = ivec2(gl_FragCoord.xy), q = px & 7; int k = q.x+q.y*8; if (k >= RAYS){ o = vec4(0); return; } vec4 h = texelFetch(tHits, px, 0); vec3 rd = giDir(k, vCell), L = vec3(0); bool deep = under(rd, h.x), heal = uGlassy.w > .5; if (deep != heal) discard; // two worlds, two passes: the second one with the sun, the sky and the life of the healed one
  if (h.w < -.5){
#ifdef ROOM_IRR
    if (deep){ vec3 up = vec3(rd.x, -rd.y, rd.z); L = textureLod(tEnv, up, 3.).rgb*uAmbient*uGlassy.y;
  #ifdef ROOM_SPEC
      L = roomSpec(L, vO+rd*((uWaterY-vO.y)/rd.y), up, .6)*uGlassy.x;
  #endif
    }
#else
    L = textureLod(tEnv, vec3(rd.x, deep ? -rd.y : rd.y, rd.z), 3.).rgb*uAmbient*(deep ? uGlassy.y : 1.);
#endif
    if (h.w < -1.5) L = vec3(0);
  } else if (h.x > 0.){ vec3 P = vO+rd*h.x, N = octD(h.yz), al, glow; if (deep) P.y = 2.*uWaterY-P.y; float ro, me; rayMat(h.w, P, al, ro, me, glow); vec3 E = deep ? healed(P, N) : softAt(P, N, hash33(vCell*64.+float(k)));
    float nl = dot(N, uSunDir); if (nl > 0. && max3(uSunColor) > .002){ float s = terrainSun(P); if (s > .01) s *= sunShadowFast(P+N*.2); if (s > .01) E += uSunColor*shaftTint(P)*(s*nl); }
    for (int i = 0; i < ${LAMPS}; i++){ if (float(i) >= uLampN) break; vec3 l = uLampP[i].xyz-P; float d2 = dot(l, l), r2 = uLampP[i].w*uLampP[i].w; if (d2 < r2) E += uLampC[i].rgb*(sq(1.-sq(d2/r2))/(d2+.6)*saturate(dot(N, l)*inversesqrt(d2+1e-4))); }
    L = min(al, vec3(.85))*E+glow; if (deep) L = max(mix(vec3(lum(L)), L, 1.4), vec3(0))*uGlassy.x; else if (uWaveGlow > .01) L += vec3(1., .52, .18)*(frontAt(P)*uWaveGlow*.35); }
  o = vec4(min(L, vec3(40.)), vB.z); }`;

const GATHER = /* glsl */`${UNDER}uniform sampler2D tHits, tRad;
void main(){ if (vB.y < 0.){ o = vec4(0); return; } int j = int(gl_FragCoord.x) & 3; ivec2 B = vAt*8; vec3 S = vec3(0); float a = 0., wa = 1e-4, b = 0., wb = 1e-4, back = 0., solid = 0.;
  for (int k = 0; k < RAYS; k++){ ivec2 q = B+ivec2(k & 7, k >> 3); vec3 d = giDir(k, vCell); vec4 h = texelFetch(tHits, q, 0); float u = j == 0 ? 1. : j == 1 ? d.x : j == 2 ? d.y : d.z; S += texelFetch(tRad, q, 0).rgb*u;
    if (under(d, h.x)){ h.x = (uWaterY-vO.y)/d.y; h.w = 0.; }
    if (j == 0){ solid += step(.5, h.w); back += h.x < 0. ? 1. : 0.; } else { float t = min(abs(h.x)*.8, 2.2*vSize), w = u*u*u*u; if (u > 0.){ a += t*w; wa += w; } else { b += t*w; wb += w; } } }
  float e; if (j == 0){ float buried = smoothstep(.6, .85, back/max(solid, 1.))*step(${(RAYS * .2).toFixed(1)}, solid); e = floor(vB.x/vSize*32.+.5)+.95*vB.y*(1.-buried); } // a probe inside a wall sees only the backs of things: nobody asks it
  else e = floor(saturate(a/wa/(2.2*vSize))*63.+.5)+.96*saturate(b/wb/(2.2*vSize)); o = vec4(S/float(RAYS), e); }`;

/** height of the land, bilinear, without garbage */
const landAt = (T, x, z) => { const n = T.res, u = (x / T.size + .5) * n - .5, v = (z / T.size + .5) * n - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = mod(i, n), b = (a + 1) % n, c = mod(j, n) * n, d = mod(j + 1, n) * n, h = T.h; return (h[c + a] * (1 - f) + h[c + b] * f) * (1 - g) + (h[d + a] * (1 - f) + h[d + b] * f) * g; };

export class GIPass {
  constructor(engine) { this.engine = engine; this.conf = null; this.world = null; this.hurry = 0; this.stats = { rays: 0, relit: 0, bytes: 0 }; this.cam = new THREE.Camera(); this.glassy = new THREE.Vector4(); this.u = { ...GI_UNIFORMS, uGlassy: { value: this.glassy }, tHits: { value: null }, tRad: { value: null }, uLampP: { value: vec4s(LAMPS) }, uLampC: { value: vec4s(LAMPS) }, uLampN: { value: 0 } }; this.score = new Float32Array(LAMPS); }
  get on() { return GI_UNIFORMS.uGIvol.value.w > 0; }
  /** world.solids holds the triangles, terrain the land; rayscene has just been filled */
  setRealm(realm, world) { this.world = world; this.was = null; this.forget(); }
  build(conf) {
    this.conf = conf; for (const t of [this.hits, this.rad, this.atlas]) t?.dispose(); this.hits = this.rad = this.atlas = null; this.stats.rays = this.stats.relit = this.stats.bytes = 0; GI_UNIFORMS.tGI.value = null; if (!conf) return;
    const [nx, ny, nz] = conf.n, N = this.N = nx * ny * nz, L = conf.cells.length, total = this.total = N * L, rows = Math.ceil(total / ROW);
    this.hits = rt(ROW * 8, rows * 8, NEAREST); this.rad = rt(ROW * 8, rows * 8, NEAREST); this.atlas = rt(ROW * 4, rows, NEAREST); this.stats.bytes = (ROW * 8 * rows * 8 * 2 + ROW * 4 * rows) * 8; this.u.tHits.value = this.hits.texture; this.u.tRad.value = this.rad.texture; GI_UNIFORMS.tGI.value = this.atlas.texture; this.rows = rows;
    this.state = new Uint8Array(total); this.lift = new Float32Array(total); this.todo = new Int32Array(L); this.moved = conf.n.map(n => new Uint8Array(n)); this.fresh = new Int32Array(BURST); this.levels = conf.cells.map(cell => ({ cell, org: [0, 0, 0], tab: conf.n.map(n => new Int32Array(n)), new: true }));
    this.order = Uint16Array.from(Array.from({ length: N }, (_, i) => i).sort((a, b) => { const d = i => ((i % nx) + .5 - nx / 2) ** 2 + ((i / nx | 0) % ny + .5 - ny / 2) ** 2 + ((i / nx / ny | 0) + .5 - nz / 2) ** 2; return d(a) - d(b); }).map(i => (i % nx) | ((i / nx | 0) % ny) << 5 | (i / nx / ny | 0) << 10)); // nearest first
    const quad = cap => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; return g; };
    const stage = (geo, mat) => { const s = new THREE.Scene(), m = new THREE.Mesh(geo, mat); m.frustumCulled = false; s.matrixWorldAutoUpdate = false; s.add(m); return s; }, big = new THREE.Vector2(ROW * 8, rows * 8);
    const mat = (name, w, frag, size, more = {}) => new THREE.RawShaderMaterial({ name, glslVersion: THREE.GLSL3, uniforms: { ...G, ...RAY_UNIFORMS, ...this.u, ...room.uniforms, uAtlas: { value: size } }, vertexShader: VS(w), fragmentShader: `${PRECISION}${G_DECL}${COMMON}${DIRS}${frag}`, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...more }); this.mat = (...a) => mat(...a); this.big = big;
    this.gTrace?.dispose(); this.gLight?.dispose(); this.gTrace = quad(BURST); this.gLight = quad(total * 2); this.sTrace = stage(this.gTrace, mat('gi-trace', '8., 8.', TRACE, big)); this.sLight = stage(this.gLight, null); this.sGather = stage(this.gLight, mat('gi-gather', '4., 1.', GATHER, new THREE.Vector2(ROW * 4, rows))); this.was = null; this.forget();
  }
  /** the light on a hit follows the realm's own rooms, so this stage is compiled per realm */
  compile() { if (this.was === room.glsl) return; this.was = room.glsl; const m = this.sLight.children[0]; m.material?.dispose?.(); m.material = this.mat('gi-light', '8., 8.', LIGHT(), this.big, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor }); }
  forget() { if (!this.conf) return; this.state.fill(0); this.todo.fill(this.N); for (const L of this.levels) L.new = true; this.wipe = true; this.hurry = 14; }
  put(L, x, y, z, i, trust, mix) { const n = this.n++, a = this.gLight.attributes.iA.array, b = this.gLight.attributes.iB.array, t = L.tab; a[n * 4] = L.id; a[n * 4 + 1] = t[0][x]; a[n * 4 + 2] = t[1][y]; a[n * 4 + 3] = t[2][z]; b[n * 3] = this.lift[i]; b[n * 3 + 1] = trust; b[n * 3 + 2] = mix; }
  /** the boxes move with the camera in whole cells; a slot that leaves behind is forgotten and born again in front */
  follow() {
    const { conf, state, moved } = this, [nx, ny, nz] = conf.n, cam = G.uCam.value, T = this.world.terrain, U = GI_UNIFORMS; let ground = T ? landAt(T, cam.x, cam.z) : -1e9; if (G.uWaterY.value > -9e3 && cam.y > G.uWaterY.value) ground = Math.max(ground, G.uWaterY.value);
    for (let l = 0; l < this.levels.length; l++) {
      const L = this.levels[l], c = L.cell, cy = Math.max(cam.y, Math.min(ground, cam.y) + 3 * c); L.id = l; U.uGIctr.value[l].set(cam.x, cy, cam.z, 0); const O = L.org, ox = Math.round(cam.x / c) - nx / 2, oy = Math.round(cy / c) - ny / 2, oz = Math.round(cam.z / c) - nz / 2; U.uGIorg.value[l].set(ox, oy, oz, c); if (!L.new && O[0] === ox && O[1] === oy && O[2] === oz) continue;
      O[0] = ox; O[1] = oy; O[2] = oz; for (let a = 0; a < 3; a++) { const n = conf.n[a], t = L.tab[a]; for (let s = 0; s < n; s++) { const v = O[a] + mod(s - O[a], n); moved[a][s] = L.new || t[s] !== v ? 1 : 0; t[s] = v; } } L.new = false;
      for (let z = 0, i = l * this.N; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) if (state[i] && (moved[0][x] | moved[1][y] | moved[2][z])) { if (state[i] !== DEAD) this.put(L, x, y, z, i, -1, 0); state[i] = 0; this.todo[l]++; }
    }
  }
  /** which probes are born now: far levels first (they cover the most), nearest to the camera first. Those deep in the land never are; those just under it are lifted out */
  born(room_) {
    const { conf, state, order, fresh, lift, N } = this, [nx, ny, nz] = conf.n, A = this.gTrace.attributes.iA.array, B = this.gTrace.attributes.iB.array, T = this.world.terrain, wet = G.uWaterY.value > -9e3 && G.uCam.value.y > G.uWaterY.value ? G.uWaterY.value : -1e9; let n = 0;
    for (let l = this.levels.length - 1; l >= 0 && room_ > 0; l--) {
      const L = this.levels[l], c = L.cell, O = L.org; let cap = l ? Math.ceil(room_ * .6) : room_;
      for (let q = 0; q < N && cap > 0 && this.todo[l] > 0; q++) {
        const r = order[q], x = O[0] + (r & 31), y = O[1] + (r >> 5 & 31), z = O[2] + (r >> 10), i = l * N + mod(x, nx) + (mod(y, ny) + mod(z, nz) * ny) * nx; if (state[i]) continue; this.todo[l]--;
        const up = Math.max(T ? landAt(T, (x + .5) * c, (z + .5) * c) : -1e9, wet) + .3 * c - (y + .5) * c; if (up > 1.15 * c) { state[i] = DEAD; continue; }
        lift[i] = Math.max(0, up); state[i] = FRESH; A[n * 4] = l; A[n * 4 + 1] = x; A[n * 4 + 2] = y; A[n * 4 + 3] = z; B[n * 3] = lift[i]; B[n * 3 + 1] = 1; fresh[n++] = i; cap--; room_--;
      }
    } return n;
  }
  /** the strongest lamps around, for the light they throw on what the rays hit */
  lamps() {
    const list = this.engine.lights, P = this.u.uLampP.value, C = this.u.uLampC.value, S = this.score, cam = G.uCam.value; let n = 0;
    for (let q = 0; q < list.length; q++) { const l = list[q]; if (!(l.intensity > .05) || l.radius < 7) continue; const s = l.intensity * l.radius / (60 + l.pos.distanceTo(cam)); let k = n < LAMPS ? n++ : LAMPS; if (k === LAMPS) { if (s <= S[LAMPS - 1]) continue; k--; } while (k > 0 && S[k - 1] < s) { S[k] = S[k - 1]; P[k].copy(P[k - 1]); C[k].copy(C[k - 1]); k--; } S[k] = s; P[k].set(l.pos.x, l.pos.y, l.pos.z, l.radius); C[k].set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, 0); }
    this.u.uLampN.value = n;
  }
  /** what the water gives back: black glass shows the healed world as bright as it is, a wet street a part of it. More than physics would allow: that world is the brightest thing there is, and it has to be felt. A pool shows too little of it to be worth a second pass */
  water() { const W = this.engine.passes.water, p = W.params, g = this.glassy; if (W.enabled && W.mode === 'glass' && this.engine.passes.mirror.enabled) g.set(2.2 * (p.street || p.mirrorGain), p.memory ?? 1, p.street ? .6 : 0, 0); else g.set(0, 0, 0, 0); return g; }
  /** run fn with the sun, the sky and the life of the world in the mirror */
  heal(fn) { const M = this.engine.passes.mirror, life = G.uLifeOverride.value, env = G.tEnv.value, sh = G.tSH.value; M._look(); G.uLifeOverride.value = Math.max(life, M.life); G.tEnv.value = M.sky; G.tSH.value = M.sh; this.glassy.w = 1; fn(); this.glassy.w = 0; M._look(); G.uLifeOverride.value = life; G.tEnv.value = env; G.tSH.value = sh; }
  /** once per frame, after the shadow map, before the G-buffer */
  render() {
    const e = this.engine, conf = CONF[e.quality.gi | 0] || null, V = GI_UNIFORMS.uGIvol.value; if (conf !== this.conf) this.build(conf); if (!conf || !this.world) { V.w = 0; return; }
    const r = e.renderer, { state, conf: { n: [nx, ny, nz] } } = this; V.set(nx, ny, nz, this.levels.length); this.compile(); if (e.passes.taa.u.uReset.value > .5) this.hurry = 14; this.n = 0; if (this.wipe) { this.wipe = false; r.setRenderTarget(this.atlas); r.setClearColor(0, 0); r.clear(true, false, false); }
    const glassy = this.water(); this.follow(); this.lamps(); let left = 0; for (let l = 0; l < this.todo.length; l++) left += this.todo[l]; if (left > this.total * .4) this.hurry = Math.max(this.hurry, 3); const hurry = this.hurry > 0; if (hurry) this.hurry--;
    const base = Math.floor(conf.rays / RAYS), nT = left ? this.born(hurry ? (F.test ? BURST : Math.min(BURST, base * 6)) : base) : 0; let waving = false; for (const w of this.world.waves) if (w.r < w.max) waving = true;
    const mask = (hurry ? (F.test ? 1 : 2) : waving ? 4 : 8) - 1, phase = F.frame & mask, mix = hurry ? 1 : waving ? .85 : .5;
    for (let l = 0, i = 0; l < this.levels.length; l++) { const L = this.levels[l]; for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) { let s = state[i]; if (!s || s === DEAD) continue; if (s === FRESH) { state[i] = hurry ? GROWN : 2; this.put(L, x, y, z, i, hurry ? 1 : .34, 1); continue; } if ((i & mask) !== phase) continue; if (s < GROWN) state[i] = ++s; this.put(L, x, y, z, i, (s - 1) / 3, mix); } }
    const send = (g, n) => { g.instanceCount = n; for (const k of ['iA', 'iB']) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } };
    if (nT) { send(this.gTrace, nT); r.setRenderTarget(this.hits); r.render(this.sTrace, this.cam); } if (this.n) { send(this.gLight, this.n); r.setRenderTarget(this.rad); r.render(this.sLight, this.cam); if (glassy.x > 0) this.heal(() => r.render(this.sLight, this.cam)); r.setRenderTarget(this.atlas); r.render(this.sGather, this.cam); }
    this.stats.rays = nT * RAYS; this.stats.relit = this.n * RAYS; this.stats.left = left - nT;
  }
}
