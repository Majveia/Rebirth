// The voice of the universe: the narrator, and the one door between the game and everything that sounds.
//   desk.js mixes · bake.js draws the instruments · players.js plays them · worlds.js, films.js are the music · score.js conducts · foley.js is the body
import { F, G } from '../core/globals.js';
import { LINES } from '../cine/lines.js';
import { Desk, clamp } from './desk.js';
import { Shelf } from './bake.js';
import { Score } from './score.js';
import { Foley } from './foley.js';
const FIRST = ['crystal', 'glass', 'bowl', 'strings', 'harp', 'ooh', 'oud', 'marimba', 'piano', 'organ', 'bell', 'taiko', 'boom', 'choir', 'brass', 'fall', 'thunder', 'shards', 'chime', 'tine', 'bellM', 'spic', 'bowed', 'thud', 'stepGlass'], BODY = new Set(['open', 'launch', 'skim', 'rail', 'vault', 'updraft', 'empty']); // the other gestures already come through play()
export class Audio {
  constructor(game = {}) { F.audio = this; this.ctx = null; this.ready = false; this.muted = false; this.voiceLevel = 0; this.cache = new Map(); this.vol = 1; this.want = { realm: 'nox', n: 0, N: 4, state: 'sleep' }; this.film = null; this.frames = 0; this.beat = 0; this.off = 0; this.bands = [0, 0, 0]; this.peak = [0, 0, 0]; this.hero = { speed: 0, height: 0, story: '' }; const w = game.world; w?.on?.('hero', e => { if (BODY.has(e.type)) this.play(e.type, e); }); w?.on?.('eye', e => this.play('eye', e)); }
  get low() { return F.engine?.quality?.id === 'low'; }
  /** call inside a press. Safe to call again: it only wakes what has fallen asleep */
  unlock(given, how) {
    if (this.ctx) { if (!given && this.ctx.state !== 'running' && !document.hidden) this.ctx.resume?.()?.catch?.(() => {}); return this.opening; } const AC = window.AudioContext || window.webkitAudioContext; if (!given && !AC) return Promise.resolve();
    let c; try { c = this.ctx = given || new AC({ latencyHint: this.low ? 'balanced' : 'interactive' }); } catch (e) { console.warn('sound', e.message); return Promise.resolve(); } if (!given) { try { navigator.audioSession.type = 'playback'; } catch { /* only some phones have it: music plays with the ringer off */ } c.resume?.()?.catch?.(() => {}); document.addEventListener('visibilitychange', () => document.hidden ? c.suspend() : c.resume()); addEventListener('pointerdown', () => this.unlock()); } return this.opening = this.open(c, how).catch(e => console.warn('sound', e.message)); // the game is never held up by its music
  }
  async open(c, how) {
    const d = this.desk = new Desk(c, this.low, this.shelf); this.shelf = d.shelf; d.shelf.want(FIRST); await d.open(how); this.music = new Score(d); this.hands = new Foley(d, this.music); this.an = c.createAnalyser(); this.an.fftSize = 512; this.wave = new Float32Array(512); this.bins = new Float32Array(d.an.frequencyBinCount); const w = this.want; this.music.realm(w.realm); this.music.layers(w.n, w.N); if (this.film) this.music.roll(this.film.id, this.film.zero); this.out = d.out; this.setVolume(this.vol); this.ready = true;
  }
  setVolume(v) { this.vol = v; if (this.desk?.out) this.desk.out.gain.setTargetAtTime(this.muted ? 0 : v ** 1.6, this.ctx.currentTime, .03); }
  mute(on) { this.muted = on; if (on) this.stopVoice(); this.setVolume(this.vol); }
  // ---- what the game tells us. Before the first press it is only remembered
  setRealm(id) { this.want.realm = id; this.music?.realm(id); }
  setLayers(n, N) { this.want.n = n; this.want.N = N; this.music?.layers(n, N); }
  state(name) { this.want.state = name; if (this.music && (this.music.state || this.music.reel)) this.music.mood(name); }
  play(name, opts) { if (this.ready) this.hands.play(name, opts); }
  /** a film with music of its own. Its clock is the director's */
  score(id) { const a = F.director?.active; this.film = { id, zero: a?.id === id ? a.t : 0 }; this.music?.roll(id, this.film.zero); }
  // ---- the narrator
  load(id) { if (!this.cache.has(id)) this.cache.set(id, fetch(new URL(`voice/${id}.mp3`, document.baseURI)).then(r => r.arrayBuffer()).then(b => this.ctx.decodeAudioData(b))); return this.cache.get(id); }
  async say(id) {
    if (!this.ready || this.muted) return; let s; try { const b = await this.load(id); this.stopVoice(); const c = this.ctx, g = this.lips = c.createGain(); s = this.src = c.createBufferSource(); s.buffer = b; g.gain.value = LINES[id]?.gain ?? 1; s.connect(g); g.connect(this.desk.voiceIn); g.connect(this.an); this.desk.speak(true); s.start(); await new Promise(r => { s.onended = r; }); } catch (e) { this.cache.delete(id); console.warn('voice', id, e.message); } if (!s || this.src === s) { this.src = null; this.desk.speak(false); }
  }
  stopVoice() { const s = this.src; if (!s) return; this.src = null; const t = this.ctx.currentTime; this.lips.gain.setTargetAtTime(0, t, .012); try { s.stop(t + .08); } catch { /* already over */ } this.desk.speak(false); }
  // ---- every frame
  update(dt, camera, player) {
    const film = F.director?.active || null; if (!this.shelf && !F.test && ++this.frames > 4 && performance.now() - (this.born ||= performance.now()) > 700) { this.shelf = new Shelf(48000, this.low); this.shelf.want(FIRST); } // while the gate is still closed, the instruments are already being built
    if (!this.ready) { if (!F.test) G.uBeat.value = this.beat = F.time; return; } const now = this.ctx.currentTime, M = this.music, st = F.world?.story?.state || '', h = this.hero, p = player?.pos; this.desk.tick(now);
    if (this.src) { this.an.getFloatTimeDomainData(this.wave); let s = 0; for (const v of this.wave) s += v * v; this.voiceLevel = Math.min(1, Math.sqrt(s / 512) * 6); } else this.voiceLevel = 0;
    h.speed = film && !film.film?.soft ? 0 : player?.speed || 0; h.height = player?.height || 0; h.story = st; if (!M.reel && film?.id !== 'gate') { if (!M.state) M.mood(st === 'alive' ? 'alive' : this.want.state); else if (st === 'alive' && M.state === 'sleep') M.mood('alive'); }
    M.tick(now, dt, h, film); this.hands.update(dt, camera, player, film); this.hear(now, dt);
  }
  /** the real signal and the real clock, for everything that dances */
  hear(now, dt) {
    const d = this.desk, b = this.bins, hz = this.ctx.sampleRate / d.an.fftSize; d.an.getFloatFrequencyData(b); const band = (lo, hi) => { let s = 0, n = 0; for (let i = Math.max(1, Math.round(lo / hz)); i <= hi / hz && i < b.length; i++) { s += 10 ** (Math.max(-140, b[i]) / 10); n++; } return Math.sqrt(s / Math.max(1, n)); }, v = [band(30, 140), band(260, 2000), band(3800, 12000)], floor = [.006, .0009, .00012];
    v.forEach((x, i) => { this.peak[i] = Math.max(x, this.peak[i] * Math.exp(-dt / 9), floor[i]); const y = clamp(x / this.peak[i]) ** .8, was = this.bands[i]; this.bands[i] = was + (y - was) * Math.min(1, dt * (y > was ? 30 : 7)); });
    const n = this.music.beatAt(now - (this.ctx.outputLatency || 0)); if (n + this.off < this.beat - .5 || n + this.off > this.beat + 6) this.off = 4 * Math.ceil((this.beat - n) / 4); this.beat = Math.max(this.beat, n + this.off); const f = this.beat % 1, loud = clamp((v[0] / floor[0] + v[1] / floor[1]) * .5); G.uBeat.value = this.beat; G.uAudio.value.set(this.bands[0] * loud, this.bands[1] * loud, this.bands[2] * loud, Math.exp(-4.4 * f) * loud);
  }
}
