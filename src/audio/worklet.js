// Runs on the audio thread. Loaded as text (Blob URL), so: no imports in this file.
//   rb-ensemble  breathing choir, bowed strings, solo reed / flute / voice: many slightly wrong players through a shared body
//   rb-cloud     granular shimmer that eats the music itself, so it is always in tune
//   rb-acid      one squelching bass line
//   rb-master    mono bass, glue, tape, true-peak limiter
const SR = sampleRate, N = 128, DT = N / SR, TAU = Math.PI * 2, TS = 2048;
let _s = 0x1f123bb5; const rnd = () => { _s ^= _s << 13; _s ^= _s >>> 17; _s ^= _s << 5; return (_s >>> 0) / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd()), db = x => 10 ** (x / 20), clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const NOISE = new Float32Array(65536 + N); for (let i = 0; i < NOISE.length; i++) NOISE[i] = rnd() * 2 - 1;
const HANN = new Float32Array(1025); for (let i = 0; i < 1025; i++) HANN[i] = .5 - .5 * Math.cos(TAU * i / 1024);
const coef = T => 1 - Math.exp(-DT * 3.4 / Math.max(.004, T)); // two of these in a row reach the goal in about T seconds, with no corner

// ---- sources: one band-limited cycle per octave of harmonics
const HARM = {
  glottal: k => (k === 1 ? 1.2 : 1) / k,
  bow: k => (.45 + .55 * Math.abs(Math.sin(Math.PI * k / 9.3))) / k * Math.exp(-k / 70),
  reed: k => (k & 1 ? 1 : .42) / k ** .82 * Math.exp(-k / 26),
  flute: k => [0, 1, .30, .16, .05, .028, .012, .006][k] || 0,
};
const TABS = {}; function tables(name) {
  if (TABS[name]) return TABS[name]; const out = [], acc = new Float64Array(TS); let k = 1;
  for (let H = 1; H <= 512; H *= 2) { for (; k <= H; k++) { const a = HARM[name](k); if (!a) continue; const w = TAU * k / TS, c = 2 * Math.cos(w); let y1 = Math.sin(-w), y2 = Math.sin(-2 * w); for (let i = 0; i < TS; i++) { const y = c * y1 - y2; acc[i] += a * y; y2 = y1; y1 = y; } } const t = new Float32Array(TS + 1); t.set(acc); t[TS] = t[0]; out.push(t); }
  return TABS[name] = out;
}
// ---- bodies: resonances as [Hz], [dB], [bandwidth Hz]. Voices by register and vowel; instruments have one
const V = (f, g, b) => [f, g, b];
const BODY = {
  S: { m: V([280, 1150, 2600, 3700, 4900], [0, -26, -38, -40, -56], [80, 170, 220, 240, 280]), u: V([325, 700, 2700, 3800, 4950], [0, -14, -34, -38, -56], [55, 80, 170, 180, 200]), o: V([450, 800, 2830, 3800, 4950], [0, -9, -23, -24, -48], [70, 90, 130, 150, 160]), a: V([800, 1150, 2900, 3900, 4950], [0, -5, -25, -21, -44], [90, 100, 140, 150, 170]), e: V([400, 1900, 2800, 3600, 4950], [0, -18, -18, -34, -52], [70, 110, 140, 160, 200]) },
  A: { m: V([270, 1080, 2400, 3500, 4700], [0, -25, -36, -40, -56], [80, 160, 220, 240, 280]), u: V([325, 700, 2530, 3500, 4950], [0, -12, -30, -38, -60], [55, 80, 170, 180, 200]), o: V([450, 800, 2830, 3500, 4950], [0, -8, -20, -28, -52], [70, 90, 130, 150, 160]), a: V([760, 1150, 2800, 3500, 4950], [0, -4, -21, -30, -54], [90, 100, 140, 150, 170]), e: V([400, 1600, 2700, 3300, 4950], [0, -20, -24, -34, -58], [70, 110, 140, 160, 200]) },
  T: { m: V([260, 980, 2250, 2900, 3400], [0, -24, -30, -34, -42], [70, 150, 200, 220, 240]), u: V([350, 600, 2700, 2900, 3300], [0, -14, -22, -20, -32], [55, 70, 130, 150, 170]), o: V([400, 800, 2600, 2800, 3000], [0, -9, -17, -17, -30], [60, 85, 130, 140, 150]), a: V([650, 1080, 2650, 2900, 3250], [0, -6, -13, -14, -26], [85, 95, 140, 150, 160]), e: V([400, 1700, 2600, 3200, 3580], [0, -15, -16, -18, -24], [70, 90, 120, 140, 160]) },
  B: { m: V([240, 900, 2100, 2600, 3100], [0, -24, -30, -36, -44], [70, 150, 200, 220, 240]), u: V([350, 600, 2400, 2675, 2950], [0, -17, -31, -29, -36], [55, 70, 130, 150, 170]), o: V([400, 750, 2400, 2600, 2900], [0, -10, -22, -22, -38], [60, 80, 130, 140, 150]), a: V([600, 1040, 2250, 2450, 2750], [0, -7, -14, -14, -24], [80, 90, 130, 140, 150]), e: V([400, 1620, 2400, 2800, 3100], [0, -13, -15, -17, -22], [70, 90, 120, 140, 160]) },
  violin: { x: V([282, 466, 548, 880, 1320, 2650], [-4, 0, 0, -5, -6, -3], [42, 46, 52, 170, 320, 1500]) },
  viola: { x: V([222, 356, 420, 700, 1080, 2150], [-4, 0, 0, -5, -6, -5], [36, 42, 48, 150, 280, 1300]) },
  cello: { x: V([104, 176, 208, 400, 720, 1650], [-3, 0, -1, -4, -7, -8], [24, 28, 34, 110, 240, 1000]) },
  bass: { x: V([62, 101, 118, 235, 460, 1050], [-3, 0, -1, -4, -8, -12], [18, 22, 26, 80, 170, 700]) },
  duduk: { x: V([480, 980, 1650, 2700, 3600], [0, -3, -11, -21, -30], [190, 240, 330, 420, 520]) },
};
const KINDS = {
  choir: { tab: 'glottal', body: ['S', 'A', 'T', 'B'], parts: [0, 0, 1, 1, 2, 2, 3, 3], pan: [-.5, -.15, .55, .2, -.35, .3, -.12, .12], n: 4, det: 8, vib: [5.4, .5, 19], drift: 8, lag: .16, scoop: .35, noise: .02, tilt: [620, 3.7], bw: 1.45, gain: .60, direct: .05, spread: .42, rise: 1 },
  strings: { tab: 'bow', body: ['violin', 'violin', 'viola', 'cello', 'bass'], parts: [0, 0, 1, 1, 2, 2, 3, 4], pan: [-.6, -.35, -.1, .15, .4, .3, .5, .15], n: 4, det: 7, vib: [5.8, .5, 13], drift: 6, lag: .06, scoop: 0, noise: .016, tilt: [760, 3.4], bw: 1.25, gain: .155, direct: .16, spread: .25, rise: 1.4 },
  duduk: { tab: 'reed', body: ['duduk'], parts: [0, 0], pan: [-.08, .22], n: 1, det: 3, vib: [4.9, .3, 27], drift: 10, lag: 0, scoop: .9, noise: .035, tilt: [900, 2.4], bw: 1, gain: .30, direct: .22, spread: 0, rise: .8 },
  flute: { tab: 'flute', body: ['track'], parts: [0, 0], pan: [.1, -.25], n: 1, det: 3, vib: [5.1, .3, 16], drift: 7, lag: 0, scoop: .4, noise: .17, tilt: [2400, 1.6], bw: 1, gain: .42, direct: .55, spread: 0, rise: .7 },
  voice: { tab: 'glottal', body: ['S'], parts: [0, 0], pan: [0, 0], n: 1, det: 2, vib: [5.5, .2, 26], drift: 6, lag: 0, scoop: 1.1, noise: .03, tilt: [800, 3.4], bw: 1.05, gain: .5, direct: .06, spread: 0, rise: 1 },
};
class Ensemble extends AudioWorkletProcessor {
  constructor(o) {
    super(); const p = o?.processorOptions || {}, K = this.K = KINDS[p.kind || 'choir'], P = this.P = K.parts.length, n = this.n = K.n === 1 ? 1 : p.n || K.n, W = P * n; if (p.seed) _s ^= p.seed * 2654435761;
    this.tab = tables(K.tab); this.ev = []; const f = (k, v = 0) => new Float64Array(k).fill(v);
    this.m = f(P, 60); this.mt = f(P, 60); this.gk = f(P, 1); this.vel = f(P); this.on = f(P); this.vibAge = f(P); this.id = f(P, -1); this.lev = f(P); this.sw = f(P).map(() => rnd() * TAU); this.swr = f(P).map(() => TAU / (7 + rnd() * 7)); this.scat = f(P); this.scatT = f(P); this.scatK = f(P, 1);
    this.ph = f(W).map(() => rnd() * TS); this.det = f(W).map(() => clamp(gauss(), -2, 2) * K.det); this.vr = f(W).map(() => (K.vib[0] + gauss() * K.vib[1]) * TAU); this.vp = f(W).map(() => rnd() * TAU); this.vd = f(W).map(() => K.vib[2] * (.65 + rnd() * .7)); this.dr = f(W); this.drT = f(W); this.am = f(W, 1); this.amT = f(W, 1); this.e1 = f(W); this.e2 = f(W); this.pt = f(W); this.pc = f(W, .01); this.hold = f(W); this.lag = f(W).map(() => rnd() * K.lag); this.inc = f(W); this.amp = f(W); this.sc = f(W).map(() => rnd() * 2 - 1); this.tr = f(W).map(() => rnd() * TAU);
    this.gl = f(W); this.gr = f(W); for (let i = 0; i < W; i++) { const q = i / n | 0, x = clamp(K.pan[q] + (n > 1 ? ((i % n) / (n - 1) * 2 - 1) * K.spread + (rnd() - .5) * .2 : 0), -1, 1), a = (x + 1) * Math.PI / 4; this.gl[i] = Math.cos(a) * 1.2; this.gr[i] = Math.sin(a) * 1.2; }
    const S = K.body.length; this.F = 6; const X = S * 6; this.cur = f(X * 3); this.goal = f(X * 3); this.mk = f(S, 1); this.C = f(X * 2 * 3); this.z = f(X * 4); this.lp = f(S * 2); this.dirty = new Uint8Array(S).fill(1); this.tail = f(S); this.bl = new Float32Array(N); this.br = new Float32Array(N); this.br0 = f(S); this.brE = 0; this.brT = 0; this.brV = 0; this.brL = 1; this.trem = 0; this.tremT = 0; this.vibK = 1; this.q = 0;
    for (let s = 0; s < S; s++) this.vowel(s, K.body[s] in BODY ? ('u' in BODY[K.body[s]] ? 'u' : 'x') : 'x', 0);
    this.port.onmessage = e => { const d = e.data; if (Array.isArray(d)) for (const x of d) this.ev.push(x); else this.ev.push(d); this.ev.sort((a, b) => a.t - b.t); };
  }
  vowel(s, v, T) { const B = BODY[this.K.body[s]]; if (!B) return; const d = B[v] || B.x || B.a; for (let i = 0; i < 6; i++) { const o = (s * 6 + i) * 3; this.goal[o] = Math.log2(d[0][i] || 5000); this.goal[o + 1] = d[1][i] ?? -90; this.goal[o + 2] = d[2][i] || 200; if (!T) for (let k = 0; k < 3; k++) this.cur[o + k] = this.goal[o + k]; } this.mk[s] = T ? 1 - Math.exp(-DT * 3 / T) : 1; this.dirty[s] = 1; }
  amount(v) { return v <= 0 ? 0 : v ** 1.7; }
  apply(e) {
    const n = this.n; switch (e.k) {
      case 'n': { const p = e.p, a = e.a ?? .6, fresh = this.lev[p] < 2e-4; if (fresh) { this.m[p] = e.m - (e.sc ?? this.K.scoop); this.vibAge[p] = 0; } this.mt[p] = e.m; this.gk[p] = 1 - Math.exp(-DT * 3 / Math.max(.008, fresh ? .16 : e.g ?? .12)); this.vel[p] = e.v; this.on[p] = 1; this.id[p] = e.id || 0; for (let i = p * n; i < p * n + n; i++) this.hold[i] = this.lag[i] * Math.min(1, a / .5); this.a = this.a || []; this.a[p] = coef(a); if (e.d) { this.ev.push({ k: 'o', t: e.t + e.d, p, r: e.r ?? .8, id: e.id || 0 }); this.ev.sort((x, y) => x.t - y.t); } break; }
      case 'o': { const lo = e.p < 0 ? 0 : e.p, hi = e.p < 0 ? this.P : e.p + 1; for (let p = lo; p < hi; p++) { if (e.id !== undefined && e.p >= 0 && this.id[p] !== e.id) continue; this.on[p] = 0; const r = e.r ?? 1; for (let i = p * n; i < p * n + n; i++) { this.hold[i] = this.lag[i] * Math.min(1, r / .6); } (this.r = this.r || [])[p] = coef(r); } break; }
      case 'w': for (let s = 0; s < this.K.body.length; s++) if (e.s === undefined || e.s < 0 || e.s === s) this.vowel(s, e.w, e.T ?? 1); break;
      case 'x': for (let p = 0; p < this.P; p++) if (e.p === undefined || e.p < 0 || e.p === p) { this.scatT[p] = e.c; this.scatK[p] = e.T ? 1 - Math.exp(-DT * 3 / e.T) : 1; } break;
      case 'b': this.brT = 0; this.brL = e.d; this.brV = e.v; break;
      case 'trem': this.tremT = e.v; break; case 'vib': this.vibK = e.v; break;
      case 'c': this.ev = this.ev.filter(x => x.t < e.from || x.k === 'o'); break;
      case 'z': this.ev = this.ev.filter(x => x.t >= e.t); this.on.fill(0); this.e1.fill(0); this.e2.fill(0); this.pt.fill(0); this.amp.fill(0); this.z.fill(0); this.lp.fill(0); this.lev.fill(0); this.brV = 0; this.scat.fill(0); this.scatT.fill(0); break;
    }
  }
  process(_, outs) {
    const o = outs[0], L = o[0], R = o[1] || o[0], K = this.K, n = this.n, t0 = currentTime; while (this.ev.length && this.ev[0].t < t0 + DT) this.apply(this.ev.shift());
    this.trem += (this.tremT - this.trem) * .02; const vibr = this.vibK, tr = this.trem; let br = 0; if (this.brV) { const x = this.brT / this.brL; br = x < 1 ? this.brV * x * x * (3 - 2 * x) * (x > .9 ? (1 - x) * 10 : 1) : 0; this.brT += DT; if (x >= 1) this.brV = 0; }
    for (let s = 0; s < K.body.length; s++) {
      const bl = this.bl, brr = this.br; let live = false, dyn = 0, pitch = 0; bl.fill(0); brr.fill(0);
      for (let p = 0; p < this.P; p++) {
        if (K.parts[p] !== s) continue; if (!this.on[p] && this.lev[p] < 1e-5) { this.lev[p] = 0; continue; }
        const m = this.m[p] += (this.mt[p] - this.m[p]) * this.gk[p]; this.sw[p] += this.swr[p] * DT; const sw = 1 + .16 * Math.sin(this.sw[p]) * K.rise; const goal = this.on[p] ? this.amount(this.vel[p]) * sw : 0; const f = 440 * 2 ** ((m - 69) / 12); const li = clamp(Math.floor(Math.log2(Math.min(SR * .42, 11000) / f)), 0, 9), T = this.tab[li]; this.vibAge[p] += DT; const va = clamp((this.vibAge[p] - .2) / 1.1, 0, 1) * vibr; this.scat[p] += (this.scatT[p] - this.scat[p]) * this.scatK[p]; let lev = 0; if (f > pitch) pitch = f;
        for (let i = p * n; i < p * n + n; i++) {
          if (this.hold[i] > 0) this.hold[i] -= DT; if (this.hold[i] <= 0) { this.pt[i] = goal; this.pc[i] = this.on[p] ? this.a[p] : this.r?.[p] ?? .02; }
          this.e1[i] += (this.pt[i] - this.e1[i]) * this.pc[i]; this.e2[i] += (this.e1[i] - this.e2[i]) * this.pc[i]; if (rnd() < DT * 2.5) this.drT[i] = clamp(gauss(), -2, 2) * K.drift; this.dr[i] += (this.drT[i] - this.dr[i]) * DT * 3; if (rnd() < DT * 1.5) this.amT[i] = 1 + (rnd() - .5) * .34; this.am[i] += (this.amT[i] - this.am[i]) * DT * 2.5; this.vp[i] += this.vr[i] * DT; this.tr[i] += TAU * (11.5 + 3 * this.am[i]) * DT;
          const c = this.det[i] + this.dr[i] + Math.sin(this.vp[i]) * this.vd[i] * va + this.sc[i] * this.scat[p] * 100, i1 = f * 2 ** (c / 1200) * TS / SR, a1 = this.e2[i] * this.am[i] * (1 - tr * (.5 + .5 * Math.sin(this.tr[i]))), a0 = this.amp[i]; if (this.e2[i] > lev) lev = this.e2[i]; let ph = this.ph[i], inc = this.inc[i] || i1, g = a0; const di = (i1 - inc) / N, dg = (a1 - a0) / N, gl = this.gl[i], gr = this.gr[i];
          for (let j = 0; j < N; j++) { const k = ph | 0, y = (T[k] + (T[k + 1] - T[k]) * (ph - k)) * g; bl[j] += y * gl; brr[j] += y * gr; ph += inc; if (ph >= TS) ph -= TS; inc += di; g += dg; }
          this.ph[i] = ph; this.inc[i] = i1; this.amp[i] = a1;
        }
        this.lev[p] = lev; if (lev > dyn) dyn = lev; live = true;
      }
      if (br) live = true; if (live) this.tail[s] = .35; else if ((this.tail[s] -= DT) <= 0) continue;
      // breath and bow hair, then the dynamics-dependent brightness of a real player
      this.q = (this.q + 977 + (rnd() * 3000 | 0)) & 65535; const q = this.q, q2 = (q * 7 + 12345) & 65535, nz = K.noise * (dyn ** .7) * 2 + br * .5, d = Math.sqrt(dyn), fc = K.tilt[0] * 2 ** (K.tilt[1] * Math.min(1.1, d)), lk = 1 - Math.exp(-TAU * Math.min(fc, SR * .4) / SR); let z0 = this.lp[s * 2], z1 = this.lp[s * 2 + 1];
      for (let j = 0; j < N; j++) { z0 += (bl[j] - z0) * lk + 1e-18; z1 += (brr[j] - z1) * lk + 1e-18; const w = (q + j), w2 = (q2 + j); bl[j] = z0 + NOISE[w < 65536 ? w : w - 65536] * nz; brr[j] = z1 + NOISE[w2 < 65536 ? w2 : w2 - 65536] * nz; } this.lp[s * 2] = z0; this.lp[s * 2 + 1] = z1;
      // the body
      const track = K.body[s] === 'track'; let moving = this.dirty[s]; if (track) { if (pitch) for (let i = 0; i < 6; i++) { const o3 = (s * 6 + i) * 3; this.cur[o3] = Math.log2(pitch * [1, 2, 3, 4, 6, 9][i]); this.cur[o3 + 1] = [0, -3, -7, -13, -19, -25][i]; this.cur[o3 + 2] = 40 + 38 * i; } moving = 1; } else if (moving) { let e = 0; for (let i = 0; i < 18; i++) { const x = s * 18 + i; const dd = (this.goal[x] - this.cur[x]) * this.mk[s]; this.cur[x] += dd; e += Math.abs(dd); } if (e < 1e-5) this.dirty[s] = 0; }
      const lift = K.tab === 'glottal' && pitch ? Math.max(0, Math.log2(pitch * 1.02) - this.cur[s * 18]) : 0; if (lift > 0 || this.lifted) moving = 1; this.lifted = lift > 0; // high voices open the jaw: the first formant follows the note
      if (moving) { const f1 = 2 ** this.cur[s * 18]; for (let i = 0; i < 6; i++) { const o3 = (s * 6 + i) * 3; let F0 = 2 ** (this.cur[o3] + (i === 0 ? lift : i === 1 ? lift * .35 : 0)); const G = db(this.cur[o3 + 1]) * (K.tab === 'flute' ? 1 : (F0 / f1) ** .85) * (i & 1 ? -1 : 1), BW = this.cur[o3 + 2] * K.bw; for (let c = 0; c < 2; c++) { const Fc = Math.min(F0 * (1 + (c ? .012 : -.012) * (i ? 1 : .3)), SR * .45), w = TAU * Fc / SR, al = Math.sin(w) * BW / (2 * Fc), a0 = 1 / (1 + al), y = ((s * 6 + i) * 2 + c) * 3; this.C[y] = al * a0; this.C[y + 1] = -2 * Math.cos(w) * a0; this.C[y + 2] = (1 - al) * a0; } this.G = this.G || new Float64Array(36); this.G[s * 6 + i] = G; } }
      const out = K.gain, dir = K.direct * out;
      for (let c = 0; c < 2; c++) { const x = c ? brr : bl, y = c ? R : L; for (let j = 0; j < N; j++) y[j] += x[j] * dir; for (let i = 0; i < 6; i++) { const g = this.G[s * 6 + i] * out; if (Math.abs(g) < 1e-5) continue; const y3 = ((s * 6 + i) * 2 + c) * 3, b0 = this.C[y3], a1 = this.C[y3 + 1], a2 = this.C[y3 + 2], zi = ((s * 6 + i) * 2 + c) * 2; let u = this.z[zi], v = this.z[zi + 1]; for (let j = 0; j < N; j++) { const h = b0 * x[j], r = h + u; u = v - a1 * r; v = -h - a2 * r; y[j] += r * g; } this.z[zi] = u; this.z[zi + 1] = v; } }
    }
    return true;
  }
}
registerProcessor('rb-ensemble', Ensemble);

