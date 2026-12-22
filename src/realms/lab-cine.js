// A dark room for looking at the pieces of the films one by one: star, below, orr, orrSky are on window.
import * as THREE from 'three';
import nox from './nox.js';
export default { ...nox, id: 'lab-cine', async build(k) { const live = await nox.build(k), c = live.cosmos; k.world.story.eye = { pos: new THREE.Vector3(0, 0, -30), radius: 9, to: 'aurum' }; Object.assign(window, { star: c.star, below: c.below, orr: c.orrery, orrSky: c.sky }); return live; } };
