// Everything struck, plucked or hit, and the halls it rings in: drawn once, in the background, out of sines and noise.
// OfflineAudioContext renders on its own thread, needs no permission, no worker and no file, and works inside a sandbox.
import { mtof } from './theory.js';
export const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
let _s = 0x2545f491; const rnd = () => { _s ^= _s << 13; _s ^= _s >>> 17; _s ^= _s << 5; return (_s >>> 0) / 4294967296; }, rr = (a, b) => a + (b - a) * rnd(), { PI, sin, exp, min, max, abs, floor, ceil, tanh } = Math;
const NOISE = {}; export function whiteNoise(sr) { if (NOISE[sr]) return NOISE[sr]; const b = new OAC(2, 1, sr).createBuffer(2, sr * 6, sr); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = rnd() * 1.6 - .8; } return NOISE[sr] = b; }
export function bake(sr, sec, ch, draw) { const c = new OAC(ch, ceil(sr * sec), sr); draw(c, c.destination); const p = c.startRendering(); return p?.then ? p : new Promise(ok => { c.oncomplete = e => ok(e.renderedBuffer); }); }
function finish(b, peak, whole) { const n = b.length, f = whole ? 0 : min(n >> 2, 2400); let p = 1e-9; for (let k = 0; k < b.numberOfChannels; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) { const a = abs(d[i]); if (a > p) p = a; } } for (let k = 0; k < b.numberOfChannels; k++) { const d = b.getChannelData(k), g = peak / p; for (let i = 0; i < n; i++) d[i] *= i > n - f ? g * (n - i) / f : g; } return b; }

// ---- one cycle of every sustained instrument, as loudness of harmonic k
const ranks = [[1, 1], [2, .72], [3, .42], [4, .5], [6, .28], [8, .26], [12, .13], [16, .1]];
const WAVE = {
  glottal: [96, k => (k === 1 ? 1.2 : 1) / k], bow: [140, k => (.45 + .55 * abs(sin(PI * k / 9.3))) / k * exp(-k / 70)], brass: [64, k => k ** -.7 * exp(-k / 20)], reed: [48, k => (k & 1 ? 1 : .42) / k ** .82 * exp(-k / 26)],
  flute: [7, k => [0, 1, .30, .16, .05, .028, .012, .006][k]], glass: [6, k => [0, 1, .085, .05, .01, .018, .006][k]], sub: [6, k => [0, 1, .24, .12, .05, .02, .01][k]], saw: [160, k => 1 / k],
  flutes: [10, k => [0, 1, .40, .14, .16, .03, .05, .01, .05, 0, .01][k]], plenum: [64, k => ranks.reduce((s, [m, g]) => s + (k % m || k / m > 7 ? 0 : g / (k / m) ** 1.45), 0)],
};
export function wave(c, name) { const [n, f] = WAVE[name], re = new Float32Array(n + 1), im = new Float32Array(n + 1); for (let k = 1; k <= n; k++) im[k] = f(k); return c.createPeriodicWave(re, im); }

