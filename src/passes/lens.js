// What glass and shutter do, on the anti-aliased HDR picture at output size.
//   depth of field  the radius of a blur disc is a lens constant × (1/focus − 1/z): linear in 1/z, which the temporal pass already keeps. Half size, two layers:
//                   what lies behind gathers only from what is blurred too (nothing sharp bleeds into it), what lies in front spreads over its own edge, and
//                   behind that edge stands what its neighbours show. Which pixels stay sharp is remembered over frames, so hairlines in focus stay whole
//   motion blur     along the motion of this frame, for as long as the shutter is open. Where a tile stands still it costs two taps
// Who asks: photo mode (focus.aperture > 0); a running film (director.cam.aperture 0..1, .focus metres or 0 = what stands in the middle, .shutter seconds; else FILM);
// a realm's grade (dof, focus metres or 0 = the hero, shutter). Nothing asked, nothing moving, or ways.calm: the picture passes through untouched, at no cost.
import * as THREE from 'three';
import { Pass, rt, NEAREST } from '../core/fsq.js';
import { G, F } from '../core/globals.js';
import { ways } from '../ui/ways.js';
const SENSOR = 48, FILM = { aperture: .5, shutter: 1 / 48 }, RINGS = { low: 2, medium: 3, high: 3, ultra: 4 }, STREAK = { low: 7, medium: 12, high: 20, ultra: 28 }; // a 65 mm negative, 48 mm high; f/1.4 … f/22
const DISC = [1, 2, 3, 4].flatMap(j => Array.from({ length: 8 * j }, (_, i) => { const a = (i + j * .5) / (8 * j) * Math.PI * 2, k = Math.PI / 9, b = 1 - .2 * (1 - Math.cos(k) / Math.cos(a % (2 * k) - k)); return `vec2(${(Math.cos(a) * j * b).toFixed(4)},${(Math.sin(a) * j * b).toFixed(4)})`; })); // rings of 8, 16, 24, 32: a round edge, with a hint of nine blades
const COC = /* glsl */`uniform sampler2D tMo, tFocus; uniform vec4 uCoc; // uCoc: half-size pixels of radius per dioptre, focus in dioptres (<0: ask tFocus), longest radius
float coc(float iz){ float f = uCoc.y < 0. ? texelFetch(tFocus, ivec2(0), 0).x : uCoc.y; return clamp(uCoc.x*(f-(iz < 0. ? min(-iz, f) : iz)), -uCoc.z, uCoc.z); } // the mirror sea never stands in front: what it shows is far away\n`;
export class LensPass {
  constructor(engine) {
    this.engine = engine; this.focus = { distance: 0, aperture: 0, blades: 9 }; const T = () => ({ value: null }), V = () => ({ value: new THREE.Vector4() }), u = this.u = { tSrc: T(), tMo: T(), tFocus: T(), tHalf: T(), tTile: T(), tNear: T(), tFar: T(), tMask: T(), uCoc: V(), uK: V(), uMb: V() };
    // the focus puller: what stands in the middle of the picture, nearer things first; follows without haste
    this.puller = new Pass('lens-focus', { uniforms: u, frag: /* glsl */`uniform sampler2D tMo, tFocus; uniform vec4 uK; void main(){ float s = 0., w = 0.; for (int i=0;i<32;i++){ float r = sqrt((float(i)+.5)/32.), a = float(i)*2.39996; float z = abs(texelFetch(tMo, ivec2((.5+vec2(cos(a), sin(a)*uOutRes.x*uOutRes.w)*r*.05)*uRes.xy), 0).w), k = exp(-r*r*2.)*(z+1e-4); s += z*k; w += k; } o = vec4(mix(texelFetch(tFocus, ivec2(0), 0).x, s/w, uK.x)); }` });
    this.half = new Pass('dof-half', { uniforms: u, frag: /* glsl */`uniform sampler2D tSrc, tMask; ${COC} // a: signed radius (near < 0) of the nearest surface in 3×3: the soft rim of a sharp thing must not count as background, nor a hairline this grid has missed
      void main(){ ivec2 c = ivec2((vUV+uJitter)*uRes.xy), mx = ivec2(uRes.xy)-1; float m = 1e3; for (int i=0;i<9;i++) m = min(m, coc(texelFetch(tMo, clamp(c+ivec2(i%3-1, i/3-1), ivec2(0), mx), 0).w)); if (textureLod(tMask, vUV, 0.).x > .04) m = min(m, 0.); o = vec4(textureLod(tSrc, vUV, 0.).rgb, m); }` });
    this.nearest = new Pass('dof-tile', { uniforms: u, frag: /* glsl */`uniform sampler2D tHalf; void main(){ vec2 q = 1./vec2(textureSize(tHalf, 0)), b = floor(gl_FragCoord.xy)*24.; float m = 0.; for (int i=0;i<144;i++) m = max(m, -textureLod(tHalf, (b+(vec2(i%12, i/12)+.5)*2.)*q, 0.).a); o = vec4(m, 0., 0., 0.); }` });
    this.fastest = new Pass('blur-tile', { uniforms: u, frag: /* glsl */`uniform sampler2D tMo; uniform vec4 uMb; void main(){ ivec2 b = ivec2(gl_FragCoord.xy)*24, mx = ivec2(uRes.xy)-1; vec2 m = vec2(0); for (int i=0;i<64;i++){ vec2 v = texelFetch(tMo, min(b+ivec2(i%8, i/8)*3+1, mx), 0).xy*uOutRes.xy; if (dot(v,v) > dot(m,m)) m = v; } m *= uMb.x; o = vec4(m*min(1., uMb.y/max(length(m), 1e-4)), 0., 0.); }` });
    this.spread = new Pass('lens-spread', { uniforms: u, frag: /* glsl */`uniform sampler2D tTile; void main(){ ivec2 c = ivec2(gl_FragCoord.xy), mx = textureSize(tTile, 0)-1; vec2 m = vec2(0); for (int i=0;i<9;i++){ vec2 v = texelFetch(tTile, clamp(c+ivec2(i%3-1, i/3-1), ivec2(0), mx), 0).xy; if (dot(v,v) > dot(m,m)) m = v; } o = vec4(m, 0., 0.); }` });
    this.gather = new Pass('dof-gather', { uniforms: u, out: false, frag: /* glsl */`layout(location=0) out vec4 oNear; layout(location=1) out vec4 oFar; uniform sampler2D tHalf, tTile; uniform vec4 uK; const vec2 D[80] = vec2[80](${DISC});
      void main(){ vec2 q = 1./vec2(textureSize(tHalf, 0)); vec4 c = textureLod(tHalf, vUV, 0.), n = vec4(0); bool front = c.a < -.25; float nr = textureLod(tTile, vUV, 0.).x, fr = max(c.a, 0.), R = max(nr, fr); vec4 f = fr > .25 ? vec4(c.rgb, 1.) : vec4(0); if (R < .5){ oNear = n; oFar = f; return; }
        if (front) n = vec4(c.rgb, 1.)*sq(R/max(-c.a, 1.)); int N = int(uK.y); float k = R/uK.w; // a disc always holds its own centre
        for (int i=0;i<N;i++){ vec2 d = D[i]*k; float l = length(d); vec4 s = textureLod(tHalf, vUV+d*q, 0.);
          if (front ? s.a > min(-.25, c.a*.5) : s.a > .25) f += vec4(s.rgb, 1.)*(front ? 1. : saturate(min(s.a, fr)-l+1.)); else if (s.a < -.25) n += vec4(s.rgb, 1.)*saturate(1.-s.a-l)*sq(R/max(-s.a, 1.)); }
        oNear = vec4(n.rgb/max(n.a, 1e-4), 1.)*saturate(n.a/uK.y*1.08)*smoothstep(.5, 1.6, nr); oFar = f.a > 0. ? vec4(f.rgb/f.a, 1.) : vec4(0); }` });
    // one more small turn between the taps: a point of light becomes a full disc, and the far layer closes under the edges of what is sharp
    this.fill = new Pass('dof-fill', { uniforms: u, out: false, frag: /* glsl */`layout(location=0) out vec4 oNear; layout(location=1) out vec4 oFar; uniform sampler2D tHalf, tTile, tNear, tFar; uniform vec4 uK;
      void main(){ vec2 q = 1./vec2(textureSize(tHalf, 0)); float k = .5/uK.w, a = abs(textureLod(tHalf, vUV, 0.).a)*k, b = textureLod(tTile, vUV, 0.).x*k; vec4 n = textureLod(tNear, vUV, 0.), f = textureLod(tFar, vUV, 0.); vec2 ra = max(a, .7)*q, rb = max(b, .7)*q;
        for (int i=0;i<8;i++){ float t = float(i)*.785398+.3; vec2 d = vec2(cos(t), sin(t)); f += textureLod(tFar, vUV+d*ra, 0.); if (b > .1) n += textureLod(tNear, vUV+d*rb, 0.); } oNear = b > .1 ? n/9. : n; oFar = f/9.; }` });
    this.mask = new Pass('dof-mask', { uniforms: u, frag: /* glsl */`uniform sampler2D tMask; uniform vec4 uK; ${COC} // how much of this pixel is in focus, how much of it belongs to something in front
      void main(){ vec2 p = (vUV+uJitter)*uRes.xy-.5, b = floor(p), f = p-b, m = vec2(0); ivec2 mx = ivec2(uRes.xy)-1; for (int i=0;i<4;i++){ ivec2 k = ivec2(i&1, i>>1); vec2 w = mix(1.-f, f, vec2(k)); float r = 2.*coc(texelFetch(tMo, clamp(ivec2(b)+k, ivec2(0), mx), 0).w); m += w.x*w.y*vec2(1.-smoothstep(.4, 1.6, abs(r)), smoothstep(.4, 1.6, -r)); }
        vec4 v = texelFetch(tMo, min(ivec2(p+.5), mx), 0); vec2 h = vUV-v.xy; float a = uK.z > .5 || any(lessThan(h, vec2(0))) || any(greaterThan(h, vec2(1))) ? 1. : mix(.12, 1., v.z); o = vec4(mix(textureLod(tMask, h, 0.).xy, m, a), 0., 1.); }` });
    this.focused = new Pass('dof-mix', { uniforms: u, frag: /* glsl */`uniform sampler2D tSrc, tNear, tFar, tMask; void main(){ vec3 c = textureLod(tSrc, vUV, 0.).rgb; vec4 f = textureLod(tFar, vUV, 0.), n = textureLod(tNear, vUV, 0.); vec2 m = textureLod(tMask, vUV, 0.).xy;
      if (f.a > .02) c = mix(f.rgb/f.a, c, smoothstep(0., .45, m.x)*smoothstep(.3, .08, m.y)); o = vec4(c*(1.-n.a)+n.rgb, 1.); }` });
    // samples count when they, or we, were fast enough to have met during the exposure; what stands in front smears over what lies behind, not the other way round
    this.blur = new Pass('motion-blur', { uniforms: u, frag: /* glsl */`uniform sampler2D tSrc, tTile, tMo; uniform vec4 uMb;
      void main(){ vec3 c = textureLod(tSrc, vUV, 0.).rgb; vec4 bn = blue(ivec2(gl_FragCoord.xy)); ivec2 mx = ivec2(uRes.xy)-1; vec2 vt = texelFetch(tTile, clamp(ivec2((vUV*uRes.xy+(bn.xy-.5)*10.)/24.), ivec2(0), textureSize(tTile, 0)-1), 0).xy; float L = length(vt); o = vec4(c, 1.); if (L < 1.) return;
        vec4 m = texelFetch(tMo, min(ivec2((vUV+uJitter)*uRes.xy), mx), 0); vec2 v = m.xy*uOutRes.xy*uMb.x; float l = length(v); v *= min(1., uMb.y/max(l, 1e-4)); l = max(min(l, uMb.y)*.5, .5); int n = int(clamp(ceil(L)+1., 3., uMb.z)); /* one tap per pixel as long as that is possible: fewer would show as so many copies of every edge */ float w = float(n)*sq(.5/l), jit = .95*smoothstep(1.0, 2.2, L/float(n)); vec3 s = c*w;
        for (int i=0;i<n;i++){ float t = (float(i)+.5+(bn.z-.5)*jit)/float(n)-.5; vec2 d = ((i&1) == 1 && l > 1. ? v : vt)*t, p = vUV+d*uOutRes.zw; vec4 y = texelFetch(tMo, clamp(ivec2((p+uJitter)*uRes.xy), ivec2(0), mx), 0); float ly = max(min(length(y.xy*uOutRes.xy)*uMb.x, uMb.y)*.5, .5), x = length(d), ay = abs(y.w), am = abs(m.w), z = (ay-am)/max(min(ay, am), 1e-5)*12.;
          float k = saturate(1.+z)*saturate(1.-x/ly)+saturate(1.-z)*saturate(1.-x/l)+2.*smoothstep(1.05, .95, x/ly)*smoothstep(1.05, .95, x/l); s += textureLod(tSrc, p, 0.).rgb*k; w += k; } o = vec4(s/w, 1.); }` });
    const st = { type: THREE.FloatType, ...NEAREST }; this.f0 = rt(1, 1, st); this.f1 = rt(1, 1, st); this.at = {}; this.last = this.seen = 0; this.state = { dof: 0, blur: 0 };
  }
  resize(W, H) { for (const k in this.at) this.at[k].dispose(); this.at = {}; this.W = W; this.H = H; }
  /** a target that exists only once it is needed */
  target(name, w, h, o) { const t = this.at[name]; if (t && t.width === w && t.height === h) return t; t?.dispose(); return this.at[name] = rt(w, h, o); }
  /** the farthest anything can travel across the picture in this frame, in output pixels: the turn of the camera, its step past something 3 m away, the hero's own pace */
  travel(dt) {
    const a = G.uVP.value.elements, b = G.uPrevVP.value.elements, f = G.uCamFwd.value, r = G.uCamRight.value, up = G.uCamUp.value, p = G.uProjInfo.value, c = G.uCam.value; let m = 0;
    for (const [i, j] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = f.x + r.x * i * p.x + up.x * j * p.y, y = f.y + r.y * i * p.x + up.y * j * p.y, z = f.z + r.z * i * p.x + up.z * j * p.y, on = (e, k) => (e[k] * x + e[4 + k] * y + e[8 + k] * z) / Math.max(1e-3, e[3] * x + e[7] * y + e[11] * z); m = Math.max(m, Math.hypot((on(a, 0) - on(b, 0)) * this.W, (on(a, 1) - on(b, 1)) * this.H) / 2); }
    const step = c.distanceTo(G.uPrevCam.value), hero = G.uPlayer.value, pace = Math.abs(G.uPlayerVel.value.length() * dt - step); return m + this.H / (2 * p.y) * Math.max(step / 3, pace / Math.max(1, c.distanceTo(hero)));
  }
  render(src, t) {
    const e = this.engine, r = e.renderer, u = this.u, g = e.grade, q = e.quality.id, now = performance.now(), dt = F.test ? G.uDt.value : Math.min(.05, Math.max(.002, (now - this.last) / 1000)); this.last = now; this.state.dof = this.state.blur = 0; if (ways.calm || !e.passes.taa.moves) return src;
    const D = F.director, film = D?.active ? D.cam : null, photo = this.focus.aperture > 0, A = photo ? this.focus.aperture : film ? film.aperture ?? (q === 'low' ? 0 : FILM.aperture) : q === 'low' ? 0 : g.dof || 0; u.tMo.value = e.passes.taa.moves.texture; let out = src;
    if (A > 0) {
      const p = G.uProjInfo.value, c = G.uCam.value, h = G.uPlayer.value, f = SENSOR / 2 / p.y, N = 22 * (1.4 / 22) ** Math.min(1, A), k = f * f / (N * 1000 * SENSOR) * .25 * this.H * Math.min(1, A * 20); // half-size pixels of radius per dioptre
      const metres = photo ? this.focus.distance : film ? film.focus || 0 : g.focus || Math.max(.5, (h.x - c.x) * G.uCamFwd.value.x + (h.y + 1.1 - c.y) * G.uCamFwd.value.y + (h.z - c.z) * G.uCamFwd.value.z), auto = !(metres > 0); if (auto || k * Math.max(1 / metres, 1.6 - 1 / metres) > .5) out = this.sharpen(r, u, out, k, auto ? -1 : 1 / metres, dt, q);
    }
    const S = film ? film.shutter ?? FILM.shutter : g.shutter ?? 0, share = Math.min(1, S / dt); if (S > 0 && share * (film ? 99 : this.travel(dt)) > 1) out = this.smear(r, u, out, share, q); return out;
  }
  /** depth of field */
  sharpen(r, u, src, k, dioptre, dt, q) {
    const w = this.W >> 1, h = this.H >> 1, T = (n, o) => this.target(n, w, h, o), S = n => this.target(n, Math.ceil(w / 24), Math.ceil(h / 24)); u.uCoc.value.set(k, dioptre, this.H * .01, 0); const cut = this.engine.passes.post.first, one = { type: THREE.UnsignedByteType, format: THREE.RGFormat }, rings = RINGS[q] || 3; u.uK.value.set(cut ? 1 : 1 - Math.exp(-dt * 4.5), 4 * rings * (rings + 1), cut || F.frame - this.seen > 1 ? 1 : 0, rings); this.seen = F.frame; this.state.dof = k;
    if (dioptre < 0) { u.tFocus.value = this.f1.texture; this.puller.render(r, this.f0); u.tFocus.value = this.f0.texture; [this.f0, this.f1] = [this.f1, this.f0]; } else u.tFocus.value = this.f1.texture;
    const m0 = this.target('mask0', this.W, this.H, one), m1 = this.target('mask1', this.W, this.H, one); u.tMask.value = m1.texture; this.mask.render(r, m0); u.tMask.value = m0.texture; this.at.mask0 = m1; this.at.mask1 = m0;
    u.tSrc.value = src.texture; const H = T('half'); this.half.render(r, H); u.tHalf.value = H.texture; const a = S('near0'), b = S('near1'); this.nearest.render(r, a); u.tTile.value = a.texture; this.spread.render(r, b); u.tTile.value = b.texture;
    const g0 = T('g0', { count: 2 }), g1 = T('g1', { count: 2 }); this.gather.render(r, g0); u.tNear.value = g0.textures[0]; u.tFar.value = g0.textures[1]; this.fill.render(r, g1); u.tNear.value = g1.textures[0]; u.tFar.value = g1.textures[1]; const o = this.target('dof', this.W, this.H); this.focused.render(r, o); return o;
  }
  /** motion blur */
  smear(r, u, src, share, q) {
    const R = G.uRes.value, S = n => this.target(n, Math.ceil(R.x / 24), Math.ceil(R.y / 24)), a = S('fast0'), b = S('fast1'); u.uMb.value.set(share, 40 * this.H / R.y, STREAK[q] || 10, 0); this.state.blur = share; this.fastest.render(r, a); u.tTile.value = a.texture; this.spread.render(r, b); u.tTile.value = b.texture; u.tSrc.value = src.texture; const o = this.target('blur', this.W, this.H); this.blur.render(r, o); return o;
  }
}
