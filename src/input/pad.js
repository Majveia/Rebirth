// Gamepad, standard mapping. Left stick moves, right stick looks; A leaps, flaps and glides; right shoulder or trigger surfs, left folds the wings; X or Y calls.
const { hypot, min, max, abs, atan2, sin, cos, sign, PI } = Math, sat = x => min(1, Math.max(0, x));
const stick = (x, y, dead, pow) => { const l = hypot(x, y); if (l < dead) return [0, 0]; const k = sat((l - dead) / (.94 - dead)) ** pow / l; return [x * k, y * k]; }; // radial dead zone, soft centre
const ahead = ([x, y]) => { const l = hypot(x, y), a = atan2(x, -y), b = sign(a) * max(0, abs(a) - .07) * PI / (PI - .07); return [sin(b) * l, -cos(b) * l]; }; // nearly ahead is ahead: a thumb never points quite straight
export class Pad {
  constructor(input) { Object.assign(this, { input, x: 0, y: 0, lx: 0, ly: 0, wheel: 0, jump: false, surge: false, dive: false, looking: false, any: false, was: [], spin: 0, rep: 0 }); }
  read(dt) {
    this.x = this.y = this.lx = this.ly = this.wheel = 0; this.jump = this.surge = this.dive = this.looking = this.any = false; let g = null; for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.buttons.length > 9 && (!g || p.timestamp > g.timestamp)) g = p; if (!g) return; this.g = g;
    const i = this.input, b = n => !!g.buttons[n]?.pressed || g.buttons[n]?.value > .35, hit = n => b(n) && !this.was[n], [mx, my] = ahead(stick(g.axes[0] || 0, g.axes[1] || 0, .16, 1.15)), [rx, ry] = stick(g.axes[2] || 0, g.axes[3] || 0, .13, 1.7); this.any = g.buttons.some(q => q.pressed);
    if (this.any || mx || my || rx || ry) i.wake('pad');
    if (i.menu) { this.rep -= dt; const v = b(12) || my < -.5 ? 'up' : b(13) || my > .5 ? 'down' : b(14) || mx < -.5 ? 'left' : b(15) || mx > .5 ? 'right' : ''; if (!v) { this.rep = 0; this.dir = ''; } else if (this.rep <= 0) { this.rep = v === this.dir ? .13 : .34; this.dir = v; i.onAction?.(v); } if (hit(0)) i.onAction?.('ok'); if (hit(1)) i.onAction?.('back'); }
    else {
      this.x = mx; this.y = -my; this.looking = !!(rx || ry); this.spin += ((abs(rx) > .92 ? 1 : 0) - this.spin) * min(1, dt * 3.5); const s = i.sensitivity; this.lx = rx * (2.7 + 1.5 * this.spin) * s * dt; this.ly = ry * 1.9 * s * dt * (i.invert ? -1 : 1); // a held edge turns faster
      this.jump = b(0); this.surge = b(7) || b(5); this.dive = b(6) || b(4) || b(1); if (hit(0)) i.raw.jump = true; if (hit(2) || hit(3)) i.raw.call = true; if (hit(10)) this.wheel = .001; if (b(12) || b(13)) this.wheel = (b(12) ? -1 : 1) * dt * 1.2;
    }
    if (hit(9)) i.onAction?.('menu'); if (hit(8)) i.onAction?.('photo'); for (let n = 0; n < g.buttons.length; n++) this.was[n] = b(n);
  }
  rumble(strong, weak, ms) { this.g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: sat(strong), weakMagnitude: sat(weak) })?.catch?.(() => {}); }
}
