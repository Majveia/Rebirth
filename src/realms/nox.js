// NOX — The Sea of Glass. (base sketch; owned by the Nox builder)
import * as THREE from 'three';
import { SKY_LIB } from '../glsl/sky.js';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { Cosmos } from '../cine/cosmos.js';
export default {
  id: 'nox', name: 'NOX', title: 'The Sea of Glass', spawn: [0, 0, 0], yaw: 0, walkWater: true,
  water: { y: 0, amp: .012, freq: .35, speed: .5, mirrorLife: 1, deep: [0, 0, 0] },
  look: life => ({ sunDir: [-.35, .42, -.84], sunColor: [.10 + life * .5, .13 + life * .42, .22 + life * .7], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [.00022, .02, 0, .92], fogSun: [1, 1, 1, .7], mist: [.0016, .16, 0, .8], shaft: [1, 1, 1, 160], wind: [1, .2, .35], ember: [1, .56, .2, 2.4], grade: { exposure: 1.1, autoMin: .8, autoMax: 1.5, bloom: .09, halation: .4, vignette: .3 } }),
  skyGLSL: `${SKY_LIB}
    vec3 skyColor(vec3 rd, float life, float detail){ float y = rd.y; vec3 c = vec3(.0012,.0016,.0032)+vec3(.010,.016,.034)*exp(-abs(y)*9.)*(1.+life*2.);
      if (life > .001){ vec3 g = galaxy(rd, vec3(.55,.62,-.45), vec3(1.,.78,.55)*.5, detail); c += g*life*.9; if (detail > .5) c += stars(rd, 1.)*life; } return c; }`,
  build({ engine, scene, fx }) {
    const cosmos = new Cosmos(fx);
    const rock = makeSurface({ name: 'nox-ring', surface: 's.albedo = vec3(.018,.019,.022); s.rough = .32; vec2 e = voroEdge(vUV*vec2(90., 7.)); float g = smoothstep(.035, .0, e.x); s.metal = g; s.albedo = mix(s.albedo, vec3(1.,.72,.34), g); s.emissive = vec3(1.,.55,.16)*g*(.25+4.*lifeAt(vWP)+6.*frontAt(vWP)*uWaveGlow);' });
    const ring = surfaceMesh(new THREE.TorusGeometry(210, 13, 24, 256), rock); ring.position.set(40, 60, -620); ring.rotation.y = .35; scene.add(ring);
    return { cosmos, update(dt) { cosmos.update(dt); }, dispose() { rock.dispose(); cosmos.dispose(); } };
  },
};
