// Intent, not keys. Keyboard, mouse, touch and gamepad all pour into one small set of wishes; nothing downstream knows which hand it was.
//
//   move {x,y}  -1..1, y = forward      look {x,y}  radians this frame (y > 0 = down)      wheel  camera distance, log scale
//   jump surge dive  held · jumpPressed callPressed  true for one frame · looking  a finger or mouse is on the view right now · lift  up/down (photo mode)
//   device  'mouse' | 'touch' | 'pad': whoever spoke last · idle  seconds since anyone did
//   brake  asks a surf to slow to a run · late  how old (in seconds) a jumpPressed already is: a tap is only known when the finger leaves
//   locked = true  films: every wish reads zero (holding still works) · menu = true  the interface has the hands
//   grab = true  only a drag looks (the cursor is needed) · hush = true  no signs on the glass
//   holding  0..1: how long (in seconds, capped) any key, button or finger has been down
//   rumble(strong, weak, ms)  felt through pad or phone · onAction(name)  'menu' 'photo' 'travel' 'hide' 'up' 'down' 'left' 'right' 'ok' 'back'
import { Touch } from './touch.js';
import { Pad } from './pad.js';

const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'surge', ShiftRight: 'surge', KeyC: 'dive', KeyE: 'call', KeyF: 'call' }; // no Ctrl: with W it closes the tab
const ACTIONS = { Escape: 'menu', KeyP: 'photo', KeyM: 'travel', KeyH: 'hide' }, MENU = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
export const SENSE = .0021; // radians per mouse count at sensitivity 1