class Cloud extends AudioWorkletProcessor {
  constructor() { super(); this.M = 1 << 18; this.l = new Float32Array(this.M); this.r = new Float32Array(this.M); this.w = 0; this.G = Array.from({ length: 14 }, () => ({ on: 0, p: 0, v: 1, t: 0, n: 1, a: 0, b: 0 })); this.dens = 9; this.up = [2, 2, 2, 2, 4, 3, 1, 1.5, -2, -1]; this.port.onmessage = e => { const d = e.data; if (d.z) { this.l.fill(0); this.r.fill(0); this.G.forEach(g => { g.on = 0; }); } if (d.dens !== undefined) this.dens = d.dens; if (d.up) this.up = d.up; }; }
  process(ins, outs) {
    const x = ins[0], L = outs[0][0], R = outs[0][1], M = this.M, k = M - 1, l = this.l, r = this.r; let w = this.w; if (x.length) { const a = x[0], b = x[1] || a; for (let j = 0; j < N; j++) { l[(w + j) & k] = a[j]; r[(w + j) & k] = b[j]; } } else for (let j = 0; j < N; j++) l[(w + j) & k] = r[(w + j) & k] = 0; this.w = w = (w + N) & k;
    if (rnd() < this.dens * DT) { const g = this.G.find(q => !q.on); if (g) { g.on = 1; g.v = this.up[rnd() * this.up.length | 0]; g.n = (.14 + rnd() * .34) * SR | 0; g.t = 0; const back = Math.max(0, g.n * (g.v - 1)) + (.05 + rnd() * rnd() * 2.6) * SR; g.p = w - back; const a = rnd() * Math.PI / 2, v = .5 + rnd() * .5; g.a = Math.cos(a) * v; g.b = Math.sin(a) * v; } }
    for (const g of this.G) { if (!g.on) continue; let p = g.p, t = g.t; const e = Math.min(N, g.n - t); for (let j = 0; j < e; j++) { const i = Math.floor(p), f = p - i, h = HANN[(t / g.n * 1024) | 0], s0 = l[i & k] + (l[(i + 1) & k] - l[i & k]) * f, s1 = r[i & k] + (r[(i + 1) & k] - r[i & k]) * f; L[j] += (s0 * .8 + s1 * .2) * h * g.a; R[j] += (s1 * .8 + s0 * .2) * h * g.b; p += g.v; t++; } g.p = p; g.t = t; if (t >= g.n) g.on = 0; }
    return true;
  }
}
registerProcessor('rb-cloud', Cloud);

