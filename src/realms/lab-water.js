// Basins for looking at water. ?realm=lab-water (sunlit pool) · lab-water:still (black forest pool) · lab-water:rain (street after midnight) · lab-water:glass (pale columns in black glass)
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { SKY_LIB } from '../glsl/sky.js';

const DAY = 'vec3 c = mix(vec3(.95,.62,.36), vec3(.10,.24,.52), 1.-exp(-max(rd.y, 0.)*3.4)); c += vec3(1.,.66,.34)*pow(saturate(dot(rd, uSunDir)), 18.)*.8 + sunDisc(rd, uSunDir, .9998)*vec3(80.,62.,42.)*step(.5, detail); return c*(.35+.65*life);';
const NIGHT = 'vec3 c = vec3(.004,.007,.012)+vec3(.02,.05,.06)*exp(-abs(rd.y)*4.); if (life > .001) c += (galaxy(rd, vec3(.55,.62,-.45), vec3(.5,.9,.7)*.4, detail)+(detail > .5 ? stars(rd, 1.) : vec3(0)))*life; return c;';
const BASIN = 'float landHeight(vec2 p){ float r = length(p*vec2(.8,1.)); return -2.4+3.1*smoothstep(3., 21., r+3.*pfbm(p, 9., 4))+.10*pfbm(p, 1.7, 4)+9.*smoothstep(30., 120., r); }';
const V = {
  pool: { sun: [-.42, .50, -.76], sunColor: [5.2, 4.2, 3.0], ground: [.42, .31, .20], sky: DAY, life: 1, land: BASIN, water: { mode: 'pool' } },
  still: { sun: [.3, .8, -.4], sunColor: [.10, .16, .16], ground: [.05, .06, .035], sky: NIGHT, life: 0, land: BASIN, water: { mode: 'pool', deep: [.002, .006, .005], shallow: [.01, .02, .014], absorb: [1.7, 1.2, 1.5, .5], chop: .03, foam: .15, caustics: .6, wet: .3 } },
  rain: { sun: [.3, .7, .5], sunColor: [.03, .04, .07], ground: [.030, .031, .036], sky: NIGHT, life: 0, land: 'float landHeight(vec2 p){ return .11*pfbm(p, 6., 4)+.010*pfbm(p, .7, 3)-.004; }', water: { mode: 'pool', deep: [.002, .002, .003], shallow: [.004, .004, .005], absorb: [3, 3, 3, 1], chop: .02, size: .5, rain: .8, foam: 0, caustics: 0, wet: .10 } },
  glass: { sun: [-.35, .42, -.84], sunColor: [.05, .06, .10], ground: [0, 0, 0], sky: NIGHT, life: 0, land: 'float landHeight(vec2 p){ return -60.; }', water: { mode: 'glass' } },
};
export default (seed = 'pool') => { const v = V[seed] || V.pool, night = v.sky === NIGHT; return {
  id: 'lab-water', name: 'LAB', title: 'Water', spawn: [0, 0, seed === 'glass' ? 4 : 22], yaw: 0, walkWater: false, water: { y: 0, ...v.water },
  land: { size: 1024, res: 512, spacing: .25, glsl: v.land, surface: `float n = fbm(vWP*1.3, 4); s.albedo = vec3(${v.ground})*(.8+.5*n); s.rough = ${seed === 'rain' ? 'vWP.y < 0. ? 1. : mix(.10, .36, smoothstep(0., .05, vWP.y))' : '.85'};` },
  look: () => ({ sunDir: v.sun, sunColor: v.sunColor, ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [.0006, .02, 0, .9], fogSun: [1, .9, .8, .7], mist: [.0004, .1, 0, .4], wind: [1, .3, .4], ember: [1, .56, .2, 1.6], grade: { exposure: 1, autoMin: .8, autoMax: 1.6 } }),
  skyGLSL: `${SKY_LIB} vec3 skyColor(vec3 rd, float life, float detail){ ${v.sky} }`,
  build({ engine, scene }) {
    const all = [], S = (n, b) => { const s = makeSurface({ name: 'labw-' + n, surface: b }); all.push(s); return s; }, put = (g, s, x, y, z, r = 0) => { const m = surfaceMesh(g, s); m.position.set(x, y, z); m.rotation.y = r; scene.add(m); return m; };
    const stone = S('stone', `float n = fbm(vWP*1.1, 5); s.albedo = vec3(${seed === 'glass' ? '.42,.40,.38' : night ? '.05,.05,.055' : '.50,.42,.33'})*(.8+.6*n); s.rough = .7;`), col = new THREE.CylinderGeometry(.42, .5, 6, 48, 1); for (let i = 0; i < 6; i++) put(col, stone, i % 2 ? 4.6 : -4.6, seed === 'rain' ? 3 : .8, 5 - i * 3.2);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 5 + (i * 7 % 5) * 1.7; put(new THREE.IcosahedronGeometry(.5 + (i * 5 % 4) * .28, 4), stone, Math.sin(a) * r, seed === 'rain' ? .2 : -.55, Math.cos(a) * r); }
    if (night && seed !== 'glass') [['1.,.05,.42', -7, 0], ['.05,.6,1.', 7.4, -6], ['1.,.5,.12', 0, -14]].forEach(([c, x, z], i) => { put(new THREE.BoxGeometry(i === 2 ? 5 : .25, .22, i === 2 ? .25 : 5), S('neon' + i, `s.albedo = vec3(0.); s.emissive = vec3(${c})*9.;`), x, 3.1, z); const k = c.split(',').map(Number); engine.lights.push({ pos: new THREE.Vector3(x, 3, z), radius: 16, color: new THREE.Color(...k), intensity: 14 }); });
    return { update() {}, dispose() { all.forEach(s => s.dispose()); engine.lights.length = 0; } };
  },
}; };
