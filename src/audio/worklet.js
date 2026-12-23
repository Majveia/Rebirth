// Runs on the audio thread. Loaded as text through a blob: URL, so: no imports in this file. Everything else is built from plain nodes,
// and all of these have a plain stand-in (desk.js), because a sandboxed page may refuse worklets.
//   rb-cloud    granular shimmer that eats the music itself, so it is always in tune
//   rb-hall     the far half of a room
//   rb-master   mono bass, glue, a little tape, true-peak limiter
const SR = sampleRate, N = 128, DT = N / SR, TAU = Math.PI * 2;
let _s = 0x1f123bb5; const rnd = () => { _s ^= _s << 13; _s ^= _s >>> 17; _s ^= _s << 5; return (_s >>> 0) / 4294967296; }, db = x => 10 ** (x / 20);
const HANN = new Float32Array(1025); for (let i = 0; i < 1025; i++) HANN[i] = .5 - .5 * Math.cos(TAU * i / 1024);

class Cloud extends AudioWorkletProcessor {
  constructor() { super(); this.M = 1 << 18; this.l = new Float32Array(this.M); this.r = new Float32Array(this.M); this.w = 0; this.G = Array.from({ length: 14 }, () => ({ on: 0, p: 0, v: 1, t: 0, n: 1, a: 0, b: 0 })); this.dens = 9; this.up = [2, 2, 2, 2, 4, 3, 1, 1.5, -2, -1]; this.port.onmessage = e => { const d = e.data; if (d.end) this.end = true; if (d.z) { this.l.fill(0); this.r.fill(0); this.G.forEach(g => { g.on = 0; }); } if (d.dens !== undefined) this.dens = d.dens; if (d.up) this.up = d.up; }; }
  process(ins, outs) {
    if (this.end) return false; const x = ins[0], L = outs[0][0], R = outs[0][1], M = this.M, k = M - 1, l = this.l, r = this.r; let w = this.w; if (x.length) { const a = x[0], b = x[1] || a; for (let j = 0; j < N; j++) { l[(w + j) & k] = a[j]; r[(w + j) & k] = b[j]; } } else for (let j = 0; j < N; j++) l[(w + j) & k] = r[(w + j) & k] = 0; this.w = w = (w + N) & k;
    if (rnd() < this.dens * DT) { const g = this.G.find(q => !q.on); if (g) { g.on = 1; g.v = this.up[rnd() * this.up.length | 0]; g.n = (.14 + rnd() * .34) * SR | 0; g.t = 0; const back = Math.max(0, g.n * (g.v - 1)) + (.05 + rnd() * rnd() * 2.6) * SR; g.p = w - back; const a = rnd() * Math.PI / 2, v = .5 + rnd() * .5; g.a = Math.cos(a) * v; g.b = Math.sin(a) * v; } }
    for (const g of this.G) { if (!g.on) continue; let p = g.p, t = g.t; const e = Math.min(N, g.n - t); for (let j = 0; j < e; j++) { const i = Math.floor(p), f = p - i, h = HANN[(t / g.n * 1024) | 0], s0 = l[i & k] + (l[(i + 1) & k] - l[i & k]) * f, s1 = r[i & k] + (r[(i + 1) & k] - r[i & k]) * f; L[j] += (s0 * .8 + s1 * .2) * h * g.a; R[j] += (s1 * .8 + s0 * .2) * h * g.b; p += g.v; t++; } g.p = p; g.t = t; if (t >= g.n) g.on = 0; }
    return true;
  }
}
registerProcessor('rb-cloud', Cloud);