class Acid extends AudioWorkletProcessor {
  constructor() { super(); this.ev = []; this.ph = 0; this.f = 73; this.ft = 73; this.gl = 1; this.a = 0; this.g = 0; this.e = 0; this.acc = 0; this.off = 0; this.s = new Float64Array(4); this.cut = 300; this.cutT = 300; this.res = .8; this.env = 3; this.dec = .18; this.drive = 1.6; this.lx = 0; this.dc = 0; this.port.onmessage = e => { this.ev.push(...[].concat(e.data)); this.ev.sort((a, b) => a.t - b.t); }; }
  process(_, outs) {
    const L = outs[0][0], R = outs[0][1] || L; while (this.ev.length && this.ev[0].t < currentTime + DT) { const e = this.ev.shift(); if (e.k === 'n') { this.ft = 440 * 2 ** ((e.m - 69) / 12); this.gl = e.sl ? 1 - Math.exp(-1 / (.045 * SR)) : 1; if (!e.sl) { this.e = 1; } this.acc = e.acc ? 1 : 0; this.a = .8 + .35 * this.acc; this.off = e.t + e.d; } else if (e.k === 'p') { if (e.cut) this.cutT = e.cut; if (e.res !== undefined) this.res = e.res; if (e.env !== undefined) this.env = e.env; if (e.dec) this.dec = e.dec; } else if (e.k === 'z') { this.a = this.g = this.e = 0; this.s.fill(0); this.ev = this.ev.filter(x => x.t >= e.t); } else if (e.k === 'c') this.ev = this.ev.filter(x => x.t < e.from); }
    if (currentTime > this.off) this.a = 0; if (!this.a && this.g < 1e-5) return true; const s = this.s, dk = Math.exp(-1 / (this.dec * (this.acc ? .55 : 1) * SR)), SR2 = SR * 2;
    for (let j = 0; j < N; j++) {
      this.f += (this.ft - this.f) * this.gl; this.g += (this.a - this.g) * (this.a > this.g ? .02 : .006); this.e *= dk; this.cut += (this.cutT - this.cut) * .0004; const fc = Math.min(this.cut * 2 ** (this.env * this.e * (1 + .35 * this.acc)), 9000), g = Math.tan(Math.PI * fc / SR2), G = g / (1 + g), k = this.res * (3.75 + .35 * this.acc * this.e); let y = 0; const dp = this.f / SR2;
      for (let h = 0; h < 2; h++) { this.ph += dp; if (this.ph >= 1) this.ph -= 1; let x = 2 * this.ph - 1; const p = this.ph; if (p < dp) { const t = p / dp; x -= t + t - t * t - 1; } else if (p > 1 - dp) { const t = (p - 1) / dp; x -= t * t + t + t + 1; } const S = (((s[0] * G + s[1]) * G + s[2]) * G + s[3]) * (1 - G); let u = (x * this.drive - k * Math.tanh(S)) / (1 + k * G * G * G * G); u = Math.tanh(u); for (let i = 0; i < 4; i++) { const v = (u - s[i]) * G; u = v + s[i]; s[i] = u + v; } y += u * .5; }
      y *= this.g * (1 + .5 * this.res); this.dc += (y - this.dc) * .0015; const w = Math.tanh((y - this.dc) * 1.8) * .55; L[j] = w; if (R !== L) R[j] = w;
    }
    return true;
  }
}
registerProcessor('rb-acid', Acid);

