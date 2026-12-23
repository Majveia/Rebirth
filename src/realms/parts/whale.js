// The night whale. A piece of the night that got loose: a hundred metres of dark water with stars in it, swimming through somebody's morning.
// It goes where it likes. In front of its nose it lays a road, two metres at a time, never turning tighter than its body can; the body bends along that road, and behind it hangs the dust of the stars it lost.
// Sing, and it comes. Stand on its back, and it goes where you look. Where the ground is black glass it may swim below: then it exists only in the mirror, until the day it breaks through.
import * as THREE from 'three';
import { makeSurface, surfaceMesh, makeFX } from '../../core/surface.js';
import { rng } from '../../kit/geo.js';
import { BUMP, SEAM } from './shapes.js';
import { G, F } from '../../core/globals.js';
import { Swimmer, ROAD as ROADS, LOOP, clamp, f } from './swimmer.js';

const { max, min, hypot, exp, sin, cos, abs, sqrt, PI, acos, atan2 } = Math;
/** the body in body lengths, nose 0 to tail 1: [s, height above the axis, depth below it, half width] */
const BODY = [[0, .004, .006, .006], [.012, .013, .017, .020], [.04, .023, .034, .039], [.08, .033, .053, .058], [.14, .046, .074, .077], [.21, .060, .092, .091], [.29, .069, .101, .098], [.38, .072, .097, .098], [.48, .069, .083, .089], [.58, .060, .064, .073], [.68, .048, .047, .054], [.77, .037, .034, .036], [.85, .028, .026, .022], [.92, .021, .020, .013], [.97, .014, .013, .010], [1.0, .004, .004, .004]];
export const body = s => { let i = 0; while (i < BODY.length - 2 && BODY[i + 1][0] < s) i++; const P = k => BODY[Math.min(BODY.length - 1, Math.max(0, k))], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), t = Math.min(1, Math.max(0, (s - b[0]) / (c[0] - b[0]))); return [1, 2, 3].map(k => { const m1 = (c[k] - a[k]) / Math.max(c[0] - a[0], 1e-4) * (c[0] - b[0]), m2 = (d[k] - b[k]) / Math.max(d[0] - b[0], 1e-4) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t; return Math.max(.001, (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m2); }); };

/** skin first, then two long arms and the fluke. position = (s, y, z) in body lengths, uv = (angle or chord, s), aW = (how far out on an arm, part: 0 body 1 arm 2 fluke) */
function shape() {
  const P = [], U = [], W = [], I = []; const grid = (nu, nv, at) => { const o = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, u, w] = at(i / nu, j / nv); P.push(...p); U.push(...u); W.push(...w); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } };
  grid(48, 84, (u, v) => { const s = v < .2 ? v * v * 2.2 + v * .06 : .1 + (v - .2) * 1.125, [t, d, w] = body(s), a = u * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), k = Math.abs(q) ** .92 * Math.sign(q), fin = .026 * Math.max(0, 1 - ((s - .665) / .052) ** 2) ** 1.2 * Math.max(0, q) ** 40 * (s < .665 ? 1 : 1), y = (q > 0 ? t : d) * k + fin; return [[s + fin * 1.1, y - .012 * Math.sin(Math.min(1, s / .5) * Math.PI), w * Math.abs(c) ** .94 * Math.sign(c)], [u, s], [0, 0]]; });
  for (const z of [1, -1]) { // arms: a third of the body, knobbed in front
    grid(20, 30, (u, v) => { const t = v * .999, a = u * Math.PI * 2 * z, c0 = .066 * (1 - .30 * t) * (1 - t ** 7) ** .5 + .002, knob = .0045 * Math.abs(Math.sin(t * 19)) * (1 - t), le = .235 + .20 * t + .055 * t * t - knob, x = (1 - Math.cos(a)) / 2, th = (.0125 * (1 - t * .8)) * Math.sin(a) * (1 - x) ** .45; return [[le + (c0 + knob) * x, -.040 - .115 * t + th - .02 * t * t, z * (.066 + .262 * t - .035 * t * t)], [x, t], [t + .001, 1]]; });
    grid(18, 22, (u, v) => { const t = v * .999, a = u * Math.PI * 2 * z, le = .945 + .092 * t ** 1.3, te = 1.012 + .040 * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) + .052 * t ** 2.4 - .012 * Math.max(0, 1 - t * 9), c0 = Math.max(te - le, .001) * (1 - t ** 9), x = (1 - Math.cos(a)) / 2, th = .0085 * (1 - t * .85) * Math.sin(a) * (1 - x) ** .4; return [[le + c0 * x, th + .010 * t * t, z * (.004 + .168 * t)], [x, t], [t + .001, 2]]; });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i <= 84; i++) { const a = i * 49, b = a + 48, n = [0, 1, 2].map(k => N.array[a * 3 + k] + N.array[b * 3 + k]), l = Math.hypot(...n) || 1; for (const q of [a, b]) for (let k = 0; k < 3; k++) N.array[q * 3 + k] = n[k] / l; } // close the seam of the skin
  for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; // s runs from nose to tail, the world the other way: what the winding calls inside is outside
  return g;
}

