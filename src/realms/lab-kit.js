// The sculptor's yard: one piece of the kit at a time, in raking light, next to a person 1.85 m tall.
// ?realm=lab-kit:ring · :sleeper · :title · :bells · :arches … Without a name: everything in a row.
// From a view's js: RB.world.realm.sun = [x,y,z], .night = 0..1, .piece = what build() made.
import * as THREE from 'three';
import { SKY_LIB } from '../glsl/sky.js';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { Solid } from '../kit/geo.js';
import { kitSurface } from '../kit/surf.js';

const PIECES = {
  king: { sun: [-.80, .23, -.44], async build(c) { const { makeKing } = await import('../kit/king.js'); const r = await makeKing(); c.scene.add(r.group); r.group.updateMatrixWorld(true); r.solids(c.world); c.person(10, 0, 92); c.person(-24, 0, 60); return r; } },
  hand: { sun: [-.62, .34, .55], async build(c) { const { makeHand } = await import('../kit/hand.js'), r = await makeHand(); c.scene.add(r.group); r.solids(c.world); c.person(9, 0, 40); c.person(-22, 0, 26); const b = c.stand(new THREE.SphereGeometry(3, 40, 24), 's.albedo = vec3(.86,.55,.24); s.metal = 1.; s.rough = .3;'); b.position.copy(r.bell); return r; } },
  hands: { sun: [-.62, .34, .55], async build(c) { const { makeHands } = await import('../kit/hand.js'), at = []; for (let i = 0; i < 4; i++) at.push([-13, 0, -i * 22, 90, false], [13, 0, -i * 22, -90, true]); const r = await makeHands({ at }); c.scene.add(r.group); r.solids(c.world); const slab = c.stand(new THREE.BoxGeometry(46, 3.2, 92), 's.albedo = vec3(.42,.32,.22); s.rough = .9;'); slab.position.set(0, 27.6, -33); c.world.solids.add(slab, { albedo: [.42, .32, .22], rough: .9 }); c.person(2, 0, -6); c.person(-5, 0, -30); return r; } },
  title: { water: 1, sun: [-.62, .30, .52], async build(c) { const { makeTitle } = await import('../kit/title.js'); const t = await makeTitle(); t.group.position.set(0, -.3, -27); c.scene.add(t.group); c.fx.add(t.dust); c.person(-6, 0, 40); return t; } },
  sleeper: { water: 1, sun: [-.72, .36, .42], async build(c) { const { makeSleeper } = await import('../kit/sleeper.js'); const r = await makeSleeper(); c.scene.add(r.group); r.group.updateMatrixWorld(true); r.solids(c.world); c.person(14, 0, 62); c.person(-30, 0, 90); return r; } },
  ring: { water: 1, sun: [-.62, .30, .52], async build(c) { const { makeRing } = await import('../kit/ring.js'); const r = makeRing({ R: 100 }); r.group.position.set(0, 0, 0); c.scene.add(r.group); r.group.updateMatrixWorld(true); r.solids(c.world); c.person(88, 0, 12); c.person(20, 0, 60); return r; } },
};
/** a hooded figure, 1.85 m */
function person() { const s = new Solid(); s.lathe([[.34, 0], [.33, .05], [.24, .8], [.23, 1.2], [.25, 1.42], [.16, 1.56], [.13, 1.62], [.15, 1.72], [.12, 1.82], [.02, 1.85]], 20); s.map((x, y, z) => [x * 1.05, y, z * .72 + (y > 1.5 ? .03 : 0)]); return s.geometry(); }

