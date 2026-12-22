// Waves that froze as they broke. You run up their backs and leap from the lip; light lives in the thin glass of the crest.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../../core/surface.js';
const C = [[-3.1, 0], [-2.2, .16], [-1.35, .46], [-.62, .82], [-.02, 1.0], [.46, .955], [.80, .76], [.90, .545], [.80, .60], [.60, .74], [.34, .73], [.12, .52], [.02, .28], [.14, .10], [.46, .02], [.8, 0]];
const spline = t => { const n = C.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), f = x - i, p = k => C[Math.min(n, Math.max(0, k))], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2), q = k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f); return [q(0), q(1)]; };
const hash = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); }, noise = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
export function waveGeometry({ nu = 120, nt = 64, length = 34, height = 9, seed = 1, claw = 1 } = {}) {
  const pos = [], uv = [], idx = []; for (let j = 0; j <= nt; j++) for (let i = 0; i <= nu; i++) { const s = i / nu * 2 - 1, t = j / nt; const env = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.4)), .85), crown = (.80 + .28 * noise(s * 2.4 + seed * 7)) * env; const [u, y] = spline(t); const tip = Math.exp(-(((t - .47) / .10) ** 2)); // how close to the lip
    const f = Math.pow(noise(s * length * .42 + seed * 31), 2.0) * 1.9 - .35 + .8 * Math.pow(noise(s * length * 1.05 + seed), 2), rip = (noise(s * length * .9 + t * 2.2 + seed * 3) - .5) * .05 * (1 - tip); const h = height * crown, sweep = -.9 * s * s * height * .55; const curl = Math.min(1, .25 + env * 1.05); // the ends have not broken yet
    const ux = u < 0 ? u : u * curl, k = claw * tip * f * env; pos.push(s * length * .5, (y + rip - k * .22) * h, (ux * height * (.55 + .45 * env) + k * .30 * height) + sweep); uv.push(s * length * .5, t); }
  for (let j = 0; j < nt; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export class FrozenWaves {
  /** list of [x, z, yaw, height, length, seed]; yaw = the way the wave travels */
  constructor({ scene, world, list }) {
    this.surf = makeSurface({ name: 'frozen-wave', doubleSided: true, vertex: 'vC = vec4(position, 0.);', surface: /* glsl */`
      float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, t = vUV.y; vec2 q = vec2(vUV.x, t*26.); float w = gnoise(vec2(q.x*.35, t*3.))*1.3; float str = q.x*2.1+w*2.+gnoise(vec2(q.x*.9, t*7.))*.6; float pw = max(fwidth(str), 1e-3), ln = abs(fract(str)-.5); // the lines an engraver would cut along the flow
      float grp = smoothstep(.35, .62, vnoise(vec2(str*.23, t*2.)))*.85+.15; float line = grp*smoothstep(.030+pw*.8, .008, .5-ln)*saturate(.10/pw+.1)*smoothstep(.02,.12,t)*smoothstep(.99,.88,t); float groove = smoothstep(.22, .0, .5-ln); vec3 T = normalize(dFdx(vWP)*dFdy(str)-dFdy(vWP)*dFdx(str)+1e-6); s.N = normalize(s.N+T*sign(fract(str)-.5)*groove*.10*saturate(.3/pw));
      s.albedo = vec3(.006,.008,.012); s.rough = .055+.05*vnoise(vWP*1.4); s.model = M_CLEARCOAT; s.param = .12; float thin = exp(-sq((t-.47)/.085)); // the lip is thin: light shines through it
      float NV = saturate(dot(s.N, V)); float veil = fbm(vec3(q.x*.22, t*5., vWP.y*.12)+w*.4, 4)+.5, fr2 = pow(1.-NV, 2.); vec3 deep = mix(vec3(.004,.030,.085), vec3(.02,.30,.38), thin*veil)+vec3(.10,.55,.52)*sq(thin)*fr2; float flow = pow(.5+.5*sin(t*30.-uTime*1.4+str*.7), 6.); s.emissive = deep*(.02+al*(.10+.85*thin*veil*veil)+al*.35*fr2+3.*fr*thin)+vec3(1.,.55,.17)*line*(.010+.05*thin+(.35+1.6*flow)*al+4.*fr); s.albedo = mix(s.albedo, vec3(1.,.70,.31), line*.55); s.metal = line*.55;` });
    const cache = {}; for (const [x, z, yaw, h, len, seed] of list) { const key = seed; const g = cache[key] ||= waveGeometry({ seed, length: len, height: h, nu: Math.round(56 + len * 1.6), nt: 60 }), px = cache[key + 'p'] ||= waveGeometry({ seed, length: len, height: h, nu: 26, nt: 30, claw: 0 }); const m = surfaceMesh(g, this.surf, { mirror: true }); m.position.set(x, -.05, z); m.rotation.y = yaw; scene.add(m); world.solids.add(m, { albedo: [.01, .012, .018], emissive: [.02, .10, .12], rough: .08 }, { proxy: px }); }
  }
  dispose() { this.surf.dispose(); }
}
