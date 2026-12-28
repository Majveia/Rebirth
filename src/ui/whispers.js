// Each gesture is taught once, at the moment it helps, by a small sign of light: beside the hero for keys and pads, under the thumb that should move on glass.
// In somebody's very first minute one quiet word stands with it. It is gone the moment the hands have understood, and never comes back.
import * as THREE from 'three';
import { sign } from './glyphs.js';
import { ways, keep, el } from './ways.js';
const WORD = { move: 'walk', look: 'look', surge: 'surf', jump: 'leap', glide: 'hold', dive: 'dive', call: 'sing', free: 'free' }, SIDE = { move: 'left', look: 'right', surge: 'right', jump: 'right', glide: 'right', dive: 'right', call: 'right', free: 'right' };
const TELL = { // for ears that cannot see the picture
  mouse: { move: 'W A S D to walk', look: 'move the mouse to look', surge: 'hold shift to surf', jump: 'space to leap', glide: 'hold space to glide', dive: 'C to dive', call: 'E to sing' }, pad: { move: 'left stick to walk', look: 'right stick to look', surge: 'hold the right trigger to surf', jump: 'A to leap', glide: 'hold A to glide', dive: 'left trigger to dive', call: 'X to sing' },
  touch: { move: 'drag on the left to walk', look: 'drag on the right to look', surge: 'flick up to surf', jump: 'tap to leap', glide: 'hold to glide', dive: 'flick down to dive', call: 'tap with two fingers to sing' } };
