// The conductor. One pulse, one chord, one melody, shared by everything that sounds. Whatever happens in the story happens on the next beat; only silence does not wait.
import { ladder, near } from './theory.js';
import { Stage, clamp } from './desk.js';
import { Band } from './players.js';
import { worldOf, section, CREST } from './worlds.js';
import { Reel } from './films.js';
const LOOK = .38, LOUD = { sleep: .67, tension: .54, wave: 1, alive: .92, dive: .9 };
export class Score {
  constructor(desk) { Object.assign(this, { desk, c: desk.ctx, id: 'nox', w: worldOf('nox'), n: 0, N: 4, level: 0, state: '', e: 0, h: 0, count: 0, marks: [[0, 0]], heard: [], next: 0, spb: 1, b: 0, k0: 0, parts: [], scene: '', reel: null, tt: 0, rung: new Set(), rebase: -1 }); this.heard.push([0, this.w.prog[0]]); }
  // ---- what the story says
  realm(id) { this.id = id; this.coming = worldOf(id); this.rung.clear(); this.desk.shelf.want(this.coming.needs); }
  layers(n, N) { if (n > this.n && this.scene === 'sleep' && this.rebase < 0) this.rebase = 0; if (!n) this.rung.clear(); this.n = n; this.N = N; this.level = N > 1 ? Math.min(1, n / (N - 1)) : n; }
  /** a bell: its layer joins, and the song goes on from the chord that holds its note */
  strike(note, m) { this.rung.add(note); if (this.scene === 'sleep') this.rebase = Math.max(0, this.w.prog.findIndex(c => c.tones.includes(((m % 12) + 12) % 12))) * this.w.each; }
  mood(s, { old = 3, up = 2.5, wait = .25 } = {}) {
    if (this.reel) { this.then = s; return; } const now = this.c.currentTime, was = this.state, same = !this.coming || this.coming === this.w; if (s === was && same && this.stage) return; this.state = s;
    if (s === 'sleep') { this.open(was === 'dive' ? 4 : old, was === 'dive' ? 4 : up); this.begin('sleep', now + wait); }
    else if (s === 'tension') { this.stage || this.open(0, .1); this.begin('tension', now + .03); }
    else if (s === 'silence') { this.hush(now + .008); }
    else if (s === 'wave') { if (!this.fresh) this.open(.05, 0); this.fresh = false; this.stage.level.go(now + .001, [.002, 1]); this.begin('wave', now + .014); }
    else if (s === 'alive') { if (this.scene === 'wave') this.turn = 'alive'; else { this.open(old, up); this.begin('alive', now + wait); } }
    else if (s === 'dive') { this.stage || this.open(0, .5); this.begin('dive', now + .03); }
  }
  /** true nothing, from t until somebody opens the door */
  hush(t) { this.stage?.kill(t); this.scene = ''; this.parts = []; this.desk.still(t, t + 1.2); this.open(0, 0); this.stage.level.go(t + .001, [.002, 0]); this.fresh = true; this.tHush = t; }
  open(old, up) { const now = this.c.currentTime, was = this.stage; if (this.coming) { this.w = this.coming; this.desk.shelf.forget(this.w.needs); } if (was && !was.dead) was.kill(now + .01, Math.max(.012, old)); this.take(new Stage(this.desk, this.w.hall), up); }
  take(S, up = 0) { this.stage = S; this.band = new Band(S); if (up) S.level.go(S.c.currentTime + .001, [.002, 0], [up, 1]); this.desk.lend(S); this.onstage?.(S); }
  begin(name, t) { this.scene = name; this.parts = this.w.scenes[name]().map(([need, play]) => ({ need, play, on: false })); this.b = this.k0 = 0; this.next = t; this.turn = null; this.sec = null; this.secs = 0; }
  // ---- films
  roll(id, zero) { this.reel?.leave(.3); if (this.stage) { this.stage.kill(this.c.currentTime + .01, id === 'finale' ? 2.2 : .5); this.stage = null; } this.reel = new Reel(this, id, zero); this.scene = ''; this.parts = []; this.then = null; }
  // ---- time
  tick(now, dt, hero, film) {
    const R = this.reel; if (R) { if (!R.follow(film, now)) { this.reel = null; this.state = ''; const s = this.then || (hero.story === 'alive' ? 'alive' : 'sleep'); this.then = null; this.stage = null; this.mood(s === 'silence' ? 'sleep' : s, { up: R.skipped ? 3 : 7, wait: R.skipped ? .3 : 2.5 }); } }
    this.stage?.prune(now); if (this.hold) return; const e = clamp((hero.speed || 0) / 34) ** .8, h = clamp((hero.height || 0) / 60); this.e += (e - this.e) * Math.min(1, dt * (e > this.e ? 2.2 : .8)); this.h += (h - this.h) * Math.min(1, dt * .9);
    if (this.fresh && hero.story !== 'silence' && now - this.tHush > 7) { this.fresh = false; this.stage.level.go(now, [2, 1]); this.begin(this.state = 'sleep', now + .1); } // nobody came: the world does not stay mute
    if ((this.tt += dt) > .05 && this.stage && !R) { this.tt = 0; const l = this.level, open = this.scene === 'dive' ? 700 : this.scene === 'sleep' ? (this.w.door ? this.w.door(l) : 2600 + 5200 * l) * (1 + 3 * this.e + 2 * this.h) : 17500; this.stage.tone.frequency.setTargetAtTime(Math.min(18000, open, this.muffle ?? 1e5), now, this.muffle ? .10 : this.was ? .012 : this.scene === 'dive' ? .8 : .22); this.was = !!this.muffle; /* somebody closes a door between us and the band, and tears it open again */ this.stage.haze?.gain.setTargetAtTime(this.scene === 'sleep' ? .10 + .14 * l : this.scene === 'alive' ? .2 : .1, now, .5); }
    if (!this.scene) return; if (this.next < now - .12) { const miss = Math.ceil((now + .04 - this.next) / this.spb); this.next += miss * this.spb; this.b += miss; this.k0 += miss; this.count += miss; for (const p of this.parts) p.on = false; } // a long frame: come back in on the beat
    while (this.scene && this.next < now + LOOK) { this.beat(this.next); this.next += this.spb; this.b++; this.k0++; }
  }
  beat(t) {
    if (this.turn && this.b % 4 === 0) this.begin(this.turn, t); if (this.rebase >= 0 && this.b % (this.w.grid || 1) === 0) { this.b = this.rebase; this.rebase = -1; this.count = Math.ceil(this.count / 4) * 4; for (const p of this.parts) p.on = false; }
    const w = this.w, s = this.scene, awake = s === 'alive' || s === 'wave', S = awake ? w.stretch : 1; if (s === 'alive' && this.b % (32 * S) === 0) { this.sec = (w.section || section)(w, this.secs++, this.sec || {}); }
    const P = s === 'alive' ? this.sec.prog : s === 'wave' ? CREST : w.prog, each = awake ? 4 * S : w.each, c = Math.floor(this.b / each), at = this.b % each, ch = P[s === 'wave' && c > 7 ? 6 + c % 2 : c % P.length], bpm = s === 'wave' && w.bpm < 100 ? 72 : w.bpm;
    this.spb = 60 / bpm * (s === 'wave' ? 1 : 1 + (w.rubato || 0) * Math.sin(this.k0 * .37)); if (this.heard.at(-1)[1] !== ch) { this.heard.push([t, ch]); if (this.heard.length > 6) this.heard.shift(); }
    const k = { t, spb: this.spb, b: this.b, n: this.k0, i: this.b % 4, bar: this.b >> 2, ch, len: each - at, stretch: S, tonic: w.tonic, mode: w.modes[awake ? 1 : 0], v: LOUD[s] * (w.loud?.[s] ?? 1), e: this.e, h: this.h, sec: this.sec, rung: this.rung };
    for (const p of this.parts) { if (this.level + 1e-3 < p.need) { p.on = false; continue; } k.fresh = !p.on; k.first = at === 0 || !p.on; p.on = true; try { p.play(k, this.band); } catch (e) { this.oops ||= (console.warn('score', e.message), 1); } }
    try { this.guest?.(k, this.band); } catch (e) { this.oops ||= (console.warn('guest', e.message), 1); } // whoever comes along the street with drums of their own
    this.marks.push([t, this.count++]); if (this.marks.length > 9) this.marks.shift();
  }
  /** how many beats have passed, with everything in between */
  beatAt(t) { if (this.reel?.on) return this.reel.beat; const M = this.marks; for (let i = M.length - 1; i >= 0; i--) if (M[i][0] <= t) { const n = M[i + 1]; return M[i][1] + (n ? clamp((t - M[i][0]) / (n[0] - M[i][0])) * (n[1] - M[i][1]) : clamp((t - M[i][0]) / this.spb)); } return M[0][1]; }
  /** the harmony in the air at this moment, for hands and feet that want to join in */
  get chord() { if (this.reel?.on) return this.reel.chord; const t = this.c.currentTime + .03; for (let i = this.heard.length - 1; i >= 0; i--) if (this.heard[i][0] <= t) return this.heard[i][1]; return this.heard[0][1]; }
  get mode() { return this.w.modes[this.scene === 'alive' || this.scene === 'wave' ? 1 : 0]; }
  ladder(lo, hi) { return ladder(this.chord.tones, lo, hi); }
  near(m) { return near(m, this.chord.tones); }
}
