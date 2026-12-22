// AURUM · Dunes of the Buried Kings (base sketch — owned by the Aurum builder)
import * as THREE from 'three';
import { SKY_LIB } from '../glsl/sky.js';
import { LAND, SAND, SAND_PARS, PLACES, POOL_Y } from './aurum/land.js';
import { Observatory } from './aurum/observatory.js';
import { Oasis } from './aurum/oasis.js';
import { Bell } from './parts/bell.js';

export default {
  id: 'aurum', name: 'AURUM', title: 'Dunes of the Buried Kings', spawn: [-26, 0, 900], yaw: 0, walkWater: false, water: { y: POOL_Y, amp: .010, freq: .5, speed: .6, mirrorLife: 1, deep: [.004, .055, .065], shallow: [.03, .32, .30] },
  land: { size: 4096, res: 2048, spacing: .3, albedo: [.42, .28, .16], rough: .8, glsl: LAND, surface: SAND, surfacePars: SAND_PARS },
  look: l => ({ sunDir: [-.80, .23 + .06 * l, -.44], sunColor: [2.9 + l * 2.4, 1.75 + l * 1.75, .85 + l * 1.15], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [.00020, .010, 0, .95], fogSun: [.9, .8, .6, .78], mist: [.0005, .03, 0, .7], shaft: [1, 1, 1, 420], wind: [.8, .5, .9], ember: [1, .56, .2, 1.2], grade: { exposure: .92, autoMin: .6, autoMax: 1.4, bloom: .06, vignette: .22 } }),
  skyGLSL: `${SKY_LIB}
    vec3 skyColor(vec3 rd, float life, float detail){ float y = max(rd.y, 0.); float mu = saturate(dot(rd, uSunDir)); vec3 zen = mix(vec3(.05,.07,.13), vec3(.07,.17,.42), life), hor = mix(vec3(.52,.27,.14), vec3(1.25,.60,.34), life); vec3 c = mix(hor, zen, 1.-exp(-y*4.2)); c += hor*vec3(1.,.72,.42)*pow(mu, 6.)*.9*exp(-y*2.) + vec3(1.,.55,.25)*pow(mu, 60.)*1.6; c += sunDisc(rd, uSunDir, .99985)*vec3(60.,38.,18.)*step(.5, detail); if (detail > .5) c += stars(rd, 1.)*smoothstep(.15,.7,y)*.35; if (rd.y < 0.) c = mix(c, vec3(.30,.17,.08)*(.4+life*.6), smoothstep(0., -.12, rd.y)); return c; }`,
  build(k) {
    const { scene, world } = k, story = world.story, at = (n, dy = 0) => new THREE.Vector3(PLACES[n][0], world.terrain.heightAt(...PLACES[n]) + dy, PLACES[n][1]);
    const obs = new Observatory({ ...k, center: at('observatory', 15) }), oasis = new Oasis({ ...k, center: at('oasis') }), bells = [new Bell({ ...k, pos: at('hand', 16), size: 6, skin: 1, note: 0 }), new Bell({ ...k, pos: at('hall', 6), size: 3, skin: 1, note: 2 }), new Bell({ ...k, pos: at('oasis', 17), size: 3, skin: 1, note: 4 }), new Bell({ ...k, pos: at('observatory', 5), size: 4.5, skin: 1, note: 7 })];
    story.bells = bells.map((b, i) => b.spec({ note: [0, 2, 4, 7][i], reach: [34, 26, 34, 40][i], wave: { max: [220, 240, 240, 330][i], speed: 40, glow: 1.3 }, onRing: () => { b.ring(); if (i === 3) obs.ring(); } })); story.eye = { pos: at('eye'), radius: 66, to: 'sylva' };
    return { obs, bells, update(dt, t) { obs.update(dt, t, story.state === 'wave' || story.state === 'alive'); obs.collide(world.player?.pos || k.player.pos); for (const b of bells) b.update(dt, t); }, dispose() { obs.dispose(); oasis.dispose(); bells.forEach(b => b.dispose()); } };
  },
};
