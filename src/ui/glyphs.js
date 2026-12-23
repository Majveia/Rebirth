// Signs of light for whatever the hands are holding. Keys press themselves, sticks lean, and on glass a small light makes the gesture where the thumb should make it.
const svg = (w, body, cls = '') => `<svg class="${cls}" viewBox="0 0 ${w} 28" style="width:${w}px" aria-hidden="true">${body}</svg>`;
const cap = (s, w, cls) => svg(w, `<rect x="1" y="1" width="${w - 2}" height="26" rx="7"/><text x="${w / 2}" y="18.5">${s}</text>`, cls), round = (s, cls) => svg(28, `<circle cx="14" cy="14" r="12.5"/><text x="14" y="18.5">${s}</text>`, cls);
const stick = side => svg(28, `<circle cx="14" cy="14" r="12.5"/><circle class="slide" cx="14" cy="14" r="5"/>`, side), four = () => `<svg viewBox="0 0 46 30" style="width:46px;height:30px" aria-hidden="true">${[['KeyW', 16.5, 1, 'lit'], ['KeyA', 1, 16], ['KeyS', 16.5, 16], ['KeyD', 32, 16]].map(([k, x, y, c = '']) => `<g class="${c}"><rect x="${x}" y="${y}" width="13" height="13" rx="3.5"/><text class="tiny" x="${x + 6.5}" y="${y + 9.4}">${label[k]}</text></g>`).join('')}</svg>`;
/** a fingertip of light on a 64 × 80 patch of glass, centred on the thumb */
const tip = (cls, body = '<circle class="halo" r="16"/>', dots = [0]) => `<svg class="tip ${cls}" viewBox="-32 -40 64 80" style="width:64px;height:80px" aria-hidden="true">${dots.map(x => `<g transform="translate(${x} 0)">${body}<circle class="dot" r="4.6"/></g>`).join('')}</svg>`;

const label = { KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', KeyE: 'E', KeyC: 'C' }; try { navigator.keyboard?.getLayoutMap?.().then(m => { for (const k in label) label[k] = (m.get(k) || label[k]).toUpperCase(); }).catch(() => {}); } catch { /* keep QWERTY names */ }
const SIGNS = {
  mouse: { move: four, look: () => svg(28, '<rect x="7.5" y="3" width="13" height="21" rx="6.5"/><path d="M14 7.500v4"/>', 'sway'), surge: () => cap('shift', 46, 'hold'), jump: () => cap('space', 58, 'press'), glide: () => cap('space', 58, 'hold'), dive: () => cap(label.KeyC, 28, 'press'), call: () => cap(label.KeyE, 28, 'press') },
  pad: { move: () => stick('rise'), look: () => stick('sway'), surge: () => cap('RT', 34, 'hold'), jump: () => round('A', 'press'), glide: () => round('A', 'hold'), dive: () => cap('LT', 34, 'press'), call: () => round('X', 'press') },
  touch: { move: () => tip('lead', '<circle class="base" r="20"/>'), look: () => tip('sweep', '<path class="line" d="M-19 0H19"/>'), surge: () => tip('up', '<path class="tail" d="M0 24V-26"/>'), jump: () => tip('tap'), glide: () => tip('stay', '<circle class="close" r="16" transform="rotate(-90)"/>'), dive: () => tip('fall', '<path class="tail" d="M0 -26V24"/>'), call: () => tip('tap', undefined, [-12, 12]) },
};
export const sign = (device, what) => SIGNS[device]?.[what === 'free' ? 'glide' : what]?.() || '';