// ---- the drawing tools
const amp = (c, v = 0) => { const g = c.createGain(); g.gain.value = v; return g; }, side = (c, x) => { const p = c.createStereoPanner?.() || c.createGain(); if (p.pan) p.pan.value = x; return p; };
const ring = (c, e, at, a, g, t60) => { e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(g, at + a); e.gain.setTargetAtTime(0, at + a, t60 / 6.9); };
/** struck bodies: [ratio, loudness, seconds to silence, beating in Hz] */
const modal = (c, out, f, parts, { a = .0012, wide = .45, drop = 0, at = 0 } = {}) => parts.forEach(([r, g, t60, beat = 0], i) => { for (const s of beat ? [-1, 1] : [1]) { const F = f * r + s * beat / 2; if (F > c.sampleRate * .46) continue; const o = c.createOscillator(), e = amp(c), p = side(c, beat ? s * wide : ((i * .618) % 1 * 2 - 1) * wide); o.frequency.setValueAtTime(F * (1 + drop), at); if (drop) o.frequency.setTargetAtTime(F, at, .03); ring(c, e, at, a, g * (beat ? .6 : 1), t60); o.connect(e); e.connect(p); p.connect(out); o.start(at); o.stop(at + t60 * 1.4 + .1); } });
const burst = (c, out, f, q, g, a, t60, at = 0, type = 'bandpass', x = 0) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), e = amp(c), p = side(c, x); s.buffer = whiteNoise(c.sampleRate); s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; ring(c, e, at, a, g, t60); s.connect(b); b.connect(e); e.connect(p); p.connect(out); s.start(at, rr(0, 5)); s.stop(at + a + t60 * 1.5 + .05); };
const tone = (c, out, f0, f1, tau, g, a, t60, at = 0, x = 0) => { const o = c.createOscillator(), e = amp(c), p = side(c, x); o.frequency.setValueAtTime(f0, at); o.frequency.setTargetAtTime(f1, at, tau); ring(c, e, at, a, g, t60); o.connect(e); e.connect(p); p.connect(out); o.start(at); o.stop(at + a + t60 * 1.5 + .05); };
const drive = (c, out, k) => { const w = c.createWaveShaper(), v = new Float32Array(1025); for (let i = 0; i < 1025; i++) v[i] = tanh((i / 512 - 1) * k) / tanh(k); w.curve = v; w.oversample = '2x'; w.connect(out); return w; };
const grains = (n, f) => { for (let i = 0; i < n; i++) f(i, rnd()); }, span = (a, b, s) => { const o = []; for (let m = a; m <= b; m += s) o.push(m); return o; };
const BELL = third => [[.5, .5, 11, .23], [1, .6, 7.5, .41], [third, .46, 6, .33], [1.506, .24, 3.6, .5], [2, 1, 4.6, .62], [2.514, .2, 2.4, .8], [2.662, .25, 2.2, .9], [3.011, .42, 2.1, 1.1], [4.166, .33, 1.4, 1.6], [5.433, .2, .9, 2], [6.796, .12, .6, 2.6], [8.215, .07, .42, 3]];
const bell = third => ({ roots: [44, 57], sec: 9, ch: 2, draw: (c, o, m) => { const k = 2 ** ((50 - m) / 24); modal(c, o, mtof(m), BELL(third).map(([r, g, t, b]) => [r, g, t * k, b])); burst(c, o, 3200, .8, .5, .0006, .05); burst(c, o, 900, .7, .3, .001, .09); } });
const string = (reach, pluck, dark, life, fall, tilt) => (c, o, m) => { const f = mtof(m), P = [], L = life * 2 ** (-(m - 48) / reach); for (let n = 1; n <= min(30, floor(9000 / f)); n++) P.push([n * Math.sqrt(1 + 6e-5 * n * n), abs(sin(PI * n * pluck)) / n ** tilt * exp(-n * f / dark), L / (1 + fall * n), .3 + .05 * n]); modal(c, o, f, P, { a: .0016, wide: .2 }); };
const harp = string(20, .24, 3000, 5.2, .22, .9), oud = string(24, .14, 2300, 2.8, .30, .8);
const THREAD = 12, F0 = 440 * 2 ** ((14 - 69) / 12), SHEP = Math.round(F0 * THREAD / Math.LN2) * Math.LN2 / F0; // an octave in twelve seconds; a whole number of cycles, so the loop has no seam