export const ROAD = ROADS + /* glsl */`
  float stroke(float s, float ph){ return .038*pow(max(s, 0.), 1.7)*sin(TAU*(ph-s*.92))+.006*sin(TAU*(ph-.15)); }
  vec3 swim(vec3 l, vec2 w, float u0, float ph, out mat3 M){ vec3 c; M = stance(u0-l.x*uWhale.z, c); if (w.y > .5 && w.y < 1.5){ float k = w.x*w.x*(1.4-.4*w.x); l.y += (.070*sin(TAU*(ph*.5+.1-w.x*.10))+.018)*k; l.x += .030*k*cos(TAU*(ph*.5-.05)); l.z *= 1.-.05*k; } l.y += stroke(l.x, ph); return c+M*vec3(0., l.y, l.z)*uWhale.z; }`;

export class Whale extends Swimmer {
  /** pearl: a living stone instead of a night · glass: it may swim below the black mirror. Everything else as for any swimmer */
  constructor(o) {
    super(o); const { scene, fx, engine, world, glass = false, pearl = false } = o, { u, size } = this;
    this.surf = makeSurface({ name: 'whale' + (pearl ? '-pearl' : '') + (glass ? '-glass' : ''), attributes: 'in vec2 aW;', varyings: 'vec3 vL; vec3 vT; vec3 vR; vec2 vW; float vF', uniforms: u, defines: { ...(pearl ? { PEARL: 1 } : {}), ...(glass ? { GLASS: 1 } : {}) }, vertexPars: ROAD, vertex: /* glsl */`mat3 M, M2; vec3 l = position; P = swim(l, aW, uWhale.x, uWhale.w, M); N = normalize(M*vec3(-normal.x, normal.y, normal.z)); vL = vec3(-l.x, l.y, l.z); vT = M[0]; vR = M[2]; vW = aW;
      #ifdef SHADOW_PASS
      PP = P;
      #else
      PP = swim(l, aW, uWhale.y, uWhale.w-uBeatW, M2);
      #endif
      vF = 1.;
      #ifdef GLASS
      if (step(.5, uMirrorPass) > 0.){ float d = P.y-uWaterY, d2 = PP.y-uWaterY; if (d < 0.){ P.y = uWaterY-d; N.y = -N.y; vT.y = -vT.y; vR.y = -vR.y; vF = -1.; } PP.y = uWaterY+abs(d2); } else if (uSunk > .5) P = PP = vec3(0., -1e5, 0.);
      #endif`, fragmentPars: BUMP + SEAM + `uniform float uSong, uGlow, uWake; uniform vec3 uHue, uHue2; uniform vec4 uWhale;
      float passing(vec3 p){ float f = 0., e = waveEdge(p); for (int i = 0; i < 8; i++){ vec4 w = uWaves[i]; if (w.w > 0.){ float d = w.w-distance(p.xz, w.xz)-e, k = 1.6+min(w.w, 400.)*.012; f = max(f, (d > 0. ? exp(-d/(k*4.)) : exp(d/k))*exp(-abs(p.y-w.y)/(5.+w.w*.4))); } } return f*uWaveGlow; } // a ripple stays on the water, a great wave reaches the sky`, surface: /* glsl */`
        #ifdef GLASS
        if (vWP.y < uWaterY-.03) discard; // what is under the glass belongs to the mirror
        #endif
        float al = lifeAt(vWP), fr = passing(vWP), NV = saturate(dot(s.N, V)), px = max(length(fwidth(vL)), 1e-5), body = 1.-step(.5, vW.y), S = body > .5 ? vUV.y : .28+vUV.y*.3, a = vUV.x*TAU, wa = a-PI*.5-TAU*floor((a+PI*.5)/TAU); vec3 H = uHue, H2 = uHue2;
        vec3 rd = vec3(-dot(V, vT), -dot(V, cross(vR, vT))*vF, -dot(V, vR)); float song = uSong*exp(-sq((S-fract(uTime*.21)*1.7+.3)*7.))+.25*uAudio.y*exp(-sq((S-fract(uTime*.13)*1.6+.25)*5.));
        float n = fbm(vL*7.+3., 4)+.5, belly = smoothstep(-.10, -.55, sin(a))*body, gr = abs(fract(a*7.2)-.5), groove = belly*smoothstep(.50, .44, S)*smoothstep(.05, .14, S)*smoothstep(.42-px*60., .5, gr)*saturate(1.6-px*260.);
        #ifdef PEARL
        al = max(al, uWake); vec3 q3 = vL*uWhale.z; float pm = px*uWhale.z, n1 = fbm(q3*.045+2., 4), n2 = fbm(q3*.21+7., 4), n3 = fbm(q3*1.3, 3), dn = saturate(.35/pm)*smoothstep(.02, .40, NV), h_ = 0.;
        vec2 cp = body > .5 ? vec2(wa*1.25+n2*.25, S*8.5+n1*.4) : vL.xz*vec2(9., 10.)+vW.y*3.; vec2 ce = voroEdge(cp); float cr = ce.x*11., gold = lineAA(cr+n3*.05, .05+.10*saturate(n2+.35), pm)*(.35+.65*step(.42, hash12(floor(cp*.37)+3.)));
        float sd_ = cos(a) > 0. ? a : PI-a; sd_ = atan(sin(sd_), cos(sd_)); vec2 em = vec2((S-.205), (sd_+.32)*.090)*uWhale.z; float R_ = .0112*uWhale.z, face = body*smoothstep(R_*4.2, R_*1.7, length(em*vec2(.8, 1.))); gold *= 1.-face; groove *= 1.-face; // around the eye nothing was ever broken
        // a stone that has hung here for a thousand years
        float lay = sin(vL.y*uWhale.z*1.7+n2*5.)*.5+.5; vec3 rock = mix(vec3(.30,.285,.29), vec3(.66,.62,.58), saturate(.48+n1*.9+n2*.6)); rock *= .84+.2*lay; rock *= 1.-.42*smoothstep(.02, .30, fbm(vec3(q3.x*.9, q3.y*.07, q3.z*.9), 4)+n3*.16)*saturate(1.-s.N.y);
        // and what it was before: mother-of-pearl, slate on the back, cream below
        float dorsal = body > .5 ? smoothstep(-.35, .75, sin(a)+n2*.5) : .45; vec3 nac = mix(vec3(.93,.86,.79), vec3(.36,.385,.49), dorsal*.82)*(.90+.26*n2+.12*n3)*mix(vec3(1.), vec3(1.06,.93,1.0), smoothstep(-.1, .3, n1)), pits = vec3(0); { vec3 w = worley(cp*vec2(9., 6.)); float on = smoothstep(.10, .30, n1+.12)*body; float d_ = w.x; h_ += on*.07*smoothstep(.42, .20, d_)*(1.-smoothstep(.16, .06, d_)); nac = mix(nac, nac*vec3(1.10,1.04,.98), on*smoothstep(.45, .1, d_)); }
        float gro = n1*9.+n2*2.2+S*7., step_ = fract(gro), ledge_ = smoothstep(.0, .10, step_)*smoothstep(1., .55, step_), fine = saturate(.12/pm); nac *= 1.-.10*(1.-ledge_)*al; nac *= .965+.07*hash12(vec2(floor(gro), 3.));
        h_ += ledge_*.045*al+n2*.16+n3*.035+(1.-al)*(lay*.07+n3*.05)+gold*(.07+.05*n3)-smoothstep(.60, .10, cr)*.13*(1.-face)-groove*.34;
        float moss = body*smoothstep(.60, .84, s.N.y+n2*.55+n3*.12)*smoothstep(.10, .17, S)*smoothstep(.80, .64, S);
        s.albedo = mix(rock, nac, al); s.albedo *= 1.-.55*groove-.3*smoothstep(.5, .1, cr)*(1.-gold); s.rough = mix(.80, .20+.16*saturate(n2+.5), al); s.model = al > .5 ? M_CLEARCOAT : M_LIT; s.param = saturate(.40+.22*n1+.10*n2+.10*(hash12(vec2(floor(gro), 7.))-.5)); s.param2 = .04+.10*smoothstep(.0, .3, n1); s.ao = 1.-.5*groove; s.emissive = nac*(.02+.05*pow5(1.-NV))*al;
        vec3 dead = mix(vec3(.17,.18,.15), vec3(.31,.30,.24), n3+.5), live = mix(vec3(.05,.17,.09), vec3(.24,.36,.15), saturate(.5+n3+n2)); live = mix(live, vec3(.80,.30,.24), smoothstep(.16, .32, fbm(q3.xz*.5+3., 4)+n3*.25)*.8); live = mix(live, vec3(.95,.86,.72), smoothstep(.24, .34, fbm(q3.xz*.9+31., 3)+n3*.2)*.8);
        h_ = mix(h_, h_*.3+n3*.16+.25, moss); s.albedo = mix(s.albedo, mix(dead, live, al), moss); s.rough = mix(s.rough, .93, moss); if (moss > .5){ s.model = M_FOLIAGE; s.param = .3*al; }
        gold *= 1.-moss; s.N = bumpN(s.N, vWP, h_*dn); s.albedo = mix(s.albedo, vec3(1.,.72,.33), gold); s.metal = gold; s.rough = mix(s.rough, .22, gold); if (gold > .5) s.model = M_LIT;
        s.emissive += H2*(gold*(.03+al*(.16+1.1*pow(.5+.5*sin(S*9.-uTime*.8), 6.))+4.*song+3.*fr)+groove*(1.6*song+.06*al)+fr*(.05+1.1*pow5(1.-NV)))+H*pow5(1.-NV)*.10*al;
        #else
        // looking in: four sheets of stars, one behind the other, and the mist they were made from
        vec3 st = vec3(0); float slant = 1./max(NV, .30), crowd = smoothstep(-.22, .30, fbm(vL*vec3(6., 11., 11.)+9., 3));
        for (int i = 0; i < 4; i++){ float fi = float(i), F = 38.+15.*fi; vec3 q = vL+rd*(.006+.022*fi)*slant, c = q*F+fi*17., id = floor(c), g = fract(c)-.5, h = hash33(id); vec3 o_ = g-(h-.5)*.40; float d = length(o_-rd*dot(o_, rd)), w = max(.012+.034*h.x*h.x*h.x, px*F*.75), k = step(mix(.90, .50, crowd), h.y)*(exp(-sq(d/w))+.06*exp(-d/w*.6))*min(sq(.05/w), 6.)*smoothstep(.5, .34, max3(abs(g))); st += mix(vec3(.72,.85,1.), mix(H, H2, h.z), .45)*k*(.28+4.2*pow(h.x, 6.))*(.75+.25*sin(uTime*(1.+2.*h.z)+h.x*40.))*(1.-.13*fi); }
        vec3 q = vL+rd*.05*slant; float m = fbm(q*9.+vec3(uTime*.02,0.,0.), 4)+.5, m2 = fbm(q*21.+m*2., 3)+.5; vec3 mist = mix(H*vec3(.55,.40,.95), H2*vec3(1.,.75,.8), smoothstep(.50, .78, m2))*sq(smoothstep(.46, .90, m))*(.10+.55*smoothstep(.35, .0, abs(vL.y+.004)*9.));
        vec2 ce = voroEdge(vec2(wa*2.3, S*17.)+body*3.); float vein = smoothstep(.030+px*8., .004, ce.x)*body*saturate(1.3-px*150.), line = vein*(.05+2.2*song);
        // not lit like a thing, for it is not one: only a wet gleam on its back tells you it is there
        vec3 Hv = normalize(uSunDir+V); s.model = M_UNLIT; s.param = .82; s.albedo = vec3(0.); s.emissive = uSunColor*(pow(saturate(dot(s.N, Hv)), 70.)*.10+.010*saturate(dot(s.N, uSunDir)+.2)*(.3+n))+vec3(.0016,.0022,.0085)*(1.+1.5*saturate(s.N.y))+(st*8.+mist*.80)*(.25+.75*al)+H*(line+groove*(.05+1.2*song))+mix(H, vec3(1.), .25)*(pow(1.-NV, 9.)*(.05+.13*al)+pow5(1.-NV)*.55*song)+mix(H2, vec3(1.,.9,.75), .35*fr)*fr*(vein*2.6+groove*1.4+mist*1.1+.02+.5*pow5(1.-NV));
        #endif
        // the eye, and the line of the mouth that runs to it
        if (body > .5){ float side = cos(a) > 0. ? a : PI-a; side = atan(sin(side), cos(side)); vec2 e = vec2((S-.205)*1.0, (side+.32)*.090); float mo = side+.10+.24*sq(S/.205)+.03*sin(S*38.);
          #ifdef PEARL
          float op_ = smoothstep(.16, .56, uWake)*(1.-exp(-sq((fract(uTime*.071+.2)-.5)*70.))), tilt = em.x*.16, ex = em.x/(R_*1.5), hh = mix(.03, .58, op_), up2 = em.y-tilt+.06*R_+(1.-op_)*.30*R_*(1.-min(ex*ex, 1.3)), lid = (up2 > 0. ? up2/(R_*hh*1.12) : -up2/(R_*hh*.88))-(1.-ex*ex), lm = lid*R_*hh, ball = smoothstep(pm*.7, -pm*.7, lm)*step(abs(ex), 1.);
          // lids, and the folds of a hundred years of looking
          float o_ = max(abs(ex)-.8, 0.)*R_*1.5, dl = max(max(lm, 0.), length(vec2(o_, up2))*.6), k_ = dl/R_+n2*.22+n3*.06, folds = exp(-sq((k_-.20)/.085))-.8*exp(-sq((k_-.40)/.05))+.55*exp(-sq((k_-.56)/.07))-.6*exp(-sq((k_-.76)/.05))+.35*exp(-sq((k_-.95)/.09))-.35*exp(-sq((k_-1.2)/.07)); folds *= smoothstep(2.6, .7, abs(ex))*(up2 > 0. ? 1. : .8)*face;
          s.N = bumpN(s.N, vWP, (folds*.085+.42*(1.-op_)*exp(-1.4*(ex*ex+sq((em.y-tilt)/R_))))*R_*saturate(.12*R_/pm)*(1.-ball)); /* closed, it is a ball under a blanket */ s.albedo *= mix(vec3(1.), vec3(.60,.54,.56), .75*face*exp(-dl/R_*1.4)*(1.-ball)); s.albedo *= 1.-.62*(1.-ball)*exp(-sq(lm/(R_*.07)))*step(abs(ex), 1.25); s.ao *= 1.-.45*saturate(-folds)*(1.-ball);
          vec2 g_ = vec2(em.x*.86, up2-.03*R_); float r = length(g_), th = atan(g_.y, g_.x), iris = smoothstep(R_*.55, R_*.50, r), pup = smoothstep(1., .86, length(g_/(R_*vec2(.27, .165)))), q_ = r/R_, wv = vnoise(vec2(th*3.+7., q_*5.))*1.4, fib = mix(.30, 1.15, sq(vnoise(vec2(th*11.+wv*2., q_*2.2+3.))))*mix(.72, 1.2, vnoise(vec2(th*31.+wv*5., q_*4.))); fib *= 1.+.9*exp(-sq((q_-.30-.03*wv)/.05)); float limb = smoothstep(.30, .53, q_), cat = exp(-sq(length((g_-R_*vec2(-.17, .20))*vec2(1., 1.25))/(R_*.085)))+.35*exp(-sq(length((g_-R_*vec2(.24, -.19))*vec2(1., 1.4))/(R_*.06)));
          vec3 ic = mix(H2*vec3(1.,.72,.42), vec3(.16,.20,.34), limb)*fib*iris*(1.-pup); s.albedo = mix(s.albedo, vec3(.006,.005,.008)+ic*.30, ball); s.metal *= 1.-ball; s.rough = mix(s.rough, .06, ball); vec3 bN = normalize(s.N+(vR*sign(dot(vR, s.N))*0.+vT*(-em.x/R_)*.55+cross(vR, vT)*(up2/R_)*.55)); if (ball > .5){ s.N = bN; s.model = M_LIT; s.ao = mix(.35, 1., smoothstep(.0, -.55, lid)); }
          s.emissive = mix(s.emissive, (ic*(.35+1.5*song+2.5*fr)+vec3(1.,.95,.88)*1.6*cat*smoothstep(.1, -.25, lid))*op_, ball); // somebody is looking back
          float ml = exp(-sq(mo*.09*uWhale.z/(.10+pm)))*smoothstep(.185, .16, S)*smoothstep(.0, .03, S); s.albedo *= 1.-.65*ml; s.ao *= 1.-.5*ml;
          #else
          float r = length(e); float ring = exp(-sq((r-.0062)/.0012))+exp(-sq(r/.0028))*1.6; s.emissive += H2*ring*(.6+1.5*song); s.emissive += H*exp(-sq(mo*.09/(.0011+px*.7)))*smoothstep(.20, .16, S)*smoothstep(.0, .03, S)*.35;
          #endif
        }
        s.emissive += mix(H, vec3(1.), .3)*exp(-abs(vWP.y-uWaterY)*2.2)*step(uWaterY-.2, vWP.y)*.7;
        #ifdef GLASS
        if (vF < 0.){ float deep = vWP.y-uWaterY; s.emissive = (s.emissive*1.25+mix(H, vec3(1.), .2)*(pow(1.-NV, 5.)*.16+line*.08))*exp(-deep*.016); } // seen through the glass: farther down, fainter
        #endif
        s.emissive *= uGlow;` });
    if (glass) this.surf.mirrorMaterial.side = THREE.DoubleSide; // half of it is folded over
    this.mesh = surfaceMesh(shape(), this.surf, { shadow: true, cull: false, dynamic: true, name: 'whale' }); scene.add(this.mesh);
    // the dust it leaves: every grain waits where the tail passed, and slowly forgets the place
    const n = Math.round(14 * size * (engine.quality.particles || 1)), R = rng(77), A = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) A[i] = R(); const q = new THREE.PlaneGeometry(2, 2), g = this.dg = new THREE.InstancedBufferGeometry(); g.index = q.index; for (const k in q.attributes) g.setAttribute(k, q.attributes[k]); g.setAttribute('iD', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    this.dust = makeFX({ name: 'whale-dust', uniforms: u, attributes: 'in vec4 iD;', varyings: 'vec2 vQ; float vA; float vK', fragmentPars: 'uniform vec3 uHue, uHue2;', vertexPars: `${ROAD} uniform float uGlow;`, vertex: /* glsl */`float D = min(uWhale.z*4.4, ${f(LOOP - 330)}), o_ = iD.x*D, u0 = floor((uWhale.x-o_)/D)*D+o_, back = (uWhale.x-u0)/uWhale.z; float k = smoothstep(.25+.5*iD.y, .55+.5*iD.y, back)*smoothstep(4.4, 1.6, back); vec3 c; mat3 M = stance(u0, c); float an = iD.y*TAU, rr = uWhale.z*(.030+.075*iD.z+.022*back*iD.w); c += M*vec3(0., sin(an)*rr, cos(an)*rr*1.25)+vec3(uWind.x, -.12, uWind.y)*back*1.2+.8*vec3(sin(uTime*.31+iD.w*30.), sin(uTime*.23+iD.z*40.), cos(uTime*.27+iD.y*50.));
      float d = distance(uCam, c), px = d*uProjInfo.y*2.*uRes.w, sz = max(.05+.17*pow(iD.w, 6.), px*.9), tw = .55+.45*sin(uTime*(1.5+3.*iD.z)+iD.w*60.); vA = k*tw*min(1., sq(.10/sz)*3.+.10)*${glass ? '(step(.5, uMirrorPass) > 0. ? 1. : step(uWaterY-.3, c.y))' : 'step(uWaterY-.3, c.y)'}*uGlow*uWake; ${glass ? 'if (step(.5, uMirrorPass) > 0.) c.y = uWaterY+abs(c.y-uWaterY);' : ''} vQ = position.xy; vK = iD.z; P = vA < .004 ? vec3(0., -1e4, 0.) : c+(uCamRight*position.x+uCamUp*position.y)*sz;`,
      fragment: `float r = dot(vQ, vQ); float a = exp(-r*4.5)*(1.-r)*vA; if (a < .002) discard; o = vec4(mix(uHue, uHue2, smoothstep(.55, .75, vK))*a*3.2, 0.);` }); const dm = this.dm = new THREE.Mesh(g, this.dust); dm.frustumCulled = false; dm.name = 'whale-dust'; fx.add(dm);
    void world; this.update(0, 0);
  }
  // ------------------------------------------------------------------ where it goes
  /** a place on its back, s body lengths behind the nose: x forward, y up. sink: metres into the skin */
  seat(s, M, sink = 0) { const S = this.size, L = this.frame(this.head - s * S), { fT: T, fR: R, fQ: Q, fC: C, fa: Y, fb: Z } = this; Y.copy(Q).multiplyScalar(cos(L)).addScaledVector(R, sin(L)); Z.copy(R).multiplyScalar(cos(L)).addScaledVector(Q, -sin(L)); return M.makeBasis(T, Y, Z).setPosition(C.addScaledVector(Y, (body(s)[0] + this.stroke(s, this.ph || 0) - .012 * sin(min(1, s / .5) * PI)) * S - sink)); }
  stroke(s, ph) { return .038 * Math.max(s, 0) ** 1.7 * Math.sin(6.28318 * (ph - s * .92)) + .006 * Math.sin(6.28318 * (ph - .15)); }
  /** its back under (x, z), seen from height y */
  ground(x, z, y) {
    const S = this.size; if (Math.hypot(x - this.pos.x, z - this.pos.z) > S * .75) return null; const a = this.a, b = this.b; let best = 1e9, bs = 0, bl = 0, by = 0, tx = 0, ty = 0, tz = 0;
    for (let i = 0; i < 22; i++) { const s0 = i / 22 * .93, s1 = (i + 1) / 22 * .93; this.at(this.head - s0 * S, a); this.at(this.head - s1 * S, b); const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz || 1, k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / q)), ex = x - a.x - dx * k, ez = z - a.z - dz * k, d = Math.hypot(ex, ez); if (d < best) { best = d; bs = s0 + (s1 - s0) * k; by = a.y + (b.y - a.y) * k; const l = a.distanceTo(b) || 1; tx = -(b.x - a.x) / l; ty = -(b.y - a.y) / l; tz = -(b.z - a.z) / l; } }
    const [t, , w] = body(bs), A = w * S, B = t * S, L = this.frame(this.head - bs * S), e = (x - this.fC.x) * this.fR.x + (z - this.fC.z) * this.fR.z, ac = A * cos(L), bs_ = B * sin(L), H = hypot(ac, bs_), q = abs(e) / H; if (q > .95 || best > max(A, H) * 1.05) return null; const f0 = atan2(bs_, ac), f1 = acos(clamp(e / H, -1, 1)), top = f => B * sin(f) * cos(L) - A * cos(f) * sin(L), y1 = top(f0 + f1), y2 = top(f0 - f1), f = y1 > y2 ? f0 + f1 : f0 - f1, h = max(y1, y2); // a leaning ellipse, seen from above
    const up = sqrt(max(0, 1 - ty * ty)), o = this.out, rise = (this.stroke(bs, this.ph) - this.stroke(bs, this.ph - .02 * this.beat)) / .02 * S * (this.asleep ? 0 : 1), nz = B * cos(f), ny = A * sin(f), nl = hypot(nz, ny) || 1, side = (ny * sin(L) + nz * cos(L)) / nl, over = (ny * cos(L) - nz * sin(L)) / nl; void bl;
    o.y = by + (h + (this.stroke(bs, this.ph) - .012 * sin(min(1, bs / .5) * PI)) * S * cos(L)) / max(up, .5); if (o.y < y - 14) return null; o.normal.set(-tx * ty * over + this.fR.x * side, up * over, -tz * ty * over + this.fR.z * side).normalize(); o.vel.set(tx * this.v, ty * this.v + rise, tz * this.v); if (abs(o.y - y) < 1.2) this.touched = this.t;
    // she carries whoever stands on her: a small roll of the back brings them to the middle, unless they walk off themselves
    const w0 = abs(e) / H; if (w0 > .25 && this.player) { const still = 1 - min(1, this.player.I?.m || 0), c = -Math.sign(e) * (w0 - .25) * (1.5 + 4.5 * still) * (w0 > .6 ? 1.6 : 1); o.vel.x += this.fR.x * c; o.vel.z += this.fR.z * c; }
    return o;
  }
  update(dt, t) {
    this.swim(dt, t); const v = this.u.uWhale.value, fx = F.fx, wy = G.uWaterY.value, wet = wy > -1e3, beats = dt * this.beat * (.55 + .45 * this.v / this.speed) * min(1, this.wake * 2.5); this.ph = (this.ph || 0) + beats; v.w = this.ph; this.u.uBeatW.value = beats;
    if (this.glass) { let top = -1e5; for (let i = 0; i <= 8; i++) top = max(top, this.at(this.head - i / 8 * this.size, this.a).y); this.u.uSunk.value = top + .2 * this.size < wy ? 1 : 0; }
    if (dt > 0 && fx && wet) this.water(dt, fx, wy); if (dt > 0 && fx && this.shake > 0) this.crumble(dt, fx);
    const s = this.u.uSong, near = this.glass && this.pos.y < wy ? .5 : 1, awake = this.world.lifeAt(this.pos.x, this.pos.z) > .5; s.value *= Math.exp(-dt * .28); if (dt > 0 && t > this.next && !this.asleep && (awake || near < 1)) { this.next = t + (awake ? 26 : 34) + 14 * Math.sin(t * 7.1); s.value = 1; this.audio?.play?.('whale', { pos: this.head3, gain: near, deep: near < 1 }); }
  }
  /** it was a stone, and people had built on it */
  stir() { this.shake = 5; this.next = this.t + (this.lead ? 3.4 : 1.1); }
  crumble(dt, fx) { this.shake -= dt; const S = this.size, k = min(1, this.shake / 3), a = this.a, c = [.50, .46, .42]; const from = () => { const s = .03 + .87 * Math.random(), f = PI * (1 + Math.random()), [h, l, w] = body(s), low = Math.random() < .75; this.at(this.head - s * S, a); const z = cos(f) * w * S * 1.02, y = low ? sin(f) * l * S : h * S * .6; a.x -= this.d.z * z; a.z += this.d.x * z; a.y += y; };
    for (let n = fx.owed('crumb' + S, 9 * S * k, dt); n-- > 0;) { from(); const q = .6 + .7 * Math.random(); fx.put(4, a.x, a.y, a.z, this.d.x * this.v + (Math.random() - .5) * 2, -1 - 3 * Math.random(), this.d.z * this.v + (Math.random() - .5) * 2, 2 + 3 * Math.random(), .02 + .16 * Math.random() ** 5, .10, 9.8, c.map(x => x * q), null); }
    for (let n = fx.owed('dust' + S, .42 * S * k, dt); n-- > 0;) { from(); fx.put(3, a.x, a.y - 1, a.z, (Math.random() - .5) * 1.5, -1.6 - 2 * Math.random(), (Math.random() - .5) * 1.5, 3 + 3 * Math.random(), S * (.012 + .03 * Math.random()), .5, .7, [.74, .66, .58], null); } }
  /** where it goes through the surface, the water lets it go only slowly */
  water(dt, fx, wy) {
    const S = this.size, a = this.a, b = this.b, wet = this.head3.y < wy; if (this.under !== undefined && wet !== this.under) { const land = this.world.terrain ? this.world.terrain.heightAt(this.head3.x, this.head3.z) : -1e4; if (land < wy) { const k = min(1.4, .35 + abs(this.d.y) * 1.6) * this.v / this.speed; fx.burst('breach', { pos: { x: this.head3.x, y: wy, z: this.head3.z }, dir: this.W.copy(this.d).multiplyScalar(this.v), count: 1100 * k, size: S * .085, speed: (7 + 7 * k) * sqrt(S / 104) }); this.audio?.play?.('breach', { pos: this.head3, gain: k }); if (!wet) { this.next = min(this.next, this.t + 1.2); this.world.emit('breach', this); } } } this.under = wet;
    this.at(this.head, a); for (let i = 1; i <= 14; i++) { const s1 = i / 14 * .96; this.at(this.head - s1 * S, b); if ((a.y - wy) * (b.y - wy) < 0) { const k = (wy - a.y) / (b.y - a.y), s = (i - 1 + k) / 14 * .96, [h, , w] = body(s), l = hypot(a.x - b.x, a.z - b.z) || 1; if (!this.world.terrain || this.world.terrain.heightAt(a.x, a.z) < wy) fx.shed({ x: a.x + (b.x - a.x) * k, y: wy, z: a.z + (b.z - a.z) * k, dx: (a.x - b.x) / l, dz: (a.z - b.z) / l, w: w * S, h: h * S, v: this.v * abs(a.y - b.y) / (S * .069), rise: this.d.y > 0, dt }); } a.copy(b); }
    if (this.wetting === undefined) this.wetting = 0; if (this.head3.y > wy && this.at(this.head - S * .9, b).y < wy) this.wetting = 6; if (this.wetting > 0) { this.wetting -= dt; const k = min(1, this.wetting / 4); for (let n = fx.owed('run', 1300 * k, dt); n-- > 0;) { const s = Math.random() ** .8 * .8, side = Math.random() < .5 ? 1 : -1; this.at(this.head - s * S, a); if (a.y < wy + 2) continue; const [, l, w] = body(s), fin = Math.random() < .28 && s > .2 && s < .34, sx = -this.d.z * side, sz = this.d.x * side, out = fin ? w + .26 * Math.random() : w * (.45 + .5 * Math.random()), u = this.v * .55; fx.put(2, a.x + sx * out * S, a.y - l * S * (fin ? .3 : .7), a.z + sz * out * S, this.d.x * u + sx, this.d.y * u * .5, this.d.z * u + sz, 2 + 2.4 * Math.random(), S * (.0006 + .0022 * Math.random() ** 3), .12, 9.8, fx.spray(), wy); } } // what it carried up with it falls from its belly and its fins in curtains
  }
  /** where it could pass somebody at p, coming from there. shore(p, x, z) → { off, side, over }: a realm whose land hangs in the air says how far out the rock reaches */
  berths(p, ux, uz, run) {
    const S = this.size, wy = G.uWaterY.value, deep = this.glass && this.world.lifeAt(p.x, p.z) < .5, flat = p.y - .07 * S - .4, L = this.shore?.(p, -ux, -uz); return (L ? [L.side] : [1, -1]).map(side => {
      const off = deep ? 0 : L ? L.off : this.glass ? .078 * S + 1.4 : .15 * S, x = p.x + uz * side * off, z = p.z - ux * side * off; let y = deep ? wy - 15 : this.glass ? wy - .07 * S + 2.4 : L?.over ? p.y + .1 * S + 5 : flat; if (!this.glass && !L) for (let k = -2; k <= 2; k++) y = max(y, this.floor(x + ux * run * k / 2, z + uz * run * k / 2)); return [x, y, z, max(0, y - flat - 12) * 6]; });
  }
  /** its breath: beside its flanks the air rises, for a while, for whoever has sung to it. Metres a second */
  lift(p) { if (this.asleep || this.t - this.called > 40) return 0; const S = this.size, a = this.a; let best = 1e9, top = 0, w = 0; for (let i = 0; i < 9; i++) { const s = .16 + .06 * i; this.at(this.head - s * S, a); const d = hypot(p.x - a.x, p.z - a.z); if (d < best) { const b = body(s); best = d; top = a.y + b[0] * S; w = b[2] * S; } } return 15 * clamp((w + 18 - best) / 9, 0, 1) * clamp((top + 4 - p.y) / 4, 0, 1) * clamp((p.y - top + 75) / 10, 0, 1); }
  dispose() { this.surf.dispose(); this.dust.dispose(); super.dispose(); }
}
