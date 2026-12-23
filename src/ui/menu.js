// The pause: worlds you have woken as a small constellation, and a few quiet lines of preference. Reachable with keys, pad, mouse, touch and screen reader.
import { ORDER, save, complete } from '../world/journey.js';
import { firstDream, nextDream, isDream, dreamNumber } from '../world/dreams.js';
import { REALMS } from '../world/world.js';
import { TIERS, guessTier } from '../core/quality.js';
import { ways, keep, el } from './ways.js';

const PLACE = { nox: [7, 70], aurum: [24, 46], sylva: [41, 62], caelum: [59, 24], vesper: [76, 50], omega: [93, 30] }, NAME = id => id[0].toUpperCase() + id.slice(1), LEVELS = ['auto', ...Object.keys(TIERS)];
export class Menu {
  constructor(ui) {
    Object.assign(this, { ui, on: false, held: false, sure: 0 }); const c = ui.ctx, d = this.el = el('div', 'menu', '', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Pause' }); d.hidden = true;
    this.sky = el('nav', 'sky', '', { 'aria-label': 'Worlds you have woken' }); const rows = this.rows = el('div', 'rows'), box = el('div', 'scroll'); box.append(this.sky, rows); d.append(box); ui.root.append(d);
    const act = (name, f) => { const b = el('button', 'row act', `<span>${name}</span>`, { type: 'button' }); b.addEventListener('click', f); rows.append(b); return b; };
    const flip = (name, key, f) => { const b = el('button', 'row', `<span>${name}</span><em></em>`, { type: 'button', role: 'switch' }), show = () => { b.setAttribute('aria-checked', ways[key]); b.lastChild.textContent = ways[key] ? 'on' : 'off'; }; b.nudge = () => { ways[key] = !ways[key]; f?.(); show(); this.apply(); }; b.addEventListener('click', b.nudge); show(); rows.append(b); return b; };
    const slide = (name, key, lo, hi, log) => { const l = el('label', 'row', `<span>${name}</span>`), i = el('input', '', '', { type: 'range', min: 0, max: 1, step: .01, 'aria-label': name }), to = v => log ? lo * (hi / lo) ** v : lo + (hi - lo) * v, from = v => log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo), show = () => i.style.setProperty('--v', i.value); i.value = from(ways[key]); show(); i.addEventListener('input', () => { ways[key] = +to(+i.value).toFixed(3); show(); this.apply(); }); i.nudge = d => { i.value = +i.value + .05 * d; i.dispatchEvent(new Event('input')); }; l.append(i); rows.append(l); return i; };
    this.first = act('resume', () => this.hide()); act('photograph', () => { this.hide(); ui.photo.show(); }); this.dream(); rows.append(el('hr'));
    slide('sound', 'volume', 0, 1); slide('look speed', 'sensitivity', .3, 3, true); flip('invert look', 'invert'); if (navigator.vibrate || navigator.getGamepads) flip('vibration', 'haptics'); flip('subtitles', 'subtitles', () => ui.subtitle('')); flip('reduced motion', 'calm');
    const q = el('button', 'row', '<span>picture</span><em></em>', { type: 'button' }), say = () => { q.lastChild.textContent = ways.quality; q.setAttribute('aria-label', 'picture quality: ' + ways.quality); }; q.nudge = (d = 1) => { ways.quality = LEVELS[(LEVELS.indexOf(ways.quality) + (d < 0 ? -1 : 1) + LEVELS.length) % LEVELS.length]; say(); this.tier(); keep(); }; q.addEventListener('click', () => q.nudge(1)); say(); rows.append(q);
    if (document.fullscreenEnabled) act('full screen', () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {}); });
    rows.append(el('hr')); this.again = act('begin again', () => this.restart()); d.addEventListener('pointerdown', e => { if (e.target === d || e.target === box) this.hide(); });
    if (ways.quality !== 'auto' && !c.params.has('q')) this.tier(); this.apply();
  }
  /** every dream has a number, and a number can be told to a friend */
  dream() {
    const l = this.asleep = el('label', 'row', '<span>dream number</span>'), i = this.number = el('input', 'no', '', { type: 'text', inputmode: 'numeric', maxlength: 6, autocomplete: 'off', enterkeyhint: 'go', 'aria-label': 'dream number' }); l.hidden = true; l.append(i); this.rows.append(l); i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, ''); });
    i.go = () => { const n = +i.value; if (!i.value || 'dream:' + n === this.ui.ctx.world.realm?.id) return this.hide(); this.hide(); this.ui.ctx.journey.travel('dream:' + n); }; i.nudge = d => { i.value = Math.max(1, (+i.value || 0) + d); }; i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); i.go(); } else if (e.key === 'Escape') i.blur(); });
  }
  tier() { const c = this.ui.ctx, id = ways.quality === 'auto' ? guessTier(c.engine.gl) : ways.quality; if (c.engine.quality.id !== id) { c.engine.setTier(id); c.quality = c.engine.quality; } }
  /** hand every preference to whoever lives by it */
  apply() { const { input: i, rig, audio: a } = this.ui.ctx; i.sensitivity = ways.sensitivity; i.invert = ways.invert; i.haptics = ways.haptics; rig.calm = ways.calm; document.documentElement.classList.toggle('calm', ways.calm); if (a.setVolume) a.setVolume(ways.volume); else if (a.out) { a.out.gain.value = ways.volume; } this.voiced = a.out; keep(); }
  /** the constellation: woken worlds shine and can be entered; the others only glimmer */
  chart() {
    const here = this.ui.ctx.world.realm?.id, woken = save.data.reborn, P = ORDER.map(id => PLACE[id]); this.sky.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${P.slice(1).map((p, j) => `<line x1="${P[j][0]}" y1="${P[j][1]}" x2="${p[0]}" y2="${p[1]}" class="${woken.includes(ORDER[j]) && woken.includes(ORDER[j + 1]) ? 'lit' : ''}"/>`).join('')}</svg>`;
    for (const id of ORDER) { const lit = woken.includes(id) && !!REALMS[id], b = el('button', `star${lit ? ' lit' : ''}${id === here ? ' here' : ''}`, `<i></i>${lit || id === here ? `<span>${NAME(id)}</span>` : ''}`, { type: 'button', 'aria-label': lit ? (id === here ? `${NAME(id)}, you are here` : `travel to ${NAME(id)}`) : id === here ? `${NAME(id)}, still asleep, you are here` : 'a world asleep' }); b.style.left = PLACE[id][0] + '%'; b.style.top = PLACE[id][1] + '%'; b.disabled = !lit || id === here; b.addEventListener('click', () => { this.hide(); this.ui.ctx.journey.travel(id); }); this.sky.append(b); }
    const inside = isDream(here), n = inside ? dreamNumber(here) : save.data.dream || firstDream; this.asleep.hidden = !(inside || complete()); this.number.value = n; if (this.asleep.hidden) return;
    const b = el('button', `star lit dream${inside ? ' here' : ''}`, `<i></i><span>${inside ? 'Dream ' + n : 'Dreams'}</span>`, { type: 'button', 'aria-label': inside ? `dream ${n}, you are here: travel to the next` : 'travel into the dreams' }); b.addEventListener('click', () => { this.hide(); this.ui.ctx.journey.travel('dream:' + (inside ? nextDream(n) : n)); }); this.sky.append(b);
  }
  show(where) {
    if (this.on) return; const { input, player } = this.ui.ctx; this.on = true; this.held = !player.grounded || player.speed > 2; input.menu = true; input.drop(); input.letGo(); this.chart(); this.calm(); this.el.hidden = false; void this.el.offsetWidth; this.el.classList.add('on'); ((where === 'sky' && this.sky.querySelector('button:not(:disabled)')) || this.first).focus({ preventScroll: true }); this.el.firstChild.scrollTop = 0;
  }
  hide() { if (!this.on) return; const { input } = this.ui.ctx; this.on = false; this.el.classList.remove('on'); document.activeElement?.blur?.(); input.menu = false; input.drop(); setTimeout(() => { if (!this.on) this.el.hidden = true; }, 450); }
  calm() { this.sure = 0; this.again.firstChild.textContent = 'begin again'; this.again.classList.remove('sure'); }
  restart() { if (!this.sure) { this.sure = 1; this.again.firstChild.textContent = 'every world falls asleep. sure?'; this.again.classList.add('sure'); return; } Object.assign(save.data, { realm: 'nox', reborn: [], seen: false }); save.store(); ways.learned = {}; keep(); location.reload(); }
  /** arrows and pad: up/down walks the lines, left/right changes them, and among the stars both walk */
  act(a) {
    if (a === 'menu' || a === 'back') return this.hide(); if (a === 'photo') { this.hide(); return this.ui.photo.show(); } if (a === 'travel') return this.sky.contains(document.activeElement) ? this.hide() : this.sky.querySelector('button:not(:disabled)')?.focus(); const list = [...this.el.querySelectorAll('button:not(:disabled),input')], f = document.activeElement, j = list.indexOf(f); if (a === 'ok') return f?.go ? f.go() : f?.nudge && f.type !== 'range' ? f.nudge(1) : f?.click?.(); const star = this.sky.contains(f), d = a === 'down' || a === 'right' ? 1 : -1;
    if ((a === 'left' || a === 'right') && !star) return f?.nudge?.(d); let k = j + d; if (star && (a === 'up' || a === 'down')) k = list.findIndex(e => !this.sky.contains(e)); const n = list[(k + list.length) % list.length]; if (f === this.again) this.calm(); n?.focus(); n?.scrollIntoView({ block: 'nearest' });
  }
  /** a run you paused is still there when you come back: time all but stops. If you were standing, the world goes on breathing */
  update() { const { journey, audio } = this.ui.ctx; if (audio.out !== this.voiced) this.apply(); if (this.on && this.held && journey) journey.stop = .1; }
}
