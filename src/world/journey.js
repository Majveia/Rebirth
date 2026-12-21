// The order of the worlds, their words, and the glue between story, sound, picture and hands.
import { G, F } from '../core/globals.js';
export const ORDER = ['nox', 'aurum', 'sylva', 'caelum', 'vesper', 'omega'];
export const LINES = { // id → subtitle. sound: public/voice/<id>.mp3
  nox: 'The sky was never empty. It was waiting for someone to look up.',
  aurum: 'Here, time fell like sand… and buried its own kings.',
  sylva: 'The first cathedral had leaves.',
  caelum: 'Fall upward. The sky will hold you.',
  vesper: 'And the city prayed the only way it knew how. Loudly. In the dark. Together.',
  omega: 'At the centre of every ending… there is a door.',
};
const KEY = 'rebirth';
export const save = { data: { realm: 'nox', reborn: [], seen: false }, load() { try { Object.assign(this.data, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ } return this.data; }, store() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private mode */ } } };
export const nextRealm = id => { const i = ORDER.indexOf(id); return i < 0 ? 'dream:' + (1 + Math.floor(Math.random() * 1e6)) : ORDER[i + 1] || 'nox'; };
export class Journey {
  constructor(ctx) {
    this.ctx = ctx; const { world, audio, ui, fx } = ctx; this.slow = 0;
    world.on('realm', r => { audio.setRealm(r.id); audio.setLayers(0, world.story.bells.length); audio.state('sleep'); ui.realmTitle(r.name, r.title); if (r.id !== 'nox') this.say(r.id, 5); });
    world.on('bell', ({ bell, n, N }) => { audio.play('bell', { pos: bell.pos, note: bell.note ?? n - 1 }); audio.setLayers(n, N); fx.burst('goldDust', { pos: bell.pos, count: 400 }); ctx.rig.kick?.(.35); });
    world.on('silence', () => { audio.state('silence'); this.slow = 1.5; });
    world.on('climax', ({ pos }) => { audio.state('wave'); audio.play('wave', { pos }); ctx.rig.kick?.(1); });
    world.on('reborn', ({ id }) => { audio.state('alive'); if (!save.data.reborn.includes(id)) save.data.reborn.push(id); save.store(); if (id === 'nox') this.say('nox', 3); });
    world.on('dive', e => this.travel(e.to || nextRealm(world.realm.id)));
  }
  say(id, delay = 0) { const go = () => { const t = LINES[id]; if (!t) return; this.ctx.ui.subtitle(t, 7); this.ctx.audio.say(id); }; delay ? setTimeout(go, delay * 1000) : go(); }
  async travel(id) { if (this.busy) return; this.busy = true; const { director, audio } = this.ctx; audio.state('dive'); try { await director.play('dive', { to: id, load: () => this.enter(id) }); if (this.ctx.world.realm.id !== id) await this.enter(id); } finally { this.busy = false; } }
  async enter(id) { const { world, player, rig, engine } = this.ctx; const r = await world.load(id); player.spawn(r.spawn || [0, 0, 0], r.yaw || 0); rig.snap(); if (!F.test) await engine.prewarm(); save.data.realm = id; save.store(); return r; }
  update(dt) { if (this.slow > 0) this.slow -= dt; const w = this.ctx.world, t = this.slow > 0 ? .12 : 1; w.timeScale += (t - w.timeScale) * Math.min(1, dt * (t < 1 ? 9 : 5)); }
}
