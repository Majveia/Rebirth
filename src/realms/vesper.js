// VESPER · The City That Prayed. A dead city, black and streaming; and in the wet street at your feet it is still alive, every sign of it burning.
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { SKY_LIB } from '../glsl/sky.js';
import { makePlan, street, SIZE, HUES, NAVE, STATION, GARDEN, ARCADE } from './vesper/plan.js';
import { LAND, DETAIL, PARS, STREET, streetU } from './vesper/street.js';
import { ROOM, neonU, bake } from './vesper/neon.js';
import { Blocks } from './vesper/batch.js';
import { Towers } from './vesper/towers.js';
import { Signs } from './vesper/signs.js';
import { Nave } from './vesper/nave.js';
import { People } from './vesper/people.js';
import { Places } from './vesper/places.js';
import { Skyway } from './vesper/skyway.js';
import { Weather } from './vesper/weather.js';
import { kindle } from './vesper/kindle.js';
import { Dragon } from './vesper/dragon.js';
import { Bell } from './parts/bell.js';
const v = (x, y, z) => new THREE.Vector3(x, y, z), mix = (a, b, l) => a + (b - a) * l;
const BELLS = [v(ARCADE.court[0], 4.6, ARCADE.court[1]), v(STATION.x, 4.8, STATION.z), v(GARDEN.x, GARDEN.y + 5.6, GARDEN.z), v(0, 104, -192)];
/** what you bump into, stand on and what light bounces off: plain boxes, one mesh per hue */
function shell(plan) {
  const by = Array.from({ length: 7 }, () => []); for (const b of plan.boxes) if (b.h > .3 && (b.main || Math.hypot(b.x, b.z) < 520 && Math.min(b.w, b.d) > .7)) by[b.hue].push(b);
  return by.map((L, hue) => { if (!L.length) return null; const P = new Float32Array(L.length * 24), I = new Uint32Array(L.length * 30), F = [[0, 1, 5, 4], [1, 3, 7, 5], [3, 2, 6, 7], [2, 0, 4, 6], [4, 5, 7, 6]]; L.forEach((b, n) => { for (let q = 0; q < 8; q++) P.set([b.x + (q & 1 ? .5 : -.5) * b.w, b.y + (q & 4 ? b.h : 0), b.z + (q & 2 ? .5 : -.5) * b.d], (n * 8 + q) * 3); F.forEach((f, m) => I.set([f[0], f[2], f[1], f[0], f[3], f[2]].map(x => x + n * 8), n * 30 + m * 6)); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return [g, hue]; }).filter(Boolean);
}
export default {
  id: 'vesper', name: 'VESPER', title: 'The City That Prayed', spawn: [0, .1, 420], yaw: 0, walkWater: true, water: { y: 0, mode: 'glass', mirrorLife: 1, memory: .6, street: .3, shed: 3.4, breath: .3, gold: .7, veil: [0, 0, 0, 24], motes: 0 },
  land: { size: SIZE, res: 2048, spacing: .25, glsl: LAND, detail: DETAIL, uniforms: streetU, surfacePars: PARS, surface: STREET, albedo: [.04, .04, .045], rough: .4 },
  roomGLSL: ROOM, roomUniforms: neonU,
  look: l => ({ sunDir: [.2, .9, .3], sunColor: [0, 0, 0], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [mix(.0016, .0007, l), .010, 0, .9], fogSun: [0, 0, 0, .7], mist: [mix(.0030, .0015, l), .030, 0, .6], shaft: [1, 1, 1, 200], wind: [.3, -.5, .3], ember: [1, .56, .2, 2], grade: { exposure: mix(1.15, 1.0, l), autoMin: .55, autoMax: 1.9, bloom: mix(.085, .10, l), halation: .45, vignette: .28 } }),
  cine: { vista: [0, -1], arriveHeight: 90, arriveBack: 60, reveal: kindle },
  skyGLSL: `${SKY_LIB}
    // low cloud over a drowned city: dead it holds nothing but a little cold grey; alive it carries every colour the streets throw at it, and over the nave it has opened
    float veil(vec2 p, float l, out vec4 A){ const mat2 M = mat2(.000664,.000498,-.000498,.000664); vec2 t = uTime*vec2(.00033,-.00052); A = textureLod(tNoise2, p*.00021+t, max(l-3.22, 0.)); vec2 q = A.xz-.5; vec4 B = textureLod(tNoise2, M*p+q*.17+t*1.7, max(l-1.23, 0.)); return A.x*.46+B.x*.34+B.z*.13+.07*A.z; }
    // the glow of the burning streets on the belly of the cloud: one fire behind the nave, pale gold on the roofs, orange, and gone a hand's breadth higher; above it only the blue and violet of a night over neon
    vec3 fire(vec3 rd){ float e = max(rd.y, 0.); vec2 n = vec2(0., ${NAVE.eye.toFixed(1)})-uCam.xz; float w = dot(rd.xz, n)/max(length(rd.xz)*(length(n)+60.), 1.), a = sqrt(e*e+.36*(1.-w)); return mix(vec3(1.,.50,.17), vec3(1.,.21,.022), smoothstep(.25, .35, a))*11.3*exp(-sq(a/.194))+mix(vec3(.060,.0095,.090), vec3(.015,.0052,.052), smoothstep(.28, .68, e))*(.25+.75*smoothstep(.2, .88, w))*smoothstep(.10, .38, e); }
    vec3 skyColor(vec3 rd, float life, float detail){
      float e = rd.y, k = max(e, .02), H = 420., h = H-min(uCam.y, 300.); vec2 p = uCam.xz+rd.xz/k*h; float L = length(p-uCam.xz), far = exp(-L*.00022), a = atan(rd.x, -rd.z);
      vec3 dead = mix(vec3(.026,.033,.047), vec3(.015,.0195,.030), smoothstep(0., .6, e)), live = mix(vec3(.030,.013,.046), vec3(.007,.006,.020), smoothstep(-.02, .55, e)), glow = fire(rd); if (detail < .5) return mix(dead, live*1.1+glow*.07, life);
      // a pixel up there is long towards the horizon and narrow across it: the mean of the two is sharp enough, and nothing smears. A second look, nearer the nave, tells which way a billow faces
      float px = 2.*uProjInfo.y*uRes.w; vec4 A, A2; vec2 o_ = p-vec2(0., ${NAVE.eye.toFixed(1)}-260.); float l_ = log2(px*h/(k*sqrt(k))), d = veil(p, l_, A), r = length(o_*vec2(1., .72)), hole = smoothstep(600., 330., r+1500.*(d-.5)+260.*(A.z-.5))*life, rise = (d-veil(p-normalize(o_+1e-3)*(46.+.02*L), l_, A2))*9., body = smoothstep(.33, .66, d);
      float hue = A.z*.9+.30*sin(a*2.)+.45*sin(p.x*.0021+p.y*.0013), heat = smoothstep(.06, .80, glow.r), face = saturate(.46+rise), edge = mix(.085, .016, smoothstep(.40, .75, face)), cloud = smoothstep(.478-edge, .478+edge, d)*mix(.12, 1., smoothstep(.34, .60, textureLod(tNoise2, p*.000052+uTime*vec2(.00008,-.00013)+.27, 0.).x));   // towards the fire a cloud ends sharp, away from it it frays; and a third of the sky is open
      // the streets light it from below: orange over the fire, violet further off. Its back is night, and the calm fall from ember to violet behind it stays the first thing one sees
      vec3 city = mix(mix(vec3(.62,.14,.30), vec3(.40,.10,.62), smoothstep(.30, .90, hue)), vec3(1.,.36,.070), smoothstep(-.10, .70, heat)), belly = city*(.040+.13*exp(-max(e, 0.)*2.6)*far+.46*heat)*(.08+1.60*face*face*face)*(.55+.60*body);
      vec3 c = mix(dead*(.45+1.2*body*saturate(.6+rise)), mix(live*.60+glow*.62, vec3(.0085,.0038,.0200)*(.6+.7*body)+belly+glow*.16, cloud), life);
      c += vec3(.010,.013,.019)*exp(-max(e, 0.)*7.)*(1.-life); float lit = face;
      // the opening: seen from the avenue it stands above the rose
      if (hole > .001){ vec3 g = galaxy(rd, vec3(.30,.62,-.72), vec3(.80,.62,1.)*.9, detail); vec3 st = stars(rd, 1.); c = mix(c, vec3(.004,.004,.012)+(g*1.4+st*1.3)*skDrown(glow)+glow*.55, hole); }
      float lip = hole*(1.-hole)*4.; c += mix(city, vec3(.62,.40,1.), .6)*.13*(.75+.5*uBeatK())*lip*life*(.25+1.1*lit);
      // far lightning, soundless
      float t = floor(uTime*.37), h1 = hash11(t*7.3), f = fract(uTime*.37); float fl = step(.72, h1)*exp(-f*9.)*(.6+.4*sin(f*90.)); c += vec3(.35,.45,.70)*fl*(1.-life)*exp(-sq((a-(h1*6.-3.))*1.6))*saturate(.6+rise)*.22*exp(-max(e, 0.)*1.8); return c; }`.replace('uBeatK()', 'uAudio.w'),
  async build(k) {
    const { scene, world, engine } = k, story = world.story, low = engine.quality.id === 'low', pause = () => new Promise(r => setTimeout(r)), plan = this.plan = makePlan(7), blocks = new Blocks(plan.blocks); await pause();
    const towers = new Towers({ ...k, plan, blocks }), signs = new Signs({ ...k, plan, blocks }), nave = new Nave(k), people = new People(k); await pause(); const places = new Places(k), sky = new Skyway(k); await pause(); const air = new Weather({ ...k, plan }); const light = await bake(plan, [...signs.sources(plan), ...nave.sources(), ...places.sources(), ...sky.sources()], low, pause); engine.passes.volumetric.beams = nave.beams;
    shell(plan).forEach(([g, hue]) => { const c = HUES[hue]; world.solids.add(new THREE.Mesh(g), { albedo: [.09, .085, .085], emissive: c.map(x => .06 + x * .12), rough: .5 }); });
    const bells = BELLS.map((pos, i) => new Bell({ ...k, pos, size: [2.4, 3.2, 3, 4][i], skin: 4, note: [0, 3, 5, 7][i], hue: [[1, .22, .5], [.2, .6, 1], [.4, 1, .6], [1, .6, .3]][i] }));
    story.bells = bells.map((b, i) => b.spec({ note: [0, 3, 5, 7][i], reach: [20, 26, 26, 30][i], wave: { max: [120, 150, 170, 220][i], speed: 42, glow: 1.2 }, onRing: () => b.ring() })); story.eye = { pos: v(NAVE.x, .4, NAVE.eye), radius: 13, to: 'omega' };
    const wyrm = new Dragon(k), mirror = engine.passes.mirror; let beat = 0;
    return {
      plan, towers, signs, nave, people, places, sky, air, bells, light, blocks, dragon: wyrm, whale: wyrm, collide: p => wyrm.collide(p), rails: sky.rails, updraft: p => air.updraft(plan, p),
      groundAt(x, z, y, h, info) { const r = y > 60 ? sky.ground(x, z, y, info) : null; if (r !== null) return Math.max(r, h > r ? h : r); const s = Math.max(street(x, z), 0); if (h < s + .35 && h > s - 1.2) { if (info) { info.kind = s > .03 ? 'solid' : 'water'; info.surface = 'stone'; } return s; } return h; },
      update(dt, t) {
        blocks.update(engine.camera, 0); signs.update(world, t); nave.update(dt, world, story, t); people.update(engine.camera, G.uTime.value, 1, wyrm, dt); places.update(world, t); air.update(dt, story, 0); wyrm.update(dt, t); for (const b of bells) b.update(dt, t);
        streetU.tMir.value = mirror.coming; streetU.tMirV.value = mirror.target?.textures[1] || null; streetU.uMPad.value = mirror.pad; streetU.tMirSky.value = engine.passes.water.u.tEnvM.value || G.tEnv.value;
        beat += (G.uAudio.value.w - beat) * Math.min(1, dt * 9); neonU.uNeon.value.set(.92 + .22 * beat, .20, 0, 0); streetU.uRain.value = story.state === 'silence' ? 0 : 1;
      },
      dispose() { engine.passes.volumetric.beams = []; for (const o of [towers, signs, nave, people, places, sky, air, wyrm, ...bells]) o.dispose(); neonU.tNeon.value?.dispose(); neonU.tNeonD.value?.dispose(); neonU.tNeon.value = neonU.tNeonD.value = null; },
    };
  },
};
