// Liquid calligraphy. Two toroidal height fields travel with the Pilgrim (fine 18 m, wide 100 m) and answer to footsteps, wakes, landings, drops.
// Waves are dispersive (w² = c²k² + bk⁴): short ones outrun long ones, so every touch opens into fine lines ahead and slow rolls behind.
// A second layer remembers where gold was poured: footprints crack into seams, a surf line leaves one drawn stroke. Both heal.
import * as THREE from 'three';
import { Pass, rt, NEAREST } from '../core/fsq.js';
import { G, F } from '../core/globals.js';

const MAX = 24, HZ = 120, LV = [{ dx: .07, c2: .6, b: .0045, visc: .005, damp: .45 }, { dx: .4, c2: 14, b: 6, visc: .06, damp: .3 }];
const QUEUE = 160, _p = new THREE.Vector3(), _q = new THREE.Vector3(), _f = new THREE.Vector3(), _t = new THREE.Vector3(), _a = new THREE.Vector3();

/** merge RIPPLE_U into any material that includes RIPPLE_GLSL */
export const RIPPLE_U = { uRipOn: { value: new THREE.Vector3() }, tRip0: { value: null }, tRip1: { value: null }, tRipG: { value: null }, uRip: { value: new THREE.Vector4(0, 0, 1 / 18, 1 / 100) } }; // xz centre, 1/size of each field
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
// A mirror of curvature c tears the picture of things farther than 1/2c. This slope bends, but is held well short of tearing. T = optical distance:
// for the sky t*t/h (t metres away, seen from height h), for a thing D metres beyond the glass that times D/(t+D)
vec2 bend(Rip r, float T){ float a = length(vec2(r.cv.x, 11.*length(r.s.xy))), b = length(vec2(r.cv.y, 1.8*length(r.s.zw))); return r.s.xy/(1.+7.*a*T) + r.s.zw/(1.+7.*b*T); }
// thin light exactly on the crests: distance to a crest = slope / curvature. aa = metres per pixel
float crests(Rip r, float aa){ vec2 c = max(r.cv, vec2(1e-4)), w = vec2(.0045, .015), k = max(w, vec2(aa*.8)), x = min(vec2(length(r.s.xy), length(r.s.zw))/c/k, vec2(9.)); return dot(exp(-x*x)*w/k*smoothstep(vec2(.10,.012), vec2(1.1,.17), c), vec2(1., .8)); }
`;

const LAP = /* glsl */`
uniform int uN; ivec2 W(ivec2 p){ return (p+uN)%uN; }
#define LAP9(S, p, ch) ((-20.*texelFetch(S,p,0).ch + 4.*(texelFetch(S,W(p+ivec2(1,0)),0).ch+texelFetch(S,W(p-ivec2(1,0)),0).ch+texelFetch(S,W(p+ivec2(0,1)),0).ch+texelFetch(S,W(p-ivec2(0,1)),0).ch) + texelFetch(S,W(p+ivec2(1,1)),0).ch+texelFetch(S,W(p-ivec2(1,1)),0).ch+texelFetch(S,W(p+ivec2(1,-1)),0).ch+texelFetch(S,W(p+ivec2(-1,1)),0).ch)/6.)
`;
const dcl = LV.map(l => `vec4(${l.dx}, ${l.c2}, ${l.b}, ${l.visc})`).join(','), dmp = LV.map(l => l.damp.toFixed(3)).join(',');

export class Ripples {
  constructor(engine) {
    this.engine = engine; const N = this.N = engine.quality.id === 'low' ? 192 : 256; this.auto = true; this.focus = null; this.queue = new Float32Array(QUEUE * 8); this.n = 0; this.last = -1; this.pos = new THREE.Vector3(); this.walk = 0; this.side = 1; this.beat = 0; this.air = 0; this.fall = 0; this.glide = 0; this.skating = false; this.tip = new THREE.Vector3(); this.age = new THREE.Vector3(1e3, 1e3, 1e3); this.asleep = false; // age: seconds since the fine field, the wide field and the gold were touched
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
          if (B.z > 0.){ float R = B.w > .5 ? max(.5, dx*3.) : max(B.x*3.2, dx*1.3); float g = B.z*smoothstep(R, R*.15, d); if (B.w > .5){ if (d < R && g >= s.z*.6) s.w = l2 > 1e-8 ? (ab.x*ap.y-ab.y*ap.x)/sqrt(l2) : 9.; } else if (g > s.z) s.w = 9.; s.z = max(s.z, g); } }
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
  clear() { this.wipe(); this.age.setScalar(1e3); this.n = 0; this.last = -1; }
  /** one touch: radius in metres, push in m/s (.1 a tear, .5 a foot, 2 a fall; negative lifts), gold 0..1 pours kintsugi light */
  drop(pos, radius = .2, push = .4, gold = 0) { this.stroke(pos, pos, radius, push, gold, false); }
  /** a moving touch from a to b. line: leaves a drawn stroke of gold */
  stroke(a, b, radius, push, gold = 0, line = gold > 0) { if (this.n >= QUEUE) return; const t = this.age; if (radius < 1) t.x = 0; if (radius > .4) t.y = 0; if (gold > 0) t.z = 0; const q = this.queue, i = this.n++ * 8; q[i] = a.x; q[i + 1] = a.z; q[i + 2] = b.x; q[i + 3] = b.z; q[i + 4] = radius; q[i + 5] = push; q[i + 6] = gold; q[i + 7] = line ? 1 : 0; }
  /** a foot. side: -1 left, 1 right. Animation may call this itself after setting ripples.auto = false */
  footstep(pos, yaw = 0, side = 1, power = 1) { _f.set(pos.x + Math.cos(yaw) * .13 * side, 0, pos.z - Math.sin(yaw) * .13 * side); this.drop(_f, .13, 1.15 * power, Math.min(1, .8 * power)); }
  /** what the Pilgrim does to the water in dt seconds while moving a → b */
  touch(a, b, dt) {
    const P = F.player; if (!P || !this.auto) return; const h = b.y - G.uWaterY.value, on = P.grounded && Math.abs(h) < .35, d = Math.hypot(b.x - a.x, b.z - a.z), v = d / Math.max(dt, 1e-4);
    if (!on) { this.air += dt; this.fall = Math.min(this.fall, P.vel.y, (b.y - a.y) / Math.max(dt, 1e-4)); if (h > 0 && h < 3 && v > 9) this.stroke(a, b, .9, .35 * (1 - h / 3) * Math.min(1, d / 1.8)); return; } // skimming: the air we push
    if (this.air > .12) { const k = Math.min(1, -this.fall / 14); this.drop(b, .3, 1.2 + 3 * k, .6 + .4 * k); this.drop(b, 1.1, 2.6 * k); } this.air = 0; this.fall = 0;
    if (P.state === 'surf' || v > 14) { // gliding is skating: the weight sways from edge to edge, so the groove is drawn like a brush line, pressed and lifted
      const k = Math.min(1.25, v / 24), f = (this.glide += d) * .8, sway = Math.sin(f) * .30 * k, press = .25 + .75 * Math.cos(f) ** 2; _t.set(b.x + (b.z - a.z) / d * sway, 0, b.z - (b.x - a.x) / d * sway); if (!this.skating) this.tip.copy(a);
      this.stroke(this.tip, _t, .2, .27 * k * press * Math.min(1, d / .4), .5 + .4 * press, true); this.stroke(this.tip, _t, 1.05, 1.15 * k * press * Math.min(1, d / 2.1)); this.tip.copy(_t); this.skating = true; this.walk = 0; return; }
    this.skating = false;
    if (v > .5) { this.walk += d; const stride = .62 + v * .13; if (this.walk > stride) { this.walk %= stride; this.side *= -1; this.footstep(b, P.yaw, this.side, .6 + v * .06); } this.beat = 0; }
    else if ((this.beat += dt) > 2.6) { this.beat = 0; this.drop(b, .22, .34); } // standing still, the heart still reaches the water
  }
  get awake() { return this.age.x < 14 || this.age.y < 16 || this.age.z < 9; }
  update() {
    const p = this.focus || F.player?.pos; if (!p) return; const dt = this.last < 0 ? 0 : F.time - this.last; this.last = F.time; if (dt < 0 || this.pos.distanceTo(p) > Math.max(3, 90 * dt)) this.pos.copy(p); // set down elsewhere: that is no stroke
    const n = Math.min(F.test ? 100 : 4, Math.round(dt * 60)) || (dt > 0 ? 1 : 0); _q.copy(this.pos); // tests skip rendered frames: live through the gap
    for (let i = 1; i <= n; i++) { _p.lerpVectors(_q, p, i / n); _a.copy(this.pos); if (dt / n < .1) this.touch(_a, _p, dt / n); this.pos.copy(_p); this.age.addScalar(dt / n); if (this.awake) { this.asleep = false; this.advance(); } }
    if (!this.awake && !this.asleep) { this.asleep = true; this.wipe(); } const t = this.age; RIPPLE_U.uRipOn.value.set(t.x < 14 ? 1 : 0, t.y < 16 ? 1 : 0, t.z < 9 ? 1 : 0); // untouched water costs nothing
    if (n && !this.asleep) { const u = this.u, r = this.engine.renderer; [u.tS0.value, u.tS1.value] = this.a.textures; this.bake.render(r, this.map); } RIPPLE_U.uRip.value.set(this.pos.x, this.pos.z, 1 / (this.N * LV[0].dx), 1 / (this.N * LV[1].dx));
  }
  advance() {
    const u = this.u, r = this.engine.renderer, N = this.N, B = u.uBase.value; u.uBaseP.value.copy(B); B.set(Math.floor(this.pos.x / LV[0].dx) - N / 2, Math.floor(this.pos.z / LV[0].dx) - N / 2, Math.floor(this.pos.x / LV[1].dx) - N / 2, Math.floor(this.pos.z / LV[1].dx) - N / 2); const k = Math.min(MAX, this.n), q = this.queue; for (let i = 0; i < k; i++) { u.uDA.value[i].fromArray(q, i * 8); u.uDB.value[i].fromArray(q, i * 8 + 4); } if (k) { q.copyWithin(0, k * 8, this.n * 8); this.n -= k; }
    u.uFade.value.set(Math.exp(-1 / HZ / 3.6), .03 / HZ); for (let s = 0; s < 2; s++) { u.uK.value = s ? 0 : k; [u.tS0.value, u.tS1.value] = this.a.textures; this.lap.render(r, this.q); u.tQ.value = this.q.texture; this.step.render(r, this.b); [this.a, this.b] = [this.b, this.a]; u.uBaseP.value.copy(B); }
  }
}
