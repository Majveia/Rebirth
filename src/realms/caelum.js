// CAELUM · The Upward Sea. There is no ground here. There was a road once; it still points at the pearl.
import * as THREE from 'three';
import { SKY_LIB } from '../glsl/sky.js';
import { Isles, isleTop } from './caelum/isles.js';
import { Viaduct } from './caelum/viaduct.js';
import { Stair, cloister } from './caelum/stair.js';
import { Wind, Cables } from './caelum/wind.js';
import { Pearl } from './caelum/pearl.js';
import { Pod } from './caelum/pod.js';
import { wake } from './caelum/wake.js';
import { Bell } from './parts/bell.js';
import { arch, stone } from './parts/stone.js';
const v = (x, y, z) => new THREE.Vector3(x, y, z), STORM = v(-300, 0, -640), HEART = v(660, 118, -1270), PEARL = v(0, 62, -860), GARDEN = v(270, 14, -440), FIRST = v(-74, -26, -196);
const ISLES = [ // x y z radius depth seed falls
  [...FIRST, 27, 34, 2.1, 2], [...GARDEN, 98, 118, 5.4, 6], [120, -46, -300, 20, 24, 7.7, 1], [66, 30, -560, 24, 30, 3.3, 2], [...HEART, 25, 40, 9.2, 2], [-150, 18, -430, 17, 22, 4.6, 1], [-190, 84, -900, 40, 58, 6.8, 4], [470, 66, -640, 34, 44, 1.7, 3], [250, 96, -860, 30, 40, 8.3, 3], [-520, 40, -420, 54, 70, 2.9, 4], [-620, 130, -960, 70, 96, 7.1, 5], [610, -20, -160, 46, 60, 9.9, 3], [-330, -30, -120, 36, 46, 5.9, 3], [1010, 190, -560, 80, 110, 3.8, 5], [-90, 160, -1500, 90, 130, 4.2, 6]];
