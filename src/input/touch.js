// Two thumbs, or one. All timing uses the events' own clock, so gestures survive slow frames.
// The left half is a stick that appears wherever the thumb lands; the right half is the view.
//
//   left   drag = move · push far = surf, and it stays on (steer as usual) until the thumb comes home
//   right  drag = look (it coasts a little) · flick up or tap = leap, in the air = wing-beat · keep holding = glide · two-finger tap = call
//   glyphs three hairline marks for the right thumb: leap, surf, call. A thumb that starts on one still looks when it moves.
//          on surf the thumb is a lever: hold = surf, flick up = leap, stay up = glide, back down = fold the wings and drop, landing = surf again. One long gesture, never lifted.
import { F } from '../core/globals.js';

const { hypot, min, max, abs, exp } = Math, clamp = (x, a, b) => min(b, max(a, x)), now = () => performance.now();
export const ICON = { // 28 × 28, one hairline each
  leap: '<path d="M3.5 17.5C7.5 10.5 11.5 10 14 15c2.5-5 6.5-4.5 10.5 2.5"/>',
  surf: '<path d="M2.5 18.500c5.5.5 7-9 13-9 4.2 0 5 5 1.7 5.300M9.5 18.500c5 .4 10 .4 16-.4"/>',
  call: '<circle cx="14" cy="14" r="2.2"/><path d="M8.7 19.300a7.5 7.5 0 1 1 10.6 0M5.5 22.5"/>',
  menu: '<circle cx="14" cy="14" r="1.3"/><path d="M14 6.500v0M14 21.500v0"/>',
};
export class Touch {
  constructor(input, el) {
    Object.assign(this, { input, el, x: 0, y: 0, lx: 0, ly: 0, jump: false, surge: false, looking: false, count: 0, map: new Map(), stick: null, latched: false, vx: 0, vy: 0, tapAt: -1e9, duo: null, seen: 0, glow: {} });
    const on = (e, f) => el.addEventListener(e, ev => { if (ev.pointerType !== 'touch') return; ev.preventDefault(); f(ev); }, { passive: false }); on('pointerdown', e => this.down(e)); on('pointermove', e => { for (const c of e.getCoalescedEvents?.() || []) this.drag(c, e.pointerId); this.drag(e, e.pointerId); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) on(n, e => this.up(e, n !== 'pointerup')); this.draw();
  }
  drop() { this.map.clear(); this.stick = this.duo = null; this.latched = false; this.vx = this.vy = 0; this.count = 0; }

  // ---- where things are (css pixels, safe areas respected)
  layout() {
    const W = innerWidth, H = innerHeight; if (this.W === W && this.H === H && this.box) return this.box; this.W = W; this.H = H; const probe = this.probe || (this.probe = Object.assign(document.createElement('i'), { style: 'position:fixed;visibility:hidden;pointer-events:none;top:env(safe-area-inset-top,0px);right:env(safe-area-inset-right,0px);bottom:env(safe-area-inset-bottom,0px);left:env(safe-area-inset-left,0px)' })); if (!probe.isConnected) document.body.append(probe); const b = probe.getBoundingClientRect(), R = W - b.right, B = H - b.bottom, T = b.top; 
    const tall = H > W, x = W - R, y = H - B; return this.box = { R: clamp(min(W, H) * .125, 42, 58), split: tall ? .5 : .46, leap: [x - 50, y - (tall ? 116 : 84)], surf: [x - 116, y - (tall ? 78 : 50)], call: [x - 40, y - (tall ? 186 : 152)], menu: [x - 26, T + 26] };
  }
  hit(x, y) { const L = this.layout(); let best = null, bd = 34; for (const k of ['leap', 'surf', 'call', 'menu']) { const d = hypot(x - L[k][0], y - L[k][1]) - (k === 'call' || k === 'menu' ? 0 : 3); if (d < bd) { bd = d; best = k; } } return best; } // ≥ 56 px across each

  // ---- fingers
  down(e) {
    const i = this.input, L = this.layout(), x = e.clientX, y = e.clientY, t = e.timeStamp; i.wake('touch'); this.seen = 0; try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } const f = { id: e.pointerId, x, y, x0: x, y0: y, t0: t, far: 0, role: 'free', air: !F.player?.grounded, pend: 0, rest: t, hist: [[t, x, y]], jump: false, age: 0, since: 9 };
    this.map.set(f.id, f); this.count = this.map.size; for (const o of this.map.values()) if (o !== f && t - o.t0 < 140 && o.far < 12 ) { f.duo = o; o.duo = f; } if (i.menu) return; const k = this.hit(x, y);
    if (k === 'menu') { f.role = 'menu'; return; } if (k === 'leap') { f.role = 'leap'; f.jump = true; i.raw.jump = true; this.touchGlyph('leap'); i.rumble(.2, .2, 40); } else if (k === 'surf') { f.role = 'surf'; this.touchGlyph('surf'); i.rumble(.2, .2, 40); } else if (k === 'call') { f.role = 'call'; i.raw.call = true; this.touchGlyph('call'); }
    else if (x < L.W || x < this.W * L.split) { if (!this.stick) { f.role = 'stick'; f.bx = x; f.by = y; this.stick = f; this.latched = false; } } if (f.role !== 'stick') this.vx = this.vy = 0;
  }
  drag(e, id) {
    const f = this.map.get(id); if (!f) return; const x = e.clientX, y = e.clientY, dx = x - f.x, dy = y - f.y; if (!dx && !dy) return; const t = e.timeStamp, h = f.hist; if (t - h.at(-1)[0] > 70) { f.rest = t; h.length = 0; h.push([t - 8, f.x, f.y]); } f.x = x; f.y = y; f.far = max(f.far, hypot(x - f.x0, y - f.y0)); this.input.idle = 0; if (f.role === 'stick' || f.role === 'menu') return;
    h.push([t, x, y]); while (h.length > 2 && t - h[0][0] > 100) h.shift(); const [ht, hx, hy] = h[0], up = hy - y, side = abs(x - hx), sp = up / max(8, t - ht);
    if (!f.jump && f.role !== 'call' && t - f.rest < 240 && up > 30 && side < up * .65 && sp > .45) { f.jump = true; f.pend = 0; f.flick = t; f.since = 0; this.input.raw.jump = true; this.touchGlyph('leap'); this.input.rumble(.2, .2, 40); return; } // a flick is a leap, not a look
    if (f.role === 'surf' && f.jump && t - f.flick > 120 && y > f.y0 - 16) f.jump = false;
    if (f.flick && t - f.flick < 160) return; // let the flick finish without tilting the view
    if (f.far < 7) return; const k = this.gain(); if (sp > .3 && up > side && t - f.rest < 180 && !f.jump) { f.pend += dy * k * .85; this.lx += dx * k; } else { this.lx += dx * k; this.ly += dy * k * .85 + f.pend; f.pend = 0; } f.look = t; // wait a blink: this could still become a flick
  }
  gain() { return 3.5 / clamp(min(this.W, this.H * 1.4), 360, 900) * this.input.sensitivity; }
  up(e, lost) {
    const f = this.map.get(e.pointerId); if (!f) return; this.map.delete(e.pointerId); this.count = this.map.size; const i = this.input, t = e.timeStamp || now(), quick = !lost && t - f.t0 < 260 && f.far < 14; if (f === this.stick) { this.stick = null; this.latched = false; }
    if (i.menu) return; if (f.role === 'menu') { if (quick) i.onAction?.('menu'); return; }
    if (quick && f.duo && t - f.t0 < 340) { const o = f.duo; if (o.tapped) { i.raw.call = true; this.touchGlyph('call'); i.rumble(.3, .3, 60); } f.tapped = true; if (o.tapped || this.map.has(o.id) && o.far < 14) return; }
    if (quick && f.role === 'free') { i.raw.jump = true; this.touchGlyph('leap'); i.rumble(.2, .2, 40); }
    if (f.role !== 'stick' && f.look && t - f.look < 60 && !f.flick) { const [ht, hx, hy] = f.hist[0], dt = max(16, t - ht) / 1000, k = this.gain(); this.vx = clamp((f.x - hx) / dt * k, -5, 5); this.vy = clamp((f.y - hy) / dt * k * .5, -1.5, 1.5); }
  }
  /** once a frame: fingers → wishes */
  read(dt) {
    const L = this.layout(), p = F.player, s = this.stick; this.x = this.y = 0; this.jump = this.surge = this.looking = false; this.seen += this.count ? 0 : dt; if (this.count) this.seen = 0;
    if (s) {
      let dx = s.x - s.bx, dy = s.y - s.by, d = hypot(dx, dy); const R = L.R; if (!this.latched && d > R * 1.62) { this.latched = true; this.input.rumble(.3, .3, 60); this.touchGlyph('surf'); } else if (this.latched && d < R * .34) this.latched = false;
      const most = this.latched ? R * .92 : R * 1.7; if (d > most) { const k = (d - most) / d; s.bx += dx * k; s.by += dy * k; dx *= 1 - k; dy *= 1 - k; d = most; } // the ring trails the thumb, so turning back is always near
      const m = clamp((d - 5) / (R * .82), 0, 1); if (d > 5) { this.x = dx / d * m; this.y = -dy / d * m; } if (this.latched) { this.surge = true; const l = hypot(this.x, this.y); if (l > .05) { this.x /= l; this.y /= l; } }
    }
    for (const f of this.map.values()) {
      f.age += dt; f.since += dt;
      if (f.role === 'surf') { if (f.jump && p?.grounded && f.since > .26) { f.jump = false; f.y0 = f.y; } if (f.jump) this.jump = true; else this.surge = true; } else if (f.role === 'leap' || f.jump) this.jump = true;
      else if (f.role === 'free' && !p?.grounded && f.age > (f.air ? .17 : .4) && (f.far < 10 || f.glide)) { f.glide = true; this.jump = true; } if (p?.grounded) f.glide = false; if (f.role !== 'stick' && f.far > 7) this.looking = true;
    }
    if (!this.looking && (this.vx || this.vy)) { this.lx += this.vx * dt; this.ly += this.vy * dt; const k = exp(-6.5 * dt); this.vx *= k; this.vy *= k; if (abs(this.vx) + abs(this.vy) < .02) this.vx = this.vy = 0; else this.looking = true; } this.ly *= this.input.invert ? -1 : 1; this.show(dt);
  }

