// The mixing desk. One context, one master, and a stage every sound stands on. Silence is made by pulling the stage away, echoes and all.
import code from './worklet.js?raw';
import { bakeHall, nearHall, whiteNoise, wave, HALLS, OAC, Shelf } from './bake.js';
export const db = x => 10 ** (x / 20), clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const gain = (c, v = 1) => { const g = c.createGain(); g.gain.value = v; return g; };
const filter = (c, type, f, q, g = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; for (const k of ['frequency', 'Q', 'gain', 'detune']) try { b[k].automationRate = 'k-rate'; } catch { /* old browsers */ } return b; }; // one new shape per block instead of per sample: a tenth of the cost, and no ear can tell
export const lp = (c, f, q = -3) => filter(c, 'lowpass', f, q), hp = (c, f, q = -3) => filter(c, 'highpass', f, q), bp = (c, f, q = 1) => filter(c, 'bandpass', f, q), eq = (c, type, f, g, q = .7) => filter(c, type, f, q, g); // low and high pass read Q in dB
export const pan = (c, x = 0) => { const p = c.createStereoPanner?.() || c.createGain(); if (p.pan) p.pan.value = clamp(x, -1, 1); return p; };
export const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
const curve = (c, f, over = '4x') => { const w = c.createWaveShaper(), v = new Float32Array(2049); for (let i = 0; i < 2049; i++) v[i] = f(i / 1024 - 1); w.curve = v; w.oversample = over; return w; };

