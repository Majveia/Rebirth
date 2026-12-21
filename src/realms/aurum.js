// AURUM · Dunes of the Buried Kings (base sketch — owned by the Aurum builder)
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { SKY_LIB } from '../glsl/sky.js';

export default {
  id: 'aurum', name: 'AURUM', title: 'Dunes of the Buried Kings', spawn: [0, 0, 0], yaw: 0, walkWater: false,
  land: {
    size: 4096, res: 1024, spacing: .3,
    glsl: /* glsl */`
      float dune(vec2 p, float cells, float sharp){ vec2 w = vec2(pn(p, 5.), pn(p+300., 5.))*uSize/cells*.55; float x = (p.x+w.x+p.y*0.)/uSize*cells; float amp = .55+.45*pn(p+w, 9.); float f = fract(x); float s = f < .72 ? smoothstep(0., .72, f) : 1.-smoothstep(.72, 1., f); s = pow(s, sharp); return s*amp; }
      float landHeight(vec2 p){ float h = 26.*pfbm(p, 3., 3); h += 34.*dune(p, 14., 1.25); h += 7.*dune(p.yx*vec2(1.,1.)+700., 46., 1.1); return h; }`,
    detail: /* glsl */`float landDetail(vec2 p, vec3 n, float dist){ return 0.; }`,
    surface: /* glsl */`
      float n1 = textureLod(tNoise2, vWP.xz*.011, 0.).x; vec3 a = mix(vec3(.52,.30,.135), vec3(.66,.42,.21), n1); s.albedo = a*mix(.55, 1., lifeAt(vWP)); s.rough = .72; s.model = M_SAND; s.param = 1.;
      float fade = exp(-dist*.028); vec2 q = vWP.xz; float wv = pn2(q*.35)*2.2; float r = q.x*3.4 + wv*3. + pn2(q*1.7)*.7; float k = cos(r)*.5; float steep = smoothstep(.03,.0,abs(slope-.0)); vec2 g = vec2(1.,.12)*k*.34*fade*(1.-smoothstep(.12,.3,slope)); s.N = normalize(LN + vec3(-g.x, 0., -g.y));`,
    surfacePars: /* glsl */`float pn2(vec2 p){ return gnoise(p); }`,
  },
  look: l => ({ sunDir: [-.62, .20 + .1 * l, -.58], sunColor: [2.9 + l * 2.4, 1.75 + l * 1.75, .85 + l * 1.15], ambient: [1, 1, 1], fogColor: [1, 1, 1], fog: [.00045, .018, 0, .97], fogSun: [.9, .8, .6, .78], mist: [.0011, .03, 0, .7], shaft: [1, 1, 1, 420], wind: [.8, .5, .9], ember: [1, .56, .2, 1.2], grade: { exposure: .92, autoMin: .6, autoMax: 1.4, bloom: .06, vignette: .22 } }),
  skyGLSL: `${SKY_LIB}
    vec3 skyColor(vec3 rd, float life, float detail){ float y = max(rd.y, 0.); float mu = saturate(dot(rd, uSunDir)); vec3 zen = mix(vec3(.05,.07,.13), vec3(.07,.17,.42), life), hor = mix(vec3(.52,.27,.14), vec3(1.25,.60,.34), life); vec3 c = mix(hor, zen, 1.-exp(-y*4.2)); c += hor*vec3(1.,.72,.42)*pow(mu, 6.)*.9*exp(-y*2.) + vec3(1.,.55,.25)*pow(mu, 60.)*1.6; c += sunDisc(rd, uSunDir, .99985)*vec3(60.,38.,18.)*step(.5, detail); if (detail > .5) c += stars(rd, 1.)*smoothstep(.15,.7,y)*.35; if (rd.y < 0.) c = mix(c, vec3(.30,.17,.08)*(.4+life*.6), smoothstep(0., -.12, rd.y)); return c; }`,
  build({ scene, world }) {
    const stone = makeSurface({ name: 'aurum-stone', surface: 'float n = fbm(vWP*.35, 5); s.albedo = mix(vec3(.20,.13,.085), vec3(.33,.22,.14), n*.5+.5); s.rough = .82; vec2 e = voroEdge(vUV*vec2(9., 14.)); float g = smoothstep(.03, .0, e.x); s.metal = g; s.albedo = mix(s.albedo, vec3(1.,.72,.34), g); s.emissive = vec3(1.,.5,.13)*g*(.05+2.5*lifeAt(vWP));' });
    const put = (g, x, dy, z, ry = 0, rz = 0) => { const m = surfaceMesh(g, stone); m.position.set(x, world.groundAt(x, z) + dy, z); m.rotation.set(0, ry, rz); scene.add(m); world.solids.add(m, { albedo: [.28, .18, .11] }); };
    put(new THREE.CylinderGeometry(7, 9, 90, 40, 24), -40, 30, -120, 0, .12); put(new THREE.CylinderGeometry(7, 9, 70, 40, 24), 45, 12, -170, 0, -.3); put(new THREE.SphereGeometry(34, 96, 64), 10, 4, -330); put(new THREE.TorusGeometry(120, 7, 32, 200), 0, 30, -620, .3);
    return { update() {}, dispose() { stone.dispose(); } };
  },
};
