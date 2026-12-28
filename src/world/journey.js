// The order of the worlds, their words, and the glue between story, sound, picture and hands.
import { G, F } from '../core/globals.js';
export const ORDER = ['nox', 'aurum', 'sylva', 'caelum', 'vesper', 'omega'];
import { LINES } from '../cine/lines.js';
import { firstDream, nextDream, isDream, dreamNumber, toAddress } from './dreams.js';
export { LINES };
const KEY = 'rebirth';
export const save = { data: { realm: 'nox', reborn: [], seen: false }, load() { try { Object.assign(this.data, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ } return this.data; }, store() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private mode */ } } };
/** every world awake: from now on there are dreams */
export const complete = () => ORDER.every(id => save.data.reborn.includes(id));
/** where an Eye leads. When the circle is closed, the Eye of Nox looks into the Dreams */
export const nextRealm = (id, to) => id === 'nox' && complete() ? 'dream:' + (save.data.dream || firstDream) : to || (isDream(id) ? 'dream:' + nextDream(dreamNumber(id)) : ORDER[ORDER.indexOf(id) + 1] || 'nox');
export class Journey {
  constructor(ctx) {
    this.ctx = ctx; const { world, audio, ui, fx } = ctx; this.slow = 0; this.stop = 0; this.hush = 0;
    world.on('realm', r => { audio.setRealm(r.id); audio.setLayers(0, world.story.bells.length); audio.state('sleep'); if (this.open && !this.busy && !F.test) this.greet(r); });
    world.on('call', p => this.lead(p)); world.on('realm', () => this.lead(null));
    world.on('bell', ({ bell, n, N }) => { this.rang = F.time; this.lead(null); audio.play('bell', { pos: bell.pos, note: bell.note ?? n - 1 }); audio.setLayers(n, N); fx.burst('goldDust', { pos: bell.pos, count: 400 }); ctx.rig.kick?.(.35); this.stop = .085; });
    world.on('tension', () => audio.state('tension'));
    world.on('silence', () => { audio.state('silence'); this.slow = 1.5; });
    world.on('climax', ({ pos }) => { audio.state('wave'); audio.play('wave', { pos }); ctx.rig.kick?.(1); this.stop = .12; if (!F.test) ctx.director.play('reveal', { pos }); });
    world.on('reborn', ({ id }) => { const d = save.data; audio.state('alive'); if (isDream(id)) { d.dream = nextDream(dreamNumber(id)); d.dreams = (d.dreams || 0) + 1; } else if (ORDER.includes(id) && !d.reborn.includes(id)) d.reborn.push(id); save.store(); if (id === 'nox') this.say('nox', 3); });
    world.on('dive', e => this.travel(nextRealm(world.realm.id, e.to)));
  }
  /** name of the world, then its line. Not while the gate is still closed: main.js opens it */
  greet(r = this.ctx.world.realm) { if (r.id === 'nox') return; this.ctx.ui.realmTitle(r.name, r.title); this.say(r.id, 5); }
  say(id, delay = 0) { const go = () => { const l = LINES[id]; if (!l) return; this.ctx.ui.subtitle(l.text, l.dur + 2.4, l.words); this.ctx.audio.say(id); }; delay ? setTimeout(go, delay * 1000) : go(); }
  async travel(id) { if (this.busy) return; this.busy = true; const { director, audio } = this.ctx; audio.state('dive'); const film = this.ctx.world.realm.id === 'omega' && id === 'nox' ? 'finale' : 'dive'; try { await director.play(film, { to: id, load: () => this.enter(id) }); if (this.ctx.world.realm.id !== id) await this.enter(id); } finally { this.busy = false; } }
  async enter(id) { const { world, player, rig, engine } = this.ctx; const g = engine.governor, say = this.ctx.progress; g.busy = (g.busy || 0) + 1; let r; try { say?.(.05); r = await world.load(id); player.spawn(r.spawn || [0, 0, 0], r.yaw || 0); rig.snap(); say?.(.3); if (!F.test) await engine.prewarm([], p => say?.(.3 + .7 * p)); } finally { g.busy--; g.rest(3); } save.data.realm = id; save.store(); toAddress(id); return r; }
  /** Sing where no bell can hear it, and the raven does: it flies ahead towards the nearest bell that is still silent, and waits there until they have caught up */
  lead(p) {
    const { world, pilgrim, player } = this.ctx, r = pilgrim?.raven, s = world.story; if (!r?.guide) return; if (!p) { this.way = null; r.guide(null); return; } if (s.state !== 'sleep' || this.rang === F.time) return;
    const b = s.bells.filter(b => !b.rung).sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos))[0]; if (b) { this.way = { b, t: 0, d: 1e9 }; r.guide(b.pos); }
  }
  /** time itself: frozen for an instant when a bell is struck, almost still in the silence before the wave */
  update(dt) { const w = this.ctx.world; if (this.way) { const y = this.way, d = y.b.pos.distanceTo(this.ctx.player.pos); y.t = d < y.d - 2 ? 0 : y.t + dt; if (d < y.d - 2) y.d = d; if (y.t > 24 || d < (y.b.reach || 26) * .6) this.lead(null); } if (this.slow > 0) this.slow -= dt; if (this.stop > 0) { this.stop -= dt; w.timeScale = .03; return; } const t = this.slow > 0 ? .12 : 1; w.timeScale += (t - w.timeScale) * Math.min(1, dt * (t < 1 ? 9 : 7)); this.hush += ((this.slow > 0 ? 1 : 0) - this.hush) * Math.min(1, dt * (this.slow > 0 ? 5 : 14)); const g = this.ctx.engine.grade; if (g && this.hush > .002) g.exposure *= 1 - .72 * this.hush; }
}
