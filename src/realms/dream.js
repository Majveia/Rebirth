// DREAMS. When every world is awake, the sleepers go on dreaming, and each dream has a number. The same number is always the same dream.
// Never random soup: a land is chosen whole, with a sky, a light and colours that belong to it; the number only decides how it was dreamt.
import { rng } from '../kit/geo.js';
import { meadow, MEADOWS } from './dream/meadow.js';
import { organ, ORGANS } from './dream/organ.js';
import { dreamSky, AIR, airBlend } from './dream/sky.js';
import { Whale } from './parts/whale.js';
import { hash, nextDream } from '../world/dreams.js';
const mix = (a, b, l) => a.map((x, i) => x + (b[i] - x) * l), of = a => a.slice();
const LANDS = {
  meadow: [meadow, MEADOWS, ['Where the hills learned to breathe', 'The road of doors', 'What the grass was told', 'A field that waited for you']],
  organ: [organ, ORGANS, ['The shore that kept the music', 'Every stone a key', 'Where the sea learned to stand', 'The breath in the stone']],
};
/** the first dreams were chosen by hand (see world/dreams.js for their order); the rest are drawn */
const CHOSEN = { 1: 'meadow rose', 2: 'meadow crimson', 3: 'meadow silver', 4: 'meadow jade', 5: 'meadow gold', 7: 'organ ember', 12: 'organ aurora', 21: 'organ opal' };
const draw = n => { if (CHOSEN[n]) return CHOSEN[n].split(' '); const h = hash('dream ' + n), k = Object.keys(LANDS), land = k[h % k.length], P = LANDS[land][1]; return [land, P[(h >>> 9) % P.length].key]; };
export default seed => {
  const n = /^\d+$/.test(seed) ? +seed : hash(seed || 1) % 99999, R = rng(n * 7 + 3); for (let i = 0; i < 5; i++) R(); const [land, key] = draw(n), [make, looks, names] = LANDS[land], M = looks.find(p => p.key === key), D = make(R, M), st = [.42, .45, .50].map(x => x * (M.night ? .5 : 1));
  return {
    name: 'DREAM ' + n, title: names[Math.floor(R() * names.length)], number: n, spawn: D.spawn, yaw: D.yaw, water: D.water, walkWater: D.walkWater, land: D.land, feet: D.feet, bed: D.bed, air: airBlend(AIR.ash, AIR[M.air]), skyGLSL: dreamSky(M.sky),
    look: l => ({ sunDir: of(M.sun), sunColor: mix(st, M.sunc, l), ambient: [1, 1, 1], fogColor: mix([1, 1, 1], M.fog, l), fog: [.00026 + .00012 * (1 - l), .010, 0, .95], fogSun: M.night ? [.8, .9, 1, .34] : [1, .92, .82, .68], mist: [(.0010 + .0010 * (1 - l)) * (D.mist ?? 1), .055, 0, .7], shaft: [1, 1, 1, M.night ? 180 : 320], wind: [.86, -.51, .10 + .90 * l], ember: [1, .58, .22, 1.2], grade: { exposure: M.night ? 1.05 : .95, autoMin: .6, autoMax: M.night ? 1.25 : 1.6, bloom: M.night ? .045 : .06, halation: .15, vignette: .2, ...(M.sky.luna ? { streak: 0, ghosts: 0, starburst: 0 } : {}) } }),
    async build(k) { const L = await D.build(k), story = k.world.story; story.bells = L.bells.map(b => b.spec({ note: [0, 2, 4, 7, 9][n % 5], reach: 34, wave: { max: 260, speed: 46, glow: 1.3 }, onRing: () => b.ring() })); story.eye = { ...L.eye, to: 'dream:' + nextDream(n) };
      const whale = L.whale = new Whale({ ...k, way: D.road.at, from: D.road.from }), { update, dispose } = L, off = k.world.on('call', p => whale.answer(p)); L.update = (dt, t) => { whale.update(dt, t); update.call(L, dt, t); }; const up = L.updraft; L.updraft = p => { const a = up ? up.call(L, p) : 0, b = whale.lift(p); return typeof a === 'number' ? Math.max(a, b) : b > 1 ? b : a; }; L.dispose = () => { off?.(); whale.dispose(); dispose.call(L); }; return L; },
  };
};