/** name → roots in midi (or variant numbers), seconds, channels, and how to draw one */
export const SOUNDS = {
  bell: bell(1.183), bellM: bell(1.25), // the minor third every church bell carries, and the rare bell cast with a major one, for worlds that are awake
  bowl: { roots: [50], sec: 9, ch: 2, draw: (c, o, m) => modal(c, o, mtof(m), [[1, 1, 11, .7], [2.71, .5, 7, .9], [5.15, .28, 4.5, 1.3], [8.2, .14, 2.6, 1.7], [11.7, .06, 1.5, 2.2]], { a: .004, wide: .7 }) },
  crystal: { roots: [62, 74, 86], sec: 4, ch: 1, draw: (c, o, m) => { const k = 2 ** ((74 - m) / 26); modal(c, o, mtof(m), [[1, 1, 4 * k, .5], [2.32, .34, 2.4 * k, .8], [4.25, .18, 1.3 * k, 1.1], [6.63, .09, .8 * k], [9.38, .04, .5 * k]]); burst(c, o, 5200, 1, .10, .0005, .03); } },
  chime: { roots: [74, 86, 98], sec: 2.2, ch: 1, draw: (c, o, m) => { const k = 2 ** ((86 - m) / 26); modal(c, o, mtof(m), [[1, 1, 1.9 * k, .9], [2.756, .5, 1.1 * k], [5.404, .28, .6 * k], [8.933, .12, .34 * k], [13.34, .05, .18]]); burst(c, o, 7000, 1, .14, .0004, .02); } },
  tine: { roots: [62, 74, 86], sec: 2.8, ch: 1, draw: (c, o, m) => { const k = 2 ** ((74 - m) / 30); modal(c, o, mtof(m), [[1, 1, 2.8 * k, .3], [2, .12, 1.4 * k], [3.01, .05, .9 * k], [6.27, .20, .5 * k], [17.5, .03, .1]]); burst(c, o, 1500, .8, .16, .0008, .03); } },
  marimba: { roots: [50, 62, 74], sec: 1.5, ch: 1, draw: (c, o, m) => { const k = 2 ** ((62 - m) / 24); modal(c, o, mtof(m), [[1, 1, 1.2 * k], [3.93, .30, .36 * k], [9.3, .09, .14], [15.8, .03, .07]]); burst(c, o, 700, .8, .22, .0008, .03); } },
  piano: { roots: span(26, 92, 6), sec: 5.4, ch: 1, draw: (c, o, m) => { // felt between hammer and string: dark, close, with the wood of the key in it
    const f = mtof(m), B = 1.6e-4 * 2 ** ((m - 40) / 13), P = [], L = 8.5 * 2 ** (-(m - 36) / 22); for (let n = 1; n <= min(26, floor(8000 / f)); n++) { const r = n * Math.sqrt(1 + B * n * n), g = abs(sin(PI * n / 8.4)) / n ** .75 * exp(-n * f / (950 + f * 2.2)), t = L / (1 + .09 * n + (n * f / 4200) ** 2); P.push([r, g, t * .5], [r * 1.00035, g * .3, t * 1.5]); } modal(c, o, f, P, { a: .003, wide: .1 }); burst(c, o, 190, .8, .20, .002, .08); burst(c, o, 1100, .7, .03, .002, .04); } },
  harp: { roots: span(38, 86, 8), sec: 3.8, ch: 1, draw: (c, o, m) => { harp(c, o, m); burst(c, o, 2400, .8, .05, .0008, .012); } },
  oud: { roots: span(38, 74, 9), sec: 2.4, ch: 1, draw: (c, o, m) => { oud(c, o, m); burst(c, o, 125, 2, .5, .002, .1); burst(c, o, 3000, .8, .10, .0006, .014); } },
  spic: { roots: span(38, 83, 9), sec: .5, ch: 1, draw: (c, o, m) => { const f = mtof(m), e = amp(c), B = m > 58 ? [282, 548, 1320, 2650] : m > 46 ? [222, 420, 1080, 2150] : [104, 208, 720, 1650]; for (const d of [-8, 0, 7]) { const s = c.createOscillator(); s.setPeriodicWave(wave(c, 'bow')); s.frequency.value = f; s.detune.value = d; s.connect(e); s.start(); } e.gain.setValueAtTime(0, 0); e.gain.linearRampToValueAtTime(1, .014); e.gain.setTargetAtTime(0, .045, .055); const dry = amp(c, .22); e.connect(dry); dry.connect(o); B.forEach((F, i) => { const b = c.createBiquadFilter(), g = amp(c, [1, .9, .5, .35][i]); b.type = 'bandpass'; b.frequency.value = F; b.Q.value = [4, 4, 3, 2][i]; e.connect(b); b.connect(g); g.connect(o); }); burst(c, o, 3400, .7, .10, .002, .05); } },
  taiko: { roots: [31, 40], sec: 2.6, ch: 2, draw: (c, o, m) => { modal(c, o, mtof(m), [[1, 1, 2.2], [1.594, .5, .8], [2.136, .33, .5], [2.296, .28, .45], [2.653, .2, .35], [2.918, .15, .3], [3.5, .09, .2]], { drop: .32, a: .002 }); burst(c, o, 170, .7, 1, .001, .13); burst(c, o, 1300, .6, .30, .0008, .05); } },
  boom: { roots: [26], sec: 5, ch: 2, draw: (c, o) => { const d = drive(c, o, 1.4); tone(c, d, 118, 36.7, .10, .9, .003, 4.2); tone(c, d, 230, 73.4, .05, .35, .002, 1.3); burst(c, o, 110, .5, 1.2, .002, 2.4); burst(c, o, 420, .5, .35, .001, .5); burst(c, o, 2200, .5, .12, .0006, .12); } },
  dum: { roots: [38], sec: 1.3, ch: 1, draw: (c, o) => { modal(c, o, 73.4, [[1, 1, 1.0], [1.594, .5, .45], [2.136, .3, .3], [2.653, .2, .2]], { drop: .22, a: .0016 }); burst(c, o, 260, .8, .5, .001, .06); } },
  tek: { roots: [0, 1], sec: .4, ch: 1, draw: (c, o, m) => { modal(c, o, 330 + 40 * m, [[1, .5, .16], [1.59, .4, .11], [2.3, .3, .08], [3.6, .2, .05]], { a: .0006 }); burst(c, o, 2700 + 500 * m, .9, .8, .0005, .035); } },
  shaker: { roots: [0, 1, 2], sec: .22, ch: 1, draw: (c, o) => { burst(c, o, rr(5200, 6400), .7, .8, .016, .06); burst(c, o, 9000, .7, .3, .004, .03, .02); } },
  kick: { roots: [29], sec: .75, ch: 1, draw: (c, o) => { const d = drive(c, o, 2.1), s = c.createOscillator(), e = amp(c); s.frequency.setValueAtTime(290, 0); s.frequency.exponentialRampToValueAtTime(82, .026); s.frequency.exponentialRampToValueAtTime(43.65, .13); e.gain.setValueAtTime(0, 0); e.gain.linearRampToValueAtTime(1, .0015); e.gain.setValueAtTime(1, .07); e.gain.setTargetAtTime(0, .07, .085); s.connect(e); e.connect(d); s.start(); burst(c, o, 3400, .7, .55, .0004, .007); } },
  clap: { roots: [0, 1], sec: .7, ch: 2, draw: (c, o) => { [0, .011, .021, .033].forEach((t, i) => burst(c, o, 1250, 1.3, .9, .0006, .018, t, 'bandpass', (i - 1.5) * .3)); burst(c, o, 1500, .8, .5, .001, .3, .035); } },
  hat: { roots: [0, 1, 2], sec: .12, ch: 1, draw: (c, o, m) => metal(c, o, .045 + m * .008) }, ohat: { roots: [0], sec: .5, ch: 1, draw: (c, o) => metal(c, o, .36) },
  rim: { roots: [0], sec: .15, ch: 1, draw: (c, o) => modal(c, o, 1720, [[1, 1, .05], [1.83, .5, .035], [.47, .6, .06]], { a: .0004 }) },
  tick: { roots: [0], sec: .3, ch: 1, draw: (c, o) => { for (const [t, g] of [[0, .45], [.026, 1]]) { modal(c, o, 2900, [[1, .5 * g, .06], [1.71, .4 * g, .04], [2.6, .2 * g, .025], [.21, .9 * g, .12], [.074, .8 * g, .2]], { at: t, a: .0004 }); burst(c, o, 5200, 1, .5 * g, .0003, .006, t); } } },
  thud: { roots: [0], sec: .8, ch: 1, draw: (c, o) => { tone(c, o, 92, 43, .045, 1, .004, .55); burst(c, o, 130, .7, .5, .003, .14); } },
  shards: { roots: [0, 1], sec: 2.6, ch: 2, draw: (c, o) => { burst(c, o, 2400, .4, 1, .0003, .05); burst(c, o, 420, .7, .8, .001, .10); burst(c, o, 6500, .6, .6, .0004, .16); grains(34, (i, u) => { const at = .008 + 1.3 * u * u, g = rr(.10, .5) * (1 - at / 1.6), f = rr(1700, 7600), t = rr(.10, .75); modal(c, o, f, [[1, g, t], [2.76, g * .4, t * .5]], { at, wide: 1, a: .0004 }); }); } },
  thunder: { roots: [0, 1], sec: 8, ch: 2, draw: (c, o) => { burst(c, o, 75, .5, 1.6, .06, 5); for (let i = 0; i < 7; i++) burst(c, o, rr(60, 260), .5, rr(.3, 1), rr(.02, .2), rr(.8, 2.6), rr(0, 3.4), 'bandpass', rr(-.8, .8)); } },
  rain: { roots: [0], sec: 5, ch: 2, loop: true, draw: (c, o) => { const s = c.createBufferSource(), h = c.createBiquadFilter(), g = amp(c, .10); s.buffer = whiteNoise(c.sampleRate); s.loop = true; h.type = 'highpass'; h.frequency.value = 1700; s.connect(h); h.connect(g); g.connect(o); s.start(); grains(380, (i, u) => { const f = 900 + 3600 * u; tone(c, o, f, f * 1.5, .012, .05 + .4 * rnd() ** 3, .0008, rr(.02, .05), rr(0, 4.9), rr(-1, 1)); }); } },
  bowed: { roots: [50, 62], sec: 8.5, ch: 2, draw: (c, o, m) => { [[1, 1], [1.483, .55], [2.107, .5], [2.76, .5], [3.61, .3], [4.47, .22], [5.9, .1]].forEach(([r, g], i) => { for (const s of [-1, 1]) { const x = c.createOscillator(), e = amp(c), p = side(c, s * rr(.2, .9)), a = rr(1.6, 3.4); x.frequency.value = mtof(m) * r + s * rr(.2, .7); e.gain.setValueAtTime(0, 0); e.gain.linearRampToValueAtTime(g * .3, a * .5); e.gain.linearRampToValueAtTime(g, a); e.gain.linearRampToValueAtTime(g * .6, a + 1.2); e.gain.linearRampToValueAtTime(g * .8, a + 2); e.gain.linearRampToValueAtTime(0, 8.4); x.connect(e); e.connect(p); p.connect(o); x.start(); } }); } },
  rise: { roots: [0], sec: SHEP, ch: 1, loop: true, draw: (c, o) => shepard(c, o) }, fall: { roots: [0], sec: SHEP, ch: 1, loop: true, draw: (c, o) => shepard(c, o), back: true },
  // feet
  stepGlass: { roots: [0, 1, 2, 3], sec: .4, ch: 1, draw: (c, o) => { burst(c, o, 6500, .8, .30, .0005, .02); modal(c, o, rr(1800, 2500), [[1, .22, .18], [2.32, .13, .1], [4.25, .06, .05]]); tone(c, o, 190, 118, .02, .4, .001, .09); } },
  stepSand: { roots: [0, 1, 2, 3], sec: .4, ch: 1, draw: (c, o) => { burst(c, o, 420, .6, .45, .012, .13); grains(18, (i, u) => burst(c, o, rr(1100, 4300), 1, rr(.08, .5), .002, rr(.02, .05), .17 * u)); } },
  stepStone: { roots: [0, 1, 2, 3], sec: .3, ch: 1, draw: (c, o) => { burst(c, o, 900, .8, .55, .0008, .035); tone(c, o, 170, 92, .015, .7, .001, .07); burst(c, o, 3100, 1, .18, .0006, .02, .03 + .01 * rnd()); } },
  stepMoss: { roots: [0, 1, 2, 3], sec: .4, ch: 1, draw: (c, o) => { burst(c, o, 250, .6, .9, .012, .14); grains(9, (i, u) => burst(c, o, rr(2600, 6200), 1.2, rr(.03, .12), .002, .02, .2 * u)); } },
  stepStreet: { roots: [0, 1, 2, 3], sec: .4, ch: 1, draw: (c, o) => { burst(c, o, 1000, .8, .5, .0008, .03); tone(c, o, 160, 95, .015, .6, .001, .06); burst(c, o, 4200, .6, .25, .004, .11, .012); grains(9, (i, u) => { const f = rr(700, 2600); tone(c, o, f, f * 1.7, .01, rr(.03, .14), .001, .03, .02 + .25 * u); }); } },
  stepWood: { roots: [0, 1, 2, 3], sec: .3, ch: 1, draw: (c, o) => { modal(c, o, rr(180, 230), [[1, .9, .11], [2.6, .4, .06], [4.8, .2, .03]]); burst(c, o, 1500, .8, .2, .0008, .02); } },
  stepAir: { roots: [0, 1, 2], sec: .5, ch: 1, draw: (c, o) => burst(c, o, rr(420, 620), .5, .6, .03, .25) },
};
function metal(c, o, t) { const h = c.createBiquadFilter(), e = amp(c); h.type = 'highpass'; h.frequency.value = 7000; ring(c, e, 0, .0006, 1, t); for (const f of [421, 640, 674, 758, 939, 1352]) { const s = c.createOscillator(), g = amp(c, .16); s.type = 'square'; s.frequency.value = f; s.connect(g); g.connect(h); s.start(); } h.connect(e); e.connect(o); burst(c, o, 9500, .6, .5, .0006, t * .8); }
function shepard(c, o) { const K = 9; for (let k = 0; k < K; k++) { const s = c.createOscillator(), e = amp(c), f = F0 * 2 ** k, w = new Float32Array(65); for (let i = 0; i < 65; i++) { const u = (k + i / 64) / K; w[i] = sin(PI * u) ** 3 * (1 - .45 * u); } s.frequency.setValueAtTime(f, 0); s.frequency.exponentialRampToValueAtTime(f * 2, SHEP); e.gain.setValueCurveAtTime(w, 0, SHEP); s.connect(e); e.connect(o); s.start(); } }

