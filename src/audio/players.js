// Everyone who can play on a stage. Struck things and held sections come off the shelf (bake.js); a single voice that must slide from note to note is alive.
import { mtof } from './theory.js';
import { gain, lp, hp, bp, pan, chain, clamp } from './desk.js';
const { min, max, random } = Math, rr = (a, b) => a + (b - a) * random();

/** throats, reeds and bows. a, r: seconds to speak and to die · scoop: semitones below the first note · vib: Hz, cents, delay · body: [Hz, loudness, Q] */
export const LINE = {
  voice: { wave: 'glottal', g: 1.74, a: .17, r: .6, glide: .08, scoop: .6, vib: [5.5, 28, .45], breath: .05, air: 2600, body: [[800, 1, 6], [1150, .5, 7], [2900, .07, 11], [3900, .08, 13]], low: .22 },
  hum: { wave: 'glottal', g: 0.69, a: .3, r: .8, glide: .1, scoop: .4, vib: [5.2, 18, .7], breath: .02, air: 1400, body: [[330, 1, 3], [700, .3, 5], [2700, .03, 10]], low: .4 },
  flute: { wave: 'flute', g: 0.25, a: .06, r: .22, glide: .03, scoop: .25, vib: [5, 8, .35], breath: .14, air: 3800, lp: 6500 }, duduk: { wave: 'reed', g: 0.59, a: .11, r: .3, glide: .1, scoop: 1.4, vib: [5.1, 22, .4], breath: .03, air: 1800, body: [[470, 1, 2], [1150, .6, 3], [2100, .2, 4]], low: .5 },
  horn: { wave: 'brass', g: 0.59, n: 3, wide: 5, a: .08, r: .38, glide: .05, scoop: .3, vib: [4.8, 5, .7], breath: .008, air: 1500, lp: 1900 }, cello: { wave: 'bow', g: 0.47, a: .1, r: .34, glide: .06, scoop: .2, vib: [5.7, 16, .3], breath: .018, air: 3000, lp: 3600 },
  glass: { wave: 'glass', g: 0.25, n: 2, wide: 3, a: .5, r: 1.3, glide: .12, scoop: 0, vib: [3.1, 4, .9], breath: .015, air: 4000, lp: 9000 }, lead: { wave: 'saw', g: 0.48, n: 3, wide: 9, a: .012, r: .22, glide: .035, scoop: 0, vib: [5.6, 9, .35], breath: 0, air: 3000, lp: 3400 },
  suona: { wave: 'saw', g: .46, a: .035, r: .16, glide: .06, scoop: 1.6, vib: [6.1, 30, .28], breath: .03, air: 3600, body: [[960, 1, 2.4], [1900, .9, 3.2], [3150, .55, 4.5]], low: .16 }, // the shawm of weddings and funerals
  whale: { wave: 'sub', g: .13, a: .9, r: 2, glide: 1.3, scoop: 2, vib: [2.1, 40, .5], breath: .03, air: 600, lp: 1200 },
};
export class Band {
  constructor(stage) { this.s = stage; this.c = stage.c; this.k = stage.desk; }
  /** a held thing may be asked for after it should have begun (a film that jumped, a slow frame): join in, gently */
  late(t, dur, a) { const n = this.c.currentTime + .004, d = n - t; return d <= 0 ? [t, dur, a] : [n, dur - d, d < .08 ? a : max(.05, min(a, .35))]; }
  send(g, x, to, strip) { if (x) { const p = pan(this.c, x); g.connect(p); g = p; } g.connect(to || this.s.strip(strip)); }
  /** struck, plucked, hit. dur: stop it early */
  hit(name, m, t, v = 1, { x = 0, dur = 0, r = .15, cut = 0, rate = 1, strip = name, to } = {}) {
    const c = this.c, S = this.s, now = c.currentTime; if (v < .004 || t < now - .07 || !S.room(1, v)) return null; const z = this.k.shelf.pick(name, m); if (!z) return null;
    const s = c.createBufferSource(), g = gain(c, v), k = (m === undefined ? 1 : 2 ** ((m - z.m) / 12)) * rate; t = max(t, now + .002); s.buffer = z.buf; s.playbackRate.value = k; s.connect(g); let o = g; if (cut) { o = lp(c, cut); g.connect(o); }
    this.send(o, x, to, strip); let end = t + z.buf.duration / k; s.start(t); if (dur && t + dur + r < end) { g.gain.setValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(v * .3, t + dur + r * .4); end = t + dur + r; g.gain.linearRampToValueAtTime(0, end); s.stop(end + .02); } S.keep([s], end + .05); return s;
  }
  /** a section on one note: it swells, it leans back, it goes. bend: semitones it arrives from */
  pad(name, m, t, dur, { v = 1, a = .8, r = 1.2, x = 0, cut = 0, bend = 0, swell = .78, strip = name, to } = {}) {
    const c = this.c, S = this.s, z = this.k.shelf.pick(name, m); [t, dur, a] = this.late(t, dur, a); if (!z || v < .004 || dur < .02 || !S.room()) return null; a = min(a, dur * .8); const s = c.createBufferSource(), g = gain(c, 0), k = m === undefined ? 1 : 2 ** ((m - z.m) / 12), T = t + dur, e = g.gain; let o = g;
    s.buffer = z.buf; s.loop = true; if (bend) { s.playbackRate.setValueAtTime(k * 2 ** (bend / 12), t); s.playbackRate.exponentialRampToValueAtTime(k, t + max(a, .05)); } else s.playbackRate.value = k; s.connect(g);
    e.setValueAtTime(0, t); e.linearRampToValueAtTime(v * .28, t + a * .35); e.linearRampToValueAtTime(v * .8, t + a * .75); e.linearRampToValueAtTime(v, t + a); e.linearRampToValueAtTime(v * swell, T); e.linearRampToValueAtTime(v * swell * .32, T + r * .42); e.linearRampToValueAtTime(0, T + r);
    if (cut) { const f = lp(c, cut * .45), q = f.frequency; q.setValueAtTime(cut * .45, t); q.linearRampToValueAtTime(cut, t + a * 1.1); q.linearRampToValueAtTime(cut * .6, T + r); g.connect(f); o = f; } this.send(o, x, to, strip); s.start(t, random() * z.buf.duration * .98); s.stop(T + r + .02); S.keep([s], T + r + .05); return s;
  }
  /** the floor. from: midi note it falls (or climbs) from */
  sub(m, t, dur, v = 1, { a = .4, r = .8, from = 0, slide = .3, strip = 'sub', to } = {}) {
    [t, dur, a] = this.late(t, dur, a); if (dur < .02 || !this.s.room()) return null; const c = this.c, o = c.createOscillator(), g = gain(c, 0), e = g.gain, T = t + dur; o.setPeriodicWave(this.k.waves.sub); a = min(a, dur * .8); if (from) { o.frequency.setValueAtTime(mtof(from), t); o.frequency.exponentialRampToValueAtTime(mtof(m), t + slide); } else o.frequency.value = mtof(m);
    e.setValueAtTime(0, t); e.linearRampToValueAtTime(v * .3, t + a * .4); e.linearRampToValueAtTime(v, t + a); e.linearRampToValueAtTime(v * .85, T); e.linearRampToValueAtTime(v * .25, T + r * .45); e.linearRampToValueAtTime(0, T + r); o.connect(g); this.send(g, 0, to, strip); o.start(t); o.stop(T + r + .02); this.s.keep([o], T + r + .05); return o;
  }
  /** breath, wind, rush: noise through a moving mouth */
  air(t, dur, { f = 800, f1 = f, q = .7, v = 1, a = .3, r = .5, x = 0, x1 = x, strip = 'air', to } = {}) {
    const f0 = f, late = this.c.currentTime - t; [t, dur, a] = this.late(t, dur, a); if (dur < .02 || !this.s.room()) return null; if (late > 0) f = f0 * (f1 / f0) ** clamp(late / (late + dur)); const c = this.c, s = this.k.noise(), b = bp(c, f, q), g = gain(c, 0), p = pan(c, x), e = g.gain, T = t + dur; a = min(a, dur * .9);
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f1, T); e.setValueAtTime(0, t); e.linearRampToValueAtTime(v * .25, t + a * .5); e.linearRampToValueAtTime(v, t + a); e.linearRampToValueAtTime(v * .7, T); e.linearRampToValueAtTime(v * .2, T + r * .4); e.linearRampToValueAtTime(0, T + r); if (x1 !== x && p.pan) { p.pan.setValueAtTime(x, t); p.pan.linearRampToValueAtTime(clamp(x1, -1, 1), T); }
    chain(s, b, g, p, to || this.s.strip(strip)); s.start(t, random() * 5); s.stop(T + r + .02); this.s.keep([s], T + r + .05); return s;
  }
  /** the stair that has no top ('rise') or no bottom ('fall') */
  thread(way, t, dur, v = 1, { a = dur * .8, r = .4 } = {}) { return this.pad(way, undefined, t, dur, { v, a, r, swell: 1, strip: 'thread' }); }
  /** one breath: [midi, beat, beats, loudness] … */
  line(kind, notes, t0, spb, { v = 1, x = 0, cut = 1, strip = 'lead', to } = {}) {
    const K = LINE[kind], S = this.s, c = this.c, now = c.currentTime + .004; notes = notes.filter(n => t0 + n[1] * spb > now - .06); if (!notes.length || !S.room(4)) return null;
    const N = K.n || 1, amp = gain(c, 0), mix = gain(c, K.g / Math.sqrt(N)), depth = gain(c, 0), vib = c.createOscillator(), srcs = [vib], t1 = max(now, t0 + notes[0][1] * spb); vib.frequency.value = K.vib[0] * rr(.95, 1.05); vib.connect(depth); const os = Array.from({ length: N }, (_, i) => { const o = c.createOscillator(); o.setPeriodicWave(this.k.waves[K.wave]); o.detune.value = (i - (N - 1) / 2) * (K.wide || 0); depth.connect(o.detune); o.connect(mix); o.frequency.setValueAtTime(mtof(notes[0][0] - K.scoop), t1); srcs.push(o); return o; });
    let f = null; if (K.body) { for (const [F, g, q] of K.body) chain(mix, bp(c, F, q), gain(c, g), amp); chain(mix, lp(c, 600), gain(c, K.low), amp); } else { f = lp(c, K.lp * .4); chain(mix, f, amp); } if (K.breath) { const s = this.k.noise(); chain(s, bp(c, K.air, .6), gain(c, K.breath * K.g), amp); srcs.push(s); }
    const e = amp.gain, q = f?.frequency; e.setValueAtTime(0, t1); let was = notes[0][0], end = t1, first = true;
    notes.forEach(([m, b, d, w = 1], i) => {
      const t = max(t1, t0 + b * spb), T = t + d * spb, a = min(K.a, d * spb * .5), tied = !first && t - end < .05, top = v * w, next = notes[i + 1], joined = next && next[1] - (b + d) < .02; for (const o of os) { if (!first) o.frequency.setValueAtTime(mtof(was), t); o.frequency.exponentialRampToValueAtTime(mtof(m), t + min(K.glide * (1 + Math.abs(m - was) * .05), d * spb * .6)); }
      if (!first && !tied) e.linearRampToValueAtTime(0, t); e.linearRampToValueAtTime(top * .9, t + a); if (d * spb > a * 2.5) e.linearRampToValueAtTime(top, t + a + (T - t - a) * .45); e.linearRampToValueAtTime(top * (joined ? .55 : .7), T); if (!joined) e.linearRampToValueAtTime(0, T + K.r);
      depth.gain.setValueAtTime(K.vib[1] * .1, t); depth.gain.linearRampToValueAtTime(K.vib[1] * min(1, d * spb / .7), t + min(K.vib[2] + .35, d * spb * .8) + .01); if (q) { const F = min(K.lp * cut, 17000); q.setValueAtTime(F * .45, t); q.linearRampToValueAtTime(F * (.6 + .4 * w), t + a * 1.6); q.linearRampToValueAtTime(F * .55, T); } was = m; end = joined ? T : T + K.r; first = false;
    });
    this.send(amp, x, to, strip); for (const s of srcs) { s.start(t1, ...(s.buffer ? [random() * 5] : [])); s.stop(end + .05); } S.keep(srcs, end + .1, 4); return srcs;
  }
  /** the silver box: one saw, four poles, no manners */
  acid(m, t, dur, { v = 1, cut = 400, env = 4, slide = false, acc = false } = {}) {
    let A = this.box; const c = this.c; if (!A) { const o = c.createOscillator(), f = lp(c, 400, 9), h = lp(c, 400, 13), w = c.createWaveShaper(), g = gain(c, 0), k = new Float32Array(513); for (let i = 0; i < 513; i++) k[i] = Math.tanh((i / 256 - 1) * 2.4); w.curve = k; o.type = 'sawtooth'; chain(o, f, h, gain(c, .5), w, g, this.s.strip('acid')); o.start(); this.s.keep([o], 1e9, 2); A = this.box = { o, f, h, g }; }
    const F = mtof(m), top = min(9000, cut * (1 + env * (acc ? 1.5 : 1))); slide ? A.o.frequency.setTargetAtTime(F, t, .02) : A.o.frequency.setValueAtTime(F, t); A.g.gain.setTargetAtTime(v * (acc ? 1 : .7), t, .002); A.g.gain.setTargetAtTime(0, t + dur, .008); for (const f of [A.f, A.h]) { f.frequency.setTargetAtTime(top, t, .003); f.frequency.setTargetAtTime(cut, t + .012, acc ? .05 : .09); }
  }
  /** everything on the pump bus bows to the kick */
  duck(t, depth = .22, back = .1) { const p = this.s.pump.gain; p.setTargetAtTime(depth, t, .004); p.setTargetAtTime(1, t + .045, back); }
}
