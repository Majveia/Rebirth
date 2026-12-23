// DREAMS. When every world is awake, the sleepers go on dreaming, and each dream has a number. The same number is always the same dream.
// Never random soup: a land is chosen whole, with a sky, a light and colours that belong to it; the number only decides how it was dreamt.
import { rng } from '../kit/geo.js';
import { meadow, MEADOWS } from './dream/meadow.js';
import { dreamSky, AIR, airBlend } from './dream/sky.js';
const mix = (a, b, l) => a.map((x, i) => x + (b[i] - x) * l), of = a => a.slice();
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const NAMES = { meadow: ['Where the hills learned to breathe', 'The road of doors', 'What the grass was told', 'A field that waited for you'] };
export const nextDream = id => 1 + hash('after ' + id) % 99999;
export default seed => {
  const n = /^\d+$/.test(seed) ? +seed : hash(seed || 1) % 99999, R = rng(n * 7 + 3); for (let i = 0; i < 5; i++) R(); const M = MEADOWS[n % MEADOWS.length], D = meadow(R, M), S = M.sunc, st = [.42, .45, .50].map(x => x * (M.night ? .5 : 1));
  return {
    name: 'DREAM ' + n, title: NAMES.meadow[Math.floor(R() * 4)], number: n, spawn: D.spawn, yaw: D.yaw, water: D.water, walkWater: D.walkWater, land: D.land, air: airBlend(AIR.ash, AIR[M.air]), skyGLSL: dreamSky(M.sky),
    look: l => ({ sunDir: of(M.sun), sunColor: mix(st, S, l), ambient: [1, 1, 1], fogColor: mix([1, 1, 1], M.fog, l), fog: [.00026 + .00012 * (1 - l), .010, 0, .95], fogSun: [1, .92, .82, .68], mist: [.0010 + .0010 * (1 - l), .055, 0, .7], shaft: [1, 1, 1, 320], wind: [.86, -.51, .10 + .90 * l], ember: [1, .58, .22, 1.2], grade: { exposure: M.night ? 1.25 : .95, autoMin: .6, autoMax: 1.6, bloom: .06, halation: .15, vignette: .2 } }),
    async build(k) { const L = await D.build(k), story = k.world.story; story.bells = L.bells.map(b => b.spec({ note: [0, 2, 4, 7, 9][n % 5], reach: 34, wave: { max: 260, speed: 46, glow: 1.3 }, onRing: () => b.ring() })); story.eye = { ...L.eye, to: 'dream:' + nextDream(n) }; return L; },
  };
};
