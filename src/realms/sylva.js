// SYLVA · The First Cathedral. Before there were churches there was this: trees that leaned together, and light that fell through leaves.
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { Nave } from './sylva/nave.js';
import { Forest, Air, Lamps, Vines } from './sylva/forest.js';
import { Crypt } from './sylva/crypt.js';
import { Wind } from './caelum/wind.js';
import { LAND, MOSS, DETAIL, METRIC, PLACES } from './sylva/land.js';
import { PLAN, GLASS, ROOM, NX, Z0, Z1, POOL, zOf } from './sylva/plan.js';
import { BUMP, SEAM } from './parts/shapes.js';
import { Bell } from './parts/bell.js';
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const v = (x, y, z) => new THREE.Vector3(x, y, z), mix = (a, b, l) => a + (b - a) * l;
export default {
  id: 'sylva', name: 'SYLVA', title: 'The First Cathedral', spawn: [0, 0, 30], yaw: 0, walkWater: true, water: { y: 0, mode: 'glass', mirrorLife: 1, memory: .5, veil: [0, 0, 0, 24], breath: .7, gold: .8 },
  land: { size: 2048, res: 2048, spacing: .22, detail: DETAIL, albedo: [.09, .11, .05], rough: .9, glsl: LAND, surface: MOSS, surfacePars: BUMP + SEAM + PLAN + METRIC },
  look: l => ({ sunDir: [-.47, .76, -.45], sunColor: [mix(.9, 7.4, l), mix(.95, 6.3, l), mix(1.05, 4.6, l)], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [mix(.0085, .0072, l), .010, 0, 1], clear: [-NX - 1, -4, Z1 + 1, NX + 1, 80, Z0 + 20, .93], fogSun: [.7, .7, .7, .6], mist: [mix(.0007, .0017, l), .012, 0, .75], shaft: [1.5, 1.5, 1.5, 240], wind: [.4, .3, .35], ember: [1, .56, .2, 1.8], grade: { exposure: 1.0, autoMin: .7, autoMax: 1.7, bloom: .07, halation: .2, vignette: .24 } }),
  roomGLSL: PLAN + GLASS + ROOM,
  skyGLSL: /* glsl */`
    float skReact = 0.;
    // no sky here, only the glow of a forest that never ends: far trunks in luminous mist, and a roof of leaves
    float trunks(float a, float n, float w, float seed){ float x = a*n, i = floor(x+.5), h = hash11(i*1.7+seed); float c = abs(x-i-(h-.5)*.6)/n, r = w*(.5+1.1*hash11(i+seed*3.1)); return smoothstep(r*1.25, r*.85, c)*step(.22, h); }
    vec3 skyColor(vec3 rd, float life, float detail){
      float e = rd.y, mu = saturate(dot(rd, uSunDir)), a = atan(rd.x, -rd.z)/TAU; vec3 gold = vec3(1.25,1.02,.52), leaf = vec3(.20,.46,.12), deep = vec3(.015,.060,.040); float glow = exp(-abs(e-.06)*4.2); float sun = pow(saturate(dot(normalize(vec3(rd.x, .02, rd.z)), normalize(vec3(uSunDir.x, .02, uSunDir.z)))), 3.);
      vec3 al_ = mix(deep, leaf*.62, glow)+gold*(glow*(.10+.85*sun)+pow(mu, 6.)*1.0); vec3 as_ = mix(vec3(.050,.055,.066), vec3(.36,.385,.43), glow)+vec3(.10,.105,.12)*pow(mu, 4.); vec3 c = mix(as_, al_, life); if (detail < .5) return c;
      float t1 = trunks(a, 150., .0011, 3.)*.35, t2 = trunks(a, 96., .0019, 11.)*.55, t3 = trunks(a, 60., .0034, 23.)*.75; float up = smoothstep(.62, .10, e)*smoothstep(-.4, -.02, e); c = mix(c, c*vec3(.55,.62,.66), t1*up); c = mix(c, c*vec3(.38,.45,.50), t2*up); c = mix(c, c*vec3(.22,.28,.32), t3*up);
      if (e > .03){ for (int i=0;i<3;i++){ float H = 60.+22.*float(i); vec2 p = uCam.xz*(1.-.15*float(i))+rd.xz/e*(H-min(uCam.y, 40.)); float px = H/e*uProjInfo.y*2.*uRes.w/e; float n = textureLod(tNoise2, p*.0072+float(i)*.37+uTime*.0004, 0.).x*.62+textureLod(tNoise2, p*.041-uTime*.0011, max(0., log2(px*.041*256.))).x*.38; float op = smoothstep(56., 36., length(p-vec2(${PLACES.clearing.map(x => x.toFixed(1))}))); float m = smoothstep(.47, .60, n)*smoothstep(.12, .42, e)*(1.-op); if (i == 0 && op > .001){ float cl = smoothstep(.42, .72, textureLod(tNoise2, rd.xz/max(e, .2)*.11+uTime*.0008, 0.).x); vec3 hv = mix(vec3(.40,.44,.52), mix(vec3(.34,.62,1.05), vec3(1.6,1.45,1.15), cl)+vec3(2.2,1.7,1.0)*pow(mu, 12.), life)*1.25; c = mix(c, hv, op*smoothstep(.25, .55, e)); } vec3 lc = mix(vec3(.24,.25,.27), mix(vec3(.02,.075,.022), vec3(.30,.58,.06), smoothstep(.50, .72, n)*(.4+.9*pow(mu, 3.))), life); c = mix(c, lc*(.55+.3*float(i)), m*.88); } }
      return c; }`,
  build(k) {
    const { scene, world, engine } = k, story = world.story, nave = new Nave(k), forest = new Forest(k), air = new Air(k), lamps = new Lamps(k), crypt = new Crypt(k), g = (x, z) => world.terrain.heightAt(x, z);
    const G3 = NX + 3.6, [ux, uz] = PLACES.undercroft, [lx, lz] = PLACES.clearing, wind = new Wind({ ...k, columns: [[0, zOf(3) - 12, 5.2, 0, 54, 12], [0, zOf(7) - 12, 5.2, 0, 54, 12], [0, zOf(11) - 12, 5.2, 0, 54, 12], [lx, lz, 9, 0, 66, 12]] });
    const vines = new Vines({ ...k, lamps, list: [[[-G3, 30.5, zOf(5) - 10], [ux + 34, g(ux + 34, uz + 26) + 4.5, uz + 26], 5], [[G3, 30.5, zOf(9) - 14], [lx - 36, g(lx - 36, lz) + 5, lz], 6], [[-G3 + 2, 31.5, zOf(10) - 6], [6, 5.2, POOL.z + 19], 5], [[G3 - 2, 31.5, zOf(2) - 6], [-G3 + 2, 30.2, zOf(6) - 12], 13]] });
    const P = [v(-26, 6.2, zOf(4) - 12), v(NX + 3.6, 30.6, zOf(8) - 12), v(ux, 6.4, uz), v(PLACES.clearing[0], g(...PLACES.clearing) + 9, PLACES.clearing[1])], notes = [0, 2, 4, 7], bells = P.map((pos, i) => new Bell({ ...k, pos, size: [2.4, 2.2, 3, 4][i], skin: 2, note: notes[i], hue: i === 2 ? [.30, 1, .86] : [1, .62, .22], string: [9, 9, 20, 620][i] }));
    story.bells = bells.map((b, i) => b.spec({ note: notes[i], reach: [24, 22, 26, 34][i], wave: { max: [70, 105, 150, 230][i], speed: 26, glow: 1.2 }, onRing: () => b.ring() })); story.eye = { pos: v(0, 0, POOL.z), radius: POOL.r - 1.5, to: 'caelum' };
    return { nave, forest, air, lamps, crypt, vines, wind, bells, rails: vines.rails, updraft: p => wind.updraft(p), update(dt, t) { nave.update(engine.camera.position);
      { const c = engine.camera.position, d = Math.hypot(c.x - ux, c.z - uz), a = 1 - sst(62, 46, d), b = sst(45, 30, d) * sst(40, 26, c.y); if (b > 0) { G.uClearA.value.set(ux - 23, -4, uz - 23, .97 * b); G.uClearB.value.set(ux + 23, 29, uz + 23, 0); } else G.uClearA.value.w *= a; }   /* one box of clear air: the nave, or the crypt when you stand in it */
      forest.update(engine.camera.position); forest.collide(k.player.pos); lamps.update(world, t); crypt.update(world, t); for (const b of bells) b.update(dt, t); }, dispose() { nave.dispose(); forest.dispose(); air.dispose(); lamps.dispose(); crypt.dispose(); vines.dispose(); wind.dispose(); for (const o of [...lamps.lights, ...crypt.lights]) { const i = engine.lights.indexOf(o); if (i >= 0) engine.lights.splice(i, 1); } bells.forEach(b => b.dispose()); } };
  },
};
