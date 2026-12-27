// NOX — The Sea of Glass. A gate that is whole only in the mirror, a choir, a tree of bells, and a face the size of a hill, asleep with its lips at the waterline.
import * as THREE from 'three';
import { SKY_LIB } from '../glsl/sky.js';
import { Cosmos } from '../cine/cosmos.js';
import { Bell } from './parts/bell.js';
import { Choir } from './nox/choir.js';
import { BellTree } from './nox/belltree.js';
import { FrozenWaves } from './nox/waves.js';
import { below } from './nox/below.js';
import { makeRing } from '../kit/ring.js';
import { makeSleeper } from '../kit/sleeper.js';
import { freeKit } from '../kit/mesh.js';
const v = (x, y, z) => new THREE.Vector3(x, y, z), CHOIR = v(-330, 0, -330), TREE = v(300, 0, -250), RING = v(0, 0, -620), SLEEPER = v(-190, 0, -910);
// the first wave stands to your left, clear of the gate; the others lie across every way you might take, about four seconds apart at speed
const WAVES = [[-132, -176, Math.PI / 2 + .35, 17, 56, 1], [112, -170, 2.6, 7, 34, 2], [170, -160, 2.2, 8, 40, 3], [-150, -210, -2.4, 7, 36, 4], [-250, -190, -2.0, 6, 30, 5], [30, -330, 3.3, 9, 44, 6], [-90, -430, -2.9, 8, 38, 7], [180, -420, 2.9, 10, 52, 8], [-420, -520, -2.6, 9, 46, 3], [420, -420, 2.4, 12, 60, 4], [140, 170, .6, 8, 40, 2], [-190, 130, -.5, 9, 44, 6], [-560, -200, -1.5, 14, 70, 9], [560, -80, 1.6, 13, 66, 10], [-300, -760, -2.7, 11, 54, 8], [330, -820, 2.8, 12, 58, 7]];
export default {
  id: 'nox', name: 'NOX', title: 'The Sea of Glass', spawn: [0, 0, 0], yaw: 0, walkWater: true,
  water: { y: 0, amp: .012, freq: .35, speed: .5, mirrorLife: 1, deep: [0, 0, 0], memory: .27, shed: 6.5, veil: [.0042, 0, .0001, 16] },
  look: life => ({ sunDir: [-.35, .42, -.84], sunColor: [.035 + life * .10, .045 + life * .09, .085 + life * .10], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [.00006, .045, 0, .9], fogSun: [1, 1, 1, .7], mist: [.00022, .10, 0, .8], shaft: [1, 1, 1, 160], wind: [1, .2, .35], ember: [1, .56, .2, 2.4], grade: { exposure: 1.1, autoMin: .8, autoMax: 1.5, bloom: .09, halation: .4, vignette: .3 } }),
  skyGLSL: `${SKY_LIB}
    vec3 skyColor(vec3 rd, float life, float detail){ if (detail < .5){ /* light rises out of the glass: what the mirror remembers lights the sleeping world from below */ bool below = rd.y < 0.; float up = saturate(-rd.y*1.6+.25); vec3 g = skyNox(vec3(rd.x, abs(rd.y), rd.z), 1., 0.); vec3 dream = g*5.+vec3(.050,.045,.090)*up*up+vec3(.10,.055,.030)*up*pow(saturate(-rd.z), 2.); return below ? dream : mix(skyNox(rd, life, 0.), g*3.2+vec3(.020,.020,.040), life); } return skyNox(rd, life, detail); }`,
  async build(k) {
    const { engine, scene, fx, world } = k, cosmos = new Cosmos(fx), story = world.story;
    // the great gate: nine hundred and sixty teeth of black porcelain and gold, broken above, whole and running in the glass
    const ring = makeRing({ R: 220 }); ring.group.position.copy(RING); scene.add(ring.group); ring.group.updateMatrixWorld(true); ring.solids(world);
    const face = await makeSleeper({ unit: 4.6, hold: 1.6 }); face.group.position.copy(SLEEPER); face.group.rotation.y = Math.atan2(RING.x - SLEEPER.x + 60, RING.z - SLEEPER.z); scene.add(face.group); face.group.updateMatrixWorld(true); face.solids(world);
    const waves = new FrozenWaves({ ...k, list: WAVES }), choir = new Choir({ ...k, center: CHOIR }), tree = new BellTree({ ...k, center: TREE });
    const at = [[v(-36, 6.6, -150), 0, 26], [v(CHOIR.x, 6.4, CHOIR.z), 2, 26], [v(TREE.x + 3.4, 6.2, TREE.z + 5.5), 4, 26], [face.bell.clone(), 7, 58]]; const bells = at.map(([p], i) => new Bell({ ...k, pos: p, size: [2.6, 3.4, 2.6, 5][i] }));
    story.bells = bells.map((b, i) => b.spec({ note: at[i][1], reach: at[i][2], wave: { max: [150, 190, 170, 260][i], speed: 34, glow: 1.3 }, onRing: () => { b.ring(); if (i === 2) tree.ring(); } })); story.eye = { pos: RING.clone(), radius: 58, to: 'aurum' };
    this.cine = { ring: RING.clone(), sleeper: { eye: face.eye.clone(), near: face.near.clone() } };
    const deep = below(k, { ring: RING, posts: [[SLEEPER.x, SLEEPER.z, 105, 120], [CHOIR.x, CHOIR.z, 40, 30], [TREE.x, TREE.z, 34, 62], [WAVES[0][0], WAVES[0][1], 30, 17]] });
    return { cosmos, bells, choir, tree, ring, face, deep, whale: deep.whale, update(dt, t) { deep.update(dt, t); cosmos.update(dt); ring.update(dt, t, world); face.update(dt, t, world); choir.update(dt); tree.update(dt); for (const b of bells) b.update(dt, t); }, dispose() { deep.dispose(); ring.dispose(); face.dispose(); freeKit('sleeper'); cosmos.dispose(); waves.dispose(); choir.dispose(); tree.dispose(); bells.forEach(b => b.dispose()); } };
  },
};