// ---- held notes: a whole section on one note, long enough to forget, its end folded into its beginning
const FOLD = .9, LEAD = .35, THROAT = { // formants [Hz, dB, width] of bass, tenor, alto, soprano
  a: [[[600, 0, 90], [1040, -7, 110], [2250, -13, 170], [2450, -13, 180], [2750, -22, 200]], [[650, 0, 100], [1080, -6, 120], [2650, -11, 180], [2900, -12, 190], [3250, -22, 210]], [[800, 0, 120], [1150, -4, 130], [2800, -19, 210], [3500, -30, 240]], [[800, 0, 130], [1150, -6, 140], [2900, -25, 230], [3900, -21, 260]]],
  u: [[[350, 0, 80], [600, -14, 110], [2400, -32, 170], [2675, -30, 180]], [[350, 0, 90], [600, -14, 110], [2700, -24, 180], [2900, -24, 190]], [[330, 0, 110], [700, -11, 130], [2530, -30, 220]], [[330, 0, 130], [700, -13, 150], [2700, -33, 240]]],
};
const crowd = (c, out, m, wv, { n = 6, off = 8, vib = 14, rate = 5.5, wide = .85, sway = .25 } = {}) => {
  const W = wave(c, wv), k = 1 / Math.sqrt(n), drift = [.13, .19, .29].map(r => { const o = c.createOscillator(); o.frequency.value = r * rr(.9, 1.1); o.start(rr(0, .3)); return o; });
  for (let i = 0; i < n; i++) {
    const o = c.createOscillator(), g = amp(c, k), p = side(c, n > 1 ? (i / (n - 1) * 2 - 1) * wide * (i & 1 ? 1 : -1) : 0), d = amp(c, off * rr(-.8, .8)), h = amp(c, sway * k * rr(-1, 1)); o.setPeriodicWave(W); o.frequency.value = mtof(m); o.detune.value = off * ((i * .618) % 1 * 2 - 1);
    if (vib) { const v = c.createOscillator(), e = amp(c, vib * rr(.6, 1.1)); v.frequency.value = rate * rr(.88, 1.12); v.connect(e); e.connect(o.detune); v.start(rr(0, .2)); } drift[i % 3].connect(d); d.connect(o.detune); drift[(i + 1) % 3].connect(h); h.connect(g.gain); o.connect(g); g.connect(p); p.connect(out); o.start(rr(0, .03));
  }
};
const hiss = (c, out, f, q, g) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), e = amp(c, g); s.buffer = whiteNoise(c.sampleRate); s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(e); e.connect(out); s.start(0, rr(0, 5)); };
const shape = (c, out, L) => { let o = out; for (const [t, f, g, q] of L.reverse()) { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.gain.value = g; b.Q.value = q; b.connect(o); o = b; } return o; };
const people = v => (c, o, m) => { const T = THROAT[v][m < 48 ? 0 : m < 58 ? 1 : m < 68 ? 2 : 3], f = mtof(m), src = amp(c, 1), low = shape(c, o, [['lowpass', v === 'u' ? 420 : 700, 0, -3]]), body = amp(c, v === 'u' ? .30 : .14); crowd(c, src, m, 'glottal', { n: 7, off: 10, vib: 20, rate: 5.6 }); hiss(c, src, 2400, .5, .035); src.connect(body); body.connect(low); T.forEach(([F, g, w], i) => { const b = c.createBiquadFilter(), k = amp(c, 10 ** (g / 20)); if (!i) F = max(F, f * 1.02); b.type = 'bandpass'; b.frequency.value = F; b.Q.value = F / (w * 1.6); src.connect(b); b.connect(k); k.connect(o); }); };
const violins = (c, o, m) => { const E = shape(c, o, [...(m > 57 ? [['peaking', 280, 4, 2], ['peaking', 480, 3, 2], ['peaking', 1100, -3, 1], ['peaking', 2600, 3, 1.2]] : m > 45 ? [['peaking', 220, 4, 2], ['peaking', 400, 3, 2], ['peaking', 1000, -2, 1], ['peaking', 2000, 3, 1]] : [['peaking', 105, 3, 2], ['peaking', 210, 3, 2], ['peaking', 700, -2, 1], ['peaking', 1600, 3, 1]]), ['highshelf', 6000, -9, .7]]); crowd(c, E, m, 'bow', { n: 8, off: 10, vib: 12, rate: 5.9, wide: .95 }); hiss(c, E, 3200, .7, .02); };
const RINGS = {
  choir: { roots: [38, 44, 50, 56, 62, 68, 74, 80], ch: 2, draw: people('a') }, ooh: { roots: [41, 48, 55, 62, 69, 76], ch: 2, draw: people('u') }, strings: { roots: [33, 40, 47, 54, 61, 68, 75, 82], ch: 2, draw: violins },
  brass: { roots: [38, 45, 52, 59, 66], ch: 1, draw: (c, o, m) => { crowd(c, o, m, 'brass', { n: 4, off: 6, vib: 5, rate: 4.8, wide: .6 }); hiss(c, o, 1500, .6, .008); } }, organ: { roots: [26, 33, 40, 47, 54, 61, 68, 75, 82], ch: 1, draw: (c, o, m) => { const f = amp(c, .7); crowd(c, o, m, 'plenum', { n: 3, off: 1.8, vib: 0, wide: .6, sway: .05 }); crowd(c, f, m - 12, 'flutes', { n: 2, off: 1.4, vib: 0, wide: .4, sway: .04 }); f.connect(o); hiss(c, o, min(9000, mtof(m) * 6), 1.2, .012); } },
  glass: { roots: [57, 64, 71, 78, 85, 92], ch: 1, draw: (c, o, m) => { crowd(c, o, m, 'glass', { n: 3, off: 1.6, vib: 2, rate: 3.2, wide: .8, sway: .5 }); hiss(c, o, mtof(m), 16, .10); } }, pipe: { roots: [50, 57, 64, 71, 78], ch: 1, draw: (c, o, m) => { crowd(c, o, m, 'flutes', { n: 2, off: 3, vib: 4, rate: 4.6, wide: .5, sway: .12 }); hiss(c, o, mtof(m) * 2, 2, .04); } },
  saws: { roots: [45, 52, 59, 66, 73], ch: 2, draw: (c, o, m) => crowd(c, o, m, 'saw', { n: 7, off: 13, vib: 0, wide: 1, sway: .1 }) }, reese: { roots: [26, 33, 40], ch: 1, draw: (c, o, m) => crowd(c, o, m, 'saw', { n: 3, off: 12, vib: 0, wide: .3, sway: .1 }) },
};
for (const k in RINGS) SOUNDS[k] = { ring: 3.4, ...RINGS[k] };
function fold(b, n, x, s) { const C = b.numberOfChannels, out = new OAC(C, n, b.sampleRate).createBuffer(C, n, b.sampleRate); let e = 0; for (let k = 0; k < C; k++) { const d = b.getChannelData(k), o = out.getChannelData(k); for (let i = 0; i < n; i++) o[i] = d[s + i]; for (let i = 0; i < x; i++) { const u = i / x * PI / 2; o[i] = o[i] * sin(u) + d[s + n + i] * Math.cos(u); } for (let i = 0; i < n; i++) e += o[i] * o[i]; } const g = .12 / Math.sqrt(e / n / C + 1e-12); for (let k = 0; k < C; k++) { const o = out.getChannelData(k); for (let i = 0; i < n; i++) o[i] *= g; } return out; }