/** straight lines we can read back, so that a new gesture always starts from where the last one is: no clicks, in any browser */
export class Env {
  constructor(param, v = 0, t = 0) { this.p = param; this.s = [[t, v]]; param.setValueAtTime(v, t); }
  at(t) { const s = this.s; if (t <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (t < s[i][0]) { const [a, x] = s[i - 1], [b, y] = s[i]; return x + (y - x) * (t - a) / (b - a); } return s[s.length - 1][1]; }
  /** from time t: [seconds after t, value] … */
  go(t, ...pts) { const v = this.at(t), p = this.p; p.cancelScheduledValues(t); p.linearRampToValueAtTime(v, t); const s = this.s.filter(x => x[0] < t); this.s = [...s.slice(-1), [t, v]]; for (const [d, y] of pts) { const T = t + Math.max(.002, d); p.linearRampToValueAtTime(y, T); this.s.push([T, y]); } return this; }
}

/** loudness trim in dB (so that every instrument at full voice stands equally tall), share sent to the hall, bus */
export const MIX = {
  choir: { g: -7.7, send: .5 }, ooh: { g: -9.4, send: .6 }, strings: { g: -8, send: .4 }, brass: { g: -3.9, send: .4 }, organ: { g: -4.4, send: .4 }, glass: { g: -7.1, send: .75 }, pipe: { g: -7.2, send: .5 }, lead: { g: -9, send: .45 },
  crystal: { g: -16.6, send: .8 }, chime: { g: -17.3, send: .7 }, tine: { g: -16.1, send: .5 }, marimba: { g: -10.7, send: .35 }, piano: { g: -8.6, send: .32 }, harp: { g: -13.3, send: .45 }, oud: { g: -7.8, send: .3 }, spic: { g: -7.5, send: .28 }, bowed: { g: -14.2, send: .7 }, bell: { g: -8.8, send: .6 }, bowl: { g: -11.4, send: .6 },
  sub: { g: -19.3, send: 0 }, drum: { g: -0.2, send: .30 }, boom: { g: -4, send: .16 }, perc: { g: -2.7, send: .3 }, kick: { g: -7.9, send: .015 }, reese: { g: -2.4, send: .02 }, acid: { g: -15.8, send: .16, bus: 'pump' }, saws: { g: -9.2, send: .4, bus: 'pump' }, hats: { g: -3.8, send: .06 }, clap: { g: -2.4, send: .4 },
  air: { g: -12, send: .5 }, thread: { g: -19.2, send: .25 }, thunder: { g: -5.7, send: .3 }, shards: { g: -5.3, send: .5 },
  fx: { g: -10, send: .28, bus: 'sfx' }, foot: { g: -8, send: .16, bus: 'sfx' }, wind: { g: -12, send: .06, bus: 'sfx' }, bed: { g: -12, send: .08, bus: 'sfx' }, sing: { g: -16, send: .5, bus: 'sfx' }, call: { g: -9, send: .7, bus: 'sfx' }, far: { g: -10, send: .8, bus: 'sfx' },
};

/** strips (one per instrument) → music → tone → dip → duck → out ; effects go around the tone; the hall is shared */
export class Stage {
  constructor(desk, hall = 'nave') {
    const c = desk.ctx; Object.assign(this, { desk, c, hall, live: new Set(), strips: {}, load: 0, most: 0, dead: false, deep: 1 }); this.out = gain(c); this.level = new Env(this.out.gain, 1, c.currentTime); this.out.connect(desk.in); this.out.connect(desk.an);
    this.music = gain(c); this.pump = gain(c); this.tone = lp(c, 18000); this.dip = eq(c, 'peaking', 1900, 0, .5); this.duck = gain(c); this.sfx = gain(c); this.pump.connect(this.music); chain(this.music, this.tone, eq(c, 'highshelf', 4800, 2.5), this.dip, this.duck, this.out); this.sfx.connect(this.out);
    this.wetIn = hp(c, 130); this.conv = c.createConvolver(); this.wet = gain(c, 1); chain(this.wetIn, this.conv, this.wet, this.tone);
    desk.hallOf(hall).then(h => { if (this.dead) return; this.conv.normalize = !h.far; this.conv.buffer = h.buf; if (h.far) { this.far = new AudioWorkletNode(c, 'rb-hall', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: h.far }); chain(this.wetIn, this.far, this.wet); } });
    if (desk.cloudy) { this.cloud = new AudioWorkletNode(c, 'rb-cloud', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }); this.haze = gain(c, 0); chain(this.music, this.cloud, this.haze, this.wetIn); }
    desk.rooms.add(this); if (desk.spoken) this.bow(1, 0);
  }
  strip(name) { if (this.strips[name]) return this.strips[name]; const m = MIX[name] || MIX.fx, c = this.c, s = this.strips[name] = gain(c, db(m.g)); s.connect(m.bus === 'sfx' ? this.sfx : m.bus === 'pump' ? this.pump : this.music); if (m.send) chain(s, gain(c, m.send), this.wetIn); return s; }
  /** make room for the voice: down, and out of the way of the consonants. deep: more than usual, where the room is still ringing */
  bow(k, T = .25) { const t = this.c.currentTime, s = Math.max(.01, T / 3); this.duck.gain.setTargetAtTime(db(-7.5 * k), t, s); this.sfx.gain.setTargetAtTime(db(-4 * k), t, s); this.dip.gain.setTargetAtTime(-4.5 * k, t, s); }
  keep(srcs, end, cost = 1) { const v = { srcs, end, cost }; this.live.add(v); this.load += cost; if (this.load > this.most) this.most = this.load; return v; }
  /** is there a hand free? Ornaments (v small) stop asking long before the things that carry the music */
  room(cost = 1, v = 1) { return !this.dead && this.load + cost <= this.desk.cap * (v < .2 ? .55 : v < .4 ? .8 : 1); }
  prune(now) { for (const v of this.live) if (v.end < now) { this.live.delete(v); this.load -= v.cost; } }
  fade(v, T, t = this.c.currentTime + .005) { this.level.go(t, [T, v]); }
  /** gone at t, tails included */
  kill(t, T = .012) { if (this.dead) return; this.dead = true; this.desk.rooms.delete(this); this.level.go(Math.max(t, this.c.currentTime), [T, 0]); this.desk.after(t + T + .05 - this.c.currentTime, () => { for (const v of this.live) for (const s of v.srcs) try { s.stop(); } catch { /* not started */ } this.live.clear(); this.load = 0; this.out.disconnect(); this.wetIn.disconnect(); this.wet.disconnect(); for (const n of [this.cloud, this.far]) if (n) { n.port.postMessage({ end: 1 }); n.disconnect(); } this.music.disconnect(); }); }
}

