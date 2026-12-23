// Everything 2D, and as little of it as possible: the gate, the narrator's words, signs of light that teach a gesture once, names of worlds, the menu, the photograph.
//
//   await ui.gate(first)               the door; resolves on the first press, which is also the moment sound may start
//   ui.subtitle(text, seconds, words)  words[i] = the second word i is spoken: it blooms with the voice. ('' clears)
//   ui.realmTitle(name, title)         the name of a world, once, high in the picture
//   ui.hint(id)                        a sign of light: move look surge jump glide dive call free. They mostly find their own moment
//   ui.fade(to, seconds, color)        a plain curtain · ui.busy() = the screen belongs to someone else (film, menu, photograph, gate)
import { Menu } from './menu.js';
import { Photo } from './photo.js';
import { Whispers } from './whispers.js';
import { ways, el } from './ways.js';

const EARS = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5 18v-4a9 9 0 0 1 18 0v4M5 17.500h2.500v6H6a1.5 1.5 0 0 1-1.5-1.500v-3zM23 17.500h-2.500v6H22a1.5 1.5 0 0 0 1.5-1.500v-3z"/></svg>', letters = s => [...s].map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</i>`).join('');
export class UI {
  constructor(root, ctx) {
    Object.assign(this, { root, ctx, line: null, title: null, gating: null, hidden: false, clock: 0 }); root.append(this.$say = el('p', 'say', '', { 'aria-live': 'polite' }), this.$name = el('div', 'name', '', { 'aria-live': 'polite' }), this.$fade = el('div', 'curtain'));
    this.whispers = new Whispers(this); this.photo = new Photo(this); this.menu = new Menu(this); ctx.input.onAction = a => this.act(a); if (ctx.params.has('debug')) root.append(this.$debug = el('pre', 'debug'));
    const wake = () => { const a = ctx.audio; if (a.ctx && a.ctx.state !== 'running') a.unlock?.()?.catch?.(() => {}); }; addEventListener('pointerup', wake); addEventListener('keydown', wake); // phones silence us when a call comes in
  }
  gate(first) {
    const { input, audio } = this.ctx, g = el('div', first ? 'gate' : 'gate back', `<h1 aria-label="Rebirth">${letters('REBIRTH')}</h1><button type="button">${first ? 'begin' : 'continue'}</button><small>${EARS}<span>headphones</span></small>`); this.root.append(g); input.menu = true; void g.offsetWidth; g.classList.add('here');
    return new Promise(done => {
      const go = e => { if (this.gating !== go || e?.type === 'keydown' && (e.repeat || /^(Shift|Control|Alt|Meta|Tab|CapsLock|F\d+)$/.test(e.key))) return; this.gating = null; removeEventListener('pointerup', go); removeEventListener('keydown', go); audio.unlock?.()?.catch?.(() => {}); input.menu = false; input.drop(); if (e?.pointerType !== 'touch' && input.device === 'mouse') input.capture(true); g.classList.add('gone'); document.activeElement?.blur?.(); setTimeout(() => g.remove(), 1500); done(); };
      this.gating = go; addEventListener('pointerup', go); addEventListener('keydown', go); g.querySelector('button').addEventListener('click', go);
    });
  }
  subtitle(text, seconds = 4, words) {
    if (!text || !ways.subtitles) { this.line = null; this.$say.classList.remove('on'); return; } const parts = text.trim().split(/\s+/); this.$say.innerHTML = ''; const spans = parts.map((w, i) => { const s = el('span'); s.textContent = w; this.$say.append(s, i < parts.length - 1 ? ' ' : ''); return s; }); this.line = { spans, at: parts.map((_, i) => words?.[i] ?? i * .27), t: 0, wait: 0, end: Math.max(seconds, 1), n: 0 }; void this.$say.offsetWidth; this.$say.classList.add('on');
  }
  hint(id) { this.whispers.show(id); }
  realmTitle(name, title = '') { this.$name.innerHTML = ''; const h = el('h2', '', letters(name), { 'aria-label': name }), p = el('p'); p.textContent = title; this.$name.append(h, el('hr'), p); this.title = { t: 0 }; this.$name.classList.remove('on', 'off'); void this.$name.offsetWidth; this.$name.classList.add('on'); }
  fade(to, seconds = .6, color = '#000') { const s = this.$fade.style; s.background = color; s.transition = `opacity ${seconds}s ease`; void this.$fade.offsetWidth; s.opacity = to; return new Promise(r => setTimeout(r, seconds * 1000)); }
  busy() { const c = this.ctx; return !!(this.gating || this.menu.on || this.photo.on || this.hidden || c.input.locked || c.player.frozen || c.rig.free || c.director?.active || !c.world.realm); }
  act(a) {
    if (this.gating) { if (a === 'ok') this.gating(); return; } const film = this.ctx.director?.active; if (film && (this.ctx.input.locked || !film.film?.soft)) return; // cinema has the room
    if (a === 'hide') { this.hidden = !this.hidden; this.root.classList.toggle('bare', this.hidden); this.ctx.input.hush = this.hidden || this.photo.on; return; } if (this.menu.on) return a === 'unlocked' ? undefined : this.menu.act(a); if (this.photo.on) return this.photo.act(a);
    if (a === 'menu' || a === 'unlocked') this.menu.show(); else if (a === 'travel') this.menu.show('sky'); else if (a === 'photo') this.photo.show();
  }
  /** dt = real seconds */
  update(dt) {
    const { input, audio, engine, player: p } = this.ctx, l = this.line; this.clock += dt;
    if (l) { if (!l.t && audio.ready && !audio.muted && !audio.src && l.wait < 1.2) l.wait += dt; else l.t += dt; while (l.n < l.at.length && l.t >= l.at[l.n] - .06) l.spans[l.n++].className = 'on'; if (l.t > l.end) this.subtitle(''); } // the words wait for the voice to load
    if (this.title && (this.title.t += dt) > 5.4) { this.title = null; this.$name.classList.add('off'); }
    this.menu.update(dt); this.photo.update(dt); this.whispers.update(dt); const rest = input.device !== 'mouse' || input.idle > 1.6 && !input.menu && !this.photo.on; if (rest !== this.wasRest) { this.wasRest = rest; input.el.style.cursor = rest ? 'none' : ''; }
    if (this.$debug && (this.dbg = (this.dbg || 0) + dt) > .25) { this.dbg = 0; const i = engine.renderer.info.render, ms = engine.governor.avg; this.$debug.textContent = `${(1000 / ms).toFixed(0)} fps  ${ms.toFixed(1)} ms\n${engine.w}×${engine.h} → ${engine.W}×${engine.H}  ${engine.quality.id}\n${i.calls} calls  ${(i.triangles / 1e6).toFixed(2)} M tris\n${p.state}  ${Math.hypot(p.vel.x, p.vel.y, p.vel.z).toFixed(1)} m/s  energy ${p.energy.toFixed(2)}`; }
  }
}