// ---- spaces: decay per band, how late and how softly they answer, and the walls you can still hear one by one
const BANDS = [110, 260, 620, 1500, 3600, 8200];
export const HALLS = {
  nave: { sec: 5.4, pre: .034, rise: .10, t: [8.4, 8.2, 7.4, 5.8, 3.4, 1.7], g: [.34, .72, 1, .95, .66, .34], early: [[.023, .5, -.7], [.031, .45, .8], [.047, .35, .2], [.062, .3, -.4], [.079, .22, .9]] },
  sea: { sec: 5.6, pre: .07, rise: .26, t: [5, 7.5, 9.5, 8.6, 5.6, 2.6], g: [.2, .55, 1, 1.05, .85, .5], early: [] },
  desert: { sec: 3, pre: .02, rise: .03, t: [3, 3, 2.6, 2, 1.2, .6], g: [.45, .9, 1, .8, .45, .2], early: [[.19, .5, -.8], [.31, .3, .8], [.52, .16, -.3]] },
  forest: { sec: 4, pre: .016, rise: .06, t: [2.6, 3.4, 4.2, 4, 2.7, 1.3], g: [.3, .7, 1, 1, .75, .4], early: [[.013, .4, .5], [.019, .4, -.6], [.028, .35, .9], [.037, .3, -.2], [.051, .25, -.9], [.068, .2, .4]] },
  cloud: { sec: 5.2, pre: .05, rise: .4, t: [4, 6, 7.5, 7.2, 5.4, 3], g: [.2, .5, .9, 1, .9, .6], early: [] },
  street: { sec: 3.6, pre: .012, rise: .03, t: [3.6, 3.8, 3.6, 3, 1.9, 1], g: [.35, .8, 1, .95, .6, .3], early: [[.041, .55, -.9], [.083, .42, .9], [.126, .30, -.9], [.171, .2, .9]] },
  void: { sec: 6, pre: .09, rise: .7, t: [13, 12, 10, 8, 5, 2.4], g: [.45, .85, 1, .85, .6, .3], early: [] },
};
export const bakeHall = (sr, h, short, near) => { const sec = near || (short ? min(h.sec, 3.2) : h.sec), k = short ? min(1, 3.4 / h.t[2]) : 1; return bake(sr, sec, 2, (c, o) => {
  const s = c.createBufferSource(), end = amp(c, 1); s.buffer = whiteNoise(sr); s.loop = true; if (!near) { end.gain.setValueAtTime(1, sec * .55); end.gain.linearRampToValueAtTime(.3, sec * .85); end.gain.linearRampToValueAtTime(0, sec); } end.connect(o); s.start(0, rr(0, 5));
  BANDS.forEach((f, i) => { const n = c.createBiquadFilter(), e = amp(c), at = h.pre, up = h.rise * (1.3 - i * .12); n.type = 'bandpass'; n.frequency.value = f; n.Q.value = .8; e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(h.g[i], at + up); e.gain.setTargetAtTime(0, at + up, h.t[i] * k / 6.9); s.connect(n); n.connect(e); e.connect(end); }); for (const [t, g, x] of h.early) burst(c, o, 1900, .25, g * 2.2, .0003, .012, t, 'bandpass', x); }); };

