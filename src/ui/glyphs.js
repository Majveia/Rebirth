// Hairline signs for whatever the hands are holding: keys, a pad, or glass.
import { ICON } from '../input/touch.js';
const svg = (w, body, cls = '') => `<svg class="${cls}" viewBox="0 0 ${w} 28" style="width:${w}px" aria-hidden="true">${body}</svg>`;
const cap = (s, w = 28) => svg(w, `<rect x="1" y="1" width="${w - 2}" height="26" rx="7"/><text x="${w / 2}" y="18.5">${s}</text>`), round = s => svg(28, `<circle cx="14" cy="14" r="12.5"/><text x="14" y="18.5">${s}</text>`);
const stick = side => svg(28, `<circle cx="14" cy="14" r="12.5"/><circle class="slide" cx="14" cy="14" r="5"/>`, side), drag = svg(28, '<circle cx="14" cy="14" r="3"/><path d="M6.5 10.5 3 14l3.5 3.500M21.5 10.5 25 14l-3.5 3.5"/>', 'sway');

let label = { KeyW: 'W', KeyE: 'E', KeyC: 'C' }; try { navigator.keyboard?.getLayoutMap?.().then(m => { for (const k in label) label[k] = (m.get(k) || label[k]).toUpperCase(); }).catch(() => {}); } catch { /* keep QWERTY names */ }
const SIGNS = {
  mouse: { move: () => cap(label.KeyW), look: () => svg(28, '<rect x="7.5" y="3" width="13" height="21" rx="6.5"/><path d="M14 7.500v4"/>', 'sway'), surge: () => cap('shift', 46), jump: () => cap('space', 58), glide: () => cap('space', 58), dive: () => cap(label.KeyC), call: () => cap(label.KeyE) },
  pad: { move: () => stick('rise'), look: () => stick('sway'), surge: () => cap('RT', 34), jump: () => round('A'), glide: () => round('A'), dive: () => cap('LT', 34), call: () => round('X') },
  touch: { move: () => stick('rise'), look: () => drag, surge: () => svg(28, ICON.surf), jump: () => svg(28, ICON.leap), glide: () => svg(28, ICON.leap), dive: () => svg(28, ICON.surf), call: () => svg(28, ICON.call) },
};
export const sign = (device, what) => SIGNS[device]?.[what]?.() || '';
