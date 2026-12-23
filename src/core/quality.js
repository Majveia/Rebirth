// Quality tiers + dynamic resolution. Every tier has a budget of pixels it shades (inner) and of pixels it shows (maxOut); TSR carries one to the other.
// mirror: size of the reflected world (glass 1.7 times that, never above 1) · mirrorAA: samples per pixel · mirrorFine: how much finer than one frame its memory is, 0 = it has none
// The governor moves the inner resolution first, where nobody sees it; only when that is not enough does it give up output pixels.
import { F } from './globals.js';
export const TIERS = {
  low:    { id: 'low',    maxOut: 1.55e6, inner: .52e6, scale: .62, minScale: .45, shadow: 1024, ao: true,  vol: 12, mirror: .4,  mirrorAA: 0, mirrorFine: 1,  flora: .35, particles: .4,  clouds: .5,  gi: 0, texture: 512 },
  medium: { id: 'medium', maxOut: 3.7e6,  inner: 1.3e6, scale: .67, minScale: .45, shadow: 1536, ao: true,  vol: 16, mirror: .5,  mirrorAA: 4, mirrorFine: 1,  flora: .6,  particles: .7,  clouds: .75, gi: 1, texture: 1024 },
  high:   { id: 'high',   maxOut: 8.3e6,  inner: 2.4e6, scale: .75, minScale: .45, shadow: 2048, ao: true,  vol: 20, mirror: .6,  mirrorAA: 4, mirrorFine: 1.34,  flora: 1,   particles: 1,   clouds: 1,   gi: 2, texture: 1024 },
  ultra:  { id: 'ultra',  maxOut: 8.3e6,  inner: 4.4e6, scale: .75, minScale: .5,  shadow: 2048, ao: true,  vol: 28, mirror: .75, mirrorAA: 4, mirrorFine: 1.5, flora: 1.4, particles: 1.5, clouds: 1.3, gi: 3, texture: 2048 },
};
const nameOf = gl => { try { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return ''; } };
/** how fast is this GPU really? Plain arithmetic on a small target, best of a few rounds, in billions of operations per millisecond (about = teraflops). ~0.1 s */
export function probe(gl) {
  if (probe.is !== undefined) return probe.is; let tf = 0; const own = [];
  try {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); own.push(() => gl.deleteShader(x)); return x; }, S = 512, LOOPS = 256, p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position = vec4(float(gl_VertexID&1)*4.-1., float(gl_VertexID>>1)*4.-1., 0., 1.); }'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float; out vec4 o; uniform float k; void main(){ vec4 a = gl_FragCoord.xyxy*.001+k, b = a.yzwx; for (int i = 0; i < ${LOOPS}; i++){ a = a*b+.37; b = b*a.wxyz-.21; a = clamp(a, -2., 2.); b = b*.93+a.zwxy*.07; } o = a+b; }`));
    gl.linkProgram(p); own.push(() => gl.deleteProgram(p)); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw 0;
    const tex = gl.createTexture(), fb = gl.createFramebuffer(), vao = gl.createVertexArray(); own.push(() => { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); gl.deleteVertexArray(vao); }); gl.bindVertexArray(vao); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S, S); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, S, S); gl.useProgram(p); const u = gl.getUniformLocation(p, 'k'), px = new Uint8Array(4), round = n => { const t = performance.now(); for (let i = 0; i < n; i++) { gl.uniform1f(u, i * .01 + t % 1); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    round(1); let n = 1, t = round(1); const T0 = performance.now(); while (t < 9 && n < 512) { n *= t < 2 ? 4 : 2; t = round(n); } const idle = Math.min(round(0), round(0)); for (let i = 0; i < 4 && performance.now() - T0 < 220; i++) t = Math.min(t, round(n)); // the clock of an idle GPU needs a moment to rise
    tf = n * S * S * LOOPS * 32 / Math.max(.2, t - idle) / 1e9;
  } catch { tf = 0; }
  own.forEach(f => f()); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(null); return probe.is = tf;
}
export function guessTier(gl) {
  const mobile = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches, name = nameOf(gl), mem = navigator.deviceMemory || 8; if (/SwiftShader|llvmpipe|Basic Render/i.test(name)) return 'low';
  const tf = probe(gl); if (mobile) return tf > 1.4 || /Apple (A1[6-9]|A2|M)|Adreno \(TM\) (7[3-9]|8)|Immortalis|Xclipse 9/i.test(name) ? 'medium' : 'low';
  if (/RTX [3-9]0[7-9]0|RTX [45]0[6-9]0|RX (6[8-9]|7[7-9]|9)\d\d|M[1-9] (Max|Ultra)/i.test(name) || tf > 9) return 'ultra';
  return tf > 2.6 && mem > 4 ? 'high' : tf > .7 || !tf ? 'medium' : 'low';
}
/** how much of the output is shaded in earnest: the tier's budget, never coarser than TSR can carry */
export const scaleFor = (q, W, H) => F.test ? q.scale : Math.min(1, Math.max(q.minScale + .05, Math.sqrt(q.inner / (W * H))));
export class Governor { // keeps frame time inside budget: inner resolution first, output pixels last, and it remembers what failed
  constructor(engine, target = 1000 / 60) { this.e = engine; this.target = target; this.avg = target; this.cool = 3; this.enabled = true; this.good = this.bad = this.long = 0; this.bar = 9; this.wait = 25; this.until = 0; this.t = 0; this.gpu = 0; this.thrift = 0; this.x = F.test ? null : engine.gl.getExtension('EXT_disjoint_timer_query_webgl2'); }
  /** around a frame: how long did the GPU really work? (where the browser tells) */
  open() { if (!this.x || this.q || F.frame % 5) return; const g = this.e.gl; this.q = g.createQuery(); g.beginQuery(this.x.TIME_ELAPSED_EXT, this.q); this.on = true; }
  close() { const g = this.e.gl; if (this.on) { g.endQuery(this.x.TIME_ELAPSED_EXT); this.on = false; return; } if (!this.q || !g.getQueryParameter(this.q, g.QUERY_RESULT_AVAILABLE)) return; const ms = g.getQueryParameter(this.q, g.QUERY_RESULT) / 1e6, off = g.getParameter(this.x.GPU_DISJOINT_EXT); g.deleteQuery(this.q); this.q = null; if (!off && ms > .05 && ms < 600) this.gpu = this.gpu ? this.gpu + (ms - this.gpu) * .2 : ms; }
  /** the scene is being changed or built: do not judge these seconds */
  rest(s = 2) { this.cool = Math.max(this.cool, s); this.avg = Math.min(this.avg, this.target); this.good = this.bad = 0; }
  tick(ms, dt) {
    if (!this.enabled || this.busy || F.test || document.hidden) return; this.t += dt; if (ms > 250) { if (++this.long < 3) return; } else this.long = 0; // one long picture is a hiccup, three in a row are a slow machine
    this.avg += (Math.min(ms, 500) - this.avg) * (this.long ? .3 : .06); if ((this.cool -= Math.max(dt, this.long ? ms / 1000 : 0)) > 0) return; const e = this.e, q = e.quality, s = e.scale, over = this.avg / this.target;
    if (over > 1.22) {
      this.good = 0; if (s > q.minScale + .005) { if (this.t - this.up < 12) { this.bar = s; this.until = this.t + (this.wait = Math.min(600, this.wait * 2)); } e.setScale(Math.max(q.minScale, s * Math.max(.72, 1 / Math.sqrt(over)))); this.cool = 1.4; } // raised, and it failed: leave that height alone for a while
      else if ((this.bad += Math.max(dt, ms / 1000)) > 2.2 && over > 1.3 && this.thrift < 5) { this.bad = 0; if (this.t - this.up < 12) this.until = this.t + (this.wait = Math.min(600, this.wait * 2)); e.setThrift(++this.thrift); this.cool = 2.2; }
    } else if (over < 1.07) {
      this.bad = 0; const step = this.thrift && s >= q.scale - .005 ? 1.4 : 1.12 ** 2, room = this.gpu ? this.gpu * step < this.target * .84 : this.t > this.until; if (!room || (s >= q.scale - .005 && !this.thrift) || (s * 1.12 >= this.bar && this.t < this.until)) { this.good = 0; return; }
      if ((this.good += dt) > (this.gpu ? 2.5 : 6)) { this.good = 0; this.up = this.t; this.cool = 3; if (s < q.scale - .005) e.setScale(Math.min(q.scale, s * 1.12)); else e.setThrift(--this.thrift); }
    } else this.good = this.bad = 0;
  }
}