export default seed => {
  const names = (seed || 'gallery').split('+'), list = names.map(n => PIECES[n]).filter(Boolean), wet = list.some(p => p.water), uNight = { value: 0 }, all = [];
  const realm = {
    id: 'lab-kit', name: 'KIT', title: 'The yard', spawn: [0, 0, 30], yaw: 0, walkWater: true, sun: list[0]?.sun || [-.72, .34, .42], night: 0, piece: null,
    ...(wet ? { water: { y: 0, amp: .012, freq: .35, speed: .5, mirrorLife: 1, deep: [0, 0, 0] } } : { land: { size: 2048, res: 512, spacing: .3, glsl: 'float landHeight(vec2 p){ return 0.; }', surface: 'vec2 c = abs(fract(vWP.xz)-.5); float g = smoothstep(.49, .5, max(c.x, c.y)), t = smoothstep(.496, .5, max(abs(fract(vWP.x*.1)-.5), abs(fract(vWP.z*.1)-.5))); s.albedo = vec3(.16,.155,.15)*(1.-.35*g*exp(-distance(uCam, vWP)*.05)-.45*t); s.rough = .7;' } }),
    skyUniforms: { uNight },
    look: () => { uNight.value = realm.night; const d = 1 - .955 * realm.night; return { sunDir: realm.sun, sunColor: [3.6 * d, 3.0 * d, 2.35 * d], ambient: [1, 1, 1], fog: [.00006, .01, 0, .9], fogSun: [1, .9, .8, .7], mist: [.0001, .05, 0, .3], shaft: [1, 1, 1, 200], wind: [1, .3, .5], ember: [1, .56, .2, 0], grade: { exposure: 1, autoMin: realm.night ? .8 : .85, autoMax: realm.night ? 1.5 : 1.15, grain: 0 } }; },
    skyGLSL: `${SKY_LIB} uniform float uNight; vec3 skyColor(vec3 rd, float life, float detail){ float y = rd.y, k = saturate(dot(normalize(rd.xz+1e-4), normalize(uSunDir.xz+1e-4))*.5+.5); vec3 h = mix(vec3(.34,.42,.60), vec3(1.15,.72,.44), k*k*k); vec3 c = mix(h, vec3(.055,.085,.17), 1.-exp(-max(y, 0.)*2.6)); c += vec3(1.,.8,.55)*pow(saturate(dot(rd, uSunDir)), 32.)*.5 + sunDisc(rd, uSunDir, .99985)*vec3(70.,60.,48.)*step(.5, detail); c = mix(c, vec3(.0012,.0016,.0032)+vec3(.010,.016,.034)*exp(-abs(y)*9.), uNight); if (uNight > .5 && detail > .5) c += stars(rd, 1.)*life; return y < 0. ? mix(c, vec3(.03)*(1.-uNight), smoothstep(0., -.12, y)) : c; }`,
    async build(ctx) {
      const robe = makeSurface({ name: 'kit-person', surface: 's.albedo = vec3(.03,.045,.13); s.rough = .75; s.model = M_CLOTH; s.param = .8;' }), pg = person(); all.push(robe); const c = { ...ctx, all, stand: (g, look) => { const q = makeSurface({ name: 'kit-stand', surface: look }), m = surfaceMesh(g, q); all.push(q); ctx.scene.add(m); return m; }, person: (x, y, z) => { const m = surfaceMesh(pg, robe); m.position.set(x, y, z); ctx.scene.add(m); return m; }, kit: (g, o, at = [0, 0, 0], mat) => { const s = typeof o === 'string' ? kitSurface({ name: 'kit-' + o, mat: o }) : o; all.push(s); const m = surfaceMesh(g, s); m.position.set(...at); ctx.scene.add(m); if (mat !== null) ctx.world.solids.add(m, mat || { albedo: [.3, .28, .25] }); return m; } };
      const made = []; let x = 0; for (const p of list) { made.push(await p.build(c, x)); x += p.width || 0; } realm.piece = made[0]; realm.pieces = made;
      return { update(dt, t) { for (const m of made) m?.update?.(dt, t, ctx.world); }, dispose() { all.forEach(s => s.dispose()); made.forEach(m => m?.dispose?.()); } };
    },
  }; return realm;
};