const V = new THREE.Vector3(), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export class Whispers {
  constructor(ui) {
    Object.assign(this, { ui, now: null, t: 0, rest: 1.5, still: 0, lost: 0, walked: 0, looked: 0, surfed: 0, flown: 0, seen: {}, last: {}, clock: 0, x: 0, y: 0, saved: 0 }); ui.root.append(this.el = el('div', 'whisper', '', { role: 'status' })); const w = ui.ctx.world;
    w.on('hero', e => { if (e.type === 'jump') this.learn('jump'); }); w.on('bell', () => { this.lost = 0; this.learn('call'); }); w.on('call', () => { this.lost = Math.min(this.lost, 0); if (this.now === 'call' && !this.near() && !this.giant()) this.hide(); if (this.now === 'call' && this.giant()) { ways.sung = (ways.sung || 0) + 1; this.learn('call'); this.now && this.hide(); keep(); } }); w.on('realm', () => { this.lost = 0; this.hide(); this.rest = 3; this.still = 0; });
  }
  learn(k) { if (!ways.learned[k]) { ways.learned[k] = 1; keep(); } if (this.now === k) { this.el.classList.add('done'); this.now = null; this.rest = 2.2; this.ui.ctx.input.touch?.hint(null); } }
  show(k) { if (this.now === k || !WORD[k]) return; this.now = k; this.t = 0; this.seen[k] = (this.seen[k] || 0) + 1; this.drawn = null; this.snap = true; }
  hide() { if (!this.now) return; this.last[this.now] = this.clock; this.now = null; this.rest = 2.5; this.el.classList.remove('on'); this.ui.ctx.input.touch?.hint(null); }
  /** they have walked a long time and no bell has rung: then singing calls the raven, who knows the way */
  get astray() { return this.lost > 48 && !!this.ui.ctx.pilgrim?.raven?.guide && this.ui.ctx.world.story.state === 'sleep' && this.ui.ctx.player.grounded; }
  bell() { return this.near() || this.astray; }
  /** an unrung bell that would hear a voice from here */
  near() { const { world: w, player: p } = this.ui.ctx; return w.story.state === 'sleep' && w.story.bells.find(b => !b.rung && b.pos.distanceTo(p.pos) < (b.reach || 26) * .92); }
  /** something enormous swims within earshot, and nobody has sung to it yet */
  giant() { const { world: w, player: p } = this.ui.ctx, x = w.live?.whale; return !!x && w.story.state === 'alive' && (ways.sung || 0) < 3 && !x.asleep && !x.pass && !x.ridden && x.t - x.called > 60 && p.grounded && x.pos.distanceTo(p.pos) < Math.min(x.hears * .8, 360); }
  /** the first lesson that would help right now */
  need() {
    const p = this.ui.ctx.player, L = ways.learned; if (!L.move && !L.surge) return this.still > 2 ? 'move' : null; if (!L.glide && !p.grounded && !p.saved && p.vel.y < 3 && p.height > 3) return 'glide'; if (!L.call && this.near() || this.astray || this.clock - (this.last.call ?? -99) > 45 && this.giant()) return 'call'; if (!L.look && this.walked > 3) return 'look'; if (!L.surge && this.walked > 4.5 && p.grounded && p.speed > 6) return 'surge';
    if (!L.jump && L.surge && this.surfed > 2.5 && p.grounded && p.speed > 9) return 'jump'; if (!L.dive && L.glide && p.state === 'glide' && this.flown > 3 && p.height > 24) return 'dive'; return null;
  }
  update(dt) {
    const { input: i, player: p, engine } = this.ui.ctx, m = Math.hypot(i.move.x, i.move.y), quiet = this.ui.busy(); this.clock += dt; p.mercy = 0; if (quiet) { if (this.now && this.now !== 'free') this.hide(); this.rest = Math.max(this.rest, 1.2); return; }
    ways.played = (ways.played || 0) + dt; if ((this.saved += dt) > 12) { this.saved = 0; keep(); } this.lost += dt; if (this.now === 'call' && this.t > 11 && this.astray) this.lost = 14; this.still = m < .1 && p.speed < 1 ? this.still + dt : 0; if (m > .3 && p.speed > 2) this.walked += dt; this.looked += Math.abs(i.look.x) + Math.abs(i.look.y); if (p.state === 'surf' && i.surge) this.surfed += dt; if (p.state === 'glide') this.flown += dt; else if (p.grounded) this.flown = 0;
    if (this.walked > .5) this.learn('move'); if (this.looked > .9) this.learn('look'); if (this.surfed > .7) this.learn('surge'); if (this.flown > .6) this.learn('glide'); if (p.state === 'dive') this.learn('dive');
    if (!this.now) { const air = !ways.learned.glide && !p.grounded; if ((this.rest -= dt) > 0 && !air || this.ui.line) return; const k = this.need(); if (!k || k !== 'call' && k !== 'move' && ((this.seen[k] || 0) > 2 || this.clock - (this.last[k] ?? -99) < (k === 'glide' ? 6 : 22))) return; this.show(k); }
    const k = this.now; this.t += dt; if (k === 'free' ? this.t > 6 : k === 'call' ? !this.bell() && (this.t > 9 || !this.giant()) : k !== 'move' && (this.t > 8 || k === 'glide' && p.grounded)) return this.hide(); if (k === 'glide') p.mercy = clamp(2.8 - this.t, 0, 1); // the air holds you for a moment, so there is time to try
    const glass = i.device === 'touch'; if (this.drawn !== k + i.device) { this.drawn = k + i.device; this.el.innerHTML = `${sign(i.device, k)}${ways.played < 60 ? `<b aria-hidden="true">${WORD[k]}</b>` : ''}<span class="ear">${TELL[i.device]?.[k] || ''}</span>`; this.el.className = 'whisper' + (glass ? ' glass' : ''); void this.el.offsetWidth; this.el.classList.add('on'); if (glass) i.touch.hint(k); }
    if (glass) { const L = i.touch.layout()[SIDE[k]]; if (this.at !== L || this.snap) { this.at = L; this.snap = false; this.el.style.transform = `translate(${L[0].toFixed(0)}px,${L[1].toFixed(0)}px) translate(-50%,-40px)`; } return; } this.at = null;
    // at the hero's shoulder, however far away the lens is
    const W = innerWidth, H = innerHeight, c = engine.camera; V.copy(p.pos); V.y += .95; const tall = clamp(H * .9 / (Math.max(c.position.distanceTo(V), 1) * Math.tan(c.fov * Math.PI / 360)), 30, H * .5); V.project(c); const x = clamp((V.x * .5 + .5) * W + tall * .27 + 16, 24, W - 132), y = clamp((.5 - V.y * .5) * H, H * .25, H * .78), s = this.snap ? 1 : 1 - Math.exp(-7 * dt); this.snap = false; this.x += (x - this.x) * s; this.y += (y - this.y) * s; this.el.style.transform = `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px) translateY(-50%)`;
  }
}
