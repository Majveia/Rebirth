// The photograph: time all but stops, the camera is in your hand. Move and look as ever, wheel or slider for the lens.
import * as THREE from 'three';
import { F } from '../core/globals.js';
import { ways, el } from './ways.js';
const fovOf = mm => 2 * Math.atan(12 / mm) * 180 / Math.PI, mmOf = fov => 12 / Math.tan(fov * Math.PI / 360), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** a pass that is still a stand-in has no machinery of its own: then its dial would do nothing, so it is not shown */
const POSES = [['pose', undefined], ['raven', 'raven'], ['petals', 'petals'], ['sword', 'planted'], ['red moon', 'moon'], ['candle', 'candle']]; // the pictures they were drawn from
const works = p => !!p && Object.keys(p).some(k => !['engine', 'focus', 'active', 'samples'].includes(k));
export class Photo {
  constructor(ui) {
    Object.assign(this, { ui, on: false, ev: 0, hero: true, dials: {} }); const d = this.el = el('div', 'photo', '', { role: 'toolbar', 'aria-label': 'Photograph' }); d.hidden = true; ui.root.append(d); const dials = el('div'), acts = el('div'); d.append(dials, acts);
    const dial = (id, name, min, max, step, show, set) => { const l = el('label', '', `<span>${name}</span><em></em>`), i = el('input', '', '', { type: 'range', min, max, step, 'aria-label': name }), draw = () => { l.children[1].textContent = show(+i.value); i.style.setProperty('--v', (i.value - min) / (max - min)); }; i.addEventListener('input', () => { set(+i.value); draw(); }); l.append(i); dials.append(l); this.dials[id] = { l, set: v => { i.value = v; draw(); }, get: () => +i.value }; };
    dial('mm', 'lens', Math.log(14), Math.log(200), .001, v => Math.round(Math.exp(v)) + ' mm', v => { this.shot.fov = fovOf(Math.exp(v)); }); dial('ev', 'light', -3, 3, .05, v => (v > 0 ? '+' : '') + v.toFixed(1), v => { this.ev = v; }); dial('roll', 'tilt', -45, 45, .5, v => v.toFixed(0) + '°', v => { this.shot.roll = v * Math.PI / 180; });
    dial('focus', 'focus', Math.log(.5), Math.log(400), .001, v => { const m = Math.exp(v); return (m < 10 ? m.toFixed(1) : Math.round(m)) + ' m'; }, () => {}); dial('blur', 'depth', 0, 1, .01, v => v ? Math.round(v * 100) + '%' : 'deep', () => {});
    const b = (name, f) => { const x = el('button', '', name, { type: 'button' }); x.addEventListener('click', () => { f(x); x.blur(); }); acts.append(x); return x; }; this.pose = b('pose', x => { const p = this.ui.ctx.pilgrim; this.n = (this.n + 1) % POSES.length; x.textContent = POSES[this.n][0]; p.keepsakes?.hold(POSES[this.n][1]); this.breathe = 3.4; }); this.who = b('hide hero', x => { this.hero = !this.hero; x.textContent = this.hero ? 'hide hero' : 'show hero'; }); b('save', () => this.save()); b('leave', () => this.hide());
  }
  show() {
    if (this.on || !this.ui.ctx.world.realm) return; const { rig, player, input, engine, world } = this.ui.ctx, p = rig.pose({}), e = new THREE.Euler().setFromQuaternion(p.quat, 'YXZ'); this.on = true; this.ev = 0; this.hero = true; this.n = 0; this.breathe = 0; this.pose.textContent = 'pose'; this.pose.hidden = !this.ui.ctx.pilgrim.keepsakes || !player.grounded || player.kind === 'mover'; this.who.textContent = 'hide hero'; this.shot = rig.photo = { pos: p.pos.clone(), yaw: e.y, pitch: e.x, roll: 0, fov: p.fov };
    player.paused = true; input.letGo(); input.drop(); input.grab = true; input.hush = true; const L = engine.passes.lens, T = engine.passes.pathtrace, D = this.dials; this.was = { focus: { ...L.focus }, look: world.lookOverride }; world.lookOverride = (en, k) => { this.was.look?.(en, k); en.grade.exposure *= 2 ** this.ev; }; D.mm.set(Math.log(clamp(mmOf(p.fov), 14, 200))); D.ev.set(0); D.roll.set(0); D.focus.set(Math.log(clamp(p.pos.distanceTo(player.pos), .5, 400))); D.blur.set(0); D.focus.l.hidden = D.blur.l.hidden = !works(L); T.active = true; this.el.hidden = false; void this.el.offsetWidth; this.el.classList.add('on');
  }
  hide() {
    if (!this.on) return; const { rig, player, input, engine, world, pilgrim } = this.ui.ctx, c = engine.camera; this.on = false; rig.photo = null; rig.blendFrom(c.position, c.quaternion, c.fov, ways.calm ? .01 : 1); player.paused = false; input.grab = input.hush = false; input.drop(); world.lookOverride = this.was.look; Object.assign(engine.passes.lens.focus, this.was.focus); engine.passes.pathtrace.active = false; pilgrim.group.visible = true; pilgrim.keepsakes?.hold(undefined); this.el.classList.remove('on'); document.activeElement?.blur?.(); setTimeout(() => { if (!this.on) this.el.hidden = true; }, 400);
  }
  act(a) { if (a === 'photo' || a === 'menu' || a === 'back') this.hide(); }
  async save() {
    const { engine, world } = this.ui.ctx, c = engine.renderer.domElement; engine.render(); const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!blob) return; const name = `rebirth-${world.realm.id.replace(/\W/g, '-')}-${Date.now().toString(36)}.png`, file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null; // drawn and read in one breath: the buffer is not kept
    if (file && this.ui.ctx.input.device === 'touch' && navigator.canShare?.({ files: [file] })) try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; } const a = el('a', '', '', { download: name }); a.href = URL.createObjectURL(blob); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); this.el.classList.add('flash'); setTimeout(() => this.el.classList.remove('flash'), 500);
  }
  update(dt = 1 / 60) {
    if (!this.on) return; const { journey, input, engine, pilgrim, player } = this.ui.ctx; if (this.breathe > 0) { this.breathe -= dt; pilgrim.update(Math.min(dt, 1 / 24), player); } /* only they have time to change */ const s = this.shot, D = this.dials; if (journey) journey.stop = .1; pilgrim.group.visible = this.hero; if (input.wheel) { s.fov = clamp(s.fov * Math.exp(input.wheel * .8), fovOf(200), fovOf(14)); D.mm.set(Math.log(mmOf(s.fov))); } const f = engine.passes.lens.focus; f.distance = Math.exp(D.focus.get()); f.aperture = D.blur.get(); void F;
  }
}
