// What is drawn above the canvas while films run: letterbox, black, a breathing ring while worlds are built, hold-to-skip.
// Only opacity and transform are animated, so the ring keeps breathing on the compositor even while the main thread builds a world.
const CSS = `
#veil{position:fixed;inset:0;pointer-events:none;z-index:5;contain:strict}
#veil .k{position:absolute;inset:0;background:#000;opacity:0;transition:opacity var(--d,.6s) cubic-bezier(.45,.05,.35,1)}
#veil .b{position:absolute;left:0;right:0;height:var(--bar,0px);background:#000;transition:transform 1.8s cubic-bezier(.6,0,.2,1)}
#veil .b.t{top:0;transform:translateY(-101%)} #veil .b.u{bottom:0;transform:translateY(101%)} #veil.wide .b{transform:none}
#veil .r{position:absolute;left:50%;top:50%;width:74px;height:74px;margin:-37px;border-radius:50%;opacity:0;transition:opacity .9s;box-shadow:0 0 0 1px rgba(255,190,96,.95),0 0 22px 1px rgba(255,140,40,.42),inset 0 0 18px 0 rgba(255,140,40,.28)}
#veil.busy .r{opacity:1;animation:veil 3.2s cubic-bezier(.45,.05,.55,.95) infinite}
@keyframes veil{0%,100%{transform:scale(.82);opacity:.35}50%{transform:scale(1.06);opacity:1}}
#veil svg{position:absolute;right:calc(22px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));width:30px;height:30px;opacity:0;transition:opacity .35s;transform:rotate(-90deg)}
#veil svg circle{fill:none;stroke:#ffd08a;stroke-width:1.4;stroke-dasharray:82;stroke-dashoffset:82}
#veil svg circle:first-child{stroke:rgba(255,220,170,.22);stroke-dashoffset:0} #veil.hold svg{opacity:1}`;
export class Veil {
  constructor() { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const e = this.el = document.createElement('div'); e.id = 'veil'; e.innerHTML = '<div class="b t"></div><div class="b u"></div><div class="k"></div><div class="r"></div><svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="13"/><circle cx="15" cy="15" r="13"/></svg>'; document.body.append(e); this.k = e.querySelector('.k'); this.arc = e.querySelectorAll('circle')[1]; }
  /** cinema bars, only where the screen is wide enough to spare them */
  bars(on) { const w = innerWidth, h = innerHeight; this.el.style.setProperty('--bar', w / h > 1.45 ? Math.max(0, (h - w / 2.39) / 2).toFixed(1) + 'px' : '0px'); this.el.classList.toggle('wide', on); }
  black(v, seconds = .6) { this.k.style.setProperty('--d', seconds + 's'); void this.k.offsetWidth; this.k.style.opacity = v; return new Promise(r => setTimeout(r, seconds * 1000 + 40)); }
  busy(on) { this.el.classList.toggle('busy', on); }
  /** 0..1 progress of hold-to-skip */
  hold(p) { this.el.classList.toggle('hold', p > .02); this.arc.style.strokeDashoffset = 82 * (1 - p); }
}