const WAYS = [3433, 3907, 4421, 5003, 5639, 6323, 7109, 7993], ROOM = 1.5; // eight corridors, in samples at 48 kHz, no common divisor · how loud a room is
/** a pole and a floor: the plainest filter that lets the shares r of the frequencies f through → [pole, floor, what is left at f0] */
const shelf = (f, r, f0, sr) => {
  const H = (F, a, m) => { const w = 2 * PI * F / sr, x = 1 - (1 - a) * Math.cos(w), y = (1 - a) * sin(w), q = (1 - m) * a / (x * x + y * y); return Math.hypot(q * x + m, q * y); }, dB = x => 20 * Math.log10(x); let best = [1, 1, 1], E = 1e9;
  for (let i = 0; i < 70; i++) { const a = .02 * 50 ** (i / 69); let lo = 0, hi = 1; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (H(f[2], a, m) / H(f0, a, m) < r[2]) lo = m; else hi = m; } const h0 = H(f0, a, hi), e = abs(dB(H(f[0], a, hi) / h0 / r[0])) + abs(dB(H(f[1], a, hi) / h0 / r[1])) + abs(dB(H(f[2], a, hi) / h0 / r[2])); if (e < E) { E = e; best = [a, hi, h0]; } } return best;
};
/** a long echo is dear: with a worklet only the first second is drawn, and the corridors of rb-hall take over where it fades, told here how loud, how dark, how long */
export async function nearHall(sr, h) {
  const c0 = h.pre + h.rise * 1.3 + .15, b = await bakeHall(sr, h, false, c0 + .5), n0 = floor(c0 * sr), N = b.length, T = h.t[2], f = BANDS[2], high = BANDS.slice(3), lost = F => Math.sqrt(1 - (1 - Math.cos(2 * PI * F / sr)) / 3), fit = (d, g) => shelf(high, high.map((F, i) => min(1, g(i + 3, F) * 10 ** (-3 * d * (1 / h.t[i + 3] - 1 / T)))), f, sr), w = 2 * PI * f / sr, al = sin(w) / 2, ways = WAYS.map(d => Math.round(d * sr / 48000)), D = ways.reduce((s, d) => s + d, 0), from = n0 - floor(.12 * sr); let level = 0, total = 0;
  for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < n0; i++) { const x = d[i], y = (al * (x - x2) + 2 * Math.cos(w) * y1 - (1 - al) * y2) / (1 + al); x2 = x1; x1 = x; y2 = y1; y1 = y; total += y * y; if (i >= from) level += y * y; } }
  const white = PI * f / sr, now = level / (2 * (n0 - from)) / white * 10 ** (-.36 / T), whole = total / 2 / white + now * sr * T / 13.8, s = Math.sqrt(ROOM / whole); // what the band around f says about the room
  for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < N; i++) d[i] *= s * (i < n0 ? 1 : Math.cos(PI / 2 * (i - n0) / (N - n0))); }
  const wall = ways.map(d => fit(d / sr, (i, F) => 1 / lost(F))), door = fit(c0, i => h.g[i] / h.g[2]); return { buf: b, far: { ways, pre: c0 - .075, life: T * 1.3, k: ways.map((d, i) => min(.997, 10 ** (-3 * d / sr / T) / wall[i][2])), wall, door, gain: .5 * s * Math.sqrt(now * D / 4) * 10 ** (.225 / T) / door[2] } };
}

