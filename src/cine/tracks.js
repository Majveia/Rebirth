// Small helpers for things that happen on a clock.
export const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smoother = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
/** rises over a→b, holds, falls over c→d */
export const swell = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
/** 1 at t0, dying away with time constant tau */
export const hit = (t0, tau, x) => x < t0 ? 0 : Math.exp(-(x - t0) / tau);
/** a value that moves through keys on one smooth line. keys: [[t, v, stop?], …], v = number or array; stop = 1 → come to rest there */
export class Track {
  constructor(keys) {
    this.k = keys.map(([t, v, stop]) => ({ t, v: Array.isArray(v) ? v : [v], stop })); const k = this.k, n = this.n = k[0].v.length; this.out = new Array(n).fill(0);
    k.forEach((q, i) => { const a = k[i - 1], b = k[i + 1]; q.m = new Array(n).fill(0); if (!a || !b || q.stop) return; for (let c = 0; c < n; c++) { const l = (q.v[c] - a.v[c]) / (q.t - a.t), r = (b.v[c] - q.v[c]) / (b.t - q.t); q.m[c] = n === 1 && l * r <= 0 ? 0 : n === 1 ? 2 * l * r / (l + r) : (l * (b.t - q.t) + r * (q.t - a.t)) / (b.t - a.t); } });
  }
  at(t) {
    const k = this.k, o = this.out; if (t <= k[0].t) { for (let c = 0; c < this.n; c++) o[c] = k[0].v[c]; return this.n === 1 ? o[0] : o; } let i = 0; while (i < k.length - 1 && k[i + 1].t <= t) i++; if (i >= k.length - 1) { for (let c = 0; c < this.n; c++) o[c] = k.at(-1).v[c]; return this.n === 1 ? o[0] : o; }
    const a = k[i], b = k[i + 1], d = b.t - a.t, s = (t - a.t) / d, s2 = s * s, s3 = s2 * s; for (let c = 0; c < this.n; c++) o[c] = (2 * s3 - 3 * s2 + 1) * a.v[c] + (s3 - 2 * s2 + s) * d * a.m[c] + (-2 * s3 + 3 * s2) * b.v[c] + (s3 - s2) * d * b.m[c]; return this.n === 1 ? o[0] : o;
  }
}
