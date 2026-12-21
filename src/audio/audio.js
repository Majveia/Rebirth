// The voice of the universe. (silent base with the final API; owned by the audio builder)
import { F } from '../core/globals.js';
export class Audio {
  constructor() { F.audio = this; this.ctx = null; this.ready = false; this.muted = false; }
  /** must be called from a click / touch / key handler */
  async unlock() {}
  setRealm(id) {}            // choose key, tempo, instruments, ambience
  setLayers(n, N) {}         // rung bells: music opens layer by layer
  state(name) {}             // 'sleep' | 'tension' | 'silence' | 'wave' | 'alive' | 'dive' | 'title'
  /** one-shot: 'bell','call','step','land','jump','flap','surge','chime','ring','shard','wave','dive','ui'… opts { pos:Vector3, gain, pitch, surface } */
  play(name, opts) {}
  /** narration line by id (public/voice/<id>.mp3); resolves when it ends. ducks everything else */
  async say(id) {}
  stopVoice() {}
  /** every frame. fills G.uAudio (bass, mid, high, beat) and G.uBeat */
  update(dt, camera, player) {}
}
