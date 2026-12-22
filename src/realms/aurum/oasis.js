// The oasis of glass: where lightning kept striking the same hollow, the sand fused into trees. A turquoise pool lies between them.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../../core/surface.js';
import { growTree } from '../parts/grow.js';
import { BUMP } from '../parts/shapes.js';
export class Oasis {
  constructor({ scene, world, engine, center }) {
    this.surf = makeSurface({ name: 'fulgurite', attributes: 'in float aBend;', vertex: 'vC = vec4(position, aBend);', fragmentPars: BUMP, surface: /* glsl */`
      float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow; vec3 q = vC.xyz; float n = fbm(q*1.7, 4), bl = fbm(q*6., 3); s.N = bumpN(s.N, vWP, (n*.10+bl*.03)*saturate(.05/length(fwidth(q))));
      float w = saturate(vC.w*.8+n*.5); vec3 body = mix(vec3(.11,.062,.026), vec3(.20,.30,.27), w); s.albedo = body; s.rough = .07+.22*smoothstep(.1,.5,bl); s.model = M_CLEARCOAT; s.param = .35*w; float crust = smoothstep(.20,.42,n+.30*(1.-w)); s.albedo = mix(s.albedo, vec3(.50,.35,.21)*mix(.55,1.,al), crust*.75); s.rough = mix(s.rough, .85, crust*.8);
      float NV = saturate(dot(s.N, V)), bolt = exp(-sq((fract(length(q)*.045-uTime*.31+hash12(floor(vWP.xz/30.)))-.5)*13.)), core = pow(NV, 3.); s.emissive = mix(vec3(1.,.42,.10), vec3(.10,.85,.88), w)*(1.-crust)*(core*(.02+al*(.22+1.9*bolt))+pow(1.-NV, 3.)*.35*al)+vec3(1.,.6,.25)*fr*3.*core; s.ao = mix(.6,1.,w);` });
    const G = [3, 8, 14].map((seed, i) => growTree({ seed, height: [15, 11, 19][i], radius: [.62, .44, .8][i], sides: 9, forks: 6, spread: 1.05, droop: -.05, zig: .85, thin: .02 }).geometry); let k = 0; const low = engine.quality.id === 'low' ? 16 : 34;
    for (let i = 0; i < low; i++) { const a = i * 2.39996, r = 52 + 88 * Math.sqrt(i / low) + 9 * Math.sin(i * 5.1), x = center.x + Math.cos(a) * r, z = center.z + Math.sin(a) * r; if (Math.abs(Math.atan2(Math.sin(a - 1.57), Math.cos(a - 1.57))) < .38) continue; const g = G[k++ % 3], m = surfaceMesh(g, this.surf, { mirror: true }); m.scale.setScalar((.8 + 1.0 * ((i * .618) % 1)) * (r < 95 ? 1.35 : .8)); m.position.set(x, world.groundAt(x, z) - .5, z); m.rotation.y = i * 1.9; scene.add(m); if (m.scale.x > 1.1) world.solids.add(m, { albedo: [.3, .26, .18], emissive: [.05, .12, .1], rough: .2 }); }
  }
  dispose() { this.surf.dispose(); }
}