/** the plain limiter: a compressor whose hidden make-up gain is measured and taken back, then a curve that cannot pass -1.4 dBFS */
async function plainMaster(c) {
  const set = x => { const n = x.createDynamicsCompressor(); n.threshold.value = -3.2; n.knee.value = 5; n.ratio.value = 16; n.attack.value = .002; n.release.value = .2; return n; }; let k = .6;
  try { const o = new OAC(1, c.sampleRate / 4, c.sampleRate), s = o.createOscillator(), g = gain(o, .004); s.frequency.value = 500; chain(s, g, set(o), o.destination); s.start(); const d = (await o.startRendering()).getChannelData(0); let p = 0; for (let i = d.length >> 1; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); if (p > 1e-5) k = .004 / p; } catch { /* keep the estimate */ }
  const T = .64, C = .87; return [hp(c, 22), set(c), gain(c, k), curve(c, x => { const a = Math.abs(x); return a < T ? x : Math.sign(x) * (T + (C - T) * Math.tanh((a - T) / (C - T))); })];
}
export class Desk {
  constructor(ctx, low, shelf) { this.ctx = ctx; this.low = low; this.shelf = shelf || new Shelf(ctx.sampleRate, low); this.rooms = new Set(); this.cap = low ? 44 : 96; this.todo = []; this.halls = {}; this.spoken = false; this.waves = new Proxy({}, { get: (o, k) => o[k] ||= wave(ctx, k) }); }
  async open({ worklet = true } = {}) {
    const c = this.ctx; this.in = gain(c); this.out = gain(c); this.out.connect(c.destination); this.an = c.createAnalyser(); this.an.fftSize = 2048; this.an.smoothingTimeConstant = .35; const nil = gain(c, 0); this.an.connect(nil); nil.connect(c.destination); let m = null;
    if (worklet && c.audioWorklet && globalThis.AudioWorkletNode) try { const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); await Promise.race([c.audioWorklet.addModule(url), new Promise((_, no) => setTimeout(() => no(new Error('late')), 1800))]); URL.revokeObjectURL(url); m = new AudioWorkletNode(c, 'rb-master', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }); this.cloudy = !this.low; this.near = true; } catch { m = null; } // refused by a sandbox: the plain desk does the same work
    const plain = await plainMaster(c), wire = () => { this.in.disconnect(); chain(this.in, ...plain, this.out); }; this.worklet = !!m; if (m) { chain(this.in, m, this.out); m.onprocessorerror = () => { this.worklet = this.cloudy = this.near = false; this.halls = {}; wire(); }; } else wire();
    this.lfo = [4.83, 5.37, 5.71, 6.19].map(f => { const o = c.createOscillator(); o.frequency.value = f; o.start(); return o; }); this.booth(); if (!this.low) { this.ears = c.createPanner(); this.ears.panningModel = 'HRTF'; } // asks for the shape of a head now, so that the first bell already has a place
  }
  /** the narrator: close, dark, a little tape; she leaves a short plate behind her and a long faint nave */
  booth() { const c = this.ctx, comp = c.createDynamicsCompressor(); comp.threshold.value = -24; comp.knee.value = 14; comp.ratio.value = 2.4; comp.attack.value = .008; comp.release.value = .18; this.voiceIn = gain(c); this.voiceOut = gain(c, db(-3)); this.voiceEnd = chain(this.voiceIn, hp(c, 72), eq(c, 'lowshelf', 180, 2.2), eq(c, 'peaking', 3300, 1.5, .8), eq(c, 'highshelf', 7000, -4), comp, curve(c, x => Math.tanh(1.25 * x) / 1.25, '2x'), this.voiceOut); this.voiceOut.connect(this.in); const plate = c.createConvolver(); bakeHall(c.sampleRate, { sec: 1.3, pre: .012, rise: .01, t: [.6, .9, 1.2, 1.1, .8, .5], g: [.1, .5, 1, 1, .7, .3], early: [[.007, .5, -.5], [.013, .4, .6]] }).then(b => { plate.buffer = b; }); const back = gain(c); this.plate = new Env(back.gain, 1, c.currentTime); chain(this.voiceOut, hp(c, 260), gain(c, .16), plate, back, this.in); this.nave = chain(this.voiceOut, hp(c, 320), gain(c, .09)); }
  /** the narrator speaks: every room makes way, and the one in front lends her its echo */
  speak(on) { if (this.spoken === on) return; this.spoken = on; for (const r of this.rooms) r.bow(on ? r.deep : 0, on ? .22 : 1.3); }
  lend(stage) { this.nave.disconnect(); this.nave.connect(stage.wetIn); }
  /** true nothing from t to u: even the plate behind the voice is shut */
  still(t, u) { this.plate.go(t, [.012, 0], [Math.max(.03, u - t), 0], [Math.max(.05, u - t) + .05, 1]); }
  hallOf(name) { return this.halls[name] ||= this.near ? nearHall(this.ctx.sampleRate, HALLS[name]) : bakeHall(this.ctx.sampleRate, HALLS[name], !this.full).then(buf => ({ buf })); }
  noise() { const s = this.ctx.createBufferSource(); s.buffer = whiteNoise(this.ctx.sampleRate); s.loop = true; return s; }
  after(sec, f) { this.todo.push([this.ctx.currentTime + sec, f]); }
  tick(now) { if (this.todo.length) { const due = this.todo.filter(x => x[0] <= now); if (due.length) { this.todo = this.todo.filter(x => x[0] > now); for (const x of due) x[1](); } } }
}
