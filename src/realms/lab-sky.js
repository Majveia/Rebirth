// A stage for skies. ?realm=lab-sky:galaxy · or RB.world.realm.preset = 'galaxy' in the console.
// Every preset is one finished sky from src/glsl/sky/heroes.js over the simplest world that shows it off.
import * as THREE from 'three';
import { SKY_LIB } from '../glsl/sky.js';
import { makeSurface, surfaceMesh } from '../core/surface.js';

const glass = { y: 0, amp: .006, freq: .35, speed: .4, mirrorLife: 1, deep: [0, 0, 0] };
const night = { sunDir: [-.35, .42, -.84], sunColor: [.02, .02, .03], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [.00002, .02, 0, .9], fogSun: [1, 1, 1, .7], mist: [0, .16, 0, .8], shaft: [1, 1, 1, 160], wind: [1, .2, .35], ember: [1, .56, .2, 2.4], grade: { exposure: 1.1, autoMin: 1, autoMax: 1.5, bloom: .07, halation: .3, vignette: .2 } };
export const PRESETS = {
  nox: { title: 'Asleep: one coal. Reborn: the galaxy', sky: 'skyNox', water: glass, look: () => night },
  aurum: { title: 'Asleep: a bronze eclipse. Reborn: burning rose', sky: 'skyAurum', look: l => ({ ...night, sunDir: [-.62, .20 + .1 * l, -.58], sunColor: [2.9 + l * 2.4, 1.75 + l * 1.75, .85 + l * 1.15] }) },
};
export default function labSky(seed = '') {
  const id = PRESETS[seed] ? seed : new URLSearchParams(location.search).get('preset') in PRESETS ? new URLSearchParams(location.search).get('preset') : 'nox', p = PRESETS[id];
  return {
    name: 'SKY', title: p.title, spawn: [0, 0, 0], yaw: 0, walkWater: !!p.water, water: p.water, land: p.land, look: p.look, clouds: p.clouds, air: p.air, skyUniforms: p.uniforms,
    get preset() { return id; }, set preset(v) { window.RB?.enter('lab-sky:' + (typeof v === 'number' ? Object.keys(PRESETS)[v] : v)); },
    skyGLSL: `${SKY_LIB} ${p.glsl || `vec3 skyColor(vec3 rd, float life, float detail){ return ${p.sky}(rd, life, detail); }`}`,
    async build(ctx) {
      const stone = makeSurface({ name: 'lab-sky-stone', surface: 's.albedo = vec3(.012); s.rough = .35;' }), { scene } = ctx; const live = await p.build?.(ctx, stone) || {};
      if (p.water) for (const [x, z, h, w] of [[-17, -46, 21, 1.6], [23, -78, 34, 2.4], [-52, -150, 58, 4]]) { const m = surfaceMesh(new THREE.BoxGeometry(w, h, w * .22), stone); m.position.set(x, h * .36, z); m.rotation.set(0, x * .1, x * .003); scene.add(m); } // slabs, for scale
      return { update: live.update || (() => {}), dispose() { live.dispose?.(); stone.dispose(); } };
    },
  };
}