  // ---- what is drawn: hairlines, only while they help
  draw() {
    const e = this.root = document.createElement('div'); e.id = 'hands'; e.setAttribute('aria-hidden', 'true'); e.innerHTML = `<b class="ring"><i></i></b>` + ['leap', 'surf', 'call', 'menu'].map(k => `<svg class="${k === 'menu' ? 'menu-dots' : k}" viewBox="0 0 28 28">${ICON[k]}</svg>`).join(''); (document.getElementById('ui') || document.body).append(e); this.ring = e.firstChild; this.dot = this.ring.firstChild; this.glyph = Object.fromEntries(['leap', 'surf', 'call', 'menu'].map(k => [k, e.querySelector(k === 'menu' ? '.menu-dots' : '.' + k)]));
  }
  touchGlyph(k) { this.glow[k] = 1; }
  /** the interface asks a glyph to be noticed (guidance) */
  hint(k) { this.wanted = k; }
  show(dt) {
    const i = this.input, L = this.box, live = i.device === 'touch' && !i.locked && !i.menu && !i.hush, rest = live ? (this.seen > 2.5 ? .13 : .34) : 0; if (this.placed !== L) { this.placed = L; for (const k in this.glyph) this.glyph[k].style.transform = `translate(${L[k][0] - 14}px,${L[k][1] - 14}px)`; this.ring.style.width = this.ring.style.height = L.R * 2 + 'px'; this.ring.style.margin = -L.R + 'px'; }
    const s = this.stick; if (s && live) { const d = hypot(s.x - s.bx, s.y - s.by), k = d > L.R ? L.R / d : 1; this.ring.style.transform = `translate(${s.bx.toFixed(1)}px,${s.by.toFixed(1)}px)`; this.dot.style.transform = `translate(${((s.x - s.bx) * k).toFixed(1)}px,${((s.y - s.by) * k).toFixed(1)}px)`; } const o = s && live ? (this.latched ? .62 : .34) : 0; if (o !== this.ro) this.ring.style.opacity = this.ro = o; if (this.latched !== this.wl) this.ring.classList.toggle('on', this.wl = this.latched);
    for (const k in this.glyph) { const held = k === 'leap' ? this.jump : k === 'surf' ? this.surge : false; this.glow[k] = max(held ? .8 : 0, (this.glow[k] || 0) * exp(-3 * dt)); let a = live ? max(rest * (k === 'menu' ? .8 : 1), this.glow[k] * .85) : 0; if (live && this.wanted === k) a = .55 + .35 * Math.sin(now() * .005); a = Math.round(a * 50) / 50; const g = this.glyph[k]; if (g._o !== a) { g._o = a; g.style.opacity = a; } const on = this.glow[k] > .5; if (g._on !== on) g.classList.toggle('on', g._on = on); }
  }
}
