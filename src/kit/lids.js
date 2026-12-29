// Eyes for the colossi: lids that turn about the line from corner to corner, and what waits behind them. Shared by the Sleeper and the King.
import * as THREE from 'three';
import { surfaceMesh } from '../core/surface.js';
import { kitSurface } from './surf.js';
import { clamp, RAD } from './geo.js';
export const glf = x => (+x).toFixed(6).replace(/0+$/, '0'), glv = a => `vec${a.length}(${a.map(glf)})`;
/** GLSL for both stages. lid(p, n, o) moves a vertex: o = 1 as modelled (open), 0 = shut */
export const lidGLSL = E => /* glsl */`
const float HALF_ = ${glf(E.half)}; const vec3 EC = ${glv(E.C)}, EE = ${glv(E.e)}, EF = ${glv(E.f)}, EU = ${glv(E.u)}; uniform vec2 uLid; const float LID_OPEN = ${glf(E.open ?? .78)}; // never wider than a calm gaze
vec2 lidEdges(float s){ float g = pow(max(0., 1.-s*s*${glf(1 / E.half ** 2)}), .8), c = ${glf(E.shut * RAD)}; return vec2(c+${glf((E.up - E.shut) * RAD)}*g, c+(${glf((E.low - E.shut) * RAD)})*g); }
const float EYE_SHUT = ${glf(E.shut * RAD)};
float lidTurn(vec3 q, float o){ float s = dot(q, EE), fw = dot(q, EF), up = dot(q, EU), rho = length(vec2(fw, up)); if (fw < 0. || rho > 2.3 || abs(s) > ${glf(E.rx)}) return 0.; float phi = atan(up, fw), c = ${glf(E.shut * RAD)}, w = 1.-smoothstep(1.85, 2.3, rho); const float FOLD = ${glf(E.fold * RAD)}, FOOT = ${glf(E.foot * RAD)}; if (phi > FOLD || phi < FOOT) return 0.; vec2 e = lidEdges(s); if (phi > (e.x+e.y)*.5) return (c+(e.x-c)*o-.035*(1.-o)-e.x)*(FOLD-max(phi, e.x))/(FOLD-e.x)*w; return (c+(e.y-c)*o-e.y)*(min(phi, e.y)-FOOT)/(e.y-FOOT)*w; }
void lid(inout vec3 p, inout vec3 n, float o){ float sg = p.x < 0. ? -1. : 1.; vec3 q = vec3(p.x*sg, p.yz)-EC; if (dot(q, q) > 9.) return; float a = lidTurn(q, o); if (a == 0.) return; float c = cos(a), s = sin(a); vec3 m = vec3(n.x*sg, n.yz); float F = dot(q, EF), U = dot(q, EU), mf = dot(m, EF), mu = dot(m, EU); q = EC+EE*dot(q, EE)+EF*(F*c-U*s)+EU*(F*s+U*c); m = EE*dot(m, EE)+EF*(mf*c-mu*s)+EU*(mf*s+mu*c); p = vec3(q.x*sg, q.yz); n = vec3(m.x*sg, m.yz); }
`;
/** fragment: the line of the lashes and a gold thread along both lids. Needs lidGLSL in pars, p = vOP, uU = metres per unit; writes gold */
export const LID_EDGE = 'if (is(T_PLAIN)) { vec3 q_ = vec3(abs(p.x), p.yz)-EC; float s_ = dot(q_, EE), f_ = dot(q_, EF), u_ = dot(q_, EU), r_ = length(vec2(f_, u_)); if (f_ > 0. && r_ > 1.36 && r_ < 1.8 && abs(s_) < HALF_*.985) { float a_ = atan(u_, f_); vec2 e_ = lidEdges(s_); float t_ = (a_-e_.x)*r_, b_ = (e_.y-a_)*r_, up_ = step(e_.x+e_.y, 2.*a_), k_ = mix(b_, t_, up_), fade_ = smoothstep(1., .8, abs(s_)/HALF_); s.albedo *= 1.-mix(.35, .85, up_)*(1.-smoothstep(.02, mix(.05, .10, up_), k_)); gold = max(gold, ink(abs(k_-mix(.085, .15, up_))*uU-.05, .05, px)*fade_*mix(.6, 1., up_)); } }';
/** vertex body for the face itself (after a rig, before instancing) */
export const LID_VERTEX = 'if (aTag.y < .5){ float o_ = LID_OPEN*(uMirrorPass > .5 ? 1. : uLid.x); vec3 n_ = ln; lid(lp, ln, o_); lid(lq, n_, LID_OPEN*uLid.y); }';
// an iris like a small galaxy: slow arms of dust around a dark, quiet pupil with one ember in it, and a ring of gold where it meets the white
const IRIS = (a, b, core, white) => /* glsl */`
const float IR = .93; float sg = vOP.x < 0. ? -1. : 1.; vec3 c = vec3(EC.x*sg, EC.yz), cam = (uInv*vec4(uCam, 1.)).xyz, F0 = normalize(vec3(.05*sg, -.10, 1.)), g = normalize(cam-c); float ca = dot(g, F0); const float CM = .925; if (ca < CM) g = normalize(F0*CM+normalize(g-F0*ca)*sqrt(1.-CM*CM));
vec3 R = normalize(cross(vec3(0,1,0), g)), U = cross(g, R), q = vOP-c, vd = normalize(vOP-cam); vec2 uv = vec2(dot(q, R), dot(q, U)), par = vec2(dot(vd, R), dot(vd, U))/max(-dot(vd, g), .4), w = (uv+par*.16)/IR; float r = length(uv)/IR, ri = length(w), px = length(fwidth(uv))/IR;
float sp = atan(w.y, w.x)+2.4*log(ri+.10)+uTime*.05; vec3 dq = vec3(cos(sp)*ri*5., sin(sp)*ri*5., 3.+uTime*.03); float dust = vnoise(dq)*.5+vnoise(dq*2.1+7.)*.3+vnoise(dq*4.3+3.)*.2, arm = pow(.5+.5*cos(sp*2.+dust*3.2), 1.7);
vec3 col = mix(vec3(.004,.007,.030), ${glv(a)}, smoothstep(.2, .95, ri))+arm*mix(${glv(core)}, ${glv(b)}, smoothstep(.25, .85, ri))*(.25+1.1*dust)*(1.-smoothstep(.5, .98, ri)); vec2 cell = floor(w*26.), st = fract(w*26.)-.5; float hs = hash12(cell); col += vec3(1.,.93,.82)*smoothstep(.86, 1., hs)*exp(-dot(st, st)*60.)*2.2*(.6+.4*sin(uTime*1.3+hs*40.));
col *= 1.-(1.-smoothstep(.20, .36, ri))*.97; col += vec3(1.,.72,.38)*exp(-dot(w-vec2(.02), w-vec2(.02))*420.)*2.6;
float iris = 1.-smoothstep(1.-px, 1.+px, r), ring = (1.-smoothstep(.0, .075, abs(r-.955)))+.35*exp(-abs(r-.955)*18.); vec3 qa = vec3(q.x*sg, q.yz); float phi = atan(dot(qa, EU), dot(qa, EF)), open = uMirrorPass > .5 ? 1. : uLid.x; vec2 ed = lidEdges(dot(qa, EE)); float up_ = EYE_SHUT+(ed.x-EYE_SHUT)*LID_OPEN*open, sh = smoothstep(-.03, .40, up_-phi)*.82+.18;
s.albedo = mix(mix(${glv(white)}, ${glv(white.map(x => x * .32))}, smoothstep(1., 1.8, r))*mix(.5, 1., sh), vec3(.010), iris); s.rough = .07; s.ao = sh; s.model = iris > .5 ? M_LIT : M_SSS; s.param = iris > .5 ? 0. : .6; s.emissive = (vec3(.55,.62,.80)*.030*(1.-iris)+col*iris*.85+vec3(1.,.60,.20)*ring*.95*mix(.3, 1., iris))*sh*smoothstep(.0, .3, open)*uShine;
`;
/** the pair of eyeballs. colours: outer dust, arms, heart, the white of the eye. update(matrixWorld) once per frame */
export function makeEyes(E, uLid, { outer = [.020, .065, .20], arms = [.13, .27, .60], heart = [1.05, .62, .27], white = [.50, .50, .52], shine = 1 } = {}) {
  const uInv = { value: new THREE.Matrix4() }, uShine = { value: shine }, surf = kitSurface({ name: 'eyes', mat: 's.albedo = vec3(.6);', uniforms: { uLid, uInv, uShine }, pars: `uniform mat4 uInv; uniform float uShine;\n${lidGLSL(E)}`, after: IRIS(outer, arms, heart, white), shadow: false });
  const nu = 40, nv = 28, P = [], N = [], I = []; for (const sg of [1, -1]) { const b = P.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const s = Math.sin((i / nu - .5) * 3.0), a = (j / nv - .5) * 2.4 - .12, q = Math.sqrt(1 - s * s); for (let k = 0; k < 3; k++) { const c = Math.cos(a) * E.f[k] + Math.sin(a) * E.u[k]; P.push((E.C[k] + s * E.ball[0] * E.e[k] + q * E.ball[1] * c) * (k ? 1 : sg)); N.push((s * E.e[k] / E.ball[0] + q * c / E.ball[1]) * (k ? 1 : sg)); } if (i < nu && j < nv) { const A = b + i * (nv + 1) + j, B = A + nv + 1; if (sg > 0) I.push(A, B, B + 1, A, B + 1, A + 1); else I.push(A, B + 1, B, A, A + 1, B + 1); } } }
  const g = new THREE.BufferGeometry(), n = P.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aBake', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(255), 4, true)); g.setAttribute('aTag', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); g.setIndex(I); g.computeBoundingSphere();
  const mesh = surfaceMesh(g, surf, { name: 'eyes', shadow: false }); return { mesh, surf, update(m) { uInv.value.copy(m).invert(); }, dispose() { surf.dispose(); g.dispose(); } };
}
/** when the lids move: follow life (open once it comes, for `hold` seconds, with slow blinks), or do as uLids.value says (0 = follow life) */
export class LidMotion {
  constructor({ hold = Infinity, blink = 11 } = {}) { this.uLid = { value: new THREE.Vector2() }; this.uLids = { value: 0 }; this.hold = hold; this.blink = blink; this.o = 0; this.since = -1; }
  update(dt, time, life) { this.since = life > .6 ? (this.since < 0 ? 0 : this.since + dt) : -1; const want = this.since > 1.2 && this.since < 1.2 + this.hold ? 1 : 0; this.o += (want - this.o) * Math.min(1, dt * (want ? .9 : 1.4)); const b = Math.exp(-((((time + 3) % this.blink - 5) / .32) ** 2)), dream = .014 * Math.max(0, Math.sin(time * .37) * Math.sin(time * 5.1) * Math.sin(time * 1.3)), v = this.uLid.value; v.y = v.x; v.x = clamp(this.uLids.value > 0 ? this.uLids.value : this.o * (1 - .96 * b) + (1 - this.o) * dream); }
}
