// AURUM · Dunes of the Buried Kings. A colossus asleep to his chest in sand, his open hand, a hall his people held up with theirs, an observatory, an oasis of glass.
import * as THREE from 'three';
import { SKY_LIB } from '../glsl/sky.js';
import { LAND, SAND, SAND_PARS, PLACES, POOL_Y } from './aurum/land.js';
import { Observatory } from './aurum/observatory.js';
import { Oasis } from './aurum/oasis.js';
import { Bell } from './parts/bell.js';
import { Hall } from './aurum/hall.js';
import { Mantas, mantaUniforms, ridgeAt, MANTA_DETAIL, MANTA_LAND, MANTA_PARS, MANTA_LIGHT } from './aurum/mantas.js';
import { rise } from './aurum/rise.js';
import { Bloom, bloomUniforms, BLOOM_PARS, BLOOM_LAND } from './aurum/bloom.js';
import { Drift } from './aurum/drift.js';
import { makeKing } from '../kit/king.js';
import { makeHand } from '../kit/hand.js';
import { freeKit } from '../kit/mesh.js';

const WIND = [.70, -.62]; // the way the dunes were built: up the long slopes, over the crests, towards the king
const MU = { ...mantaUniforms(), ...bloomUniforms() }; // what the sand knows about those who swim in it, and about its flowers

export default {
  id: 'aurum', name: 'AURUM', title: 'Dunes of the Buried Kings', spawn: [-26, 0, 900], yaw: 0, walkWater: false, cine: { reveal: rise }, water: { y: POOL_Y, amp: .010, freq: .5, speed: .6, mirrorLife: 1, deep: [.004, .055, .065], shallow: [.03, .32, .30] },
  land: { size: 4096, res: 2048, spacing: .3, albedo: [.42, .28, .16], rough: .8, glsl: LAND, uniforms: MU, detail: MANTA_DETAIL, surface: MANTA_LAND + SAND + BLOOM_LAND + MANTA_LIGHT, surfacePars: SAND_PARS + BLOOM_PARS + MANTA_PARS },
  look: l => ({ sunDir: [-.80, .23 + .06 * l, -.44], sunColor: [1.40 + l * 3.9, .83 + l * 2.45, .45 + l * 1.3], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [.00020, .010, 0, .95], fogSun: [.9, .7, .5, .6], mist: [.0005, .03, 0, .7], shaft: [1, 1, 1, 420], wind: [...WIND, .9], ember: [1, .56, .2, 1.2], grade: { exposure: .92, autoMin: .6, autoMax: 1.4, bloom: .06, vignette: .22 } }),
  skyGLSL: `${SKY_LIB}
    vec3 skyColor(vec3 rd, float life, float detail){ return skyAurum(rd, life, detail); }`,
  async build(k) {
    const { scene, world } = k, story = world.story, T = world.terrain, bare = T.bare = T.heightAt.bind(T); T.heightAt = (x, z) => bare(x, z) + ridgeAt(MU, x, z); const at = (n, dy = 0) => new THREE.Vector3(PLACES[n][0], world.terrain.heightAt(...PLACES[n]) + dy, PLACES[n][1]);
    const [king, hand] = await Promise.all([makeKing({ height: 285 }), makeHand({ height: 74 })]); for (const [o, n, dy] of [[king, 'king', -8], [hand, 'hand', -5]]) { o.group.position.copy(at(n, dy)); if (n === 'hand') o.group.rotation.y = -.35; scene.add(o.group); o.group.updateMatrixWorld(true); o.solids(world); }
    const hall = await new Hall(k, at('hall')).build(), obs = new Observatory({ ...k, center: at('observatory', 15) }), oasis = new Oasis({ ...k, center: at('oasis') });
    const bells = [[hand.bell.clone(), 7], [at('hall', 10), 5], [at('oasis', 17), 3], [at('observatory', 5), 4.5]].map(([pos, size]) => new Bell({ ...k, pos, size, skin: 1 }));
    story.bells = bells.map((b, i) => b.spec({ note: [0, 2, 4, 7][i], reach: [Math.max(40, bells[0].pos.y - at('hand').y + 22), 30, 34, 40][i], wave: { max: [220, 240, 240, 330][i], speed: 40, glow: 1.3 }, onRing: () => { b.ring(); if (i === 3) obs.ring(); } })); story.eye = { pos: at('eye'), radius: 66, to: 'sylva' };
    const mantas = new Mantas({ ...k, uniforms: MU }), off = [world.on('call', p => mantas.answer(p)), world.on('climax', ({ pos }) => mantas.rise(pos))];
    const bloom = new Bloom({ ...k, uniforms: MU, spots: [...bells.map((b, i) => [b.pos.x, b.pos.z, [12, 26, 16, 34][i], [130, 150, 150, 170][i]]), [-26, 880, 7, 70], [...PLACES.eye, 60, 210], [...PLACES.king, 110, 300]] });
    const drift = new Drift({ ...k, wind: WIND });
    return { king, hand, hall, obs, bells, mantas, bloom, drift, whale: mantas, update(dt, t) { mantas.update(dt, t); bloom.update(dt); drift.update(k.engine.camera, dt); king.update(dt, t, world); hand.update(dt, t, world); hall.update(dt, t); obs.update(dt, t, story.state === 'wave' || story.state === 'alive'); obs.collide(world.player?.pos || k.player.pos); for (const b of bells) b.update(dt, t); }, dispose() { off.forEach(f => f()); mantas.dispose(); bloom.dispose(); drift.dispose(); king.dispose(); hand.dispose(); hall.dispose(); for (const n of ['king', 'king-gold', 'hand', 'hand-carry']) freeKit(n); obs.dispose(); oasis.dispose(); bells.forEach(b => b.dispose()); } };
  },
};