/** eight corridors of unequal length, each opening into all the others. The walls breathe a little, so nothing rings */
class Hall extends AudioWorkletProcessor {
  constructor(o) {
    super(); const p = o.processorOptions, two = n => 2 ** Math.ceil(Math.log2(n)), S = SR / 48000; this.port.onmessage = e => { if (e.data.end) this.end = true; }; this.p = p; this.n = two(Math.max(...p.ways) + N + 64); this.z = p.ways.map(() => new Float32Array(this.n)); this.X = p.ways.map(() => new Float32Array(N)); this.at = p.ways.slice(); this.ph = p.ways.map((_, i) => i * 1.7); this.lp = p.ways.map(() => 0);
    this.pre = Math.round(p.pre * SR); this.pn = two(this.pre + N + 1); this.pl = new Float32Array(this.pn); this.pr = new Float32Array(this.pn); this.tl = this.tr = 0; this.A = [[229, 347, 523, 787], [241, 367, 547, 811]].map(l => l.map(n => new Float32Array(Math.round(n * S)))); this.ai = [[0, 0, 0, 0], [0, 0, 0, 0]]; this.u = new Float32Array(N); this.v = new Float32Array(N); this.w = 0; this.rest = 1e9;
  }
  process(ins, outs) {
    if (this.end) return false; const x = ins[0], a = x[0], b = x[1] || a, L = outs[0][0], R = outs[0][1], { p, n, z, X, u, v, pl, pr, w } = this, K = n - 1, P = this.pn - 1, H = Math.SQRT1_2 / 2, g = p.gain, [dp, df] = p.door; if (a) this.rest = 0; else if ((this.rest += DT) > p.life) return true; this.w = (w + N) & 0x3fffffff;
    for (let j = 0; j < N; j++) { const i = (w + j) & P, r = (w + j - this.pre) & P; pl[i] = a ? a[j] : 0; pr[i] = b ? b[j] : 0; const l = pl[r], q = pr[r]; this.tl += (l - this.tl) * dp; this.tr += (q - this.tr) * dp; u[j] = this.tl + (l - this.tl) * df; v[j] = this.tr + (q - this.tr) * df; }
    for (let c = 0; c < 2; c++) { const s = c ? v : u; for (let e = 0; e < 4; e++) { const B = this.A[c][e], M = B.length; let i = this.ai[c][e]; for (let j = 0; j < N; j++) { const d = B[i], y = s[j] + .62 * d; B[i] = y; s[j] = d - .62 * y; if (++i === M) i = 0; } this.ai[c][e] = i; } }
    for (let i = 0; i < 8; i++) { const B = z[i], Y = X[i], k = p.k[i], [al, m] = p.wall[i], d0 = this.at[i], d1 = this.at[i] = p.ways[i] + 9 * Math.sin(this.ph[i] += TAU * (.13 + i * .047) * DT), st = 1 - (d1 - d0) / N; let y = this.lp[i], q = w - d0 + n; for (let j = 0; j < N; j++) { const t = q | 0, c = B[t & K], s = c + (B[(t + 1) & K] - c) * (q - t); y += (s - y) * al; Y[j] = (y + (s - y) * m) * k + 1e-18; q += st; } this.lp[i] = y; }
    const [a0, a1, a2, a3, a4, a5, a6, a7] = X, [b0, b1, b2, b3, b4, b5, b6, b7] = z;
    for (let j = 0; j < N; j++) {
      const s0 = a0[j], s1 = a1[j], s2 = a2[j], s3 = a3[j], s4 = a4[j], s5 = a5[j], s6 = a6[j], s7 = a7[j], p0 = s0 + s1, p1 = s0 - s1, p2 = s2 + s3, p3 = s2 - s3, p4 = s4 + s5, p5 = s4 - s5, p6 = s6 + s7, p7 = s6 - s7, q0 = p0 + p2, q1 = p1 + p3, q2 = p0 - p2, q3 = p1 - p3, q4 = p4 + p6, q5 = p5 + p7, q6 = p4 - p6, q7 = p5 - p7, i = (w + j) & K, l = u[j] * .5, r = v[j] * .5;
      b0[i] = (q0 + q4) * H + l; b1[i] = (q1 + q5) * H + r; b2[i] = (q2 + q6) * H - l; b3[i] = (q3 + q7) * H + r; b4[i] = (q0 - q4) * H + l; b5[i] = (q1 - q5) * H - r; b6[i] = (q2 - q6) * H - l; b7[i] = (q3 - q7) * H - r; L[j] = (s0 + s1 - s2 + s3 + s4 - s5 - s6 - s7) * g; R[j] = (s0 - s1 + s2 + s3 - s4 + s5 - s6 - s7) * g;
    } return true;
  }
}
registerProcessor('rb-hall', Hall);