export class Input {
  constructor(el) {
    Object.assign(this, { el, move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, wheel: 0, lift: 0, jump: false, jumpPressed: false, surge: false, dive: false, callPressed: false, late: 0, brake: false, looking: false, device: matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse', idle: 0, locked: false, menu: false, holding: 0, sensitivity: 1, invert: false, haptics: true, onAction: null, grab: false, hush: false });
    this.keys = new Set(); this.held = new Set(); this.raw = { x: 0, y: 0, wheel: 0, jump: false, call: false, late: 0 }; this.mouse = { left: false, right: false, drag: 0, lockable: true, asked: 0, quiet: false, ex: 0, ey: 0, sx: 0, sy: 0 }; this.sx = this.sy = 0; this.lookT = 9; this.heldT = 0; this.touch = new Touch(this, el); this.pad = new Pad(this);
    const on = (t, e, f, o) => t.addEventListener(e, f, o), typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
    on(window, 'keydown', e => {
      if (typing(e) || e.metaKey || e.altKey) return; const k = KEYS[e.code], a = ACTIONS[e.code]; if (e.repeat) { if (k && !this.menu) e.preventDefault(); return; } this.keys.add(e.code); this.wake('mouse');
      if (a) { e.preventDefault(); this.onAction?.(a); return; } if (e.target?.type === 'range' && !this.menu && /^Arrow/.test(e.code)) return; if (this.menu) { if (MENU[e.code]) { e.preventDefault(); this.onAction?.(MENU[e.code]); } return; } if (!k) return; e.preventDefault(); this.press(k);
    });
    on(window, 'keyup', e => { this.keys.delete(e.code); const k = KEYS[e.code]; if (k && !Object.keys(KEYS).some(c => KEYS[c] === k && this.keys.has(c))) this.release(k); });
    on(window, 'blur', () => this.drop()); on(document, 'visibilitychange', () => { if (document.hidden) this.drop(); }); on(window, 'pagehide', () => this.drop());
    this.listenMouse(on); for (const e of ['contextmenu', 'gesturestart', 'gesturechange', 'dblclick', 'selectstart', 'dragstart']) on(document, e, ev => { if (!typing(ev)) ev.preventDefault(); }); on(document, 'touchmove', e => { if (!e.target.closest?.('.scroll,input')) e.preventDefault(); }, { passive: false });
  }
  /** opposite keys: the last one pressed wins, so a quick zigzag never cancels itself out */
  press(k) { this.held.add(k); if (k === 'left' || k === 'right') this.sx = k === 'left' ? -1 : 1; else if (k === 'up' || k === 'down') this.sy = k === 'down' ? -1 : 1; else if (k === 'jump') this.raw.jump = true; else if (k === 'call') this.raw.call = true; }
  release(k) { this.held.delete(k); const h = this.held; if (k === 'left' || k === 'right') this.sx = h.has('left') ? -1 : h.has('right') ? 1 : 0; else if (k === 'up' || k === 'down') this.sy = h.has('up') ? 1 : h.has('down') ? -1 : 0; }
  /** nothing may stay pressed when we stop hearing about it */
  drop() { this.keys.clear(); this.held.clear(); this.sx = this.sy = 0; this.mouse.left = this.mouse.right = false; this.touch.drop(); this.heldT = this.holding = 0; const m = this.mouse; m.ex = m.ey = m.sx = m.sy = 0; }
  wake(device) { this.idle = 0; if (device !== this.device) { this.device = device; document.documentElement.dataset.hand = device; } }

  // ---- mouse: click takes the pointer; where that is refused (sandboxed frames) dragging looks, and so does simply moving
  listenMouse(on) {
    const el = this.el, m = this.mouse, locked = () => document.pointerLockElement === el; this.pointerLocked = locked;
    on(el, 'pointerdown', e => { if (e.pointerType === 'touch') return; this.wake('mouse'); if (this.menu) return; if (e.button === 0) { m.left = true; m.drag = 0; if (!locked()) try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } } else if (e.button === 2) { m.right = true; } });
    on(window, 'pointerup', e => { if (e.pointerType === 'touch') return; if (e.button === 2) m.right = false; if (e.button !== 0 || !m.left) return; m.left = false; if (this.menu || this.locked || this.grab || m.drag > 6) return; if (locked() || !m.lockable) this.raw.call = true; else this.capture(); });
    on(window, 'pointercancel', () => { m.left = m.right = false; });
    on(window, 'pointermove', e => { if (e.pointerType === 'touch' || this.menu || this.locked) return; const list = e.getCoalescedEvents?.() || [], free = locked() || m.left || e.target === el && !this.grab; if (!free) return; let x = 0, y = 0; if (list.length) for (const c of list) { x += c.movementX; y += c.movementY; } else { x = e.movementX; y = e.movementY; } if (!(x || y)) return; if (abs(x) > 400 || abs(y) > 400) return; // a glitch some browsers send on capture
      m.drag += abs(x) + abs(y); this.wake('mouse'); const k = SENSE * this.sensitivity * (locked() ? 1 : clamp(1280 / innerWidth, 1, 2.2)); this.raw.x += x * k; this.raw.y += y * k * (this.invert ? -1 : 1); });
    const edge = (v, L) => { const q = v / L * 2 - 1, a = clamp((abs(q) - .84) / .16, 0, 1); return Math.sign(q) * a * a; }; on(el, 'pointermove', e => { if (e.pointerType === 'touch') return; const push = !m.lockable && !locked(); m.ex = push ? edge(e.clientX, innerWidth) : 0; m.ey = push ? edge(e.clientY, innerHeight) : 0; }); on(document, 'pointerleave', () => { m.ex = m.ey = 0; }); on(window, 'pointerout', e => { if (!e.relatedTarget) m.ex = m.ey = 0; }); // no pointer lock here: leaning on the edge of the window keeps turning
    on(el, 'touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // or a thumb near the bezel turns the page back
    on(el, 'wheel', e => { e.preventDefault(); if (!this.menu) this.raw.wheel += clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -160, 160) * .0011; }, { passive: false });
    on(document, 'pointerlockchange', () => { if (locked()) { this.had = m.proven = true; m.lockable = true; } else if (this.had) { this.had = false; if (!this.letting) this.onAction?.('unlocked'); this.letting = false; } }); on(document, 'pointerlockerror', () => this.refused());
  }
  /** quiet: asked by the door, not by a click in the world: a refusal then makes no sound */
  capture(quiet = false) { const m = this.mouse; m.asked = performance.now(); m.quiet = quiet; try { const r = this.el.requestPointerLock?.({ unadjustedMovement: false }); if (!this.el.requestPointerLock) this.refused(); r?.catch?.(() => this.refused()); } catch { this.refused(); } }
  /** right after Esc browsers refuse for a moment: that passes. Refused before we ever held it (sandboxed frame): it never will */
  refused() { const m = this.mouse; if (performance.now() - m.asked > 3000) return; m.asked = 0; if (m.lockable && !m.proven) { m.lockable = false; if (!m.quiet) this.raw.call = true; } } // from now on a click simply calls
  letGo() { if (this.pointerLocked()) { this.letting = true; document.exitPointerLock(); } }

  /** once per frame, before anyone reads */
  poll(dt = 1 / 60) {
    const r = this.raw, h = this.held, t = this.touch, p = this.pad, m = this.mouse; this.idle += dt; p.read(dt); t.read(dt); const down = h.size > 0 || m.left || m.right || t.count > 0 || p.any || this.keys.size > 0; this.heldT = down ? this.heldT + dt : 0; this.holding = min(1, this.heldT);
    const off = this.locked || this.menu; m.sx += r.x + m.ex * 1.8 * dt * this.sensitivity; m.sy += r.y + m.ey * .7 * dt * this.sensitivity * (this.invert ? -1 : 1); const k = off ? 1 : 1 - Math.exp(-85 * dt), lx = m.sx * k, ly = m.sy * k; m.sx -= lx; m.sy -= ly; this.lookT = r.x || r.y || m.ex ? 0 : this.lookT + dt; // mouse and screen tick apart: 12 ms of silk between them
    let x = this.sx + t.x + p.x, y = this.sy + t.y + p.y; const l = hypot(x, y); if (l > 1) { x /= l; y /= l; } if (off) { x = y = 0; }
    this.move.x = x; this.move.y = y; this.look.x = off ? 0 : lx + t.lx + p.lx; this.look.y = off ? 0 : ly + t.ly + p.ly; this.wheel = off ? 0 : r.wheel + p.wheel; this.jump = !off && (h.has('jump') || t.jump || p.jump); this.jumpPressed = !off && r.jump; this.late = r.late; this.callPressed = !off && r.call; this.surge = !off && (h.has('surge') || m.right || t.surge || p.surge); this.dive = !off && (h.has('dive') || p.dive || t.dive); this.brake = !off && t.slow > 0; this.lift = off ? 0 : (this.jump ? 1 : 0) - (this.dive ? 1 : 0);
    this.looking = !off && (this.lookT < .12 || t.looking || p.looking); r.x = r.y = r.wheel = 0; r.jump = r.call = false; r.late = 0; t.lx = t.ly = 0;
  }
  endFrame() { this.look.x = this.look.y = this.wheel = 0; this.jumpPressed = this.callPressed = false; }
  rumble(strong = .5, weak = strong, ms = 80) { if (!this.haptics) return; try { if (this.device === 'pad') this.pad.rumble(strong, weak, ms); else if (this.device === 'touch') navigator.vibrate?.(max(4, min(40, ms * (.12 + .3 * strong))) | 0); } catch { /* a quiet device */ } }
}
const { abs, min, max, hypot } = Math, clamp = (x, a, b) => min(b, max(a, x));