// 4x oversampling kernel of ITU-R BS.1770 (two of its four phases; the others are these reversed)
const TP0 = [.001708984375, .010986328125, -.0196533203125, .033203125, -.0594482421875, .1373291015625, .97216796875, -.102294921875, .047607421875, -.026611328125, .014892578125, -.00830078125], TP1 = [-.0291748046875, .029296875, -.0517578125, .089111328125, -.16650390625, .465087890625, .77978515625, -.2003173828125, .1015625, -.0582275390625, .0330810546875, -.0189208984375];
class Master extends AudioWorkletProcessor {
  constructor(o) {
    super(); const p = o?.processorOptions || {}; this.ceil = db(p.ceiling ?? -1.2); this.LA = Math.round(.0022 * SR); this.D = this.LA + 5; this.dl = new Float32Array(512); this.dr = new Float32Array(512); this.i = 0; this.hx = new Float32Array(24); this.hy = new Float32Array(24); this.hi = 0; this.mq = new Float32Array(1024); this.mt = new Int32Array(1024); this.mh = 0; this.me = 0; this.n = 0; this.rel = 1; this.box = new Float32Array(this.LA).fill(1); this.bs = this.LA; this.bi = 0; this.slow = 1;
    const hp = (f, q) => { const w = TAU * f / SR, al = Math.sin(w) / 2 / q, c = Math.cos(w), a0 = 1 + al; return [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0, 0, 0]; }; this.dcL = hp(22, .7); this.dcR = hp(22, .7); this.side = hp(p.mono ?? 125, .7); this.scL = hp(110, .6); this.pw = 0; this.gc = 1; this.thr = p.glue ?? -21; this.drive = p.drive ?? .85; this.bias = .03; this.b0 = Math.tanh(this.bias * this.drive); this.hot = 0;
  }
  bq(c, x) { const y = c[0] * x + c[5]; c[5] = c[1] * x - c[3] * y + c[6]; c[6] = c[2] * x - c[4] * y + 1e-20; return y; }
  process(ins, outs) {
    const x = ins[0], L = outs[0][0], R = outs[0][1] || L; if (!x.length) { if (this.idle > SR * .1) return true; this.idle = (this.idle || 0) + N; } else this.idle = 0; const a = x[0] || this.zero || (this.zero = new Float32Array(N)), b = x[1] || a, LA = this.LA;
    for (let j = 0; j < N; j++) {
      let l = this.bq(this.dcL, a[j]), r = this.bq(this.dcR, b[j]); const m = (l + r) * .5, s = this.bq(this.side, (l - r) * .5); l = m + s; r = m - s;
      const e = this.bq(this.scL, m) ** 2 * 1.6 + s * s; this.pw += (e - this.pw) * (e > this.pw ? 6e-4 : 9e-5); if ((j & 15) === 0) { const lv = 4.343 * Math.log(this.pw + 1e-12), over = lv - this.thr; this.gt = over > 0 ? 10 ** (-over * .32 / 20) : 1; } this.gc += (this.gt - this.gc) * 4e-4; l *= this.gc; r *= this.gc;
      const d = this.drive; l = (Math.tanh((l + this.bias) * d) - this.b0) / d; r = (Math.tanh((r + this.bias) * d) - this.b0) / d;
      const hi = this.hi; this.hx[hi] = this.hx[hi + 12] = l; this.hy[hi] = this.hy[hi + 12] = r; this.hi = hi === 11 ? 0 : hi + 1; const pk = Math.max(Math.abs(l), Math.abs(r)); this.hot = pk > this.ceil * .55 ? 12 : this.hot - 1; let tp = pk; if (this.hot > 0) { const h0 = this.hi; for (let c = 0; c < 2; c++) { const h = c ? this.hy : this.hx; let p0 = 0, p1 = 0, p2 = 0, p3 = 0; for (let i = 0; i < 12; i++) { const v = h[h0 + i]; p0 += v * TP0[i]; p1 += v * TP1[i]; p2 += v * TP1[11 - i]; p3 += v * TP0[11 - i]; } tp = Math.max(tp, Math.abs(p0), Math.abs(p1), Math.abs(p2), Math.abs(p3)); } }
      const g = tp > this.ceil ? this.ceil / tp : 1, n = this.n++; while (this.me > this.mh && this.mq[(this.me - 1) & 1023] >= g) this.me--; this.mq[this.me & 1023] = g; this.mt[this.me & 1023] = n; this.me++; while (this.mt[this.mh & 1023] <= n - LA - 6) this.mh++; const mn = this.mq[this.mh & 1023]; this.slow += (Math.min(mn, this.rel) - this.slow) * 1e-4; this.rel = mn < this.rel ? mn : this.rel + (mn - this.rel) * (this.slow < .8 ? 1.2e-4 : 3.5e-4); this.bs += this.rel - this.box[this.bi]; this.box[this.bi] = this.rel; this.bi = this.bi + 1 === LA ? 0 : this.bi + 1; const k = Math.min(1, this.bs / LA);
      const w = this.i; this.dl[w] = l; this.dr[w] = r; const q = (w - this.D) & 511; this.i = (w + 1) & 511; L[j] = this.dl[q] * k; if (R !== L) R[j] = this.dr[q] * k;
    }
    if (this.mh > 1e8) { this.mh = this.me = this.n = 0; } return true;
  }
}
registerProcessor('rb-master', Master);