// 4x oversampling kernel of ITU-R BS.1770 (two of its four phases; the others are these reversed)
const TP0 = [.001708984375, .010986328125, -.0196533203125, .033203125, -.0594482421875, .1373291015625, .97216796875, -.102294921875, .047607421875, -.026611328125, .014892578125, -.00830078125], TP1 = [-.0291748046875, .029296875, -.0517578125, .089111328125, -.16650390625, .465087890625, .77978515625, -.2003173828125, .1015625, -.0582275390625, .0330810546875, -.0189208984375];
class Master extends AudioWorkletProcessor {
  constructor(o) {
    super(); const p = o?.processorOptions || {}; this.ceil = db(p.ceiling ?? -1.2); this.LA = Math.round(.0022 * SR); this.D = this.LA + 5; this.dl = new Float32Array(512); this.dr = new Float32Array(512); this.i = 0; this.hx = new Float32Array(24); this.hy = new Float32Array(24); this.hi = 0; this.mq = new Float32Array(1024); this.mt = new Int32Array(1024); this.mh = 0; this.me = 0; this.n = 0; this.rel = 1; this.box = new Float32Array(this.LA).fill(1); this.bs = this.LA; this.bi = 0; this.slow = 1;
    const hp = (f, q) => { const w = TAU * f / SR, al = Math.sin(w) / 2 / q, c = Math.cos(w), a0 = 1 + al; return [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0, 0, 0]; }; this.dcL = hp(22, .7); this.dcR = hp(22, .7); this.side = hp(p.mono ?? 125, .7); this.scL = hp(110, .6); this.pw = 0; this.gc = 1; this.thr = p.glue ?? -21; this.drive = p.drive ?? .85; this.bias = .03; this.xl = this.xr = Math.tanh(this.bias * this.drive) / this.drive; this.yl = this.yr = 0; this.hot = 0;
  }
  bq(c, x) { const y = c[0] * x + c[5]; c[5] = c[1] * x - c[3] * y + c[6]; c[6] = c[2] * x - c[4] * y + 1e-20; return y; }
  process(ins, outs) {
    const x = ins[0], L = outs[0][0], R = outs[0][1] || L; if (!x.length) { if (this.idle > SR * .1) return true; this.idle = (this.idle || 0) + N; } else this.idle = 0; const a = x[0] || this.zero || (this.zero = new Float32Array(N)), b = x[1] || a, LA = this.LA;
    for (let j = 0; j < N; j++) {
      let l = this.bq(this.dcL, a[j]), r = this.bq(this.dcR, b[j]); const m = (l + r) * .5, s = this.bq(this.side, (l - r) * .5); l = m + s; r = m - s;
      const e = this.bq(this.scL, m) ** 2 * 1.6 + s * s; this.pw += (e - this.pw) * (e > this.pw ? 1.5e-4 : 9e-5); if ((j & 15) === 0) { const lv = 4.343 * Math.log(this.pw + 1e-12), over = lv - this.thr; this.gt = over > 0 ? 10 ** (-over * .32 / 20) : 1; } this.gc += (this.gt - this.gc) * 4e-4; l *= this.gc; r *= this.gc;
      const d = this.drive; l = Math.tanh((l + this.bias) * d) / d; r = Math.tanh((r + this.bias) * d) / d; const l0 = l, r0 = r; l = this.yl = l - this.xl + .9988 * this.yl; r = this.yr = r - this.xr + .9988 * this.yr; this.xl = l0; this.xr = r0; // the warmth is a little lopsided: take its DC out again
      const hi = this.hi; this.hx[hi] = this.hx[hi + 12] = l; this.hy[hi] = this.hy[hi + 12] = r; this.hi = hi === 11 ? 0 : hi + 1; const pk = Math.max(Math.abs(l), Math.abs(r)); this.hot = pk > this.ceil * .55 ? 12 : this.hot - 1; let tp = pk; if (this.hot > 0) { const h0 = this.hi; for (let c = 0; c < 2; c++) { const h = c ? this.hy : this.hx; let p0 = 0, p1 = 0, p2 = 0, p3 = 0; for (let i = 0; i < 12; i++) { const v = h[h0 + i]; p0 += v * TP0[i]; p1 += v * TP1[i]; p2 += v * TP1[11 - i]; p3 += v * TP0[11 - i]; } tp = Math.max(tp, Math.abs(p0), Math.abs(p1), Math.abs(p2), Math.abs(p3)); } }
      const g = tp > this.ceil ? this.ceil / tp : 1, n = this.n++; while (this.me > this.mh && this.mq[(this.me - 1) & 1023] >= g) this.me--; this.mq[this.me & 1023] = g; this.mt[this.me & 1023] = n; this.me++; while (this.mt[this.mh & 1023] <= n - LA - 6) this.mh++; const mn = this.mq[this.mh & 1023]; this.slow += (Math.min(mn, this.rel) - this.slow) * 1e-4; this.rel = mn < this.rel ? mn : this.rel + (mn - this.rel) * (this.slow < .8 ? 1.2e-4 : 3.5e-4); this.bs += this.rel - this.box[this.bi]; this.box[this.bi] = this.rel; this.bi = this.bi + 1 === LA ? 0 : this.bi + 1; const k = Math.min(1, this.bs / LA);
      const w = this.i; this.dl[w] = l; this.dr[w] = r; const q = (w - this.D) & 511; this.i = (w + 1) & 511; L[j] = this.dl[q] * k; if (R !== L) R[j] = this.dr[q] * k;
    }
    if (this.n > 1e9) { this.mh = this.me = this.n = 0; } return true;
  }
}
registerProcessor('rb-master', Master);