const TOWERS = [...Array.from({ length: 6 }, (_, i) => { const a = i / 6 * 6.283 + .5; return [HEART.x + Math.cos(a) * 330, HEART.z + Math.sin(a) * 330, 215 + 30 * Math.sin(i * 2.4), .62 + .2 * Math.sin(i * 1.7)]; }), [-1500, -1500, 520, .9], [1500, -2100, 620, 1], [-700, -2500, 480, .75], [2300, -300, 560, .85], [-2300, 200, 600, .95], [300, 2200, 640, .9], [-1300, 1500, 420, .7], [1700, 1300, 520, .8], [600, -3100, 700, 1]];
export default {
  id: 'caelum', name: 'CAELUM', title: 'The Upward Sea', spawn: [0, 0, 44], yaw: 0, voidY: -96, walkWater: false, cine: { reveal: wake },
  look: l => ({ sunDir: [-.42, .042, -.86], sunColor: [.05 + l * 2.75, .065 + l * 1.55, .11 + l * .95], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [.00004, .004, 0, .9], fogSun: [1, 1, 1, .7], mist: [0, .16, 0, .8], shaft: [1, 1, 1, 160], wind: [.55, -.83, .8], ember: [1, .56, .2, 1.8], grade: { exposure: 1.0, autoMin: .7, autoMax: 1.6, bloom: .06, halation: .2, vignette: .2 } }),
  clouds: l => ({ sea: -150, swell: 78, tower: 900 - 180 * l, haze: 5200 + 5200 * l, storm: 1 - l, sun: 1 - .35 * l, disc: .0245, path: 2 * l, rays: .00005 * l, wind: [3, 0, -5], towers: TOWERS }),
  skyGLSL: `${SKY_LIB} vec3 skyColor(vec3 rd, float life, float detail){ return skyCaelum(rd, life, detail); }`,
  build(k) {
    const { scene, world, engine } = k, story = world.story, list = ISLES.map(([x, y, z, R, depth, seed, falls]) => ({ x, y, z, R, depth, seed, falls })), isles = new Isles({ ...k, list }), via = new Viaduct(k), surf = stone({ name: 'ruin', pale: [.66, .62, .57], dark: [.40, .365, .34], course: 0, crack: 5, seam: .035, few: .56, moss: [.10, .16, .07], extra: 's.albedo = mix(s.albedo, s.albedo*vec3(.72,.80,.92), 1.-al);' });
    const ground = I => (x, z) => I.y + isleTop((x - I.x) / I.R, (z - I.z) / I.R, I.R, I.seed), g0 = ground(list[0]), g1 = ground(list[1]), g4 = ground(list[4]), stair = new Stair({ ...k, surf, center: STORM }); cloister({ ...k, surf, center: v(GARDEN.x + 8, 0, GARDEN.z + 6), ground: g1, arch });
    const wind = new Wind({ ...k, columns: [[-22, -96, 22, -125, 46, 13], [-72, -262, 20, -125, 70, 13], [STORM.x + 74, STORM.z + 84, 30, -125, 262, 18], [176, -372, 26, -125, 92, 15], [110, -520, 20, -125, 110, 14], [HEART.x - 46, HEART.z + 66, 26, -125, 210, 18], [0, -748, 30, -125, 190, 17], [300, -760, 26, -125, 190, 16], [-150, -800, 24, -125, 170, 15], [430, -520, 24, -125, 130, 14]] });
    const pearl = new Pearl({ ...k, center: PEARL }), pod = new Pod(k, { isles: list, pearl: PEARL, stair: STORM }), cables = new Cables({ ...k, list: [[[3.6, 13.2, -26.5], [FIRST.x + 8, g0(FIRST.x + 8, FIRST.z + 12) + 5, FIRST.z + 12], 7], [[-3.6, 13.2, -26.5], [116, -34, -292], 16], [[GARDEN.x - 20, g1(GARDEN.x - 20, GARDEN.z - 10) + 11, GARDEN.z - 10], [70, 44, -556], 12], [[stair.top.x + 8, stair.top.y + 10, stair.top.z], [-186, 100, -896], 26], [[-146, 30, -428], [STORM.x + 100, 6, STORM.z + 74], 9]] });
    const P = [v(FIRST.x, g0(FIRST.x, FIRST.z) + 6.4, FIRST.z), v(GARDEN.x + 8, g1(GARDEN.x + 8, GARDEN.z + 6) + 9.4, GARDEN.z + 6), stair.top.clone().add(v(0, 7.6, 0)), v(HEART.x, g4(HEART.x, HEART.z) + 7.4, HEART.z)], bells = P.map((pos, i) => new Bell({ ...k, pos, size: [2.6, 3.4, 3.2, 4.2][i], skin: 3, note: [0, 2, 4, 7][i], hue: [1, .60, .30] }));
    story.bells = bells.map((b, i) => b.spec({ note: [0, 2, 4, 7][i], reach: [26, 30, 26, 32][i], wave: { max: [210, 260, 260, 380][i], speed: 46, glow: 1.2 }, onRing: () => b.ring() })); story.eye = { pos: v(PEARL.x, pearl.floor + .45, PEARL.z), radius: 44, to: 'vesper' }; let next = 3;
    return { isles, via, stair, wind, pearl, pod, whale: pod.mother, bells, rails: cables.rails, updraft: p => Math.max(wind.updraft(p), pod.updraft(p)), groundAt: (x, z, y, h) => { const g = pearl.ground(x, z, y); return g !== null && g > h && g < y + .8 ? g : h; }, update(dt, t) {
      const awake = story.state === 'wave' || story.state === 'alive'; pearl.update(dt, awake); pearl.collide(k.player.pos); pod.update(dt, t); for (const b of bells) b.update(dt, t);
      if (!awake && !bells[3].rung && (next -= dt) < 0) { next = 2.5 + 6 * Math.random(); const T = TOWERS[Math.floor(Math.random() * 6)]; engine.passes.clouds.strike?.(T[0] + (Math.random() - .5) * 160, -40 + Math.random() * 260, T[1] + (Math.random() - .5) * 160, 1 + Math.random()); }
    }, dispose() { for (const o of [isles, via, wind, pearl, pod, cables, surf, ...bells]) o.dispose(); } };
  },
};
