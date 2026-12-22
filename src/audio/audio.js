// The voice of the universe. (first working version: narration in a stone hall; the full score replaces it; owned by the audio builder)
import { F } from '../core/globals.js';
import { LINES } from '../cine/lines.js';
export class Audio {
  constructor() { F.audio = this; this.ctx = null; this.ready = false; this.muted = false; this.voiceLevel = 0; this.cache = new Map(); }
  /** must be called from a click / touch / key handler */
  async unlock() {
    if (this.ctx) return this.ctx.resume(); const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); await c.resume(); const len = c.sampleRate * 4.6, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / c.sampleRate, n = Math.random() * 2 - 1, k = Math.exp(-t * 6) * .75 + .06; lp += (n - lp) * k; d[i] = lp * Math.exp(-t * 1.45) * (t < .028 ? t / .028 : 1); } }
    this.out = c.createGain(); this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 3; this.out.connect(this.comp).connect(c.destination); this.hall = c.createConvolver(); this.hall.buffer = ir; const wet = c.createGain(); wet.gain.value = .34; this.hall.connect(wet).connect(this.out); this.an = c.createAnalyser(); this.an.fftSize = 512; this.wave = new Float32Array(512); this.ready = true; document.addEventListener('visibilitychange', () => document.hidden ? c.suspend() : c.resume());
  }
  setRealm(id) {}            // choose key, tempo, instruments, ambience
  setLayers(n, N) {}         // rung bells: music opens layer by layer
  state(name) {}             // 'sleep' | 'tension' | 'silence' | 'wave' | 'alive' | 'dive' | 'title'
  /** one-shot: 'bell','call','step','land','jump','flap','surge','chime','ring','shard','wave','dive','ui'… opts { pos:Vector3, gain, pitch, surface } */
  play(name, opts) {}
  load(id) { if (!this.cache.has(id)) this.cache.set(id, fetch(new URL(`voice/${id}.mp3`, document.baseURI)).then(r => r.arrayBuffer()).then(b => this.ctx.decodeAudioData(b))); return this.cache.get(id); }
  /** narration line by id (public/voice/<id>.mp3); resolves when it ends. ducks everything else */
  async say(id) {
    if (!this.ready || this.muted) return; try { const b = await this.load(id); this.stopVoice(); const c = this.ctx, s = this.src = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = LINES[id]?.gain ?? 1; s.connect(g); g.connect(this.out); g.connect(this.hall); g.connect(this.an); s.start(); await new Promise(r => { s.onended = r; }); if (this.src === s) this.src = null; } catch (e) { console.warn('voice', id, e.message); }
  }
  stopVoice() { try { this.src?.stop(); } catch { /* already over */ } this.src = null; }
  /** every frame. fills G.uAudio (bass, mid, high, beat) and G.uBeat */
  update(dt, camera, player) { if (!this.an || !this.src) { this.voiceLevel = 0; return; } this.an.getFloatTimeDomainData(this.wave); let s = 0; for (const v of this.wave) s += v * v; this.voiceLevel = Math.min(1, Math.sqrt(s / 512) * 6); }
}
