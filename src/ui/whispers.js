// Guidance as one quiet word beside the hero, only when it would help, gone the moment the hands have understood.
import * as THREE from 'three';
import { sign } from './glyphs.js';
import { ways, keep, el } from './ways.js';
const WORD = { move: 'walk', look: 'look', surge: 'surf', jump: 'leap', glide: 'hold', dive: 'dive', call: 'sing', free: 'free' }, GLASS = { surge: 'surf', dive: 'surf', jump: 'leap', glide: 'leap', call: 'call' };
const V = new THREE.Vector3(), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export class Whispers {
  constructor(ui) {
    Object.assign(this, { ui, now: null, t: 0, rest: 1.5, still: 0, walked: 0, looked: 0, surfed: 0, flown: 0, seen: {}, last: {}, clock: 0, x: 0, y: 0 }); ui.root.append(this.el = el('div', 'whisper', '', { role: 'status' })); const w = ui.ctx.world;
    w.on('hero', e => { if (e.type === 'jump') this.learn('jump'); }); w.on('bell', () => this.learn('call')); w.on('realm', () => { this.hide(); this.rest = 3; this.still = 0; });
  }
  learn(k) { if (!ways.learned[k]) { ways.learned[k] = 1; keep(); } if (this.now === k) { this.el.classList.add('done'); this.now = null; this.rest = 2.2; this.ui.ctx.input.touch?.hint(null); } }
  show(k) { if (this.now === k || !WORD[k]) return; this.now = k; this.t = 0; this.seen[k] = (this.seen[k] || 0) + 1; this.drawn = null; this.snap = true; }
  hide() { if (!this.now) return; this.last[this.now] = this.clock; this.now = null; this.rest = 2.5; this.el.classList.remove('on'); this.ui.ctx.input.touch?.hint(null); }
  /** an unrung bell that would hear a voice from here */
  bell() { const { world: w, player: p } = this.ui.ctx; return w.story.state === 'sleep' && w.story.bells.find(b => !b.rung && b.pos.distanceTo(p.pos) < (b.reach || 26) * .92); }
  /** the first word that would help right now */
  need() {
    const p = this.ui.ctx.player, L = ways.learned; if (!L.move) return this.still > 2 ? 'move' : null; if (!L.call && this.bell()) return 'call'; if (!L.look && this.walked > 3) return 'look'; if (!L.surge && this.walked > 4.5 && p.grounded && p.speed > 6) return 'surge';
    if (!L.jump && L.surge && this.surfed > 2.5 && p.grounded && p.speed > 9) return 'jump'; if (!L.glide && L.jump && !p.grounded && p.vel.y < 2.5 && p.height > 2.6) return 'glide'; if (!L.dive && L.glide && p.state === 'glide' && this.flown > 3 && p.height > 24) return 'dive'; return null;
  }
  update(dt) {
    const { input: i, player: p, engine } = this.ui.ctx, m = Math.hypot(i.move.x, i.move.y), quiet = this.ui.busy(); this.clock += dt; if (quiet) { if (this.now && this.now !== 'free') this.hide(); this.rest = Math.max(this.rest, 1.2); return; }
    this.still = m < .1 && p.speed < 1 ? this.still + dt : 0; if (m > .3 && p.speed > 2) this.walked += dt; this.looked += Math.abs(i.look.x) + Math.abs(i.look.y); if (p.state === 'surf' && i.surge) this.surfed += dt; if (p.state === 'glide') this.flown += dt; else if (p.grounded) this.flown = 0;
    if (this.walked > .5) this.learn('move'); if (this.looked > .9) this.learn('look'); if (this.surfed > .7) this.learn('surge'); if (this.flown > .6) this.learn('glide'); if (p.state === 'dive') this.learn('dive');
    if (!this.now) { if ((this.rest -= dt) > 0 || this.ui.line) return; const k = this.need(); if (!k || k !== 'call' && k !== 'move' && ((this.seen[k] || 0) > 2 || this.clock - (this.last[k] ?? -99) < 22)) return; this.show(k); }
    const k = this.now; this.t += dt; if (k === 'free' ? this.t > 6 : k === 'call' ? !this.bell() : k !== 'move' && (this.t > 8 || k === 'glide' && p.grounded)) return this.hide();
    if (this.drawn !== k + i.device) { this.drawn = k + i.device; this.el.innerHTML = `${sign(i.device, k)}<b>${WORD[k]}</b>`; this.el.classList.remove('done'); void this.el.offsetWidth; this.el.classList.add('on'); if (i.device === 'touch') i.touch.hint(GLASS[k] || null); }
    // at the hero's shoulder, however far away the lens is
    const W = innerWidth, H = innerHeight, c = engine.camera; V.copy(p.pos); V.y += .95; const tall = clamp(H * .9 / (Math.max(c.position.distanceTo(V), 1) * Math.tan(c.fov * Math.PI / 360)), 30, H * .5); V.project(c); const x = clamp((V.x * .5 + .5) * W + tall * .27 + 16, 24, W - 132), y = clamp((.5 - V.y * .5) * H, H * .25, H * .78), s = this.snap ? 1 : 1 - Math.exp(-7 * dt); this.snap = false; this.x += (x - this.x) * s; this.y += (y - this.y) * s; this.el.style.transform = `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px) translateY(-50%)`;
  }
}