/** the instruments that have been drawn so far. want() puts names at the head of the queue; pick() answers null until they are ready */
export class Shelf {
  constructor(sr, low) { this.sr = sr; this.low = low; this.z = {}; this.q = []; this.busy = null; this.bytes = 0; this.ms = 0; this.hands = low ? 1 : max(1, min(3, (globalThis.navigator?.hardwareConcurrency || 2) >> 1)); }
  want(names) { for (const n of [...names].reverse()) if (!this.z[n] && SOUNDS[n]) { this.q = this.q.filter(x => x !== n); this.q.unshift(n); } return this.run(); }
  run() { return this.busy ||= this.q.length ? Promise.all(Array.from({ length: this.hands }, () => this.work())).finally(() => { this.busy = null; }) : null; }
  async work() { while (this.q.length) { const n = this.now = this.q.shift(); if (!this.z[n]) try { await this.make(n); } catch (e) { console.warn('instrument', n, e.message); } } }
  async make(n) {
    const S = SOUNDS[n], T = performance.now(), zones = [], low = this.low, ch = low ? 1 : S.ch, sr = this.sr, roots = low && !S.ring && S.roots.length > 4 ? S.roots.filter((_, i) => !(i & 1)) : S.roots;
    for (const m of roots) {
      let b; if (S.ring) { const L = S.ring * (low ? .65 : 1); b = fold(await bake(sr, LEAD + L + FOLD + .02, ch, (c, o) => S.draw(c, o, m)), floor(sr * L), floor(sr * FOLD), floor(sr * LEAD)); }
      else { b = await bake(sr, S.sec * (low && !S.loop && S.sec > 2 ? .7 : 1), ch, (c, o) => S.draw(c, o, m)); if (S.back) for (let k = 0; k < b.numberOfChannels; k++) b.getChannelData(k).reverse(); finish(b, .9, S.loop); }
      this.bytes += b.length * b.numberOfChannels * 4; zones.push({ m, buf: b });
    } this.z[n] = zones; this.ms += performance.now() - T;
  }
  /** let go of the heavy things nobody will play here */
  forget(keep, most = this.low ? 26e6 : 110e6) { for (const n in this.z) if (this.bytes > most && !keep.includes(n) && this.z[n].reduce((s, z) => s + z.buf.length, 0) > 3e5) { for (const z of this.z[n]) this.bytes -= z.buf.length * z.buf.numberOfChannels * 4; delete this.z[n]; } }
  pick(n, m) { const z = this.z[n]; if (!z) { if (SOUNDS[n]) this.want([n]); return null; } if (m === undefined) return z[floor(rnd() * z.length)]; let b = z[0]; for (const x of z) if (abs(x.m - m) < abs(b.m - m)) b = x; return b; }
}
