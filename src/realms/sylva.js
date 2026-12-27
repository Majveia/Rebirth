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
import { Stag, BELLH } from './sylva/stag.js';
import { wakes } from './sylva/wakes.js';
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const v = (x, y, z) => new THREE.Vector3(x, y, z), mix = (a, b, l) => a + (b - a) * l;
export default {
  id: 'sylva', name: 'SYLVA', title: 'The First Cathedral', spawn: [0, 0, 30], yaw: 0, walkWater: true, cine: { reveal: wakes }, water: { y: 0, mode: 'glass', mirrorLife: 1, memory: .5, veil: [0, 0, 0, 24], breath: .7, gold: .8 },
  land: { size: 2048, res: 2048, spacing: .22, detail: DETAIL, albedo: [.09, .11, .05], rough: .9, glsl: LAND, surface: MOSS, surfacePars: BUMP + SEAM + PLAN + METRIC },
  look: l => ({ sunDir: [-.47, .76, -.45], sunColor: [mix(.9, 7.4, l), mix(.95, 6.3, l), mix(1.05, 4.6, l)], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [mix(.0085, .0072, l), .010, 0, 1], clear: [-NX - 1, -4, Z1 + 1, NX + 1, 80, Z0 + 20, .93], fogSun: [.7, .7, .7, .6], mist: [mix(.0007, .0017, l), .012, 0, .75], shaft: [1.5, 1.5, 1.5, 240], wind: [.4, .3, .35], ember: [1, .56, .2, 1.8], grade: { exposure: 1.0, autoMin: .7, autoMax: 1.7, bloom: .07, halation: .2, vignette: .24 } }),
  roomGLSL: PLAN + GLASS + ROOM,
  skyGLSL: /* glsl */`
    float skReact = 0.;
    // no sky here, only the glow of a forest that never ends: far trunks in luminous mist, and a roof of leaves like stained glass, open in one place
    float trunks(float a, float n, float w, float seed){ float x = a*n, i = floor(x+.5), h = hash11(i*1.7+seed); float c = abs(x-i-(h-.5)*.6)/n, r = w*(.5+1.1*hash11(i+seed*3.1)); return smoothstep(r*1.25, r*.85, c)*step(.22, h); }
    vec3 skyColor(vec3 rd, float life, float detail){
      float e = rd.y, mu = saturate(dot(rd, uSunDir)), a = atan(rd.x, -rd.z)/TAU; vec3 gold = vec3(1.25,.97,.46), leaf = vec3(.12,.46,.17), deep = vec3(.008,.052,.048); float glow = exp(-abs(e-.06)*4.2); float sun = pow(saturate(dot(normalize(vec3(rd.x, .02, rd.z)), normalize(vec3(uSunDir.x, .02, uSunDir.z)))), 3.);
      vec3 al_ = mix(deep, leaf*.62, glow)+gold*(glow*(.06+.62*sun)+pow(mu, 9.)*.50); vec3 as_ = mix(vec3(.050,.055,.066), vec3(.36,.385,.43), glow)+vec3(.10,.105,.12)*pow(mu, 4.); vec3 c = mix(as_, al_, life); if (detail < .5) return c;
      float t1 = trunks(a, 150., .0011, 3.)*.35, t2 = trunks(a, 96., .0019, 11.)*.55, t3 = trunks(a, 60., .0034, 23.)*.75; float up = smoothstep(.62, .10, e)*smoothstep(-.4, -.02, e); c = mix(c, c*vec3(.55,.62,.66), t1*up); c = mix(c, c*vec3(.38,.45,.50), t2*up); c = mix(c, c*vec3(.22,.28,.32), t3*up);
      if (e > .10){ float air = smoothstep(.10, .46, e), back = pow(mu, 4.);
        for (int i=2;i>=0;i--){ float H = 60.+22.*float(i); vec2 p = uCam.xz*(1.-.15*float(i))+rd.xz/e*(H-min(uCam.y, 40.)); float px = H/e*uProjInfo.y*2.*uRes.w/e, op = smoothstep(62., 30., length(p-vec2(${PLACES.clearing.map(x => x.toFixed(1))}))); vec2 t = mat2(.80,.60,-.60,.80)*p; vec4 n1 = textureLod(tNoise2, t*.0072+float(i)*.37+uTime*.0004, 0.), n2 = textureLod(tNoise2, t.yx*.041-uTime*.0011, max(0., log2(px*.041*512.)-.5));
          if (i == 2 && e > .22){ vec4 n = textureLod(tNoise2, rd.xz/max(e, .2)*.085+uTime*.0008, 0.); float d = n.x*.74+n.z*.26, cl = smoothstep(.50, .60, d); vec3 hv = mix(vec3(.40,.44,.52), mix(mix(vec3(.10,.50,1.02), vec3(.0,.22,.76), smoothstep(.35, 1., e)), mix(vec3(1.35,1.34,1.26), vec3(.44,.58,.80), smoothstep(.62, .82, d)), cl)+vec3(2.2,1.7,1.0)*(pow(mu, 20.)*.22+pow(mu, 90.)*1.3), life)*1.25; c = mix(c, hv, smoothstep(.22, .62, e)*mix(.55, 1., op)); }
          // crowns of leaves, thinner towards the opening. A thin leaf lets the sun through, a crowd of them keeps it. The colour drifts from tree to tree, as in a window
          float n = n1.x*.52+n2.x*.24+n2.z*.24-op*.33, w = .010+px*.012, m = smoothstep(.472-w, .472+w, n)*air, thick = smoothstep(.472, .60, n), s = sin(p.x*.047+p.y*.021+float(i)*2.1)+sin(p.y*.061-p.x*.017+n1.z*5.);
          vec3 thin = mix(vec3(.10,.60,.10), vec3(.70,.86,.12), back); thin = mix(thin, vec3(.03,.50,.42), smoothstep(.55, 1.25, s)*.85); thin = mix(thin, vec3(.40,.13,.78), smoothstep(-1.25, -1.75, s)*.85); thin = mix(thin, vec3(1.05,.46,.08), smoothstep(.16, .06, abs(s+.62))*.5);
          vec3 lc = mix(mix(vec3(.26,.27,.29), vec3(.12,.13,.145), thick), mix(thin*(.34+.42*back), mix(vec3(.004,.032,.020), vec3(.030,.110,.016), back), pow(thick, .50)), life); c = mix(c, mix(c, lc, .80+.20*exp(-float(i)*.7)), m*.96); } }
      return c; }`,
  build(k) {
    const { scene, world, engine } = k, story = world.story, nave = new Nave(k), forest = new Forest(k), air = new Air(k), lamps = new Lamps(k), crypt = new Crypt(k), g = (x, z) => world.terrain.heightAt(x, z);
    const G3 = NX + 3.6, [ux, uz] = PLACES.undercroft, [lx, lz] = PLACES.clearing, wind = new Wind({ ...k, columns: [[0, zOf(3) - 12, 5.2, 0, 54, 12], [0, zOf(7) - 12, 5.2, 0, 54, 12], [0, zOf(11) - 12, 5.2, 0, 54, 12], [lx, lz, 9, 0, 66, 12]] });
    const vines = new Vines({ ...k, lamps, list: [[[-G3, 30.5, zOf(5) - 10], [ux + 34, g(ux + 34, uz + 26) + 4.5, uz + 26], 5], [[G3, 30.5, zOf(9) - 14], [lx - 36, g(lx - 36, lz) + 5, lz], 6], [[-G3 + 2, 31.5, zOf(10) - 6], [-14.4, 4.6, POOL.z + 18], 0, [[-15.2, 26, zOf(10) - 14], [-14.2, 14, zOf(11) - 8]]], [[G3 - 2, 31.5, zOf(2) - 6], [G3 - 2, 30.2, zOf(6) - 10], 0, [[14.6, 27, zOf(2) - 15], [13.8, 15, -57], [14.6, 26, zOf(6) - 1]]]] });
    const stag = new Stag(k), P = [v(-26, 6.2, zOf(4) - 12), v(NX + 3.6, 30.6, zOf(8) - 12), v(ux, 6.4, uz), v(...BELLH).applyMatrix4(stag.B[6])], notes = [0, 2, 4, 7], bells = P.map((pos, i) => new Bell({ ...k, pos, size: [2.4, 2.2, 3, 4][i], skin: 2, note: notes[i], hue: i === 2 ? [.30, 1, .86] : [1, .62, .22], string: [9, 9, 20, 620][i] }));
    stag.bell = bells[3]; story.bells = bells.map((b, i) => b.spec({ note: notes[i], reach: [24, 22, 26, 34][i], wave: { max: [70, 105, 150, 230][i], speed: 26, glow: 1.2 }, onRing: () => b.ring() })); story.eye = { pos: v(0, 0, POOL.z), radius: POOL.r - 1.5, to: 'caelum' };
    return { nave, forest, air, lamps, crypt, vines, wind, bells, stag, rails: vines.rails, updraft: p => wind.updraft(p), update(dt, t) { nave.update(engine.camera.position);
      { const c = engine.camera.position, d = Math.hypot(c.x - ux, c.z - uz), a = 1 - sst(62, 46, d), b = sst(45, 30, d) * sst(40, 26, c.y); if (b > 0) { G.uClearA.value.set(ux - 23, -4, uz - 23, .97 * b); G.uClearB.value.set(ux + 23, 29, uz + 23, 0); } else G.uClearA.value.w *= a; }   /* one box of clear air: the nave, or the crypt when you stand in it */
      forest.update(engine.camera.position); forest.collide(k.player.pos); lamps.update(world, t, dt, stag.state === 'sleep' ? null : stag); crypt.update(world, t); stag.update(dt, t); for (const b of bells) b.update(dt, t); }, dispose() { nave.dispose(); forest.dispose(); air.dispose(); lamps.dispose(); crypt.dispose(); vines.dispose(); wind.dispose(); stag.dispose(); for (const o of [...lamps.lights, ...crypt.lights]) { const i = engine.lights.indexOf(o); if (i >= 0) engine.lights.splice(i, 1); } bells.forEach(b => b.dispose()); } };
  },
};
