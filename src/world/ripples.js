// Liquid calligraphy. Two toroidal height fields travel with the Pilgrim (fine 18 m, wide 100 m) and answer to footsteps, wakes, landings, drops.
// Waves are dispersive (w² = c²k² + bk⁴): short ones outrun long ones, so every touch opens into fine lines ahead and slow rolls behind.
// A second layer remembers where gold was poured: footprints crack into seams, a surf line leaves one drawn stroke. Both heal.
import * as THREE from 'three';
import { Pass, rt, NEAREST } from '../core/fsq.js';
import { G, F } from '../core/globals.js';

const MAX = 24, HZ = 60, LV = [{ dx: .07, c2: .22, b: .00025, visc: .0014, damp: .32 }, { dx: .4, c2: 46, b: 1.6, visc: .06, damp: .35 }];
const PATH = 320, LAGS = [0, .04, .1, .18, .29, .44, .65, .95, 1.4, 2.2]; // steps of the path that are remembered; the wake is drawn through the places where he was so many seconds ago
export const SOFT = 6; const DRIP = 5.7; // slow rings that are drawn at once · seconds between two drops that fall far out
const QUEUE = 160, _p = new THREE.Vector3(), _q = new THREE.Vector3(), _f = new THREE.Vector3(), _a = new THREE.Vector3();

/** merge RIPPLE_U into any material that includes RIPPLE_GLSL */
export const RIPPLE_U = { uRipOn: { value: new THREE.Vector3() }, tRip0: { value: null }, tRip1: { value: null }, tRipG: { value: null }, uRip: { value: new THREE.Vector4(0, 0, 1 / 18, 1 / 100) },
  uTrail: { value: LAGS.map(() => new THREE.Vector4()) }, uTrailN: { value: 0 }, uSoft: { value: Array.from({ length: SOFT }, () => new THREE.Vector4()) }, uSoftK: { value: Array.from({ length: SOFT }, () => new THREE.Vector4()) }, uSoftN: { value: 0 }, uShore: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uShoreK: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) } }; // xz centre, 1/size of each field
export const RIPPLE_GLSL = /* glsl */`
uniform sampler2D tRip0, tRip1, tRipG; uniform vec4 uRip;
struct Rip { vec4 s; vec2 cv; float h, gold, line; }; // slope of the fine field (xy) and the wide one (zw), their crest curvature (1/m), height (m), poured gold 0..1, signed metres to the drawn stroke (9 = none)
// cubic B-spline in four taps: a field seen close must not show its grid
vec4 cubic(sampler2D S, vec2 uv){ vec2 n = vec2(textureSize(S, 0)), p = uv*n-.5, f = fract(p), i = p-f, w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = (4.-6.*f*f+3.*f*f*f)/6., w3 = f*f*f/6., g0 = w0+w1, g1 = 1.-g0, a = (i-.5+w1/g0)/n, b = (i+1.5+w3/g1)/n;
  return (textureLod(S, a, 0.)*g0.x+textureLod(S, vec2(b.x,a.y), 0.)*g1.x)*g0.y + (textureLod(S, vec2(a.x,b.y), 0.)*g0.x+textureLod(S, b, 0.)*g1.x)*g1.y; }
// the water at xz, for a pixel that covers aa metres of it
uniform vec3 uRipOn; // is anything alive in the fine field, the wide field, the gold
Rip ripples(vec2 xz, float aa){ vec2 d = abs(xz-uRip.xy); float m = max(d.x, d.y), a = smoothstep(.45, .33, m*uRip.z), b = smoothstep(.45, .36, m*uRip.w); Rip r = Rip(vec4(0), vec2(0), 0., 0., 9.); if (b <= 0. || uRipOn.x+uRipOn.y <= 0.) return r;
  vec2 pw = xz*uRip.w, pf = xz*uRip.z; vec4 w = uRipOn.y <= 0. ? vec4(0) : (aa < .3 ? cubic(tRip1, pw) : textureLod(tRip1, pw, log2(aa*2.5)))*b, f = a*uRipOn.x <= 0. ? vec4(0) : (aa < .06 ? cubic(tRip0, pf) : textureLod(tRip0, pf, log2(aa*14.)))*a; r.s = vec4(f.xy, w.xy); r.cv = vec2(f.w, w.w); r.h = w.z+f.z;
  if (uRipOn.z > 0.){ vec2 gw = textureLod(tRipG, pw, 0.).zw, gf = textureLod(tRipG, pf, 0.).xy; r.gold = mix(gw.x*b, gf.x, a); r.line = a > .5 ? gf.y : gw.y; } return r; }
vec2 slope(Rip r){ return r.s.xy+r.s.zw; }
// A mirror of curvature c folds the picture of things farther than 1/2c. A wave may squeeze and stretch what it mirrors, like a lens, but it saturates long before it folds anything (a pixel or two for things far away): lines stay lines, gold never turns to crumbs. T = optical distance:
// for the sky t*t/h (t metres away, seen from height h), for a thing D metres beyond the glass that times D/(t+D). xy = the slope that bends, z = the curvature left in it
vec3 lens(Rip r, float T){ vec2 k = 1./(1.+T*vec2(15.*length(vec2(r.cv.x, 16.*length(r.s.xy))), 5.*length(vec2(r.cv.y, 2.*length(r.s.zw))))); return vec3(r.s.xy*k.x+r.s.zw*k.y, dot(r.cv, k)); }
vec2 bend(Rip r, float T){ return lens(r, T).xy; }
// thin light exactly on the crests: distance to a crest = slope / curvature. aa = metres per pixel
float crests(Rip r, float aa){ vec2 c = max(r.cv, vec2(1e-4)), w = vec2(.0045, .015), k = max(w, vec2(aa*.8)), x = min(vec2(length(r.s.xy), length(r.s.zw))/c/k, vec2(9.)); return dot(exp(-x*x)*w/k*smoothstep(vec2(.05,.008), vec2(.85,.15), c), vec2(1., .8)); }
`;

