// A quiet stage for looking at one thing at a time: every shading model, coloured walls, an emissive arch, a pool-less floor.
// ?realm=lab  · neutral, calibrated, nothing moves unless you move it.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { SKY_LIB } from '../glsl/sky.js';
export default {
  id: 'lab', name: 'LAB', title: 'A place to look', spawn: [0, 0, 6], yaw: 0, walkWater: false,
  land: { size: 2048, res: 512, spacing: .3, glsl: 'float landHeight(vec2 p){ return 40.*smoothstep(90., 420., length(p))*(.6+.6*pfbm(p, 9., 5)); }', surface: 'vec2 c = floor(vWP.xz); float k = mod(c.x+c.y, 2.); s.albedo = mix(vec3(.20), vec3(.26), k); s.rough = .55;' },
  look: l => ({ sunDir: [-.5, .62, .42], sunColor: [3.4, 3.05, 2.6], ambient: [1, 1, 1], fog: [.00012, .01, 0, .9], fogSun: [1, .9, .8, .7], mist: [.0002, .05, 0, .4], shaft: [1, 1, 1, 200], wind: [1, .3, .5], ember: [1, .56, .2, 0], grade: { exposure: 1, autoMin: 1, autoMax: 1, grain: 0 } }),
  skyGLSL: `${SKY_LIB} vec3 skyColor(vec3 rd, float life, float detail){ float y = max(rd.y, 0.); vec3 c = mix(vec3(.62,.72,.85), vec3(.10,.22,.52), 1.-exp(-y*3.2)); c += vec3(1.,.8,.55)*pow(saturate(dot(rd, uSunDir)), 24.)*.5 + sunDisc(rd, uSunDir, .99985)*vec3(70.,60.,48.)*step(.5, detail); return rd.y < 0. ? mix(c, vec3(.16), smoothstep(0., -.1, rd.y)) : c; }`,
  build({ scene, world }) {
    const all = [], S = (name, body) => { const s = makeSurface({ name: 'lab-' + name, surface: body }); all.push(s); return s; }; const ball = new THREE.SphereGeometry(1, 96, 64);
    const models = [['lit', 's.albedo = vec3(.5); s.rough = .35;'], ['gold', 's.albedo = vec3(1.,.72,.34); s.metal = 1.; s.rough = .18;'], ['mirror', 's.albedo = vec3(.95); s.metal = 1.; s.rough = .04;'], ['porcelain', 's.albedo = vec3(.012); s.rough = .3; s.model = M_CLEARCOAT; s.param = .5; s.param2 = .35;'], ['cloth', 's.albedo = vec3(.03,.04,.12); s.rough = .6; s.model = M_CLOTH; s.param = 1.;'], ['skin', 's.albedo = vec3(.75,.55,.45); s.rough = .45; s.model = M_SSS; s.param = 1.;'], ['leaf', 's.albedo = vec3(.12,.3,.06); s.rough = .5; s.model = M_FOLIAGE; s.param = 1.;'], ['glow', 's.albedo = vec3(0); s.emissive = vec3(1.,.5,.14)*4.;']];
    models.forEach(([n, b], i) => { const m = surfaceMesh(ball, S(n, b)); m.position.set((i - 3.5) * 2.5, 1, 0); scene.add(m); world.solids.add(m, n === 'glow' ? { albedo: [0, 0, 0], emissive: [4, 2, .56], always: true } : n === 'gold' || n === 'mirror' ? { albedo: [1, .8, .5], metal: 1, rough: .15 } : {}); });
    const wall = (c, x, z, ry, w = 10, h = 6) => { const m = surfaceMesh(new THREE.BoxGeometry(w, h, .4), S('wall' + x + z, `s.albedo = vec3(${c}); s.rough = .85;`)); m.position.set(x, h / 2, z); m.rotation.y = ry; scene.add(m); world.solids.add(m, { albedo: c.split(',').map(Number) }); };
    wall('.7,.7,.68', 0, -7, 0, 24); wall('.75,.06,.04', -12, -2, Math.PI / 2); wall('.05,.45,.10', 12, -2, Math.PI / 2);
    const arch = surfaceMesh(new THREE.TorusGeometry(3, .3, 24, 96, Math.PI), S('arch', 's.albedo = vec3(.4,.36,.3); s.rough = .7;')); arch.position.set(0, 0, -3.4); scene.add(arch); world.solids.add(arch, { albedo: [.4, .36, .3] });
    return { update() {}, dispose() { all.forEach(s => s.dispose()); } };
  },
};
