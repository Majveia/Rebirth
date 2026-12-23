// Two thumbs, or one. There is nothing to aim at: the whole glass listens.
//
//   left half   a stick is born wherever the thumb lands: drag = walk … run · push on, past the ring = surf, until the thumb comes home or lets go
//   right half  drag = look, and it coasts a little · with no thumb on the left, a surf or a flight goes where you look: one thumb plays everything
//   anywhere    tap = leap, in the air a wing-beat · put down and held still in the air = glide, then the same thumb steers (a long flight goes on by itself) · two fingers tap together = call
//   flick       up = more:  run → surf → leap → wing-beat      down = less:  flight → dive → surf → run      a dive lands in a surf
//
// Drawn: a ring while a thumb is on it, a spark where a gesture was understood, and two marks (call, menu) that fade when the glass is left alone.
// All timing uses the events' own clock, so gestures survive slow frames.
import { F } from '../core/globals.js';

const { hypot, min, max, abs, exp, atan2, sin, cos, sign, PI } = Math, clamp = (x, a, b) => min(b, max(a, x)), sat = x => clamp(x, 0, 1), now = () => performance.now(), ease = (r, dt) => 1 - exp(-r * dt), MARKS = ['call', 'menu'];
export const ICON = { // 28 × 28, one hairline each
  call: '<circle cx="14" cy="14" r="2.2"/><path d="M8.7 19.300a7.5 7.5 0 1 1 10.6 0"/>',
  menu: '<circle cx="14" cy="14" r="1.2"/><circle cx="14" cy="7.5" r="1.2"/><circle cx="14" cy="20.5" r="1.2"/>',
};
export class Touch {
  constructor(input, el) {
    Object.assign(this, { input, el, x: 0, y: 0, lx: 0, ly: 0, jump: false, surge: false, dive: false, looking: false, count: 0, map: new Map(), stick: null, gx: 0, gy: 0, vx: 0, vy: 0, seen: 9, shown: 0, glow: 0, owe: null, wanted: null }); this.settle();
    const on = (e, f) => el.addEventListener(e, ev => { if (ev.pointerType !== 'touch') return; ev.preventDefault(); f(ev); }, { passive: false }); on('pointerdown', e => this.down(e)); on('pointermove', e => { for (const c of e.getCoalescedEvents?.() || []) this.drag(c, e.pointerId); this.drag(e, e.pointerId); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) on(n, e => this.up(e, n !== 'pointerup')); this.draw();
  }
  /** ride: the surf that stays on · diving: folded until the ground · soon: surf on landing · aloft: wings that hold themselves */
  settle() { this.ride = null; this.slow = 0; this.owned = this.diving = this.soon = this.aloft = false; this.loose = 0; }
  drop() { this.map.clear(); this.stick = this.owe = null; this.gx = this.gy = this.vx = this.vy = 0; this.count = 0; this.settle(); }

  // ---- where things are (css pixels, safe areas respected)
  layout() {
    const W = innerWidth, H = innerHeight; if (this.W === W && this.H === H && this.box) return this.box; this.W = W; this.H = H; const probe = this.probe || (this.probe = Object.assign(document.createElement('i'), { style: 'position:fixed;visibility:hidden;pointer-events:none;top:env(safe-area-inset-top,0px);right:env(safe-area-inset-right,0px);bottom:env(safe-area-inset-bottom,0px);left:env(safe-area-inset-left,0px)' })); if (!probe.isConnected) document.body.append(probe);
    const b = probe.getBoundingClientRect(), x = b.right, y = b.bottom, tall = H > W, low = y - (tall ? 150 : 100); return this.box = { R: clamp(min(W, H) * .1, 36, 48), call: [x - 32, low - 6], menu: [x - 26, b.top + 26], left: [max(b.left + 78, W * .2), low], right: [min(x - 92, W * .8), low] };
  }
  hit(x, y) { const L = this.layout(); for (const k of MARKS) if (hypot(x - L[k][0], y - L[k][1]) < 29) return k; return null; }                  // 58 px across, for a mark of 24

  // ---- fingers
  down(e) {
    const i = this.input, x = e.clientX, y = e.clientY, t = e.timeStamp; this.layout(); i.wake('touch'); try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const f = { id: e.pointerId, x, y, x0: x, y0: y, t0: t, far: 0, role: 'free', air: !!F.player && !F.player.grounded, pend: 0, rest: t, hist: [[t, x, y]], age: 0, still: 0, held: 0, was: this.ride }; this.map.set(f.id, f); this.count = this.map.size; const lit = this.shown > .07 || this.wanted; this.seen = 0;
    for (const o of this.map.values()) if (o !== f && t - o.t0 < 140 && o.far < 12) { f.duo = o; o.duo = f; } if (i.menu) return; const k = lit ? this.hit(x, y) : null;
    if (k) f.role = k; else if (x < this.W / 2 && !this.stick) { f.role = 'stick'; f.bx = x; f.by = y; this.stick = f; } if (f.role !== 'stick') this.vx = this.vy = 0;
  }
  drag(e, id) {
    const f = this.map.get(id); if (!f) return; const x = e.clientX, y = e.clientY, dx = x - f.x, dy = y - f.y, step = hypot(dx, dy); if (!step) return; const t = e.timeStamp, h = f.hist, last = h.at(-1)[0]; if (t - last > 70) { f.rest = t; h.length = 0; h.push([t - 8, f.x, f.y]); } // it had paused: what follows is a new gesture
    f.x = x; f.y = y; f.far = max(f.far, hypot(x - f.x0, y - f.y0)); if (step > 1.5) f.still = 0; this.input.idle = 0; if (f.role === 'stick') return; if (f.role !== 'free') { if (f.far < 14) return; f.role = 'free'; }
    h.push([t, x, y]); while (h.length > 2 && t - h[0][0] > 100) h.shift(); const [ht, hx, hy] = h[0], run = y - hy, up = abs(run), side = abs(x - hx), sp = up / max(8, t - ht), fresh = t - (f.flick ?? -1e9) > 260;
    if (fresh && t - f.rest < 240 && up > 30 && side < up * .62 && sp > .5) return this.flick(run < 0, f, t); if (!fresh && t - f.flick < 160 || f.far < 7) return; // a flick is a wish, not a look: let it finish without tilting the view
    const k = this.gain(step / clamp(t - last, 4, 40)); this.gx += dx * k; if (fresh && sp > .3 && up > side && t - f.rest < 180) f.pend += dy * k * .85; else { this.gy += dy * k * .85 + f.pend; f.pend = 0; } f.look = t; // wait a blink: this could still become a flick
  }
  /** radians per pixel: the same sweep of the thumb turns the same angle on every screen; slow is finer, fast is further */
  gain(v = .6) { return 3.5 / clamp(min(this.W, this.H * 1.4), 360, 900) * (.74 + .48 * sat((v - .06) / 1.1)) * this.input.sensitivity; }
  flick(up, f, t) {
    const p = F.player, air = !!p && !p.grounded; Object.assign(f, { flick: t, pend: 0, x0: f.x, y0: f.y, far: 0, age: 0, air: true, mute: !up, glide: false });
    if (up) { this.diving = false; this.slow = 0; if (air || this.ride) { this.leap(); this.soon = air; } else { this.ride = 'flick'; this.owned = !!this.stick; } } else if (air) { this.diving = true; this.aloft = false; } else { this.slow = this.ride ? 1.4 : 0; this.ride = this.ride ? null : 'flick'; this.owned = !!this.stick; }
    this.spark(up ? 'up' : 'down', f.x, f.y); this.input.rumble(.2, .2, 40); if (!up) for (const o of this.map.values()) { o.glide = false; o.mute = true; }
  }
  /** late: how long the finger was already down when we knew it was a tap. A leap that began on the edge still counts */
  leap(late = 0) { this.input.raw.jump = true; this.input.raw.late = late; }
  sing(x, y) { this.input.raw.call = true; this.glow = 1; this.spark('sing', x, y); this.input.rumble(.3, .3, 60); }
  up(e, lost) {
    const f = this.map.get(e.pointerId); if (!f) return; this.map.delete(e.pointerId); this.count = this.map.size; const i = this.input, p = F.player, t = e.timeStamp || now(), quick = !lost && t - f.t0 < (f.air ? 260 : 360) && f.far < 14 && !f.flick, dy = f.y - f.y0; if (f === this.stick) { this.stick = null; this.loose = 0; }
    if (i.menu) return; if (quick && f.role === 'menu') return i.onAction?.('menu'); if (quick && f.role === 'call') return this.sing(f.x, f.y);
    if (quick) { const o = f.duo; if (o?.tapped) { this.owe = null; return this.sing((f.x + o.x) / 2, (f.y + o.y) / 2); } f.tapped = true; this.spark('tap', f.x, f.y); if (o && this.map.has(o.id) && o.far < 14 && t - o.t0 < 260) { this.owe = { o, t: 0, late: (t - f.t0) / 1000 }; return; } this.leap((t - f.t0) / 1000); i.rumble(.2, .2, 40); } // the other finger may still make it a call
    if (f.role === 'stick' && !lost && t - f.t0 < 260 && abs(dy) > 30 && abs(f.x - f.x0) < abs(dy) * .62 && (dy < 0 || f.was || p && !p.grounded)) { this.ride = f.was; return this.flick(dy < 0, f, t); } // the left thumb can flick, too
    if (f.glide && f.held > .6 && p && !p.grounded && p.height > 8) this.aloft = true;
    if (f.role === 'free' && f.look && t - f.look < 60 && !(f.flick && t - f.flick < 200)) { const [ht, hx, hy] = f.hist[0], dt = max(16, t - ht) / 1000, k = this.gain(); this.vx = clamp((f.x - hx) / dt * k, -5, 5); this.vy = clamp((f.y - hy) / dt * k * .5, -1.5, 1.5); }
  }
  /** once a frame: fingers → wishes */
  read(dt) {
    const L = this.layout(), p = F.player, i = this.input, s = this.stick, air = !!p && !p.grounded; this.x = this.y = 0; this.jump = this.looking = false; this.seen = this.count ? 0 : this.seen + dt; if (i.locked || i.menu) this.settle();
    if (!air) { if (this.diving || this.soon) { this.ride ||= 'flick'; this.owned = !!s; } this.diving = this.soon = this.aloft = false; }
    if (s) {
      let dx = s.x - s.bx, dy = s.y - s.by, d = hypot(dx, dy); const R = L.R; if (!this.ride && !air && d > R * 1.62) { this.ride = 'stick'; i.rumble(.3, .3, 60); } else if (this.ride === 'stick' && d < R * .34) this.ride = null;
      const most = R * (this.ride ? .95 : 1.7); if (d > most) { const k = (d - most) / d; s.bx += dx * k; s.by += dy * k; dx *= 1 - k; dy *= 1 - k; d = most; }                                                   // the ring trails the thumb, so turning back is always near
      const m = sat((d - 5) / (R * .8)); if (m > 0) { let a = atan2(dx, -dy); a = sign(a) * max(0, abs(a) - .1) * PI / (PI - .1); const q = this.ride ? min(1, m * 2.5) : m ** 1.15; this.x = sin(a) * q; this.y = cos(a) * q; } this.loose = 0; if (this.ride) this.owned = true; // nearly ahead is ahead: a thumb never points quite straight
    } else if (this.ride && this.owned && (this.loose += dt) > .45) this.ride = null;                                                                                                                     // time enough to put the thumb down again
    for (const f of this.map.values()) {
      f.age += dt; f.still += dt; if (f.pend && f.still > .06) { this.gy += f.pend; f.pend = 0; } const one = f === s; if (f.role !== 'free' && !(one && f.air)) continue; if (f.far > 7 && !one) this.looking = true; if (!air) { f.glide = f.mute = false; if (one) f.air = false; continue; } // a thumb put down in the air holds the wings and steers, on either side
      if (!f.glide && !f.mute && f.still > .15 && f.age > (f.air ? .17 : .4) && (f.far < 10 || !one && f.still > .35)) { f.glide = true; f.held = 0; if (this.diving || p.vel.y < -9) this.leap(); this.diving = false; } if (f.glide) { f.held += dt; this.jump = true; }
    }
    if (this.aloft) this.jump = true; const w = this.owe; if (w && ((w.t += dt) > .16 || w.o.far > 12)) { this.owe = null; this.leap(w.late + w.t); }
    if (!this.looking && (this.vx || this.vy)) { this.gx += this.vx * dt; this.gy += this.vy * dt; const k = exp(-6.5 * dt); this.vx *= k; this.vy *= k; if (abs(this.vx) + abs(this.vy) < .02) this.vx = this.vy = 0; }
    const k = ease(45, dt); this.lx = this.gx * k; this.ly = this.gy * k * (i.invert ? -1 : 1); this.gx -= this.gx * k; this.gy -= this.gy * k; if (abs(this.gx) + abs(this.gy) > .002) this.looking = true; else this.gx = this.gy = 0; // glass and screen tick at different rates: a breath of smoothing hides it
    this.slow = this.ride ? 0 : max(0, this.slow - dt); this.surge = !!this.ride; this.dive = this.diving; this.show(dt);
  }

  // ---- light under the fingers
  draw() {
    const e = this.root = document.createElement('div'); e.id = 'hands'; e.setAttribute('aria-hidden', 'true'); e.innerHTML = `<b class="ring"><i></i></b><u></u><u></u><u></u><u></u>` + MARKS.map(k => `<svg class="mark-${k}" viewBox="0 0 28 28">${ICON[k]}</svg>`).join(''); (document.getElementById('ui') || document.body).append(e); this.ring = e.firstChild; this.dot = this.ring.firstChild; this.sparks = [...e.querySelectorAll('u')]; this.next = 0; this.mark = Object.fromEntries(MARKS.map(k => [k, e.querySelector('.mark-' + k)]));
  }
  /** the glass answers where it was touched */
  spark(kind, x, y) { if (this.input.hush) return; const u = this.sparks[this.next++ % this.sparks.length]; u.className = ''; u.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`; void u.offsetWidth; u.className = kind; }
  /** guidance asks the call mark to be noticed */
  hint(k) { this.wanted = k === 'call' ? k : null; }
  show(dt) {
    const i = this.input, L = this.box, live = i.device === 'touch' && !i.locked && !i.menu && !i.hush, s = this.stick; if (this.placed !== L) { this.placed = L; for (const k of MARKS) this.mark[k].style.transform = `translate(${L[k][0] - 14}px,${L[k][1] - 14}px)`; }
    if (s && live) { const d = hypot(s.x - s.bx, s.y - s.by), k = min(1, d / L.R) * 12 / max(d, 1); this.ring.style.transform = `translate(${s.bx.toFixed(1)}px,${s.by.toFixed(1)}px)`; this.dot.style.transform = `translate(${((s.x - s.bx) * k).toFixed(1)}px,${((s.y - s.by) * k).toFixed(1)}px)`; } const o = s && live ? (this.ride ? .7 : .4) : 0; if (o !== this.ro) this.ring.style.opacity = this.ro = o; if (!!this.ride !== this.wl) this.ring.classList.toggle('on', this.wl = !!this.ride);
    const p = F.player; this.shown = live ? (this.ride || p && !p.grounded ? .18 : .36) * (1 - sat((this.seen - 2) / 1.2)) : 0; this.glow *= exp(-3 * dt); for (const k of MARKS) { let a = k === 'call' ? max(this.shown, live ? this.glow * .9 : 0) : this.shown * .85; if (live && this.wanted === k) a = .62 + .3 * sin(now() * .005); a = Math.round(a * 50) / 50; const g = this.mark[k]; if (g._o !== a) { g._o = a; g.style.opacity = a; } }
  }
}
