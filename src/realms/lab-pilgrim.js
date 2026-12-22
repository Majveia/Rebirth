// The Pilgrim's studio: a black room, three soft lamps, a treadmill. ?realm=lab-pilgrim
// RB.world.live.act('run', { v: 9 }) · states: idle run surf air jump glide dive call … options: v speed, vy, y height, yaw, turn (rad/s), energy
import { SKY_LIB } from '../glsl/sky.js';
import { G } from '../core/globals.js';
export default {
  id: 'lab-pilgrim', name: 'LAB', title: 'The studio', spawn: [0, 0, 0], yaw: 0, walkWater: false,
  land: { size: 512, res: 128, spacing: 1, glsl: 'float landHeight(vec2 p){ return 0.; }', surface: 'float r = length(vWP.xz); s.albedo = vec3(.020,.021,.024); s.rough = .34+.12*vnoise(vWP.xz*3.); float g = abs(fract(r)-.5); s.albedo *= 1.-.35*smoothstep(.485, .497, g);' },
  look: () => ({ sunDir: [-.55, .55, .62], sunColor: [1.5, 1.45, 1.4], ambient: [1, 1, 1], fog: [.0001, .01, 0, .2], fogSun: [0, 0, 0, .7], mist: [0, .05, 0, 0], shaft: [0, 0, 0, 0], wind: [.6, .8, .45], ember: [1, .56, .2, .6], grade: { exposure: 1, autoMin: 1, autoMax: 1, grain: 0 } }),
  skyGLSL: `${SKY_LIB}
    float lamp(vec3 rd, vec3 c, vec2 h, float s){ float k = dot(rd, c); if (k <= 0.) return 0.; vec3 u = normalize(cross(vec3(0,1,0), c)), v = cross(c, u); vec2 q = abs(vec2(dot(rd,u), dot(rd,v))/k), d = smoothstep(h+s, h-s, q); return d.x*d.y; }
    vec3 skyColor(vec3 rd, float life, float detail){ vec3 c = mix(vec3(.012,.013,.017), vec3(.05,.056,.075), exp(-max(rd.y, 0.)*4.)); if (detail > .5) return c;
      c += vec3(1.,.95,.88)*7.*lamp(rd, normalize(vec3(-.75,.45,-.55)), vec2(.42,.75), .06); c += vec3(.55,.72,1.)*8.*lamp(rd, normalize(vec3(.95,.30,.35)), vec2(.10,1.1), .03); c += vec3(1.,.93,.85)*2.4*lamp(rd, normalize(vec3(.1,1.,.15)), vec2(.7,.5), .15); c += vec3(.6,.75,1.)*5.*lamp(rd, normalize(vec3(-.6,.25,.85)), vec2(.10,.9), .03); return c; }`,
  build({ world }) {
    const act = { st: null, o: {} }; let t = 0;
    return { act(st, o = {}) { act.st = st; act.o = o; t = 0; if (o.yaw !== undefined) act.yaw = o.yaw; else act.yaw ??= 0; if (st === 'call') G.uCall.value.set(0, 1.2, 0, 0); },
      update(dt) { if (!act.st) return; const { player, pilgrim } = window.RB, o = act.o, v = o.v || 0; t += dt; player.frozen = true; act.yaw += (o.turn || 0) * dt; const up = !!o.y || ['air', 'jump', 'glide', 'dive', 'fall', 'flap'].includes(act.st); player.yaw = act.yaw; player.vel.set(-Math.sin(act.yaw) * v, (o.vy || 0) + (o.g ? -18 * t : 0), -Math.cos(act.yaw) * v); player.pos.set(0, o.y || 0, 0); player.grounded = !up; player.state = act.st; player.stateTime = t; player.speed = v; player.energy = o.energy ?? 1; pilgrim.tread = true; },
      dispose() { if (window.RB) { window.RB.pilgrim.tread = false; window.RB.player.frozen = false; } } };
  },
};