const LAP = /* glsl */`
uniform int uN; ivec2 W(ivec2 p){ return (p+uN)%uN; }
#define LAP9(S, p, ch) ((-20.*texelFetch(S,p,0).ch + 4.*(texelFetch(S,W(p+ivec2(1,0)),0).ch+texelFetch(S,W(p-ivec2(1,0)),0).ch+texelFetch(S,W(p+ivec2(0,1)),0).ch+texelFetch(S,W(p-ivec2(0,1)),0).ch) + texelFetch(S,W(p+ivec2(1,1)),0).ch+texelFetch(S,W(p-ivec2(1,1)),0).ch+texelFetch(S,W(p+ivec2(1,-1)),0).ch+texelFetch(S,W(p+ivec2(-1,1)),0).ch)/6.)
`;
const dcl = LV.map(l => `vec4(${l.dx}, ${l.c2}, ${l.b}, ${l.visc})`).join(','), dmp = LV.map(l => l.damp.toFixed(3)).join(',');

export class Ripples {
  constructor(engine) {
    this.engine = engine; const N = this.N = engine.quality.id === 'low' ? 192 : 256; this.auto = true; this.focus = null; this.queue = new Float32Array(QUEUE * 8); this.n = 0; this.last = -1; this.pos = new THREE.Vector3(); this.walk = 0; this.side = 1; this.beat = 0; this.air = 0; this.fall = 0; this.pulse = -1; this.path = new Float32Array(PATH * 4); this.head = 0; this.clock = 0; this.cut = 0; this.shores = []; this.soft = []; this.sea = false; this.rain = 0; this.drips = 0; this.rings = 0; this.eye = new THREE.Vector3(1e9, 0, 0); this.age = new THREE.Vector3(1e3, 1e3, 1e3); this.asleep = false; // age: seconds since the fine field, the wide field and the gold were touched
    const st = () => rt(N, N, { count: 2, type: THREE.FloatType, ...NEAREST }); this.a = st(); this.b = st(); this.q = rt(N, N, { type: THREE.FloatType, format: THREE.RGFormat, ...NEAREST });
    this.map = rt(N, N, { count: 3, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }); [RIPPLE_U.tRip0.value, RIPPLE_U.tRip1.value, RIPPLE_U.tRipG.value] = this.map.textures; this.map.textures[2].generateMipmaps = false; this.map.textures[2].minFilter = THREE.LinearFilter;
    const u = this.u = { tS0: { value: null }, tS1: { value: null }, tQ: { value: null }, uN: { value: N }, uBase: { value: new THREE.Vector4() }, uBaseP: { value: new THREE.Vector4() }, uK: { value: 0 }, uFade: { value: new THREE.Vector2() }, uDA: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uDB: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) } }; this.N = N;
    this.lap = new Pass('ripple-lap', { uniforms: u, frag: `${LAP}uniform sampler2D tS0, tS1; const vec4 D[2] = vec4[2](${dcl}); void main(){ ivec2 p = ivec2(gl_FragCoord.xy); o = vec4(LAP9(tS0,p,x)/(D[0].x*D[0].x), LAP9(tS1,p,x)/(D[1].x*D[1].x), 0., 1.); }` });
    this.step = new Pass('ripple-step', { uniforms: u, out: false, frag: /* glsl */`${LAP}
      layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform sampler2D tS0, tS1, tQ; uniform vec4 uBase, uBaseP, uDA[${MAX}], uDB[${MAX}]; uniform int uK; uniform vec2 uFade; const vec4 D[2] = vec4[2](${dcl}); const float DAMP[2] = float[2](${dmp});
      // s: height, velocity, gold, stroke. Drops are capsules A→B: uDA = ax,az,bx,bz · uDB = radius, push (m/s), gold, 1 draws a stroke
      vec4 cell(vec4 s, float lapH, float bi, float lapV, int L, vec2 base, vec2 baseP){ vec2 ij = floor(gl_FragCoord.xy); float n = float(uN), dx = D[L].x; vec2 c = base+mod(ij-base, n); if (any(notEqual(c, baseP+mod(ij-baseP, n)))) s = vec4(0,0,0,9);
        vec2 p = (c+.5)*dx, e = abs(c+.5-base-n*.5)/(n*.5); float rim = smoothstep(.72, .95, max(e.x, e.y)); const float dt = 1./${HZ}.;
        for (int i=0;i<${MAX};i++){ if (i >= uK) break; vec4 A = uDA[i], B = uDB[i]; vec2 ab = A.zw-A.xy, ap = p-A.xy; float l2 = dot(ab,ab), k = l2 > 1e-8 ? clamp(dot(ap,ab)/l2, 0., 1.) : 0.; float d = length(ap-ab*k), big = smoothstep(.4, 1., B.x), w = L == 0 ? 1.-big : big; float r = max(B.x, dx*1.7), x = d/r; s.y -= B.y*w*(1.-x*x)*exp(-x*x);
          if (B.z > 0.){ float R = B.w > .5 ? max(.5, dx*3.) : max(B.x*2.1, dx*1.3); float g = B.z*smoothstep(R, R*.15, d); if (B.w > .5){ if (d < R && g >= s.z*.6) s.w = l2 > 1e-8 ? (ab.x*ap.y-ab.y*ap.x)/sqrt(l2) : 9.; } else if (g > s.z) s.w = 9.; s.z = max(s.z, g); } }
        s.y += dt*(D[L].y*lapH - D[L].z*bi + D[L].w*lapV); s.y *= exp(-dt*(DAMP[L]+rim*22.)); s.x = (s.x+dt*s.y)*(1.-rim*.12); s.z *= uFade.x; s.z = max(0., s.z-uFade.y); if (s.z <= 0.) s.w = 9.; vec2 k = c-base; return min(min(k.x, k.y), n-1.-max(k.x, k.y)) < 10. ? vec4(0,0,0,9) : s; } // a still margin: what the moving window uncovers next is always clean
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec2 q = texelFetch(tQ, p, 0).xy; const vec2 i2 = vec2(${LV.map(l => (1 / l.dx / l.dx).toFixed(4)).join(',')});
        o0 = cell(texelFetch(tS0,p,0), q.x, LAP9(tQ,p,x)*i2.x, LAP9(tS0,p,y)*i2.x, 0, uBase.xy, uBaseP.xy); o1 = cell(texelFetch(tS1,p,0), q.y, LAP9(tQ,p,y)*i2.y, LAP9(tS1,p,y)*i2.y, 1, uBase.zw, uBaseP.zw); }` });
    this.bake = new Pass('ripple-map', { uniforms: u, out: false, frag: /* glsl */`${LAP}
      layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; uniform sampler2D tS0, tS1;
      #define SLOPE(S, dx) vec4((texelFetch(S,W(p+ivec2(1,0)),0).x-texelFetch(S,W(p-ivec2(1,0)),0).x)/(2.*dx), (texelFetch(S,W(p+ivec2(0,1)),0).x-texelFetch(S,W(p-ivec2(0,1)),0).x)/(2.*dx), texelFetch(S,p,0).x, -LAP9(S,p,x)/(dx*dx))
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy); o0 = SLOPE(tS0, ${LV[0].dx}); o1 = SLOPE(tS1, ${LV[1].dx}); o2 = vec4(texelFetch(tS0,p,0).zw, texelFetch(tS1,p,0).zw); }` });
    this.clear();
  }
  wipe() { const r = this.engine.renderer; for (const t of [this.a, this.b, this.map]) { r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(true, false, false); } }
  clear() { this.wipe(); this.soft.length = 0; this.eye.x = 1e9; this.age.setScalar(1e3); this.n = 0; this.last = -1; }
  /** one touch: radius in metres, push in m/s (.1 a tear, .5 a foot, 2 a fall; negative lifts), gold 0..1 pours kintsugi light */
  drop(pos, radius = .2, push = .4, gold = 0) { this.stroke(pos, pos, radius, push, gold, false); }
  /** a moving touch from a to b. line: leaves a drawn stroke of gold */
  stroke(a, b, radius, push, gold = 0, line = gold > 0) { if (this.n >= QUEUE) return; const t = this.age; if (radius < 1) t.x = 0; if (radius > .4) t.y = 0; if (gold > 0) t.z = 0; const q = this.queue, i = this.n++ * 8; q[i] = a.x; q[i + 1] = a.z; q[i + 2] = b.x; q[i + 3] = b.z; q[i + 4] = radius; q[i + 5] = push; q[i + 6] = gold; q[i + 7] = line ? 1 : 0; }
  /** one slow ring that opens here and bends whatever the black glass shows: speed (m/s), life (s), metres from crest to crest at the start and how much more per metre travelled, bend (pixels of a screen 1600 wide), light on its crest */
  ring(x, z, { r = .05, speed = .3, life = 6, width = .24, grow = .10, bend = 9, light = 1, age = 0 } = {}) { const a = this.soft; if (a.length > 15) a.shift(); a.push({ x, z, r, speed, life, width, grow, bend, light, age, k: 0, seed: (this.rings = (this.rings + 1) % 97) * 3.7 }); }
  /** a drop falls somewhere into the picture, left or right of the middle. Near or far, its ring grows to the same size for the eye */
  drip(age = 0) {
    const n = this.drips++, h = k => { const v = Math.sin((n + 1) * k) * 43758.5453; return v - Math.floor(v); }, c = this.engine.camera.position, F_ = G.uCamFwd.value, p = G.uProjInfo.value, up = c.y - G.uWaterY.value, e = .24 + .16 * h(78.2), u = (n & 1 ? 1 : -1) * (.24 + .30 * h(12.9)) * p.x; if (up < .3 || F.world?.terrain) return;
    _p.set(F_.x, 0, F_.z).normalize(); const far = up / Math.tan(e), x = c.x + (_p.x - _p.z * u) * far, z = c.z + (_p.z + _p.x * u) * far, R = 230 * 2 * p.y / 900 * up / Math.sin(e); if (far < 60) this.ring(x, z, { speed: R / 8, life: 8, width: R * .20, grow: .07, age });
  }
  /** slow rings travel, and the strongest of them are drawn */
  roll(dt) {
    const a = this.soft, S = RIPPLE_U.uSoft.value, K = RIPPLE_U.uSoftK.value, c = this.engine.camera.position; if (this.sea) { if (this.eye.distanceTo(c) > 6) { this.drip(4.6); this.drip(1.9); this.rain = 0; } this.eye.copy(c); if ((this.rain += dt) > DRIP) { this.rain -= DRIP; this.drip(); } }
    for (const o of a) { o.age += dt; const u = o.age / o.life; o.k = u >= 1 ? 0 : Math.min(1, u * 9) * (1 - u * u); } for (let i = a.length; i--;) if (a[i].age >= a[i].life) a.splice(i, 1);
    const show = a.length > SOFT ? [...a].sort((p, q) => q.k * q.bend - p.k * p.bend).slice(0, SOFT) : a; show.forEach((o, i) => { const r = o.r + o.speed * o.age; S[i].set(o.x, o.z, r, r - o.speed * dt); K[i].set(o.width + o.grow * r, o.bend * o.k, o.light * o.k, o.seed); }); RIPPLE_U.uSoftN.value = show.length;
  }
  /** a foot. side: -1 left, 1 right. Animation may call this itself after setting ripples.auto = false */
  footstep(pos, yaw = 0, side = 1, power = 1) { _f.set(pos.x + Math.cos(yaw) * .13 * side, 0, pos.z - Math.sin(yaw) * .13 * side); if (this.sea) this.drop(_f, .2, .2 * power, Math.min(1, .75 * power)); else this.drop(_f, .13, .62 * power, Math.min(1, .75 * power)); this.ring(_f.x, _f.z, { r: .28, speed: .9, life: 1.1, width: .30, grow: .45, bend: 10 * Math.min(1, power), light: 2 }); }
  /** what the Pilgrim does to the water in dt seconds while moving a → b */
  touch(a, b, dt) {
    const P = F.player; this.cut = 0; if (!P || !this.auto) return; const h = b.y - G.uWaterY.value, on = P.grounded && Math.abs(h) < .35, d = Math.hypot(b.x - a.x, b.z - a.z), v = d / Math.max(dt, 1e-4);
    if (!on) { this.air += dt; this.fall = Math.min(this.fall, P.vel.y, (b.y - a.y) / Math.max(dt, 1e-4)); if (h > 0 && h < 3 && v > 9) this.stroke(a, b, 1, .2 * (1 - h / 3) * Math.min(1, d / 2)); return; } // skimming: the air we push
    if (this.air > .12) { const k = Math.min(1, -this.fall / 14); this.drop(b, .22, .5 + 1.1 * k, .35 + .35 * k); this.drop(b, 1.1, 1.4 * k); this.ring(b.x, b.z, { r: .3, speed: 1.6, life: 2.6, width: .4, grow: .16, bend: 10, light: 1.4 }); } this.air = 0; this.fall = 0;
    if (P.state === 'surf' || v > 14) { this.cut = Math.min(1, v / 22); this.walk = 0; } // the wake is drawn from his path, not simulated: a clean V at any speed, and glass between its arms
    else if (v > .5) { this.cut = this.sea ? 0 : -.9 * Math.min(1, Math.max(0, (v - 4.5) / 5)); this.walk += d; const stride = .62 + v * .13; if (this.walk > stride) { this.walk %= stride; this.side *= -1; this.footstep(b, P.yaw, this.side, .6 + v * .06); } this.beat = 0; }
    else { const n = Math.floor((this.beat += dt) / .62); if (n !== this.pulse) { this.pulse = n; if (n % 5 === 0) this.ring(b.x, b.z); } } // standing still, the heart still reaches the water: a ring every fifth beat
  }
  /** the path: x, z, time, how deep he cuts (surfing), or below zero how hard he runs */
  mark(p) { const h = this.path, i = (this.head = (this.head + 1) % PATH) * 4; h[i] = p.x; h[i + 1] = p.z; h[i + 2] = this.clock; h[i + 3] = this.cut; }
  still(p) { const h = this.path; for (let i = 0; i < PATH; i++) { h[i * 4] = p.x; h[i * 4 + 1] = p.z; h[i * 4 + 2] = this.clock - (PATH - 1 - i) / 60; h[i * 4 + 3] = 0; } this.head = PATH - 1; }
  trail() {
    const h = this.path, T = RIPPLE_U.uTrail.value, end = LAGS[LAGS.length - 1]; let i = this.head, left = PATH - 1, any = 0;
    for (let k = 0; k < LAGS.length; k++) {
      const at = this.clock - LAGS[k]; while (left > 0 && h[i * 4 + 2] > at) { i = (i + PATH - 1) % PATH; left--; } const a = i * 4, b = (i === this.head ? i : (i + 1) % PATH) * 4, d = h[b + 2] - h[a + 2], u = d > 1e-5 ? Math.min(1, Math.max(0, (at - h[a + 2]) / d)) : 0;
      const w = (h[a + 3] + (h[b + 3] - h[a + 3]) * u) * Math.pow(1 - LAGS[k] / end, 1.4); T[k].set(h[a] + (h[b] - h[a]) * u, h[a + 1] + (h[b + 1] - h[a + 1]) * u, LAGS[k], w); any = Math.max(any, Math.abs(w));
    } RIPPLE_U.uTrailN.value = any > .01 ? LAGS.length : 0;
  }
  /** something that stands in the water, or drips into it, keeps it moving for ever. An ellipse: centre, direction of its long axis, half length, half width (metres), strength */
  shore(x, z, ax, az, hx, hz, k = 1, show = null) { const s = { x, z, ax, az, hx, hz, k, show, d: 0 }; this.shores.push(s); return s; }
  pick() { // the four nearest to the eye are drawn
    const c = this.engine.camera.position, S = RIPPLE_U.uShore.value, K = RIPPLE_U.uShoreK.value; for (const s of this.shores) s.d = Math.hypot(s.x - c.x, s.z - c.z) - Math.max(s.hx, s.hz);
    for (let i = 0; i < 4; i++) { let b = null; for (const s of this.shores) if (s.d < 40 && s.show?.value !== 0 && (!b || s.d < b.d)) b = s; if (b) { S[i].set(b.x, b.z, b.ax / b.hx, b.az / b.hx); K[i].set(1 / b.hz, b.k * (b.show?.value ?? 1)); b.d = 1e9; } else K[i].set(1, 0); }
  }
  get awake() { return this.age.x < 14 || this.age.y < 16 || this.age.z < 9; }
  update() {
    const p = this.focus || F.player?.pos; if (!p) return; const dt = this.last < 0 ? 0 : F.time - this.last; this.last = F.time; if (dt < 0 || this.pos.distanceTo(p) > Math.max(3, 90 * dt)) { this.pos.copy(p); this.still(p); this.soft.length = 0; if (this.auto) for (const age of [3.7, .6]) this.ring(p.x, p.z, { age }); } // set down elsewhere: that is no stroke
    const n = Math.min(F.test ? 100 : 4, Math.round(dt * 60)) || (dt > 0 ? 1 : 0); _q.copy(this.pos); // tests skip rendered frames: live through the gap
    for (let i = 1; i <= n; i++) { _p.lerpVectors(_q, p, i / n); _a.copy(this.pos); this.clock += dt / n; if (dt / n < .1) this.touch(_a, _p, dt / n); this.mark(_p); this.pos.copy(_p); this.age.addScalar(dt / n); if (this.awake) { this.asleep = false; this.advance(); } }
    if (!this.awake && !this.asleep) { this.asleep = true; this.wipe(); } const t = this.age; RIPPLE_U.uRipOn.value.set(t.x < 14 ? 1 : 0, t.y < 16 ? 1 : 0, t.z < 9 ? 1 : 0); // untouched water costs nothing
    if (n && !this.asleep) { const u = this.u, r = this.engine.renderer; [u.tS0.value, u.tS1.value] = this.a.textures; this.bake.render(r, this.map); } RIPPLE_U.uRip.value.set(this.pos.x, this.pos.z, 1 / (this.N * LV[0].dx), 1 / (this.N * LV[1].dx)); this.trail(); this.pick(); this.roll(dt);
  }
  advance() {
    const u = this.u, r = this.engine.renderer, N = this.N, B = u.uBase.value; u.uBaseP.value.copy(B); B.set(Math.floor(this.pos.x / LV[0].dx) - N / 2, Math.floor(this.pos.z / LV[0].dx) - N / 2, Math.floor(this.pos.x / LV[1].dx) - N / 2, Math.floor(this.pos.z / LV[1].dx) - N / 2); const k = Math.min(MAX, this.n), q = this.queue; for (let i = 0; i < k; i++) { u.uDA.value[i].fromArray(q, i * 8); u.uDB.value[i].fromArray(q, i * 8 + 4); } if (k) { q.copyWithin(0, k * 8, this.n * 8); this.n -= k; }
    u.uFade.value.set(Math.exp(-1 / HZ / 1.8), .05 / HZ); u.uK.value = k; [u.tS0.value, u.tS1.value] = this.a.textures; this.lap.render(r, this.q); u.tQ.value = this.q.texture; this.step.render(r, this.b); [this.a, this.b] = [this.b, this.a]; u.uBaseP.value.copy(B);
  }
}
