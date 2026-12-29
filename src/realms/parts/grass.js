// Grass that carries the wind. The land is cut into square tiles; every frame the tiles an eye can see are handed to one of four rings:
// close by, single blades that bend on their own and part around you; further out, tufts that only pass the gusts along. Nothing pops: rings overlap, and each blade grows in or out at its own distance.
// Asleep it stands like glass. The wave gives it back its colour and the wind.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../../core/surface.js';
import { G } from '../../core/globals.js';

const RINGS = { // T tile edge (m), n per tile, seg rows per blade, w half width (m), a…b where it stands (m)
  blade: [{ T: 4, n: 1050, seg: 5, w: .0072, a: 0, b: 15 }, { T: 8, n: 1400, seg: 3, w: .017, a: 15, b: 46 }, { T: 24, n: 2700, seg: 2, w: .055, a: 46, b: 150 }, { T: 96, n: 5400, seg: 1, w: .26, a: 150, b: 520 }],
  plume: [{ T: 4, n: 30, seg: 6, w: .070, a: 0, b: 15 }, { T: 8, n: 104, seg: 5, w: .078, a: 15, b: 46 }, { T: 24, n: 560, seg: 3, w: .11, a: 46, b: 150 }, { T: 96, n: 1300, seg: 2, w: .26, a: 150, b: 420 }],
  flower: [{ T: 4, n: 34, seg: 1, w: .055, a: 0, b: 15 }, { T: 8, n: 120, seg: 1, w: .060, a: 15, b: 46 }, { T: 24, n: 620, seg: 1, w: .10, a: 46, b: 130 }],
};
const rnd = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** one tile of plants, in random order, so that drawing only the first part of it is an even thinning */
function patch({ n, seg, round = false, stem = false }, kind, seed) {
  const R = rnd(seed), P = [], N = [], U = [], idx = []; // position: across −1…1, along 0…1, part · normal: root x, root z, seed · uv: two more seeds
  for (let i = 0; i < n; i++) {
    const x = R(), z = R(), s = R(), u = R(), v = R(), put = (a, t, part) => { P.push(a, t, part); N.push(x, z, s); U.push(u, v); return P.length / 3 - 1; };
    const strip = (k, t0, t1, part, tip) => { let a = put(-1, t0, part), b = put(1, t0, part); for (let j = 1; j <= k; j++) { const t = t0 + (t1 - t0) * j / k; if (j === k && tip) { const c = put(0, t, part); idx.push(a, b, c); } else { const c = put(-1, t, part), d = put(1, t, part); idx.push(a, b, d, a, d, c); a = c; b = d; } } };
    if (kind === 'blade') strip(seg, 0, 1, 0, true);
    else if (kind === 'plume') { if (seg > 2) strip(Math.max(1, seg - 3), 0, .74, 0, true); for (let q = 0; q < (seg > 4 ? 3 : 1); q++) strip(seg, .60, 1, 1 + q, false); }
    else { const k = 5; for (let q = 0; q < k; q++) { const c = put(0, 0, q); if (round) { const a = put(-.80, .40, q), b = put(.80, .40, q), e = put(-.96, .78, q), g = put(.96, .78, q), d = put(0, 1, q); idx.push(c, a, b, a, e, b, b, e, g, e, d, g); } else { const a = put(-1, .62, q), b = put(1, .62, q), d = put(0, 1, q); idx.push(c, a, d, c, d, b); } } if (stem) strip(3, 0, 1, 9, false); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(idx); g.userData.per = idx.length / n; return g;
}

/** the wind as a thing that travels over the land: 0 calm … 1 the crest of a gust. Shared with whatever else should bow to it */
export const GUST = /* glsl */`
  float gustAt(vec2 p, float tm){ vec2 w = normalize(uWind.xy+vec2(1e-4, 0.)), q = p-w*tm*(5.+7.*uWind.z); vec2 a = vec2(dot(q, w), dot(q, vec2(-w.y, w.x))); float n = textureLod(tNoise2, a*vec2(.0105, .0040), 0.).x*.62+textureLod(tNoise2, a*vec2(.031, .013)+.37, 0.).x*.38; return smoothstep(.40, .70, n); }`;

const VERT = /* glsl */`
  uniform vec4 uTrail[10]; uniform float uSparse;
  vec3 landB(vec2 xz){ float n = float(textureSize(tHeight, 0).x); vec2 p = (xz*uTerrain.y+.5)*n-.5, i = floor(p), f = p-i; vec2 w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = (4.-6.*f*f+3.*f*f*f)/6., w3 = f*f*f/6., w2 = 1.-w0-w1-w3; vec2 g0 = w0+w1, g1 = w2+w3, h0 = (i-.5+w1/g0)/n, h1 = (i+1.5+w3/g1)/n; vec3 a = landTap(vec2(h0.x,h0.y)), b = landTap(vec2(h1.x,h0.y)), c = landTap(vec2(h0.x,h1.y)), d = landTap(vec2(h1.x,h1.y)); return g0.y*(g0.x*a+g1.x*b)+g1.y*(g0.x*c+g1.x*d); }
  // which way, and how far, a stem leans (radians). own habit + the wind + whoever walks here
  vec2 lean(vec2 r, float y, vec3 k, float al, float tm, float back, out float gu, out float press){ float a = k.x*TAU*3.; vec2 L = vec2(cos(a), sin(a))*(.16+.46*k.y*k.y); gu = gustAt(r, tm); vec2 w = normalize(uWind.xy+vec2(1e-4, 0.));
    L += w*(.10+1.0*gu)*uWind.z*al; float f = tm*(3.2+2.*k.z)+k.x*40.+dot(r, w)*.9; L += (w*sin(f)*.6+vec2(-w.y, w.x)*sin(f*.77+1.3))*(.035+.10*gu)*uWind.z*al; press = 0.;
    #if NEAR
    { vec2 d = r-(uPlayer.xz-uPlayerVel.xz*back); float dd = length(d), p = smoothstep(1.25, .15, dd)*smoothstep(1.5, .2, abs(y-uPlayer.y)); L += d/max(dd, .04)*p*1.7; press = p; }
    for (int i = 0; i < 10; i++){ vec4 q = uTrail[i]; if (q.w <= 0.) continue; vec2 d = r-q.xz; float dd = length(d), p = smoothstep(1.15, .1, dd)*q.w*smoothstep(1.6, .3, abs(y-q.y)); L += d/max(dd, .05)*p*1.25; press = max(press, p*.8); }
    if (uCall.w >= 0.){ vec2 d = r-uCall.xz; float dd = max(length(d), .1); L += d/dd*exp(-sq((dd-uCall.w*34.)*.28))*exp(-uCall.w*1.1)*.9; }
    #endif
    return L; }
  void arc(vec2 L, float h, float t, out vec3 q, out vec3 T){ float A = clamp(length(L), 1e-3, 1.9); vec2 d = L/max(length(L), 1e-3); float s = sin(A*t), c = cos(A*t); q = vec3(d.x*h*(1.-c)/A, h*s/A, d.y*h*(1.-c)/A); T = vec3(d.x*s, c, d.y*s); }`;

const PLACE = /* glsl */`
  vec2 r = normal.xy; float tq = iT.z; if (tq > 3.5){ r.x = 1.-r.x; tq -= 4.; } r -= .5; r = tq < .5 ? r : tq < 1.5 ? vec2(-r.y, r.x) : tq < 2.5 ? -r : vec2(r.y, -r.x); vec2 root = iT.xy+(r+.5)*TILE, of = vec2(0.); vec3 k = vec3(normal.z, uv);
  #ifdef TUFT
  { vec2 cl = floor(root/TUFT), cc = (cl+.2+.6*hash22(cl))*TUFT; of = root-cc; root = cc+of*GATHER; } // leaves share a heart, and what blooms comes out of it
  #endif
 
  float dc = distance(root, uCam.xz), jit = (k.y-.5)*2.; vec3 land = NEAR == 1 ? landB(root) : terrainS(root); float al = lifeAt(vec3(root.x, land.x, root.y));
  float grow = (RA > 0. ? smoothstep(RA*.80, RA, dc+jit*RA*.10) : 1.)*(1.-smoothstep(RB*.86, RB, dc+jit*RB*.07)); float cov = cover(root, land.x, land.yz); vec3 LN = normalize(vec3(-land.y, 1., -land.z)); vLN = LN; vR = root; vK = vec4(k, al);`;

export class Grass {
  /**
   * cover: GLSL `float cover(vec2 p, float h, vec2 slope)` 0 bare … 1 full height. color: GLSL `vec3 grassColor(vec2 p, float t, vec3 k, float al)` t = 0 root … 1 tip.
   * height (m), plumes: { height, color GLSL `vec3 plumeColor(vec2 p, vec3 k, float al)` } or null, plumes take `size` and `spike` (florets instead of hair, stiff and pointed), tuft: metres from one rosette to the next (0: blades stand alone), thin: how wide a blade is in each ring (1: as in a meadow), flowers: { n how many times as many (one number, or one for each ring), size, height, form GLSL `vec2 flowerForm(vec2 p, vec3 k)` (size, how far it closes to a cup), color GLSL `vec3 flowerColor(vec2 p, vec3 k, float al)`, cover GLSL `float flowerAt(vec2 p)` } or null
   */
  constructor({ scene, engine, world, cover, color, height = .62, plumes = null, flowers = null, skip = null, uniforms = {}, pars = '', tuft = 0, thin = null }) {
    this.world = world; this.skip = skip; this.flora = Math.min(1.25, engine.quality.flora || 1); this.sets = []; this.H = height; const sp = Math.min(1, this.flora), wide = Math.min(1.7, 1 / Math.sqrt(sp)); this.u = { uTrail: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uSparse: { value: wide }, ...uniforms }; this.trailT = 0; this.trailI = 0;
    this.frustum = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.sp = new THREE.Sphere(); const far = { low: 3, medium: 4 }[engine.quality.id] || 4;
    const kinds = { blade: true, plume: plumes, flower: flowers }; let seed = 11;
    for (const kind in kinds) if (kinds[kind]) RINGS[kind].slice(0, far).forEach((R0, i) => { const o = kinds[kind], r = { ...R0, n: Math.round(R0.n * (o.n?.[i] ?? o.n ?? 1)), w: R0.w * (o.size?.[i] ?? o.size ?? 1) * (kind === 'blade' ? thin?.[i] ?? 1 : 1), round: i < 1, stem: i < 1 };
      const g = patch(r, kind, seed += 7), cap = Math.ceil(Math.PI * (r.b + r.T) ** 2 / r.T ** 2 * .62) + 24, a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iT', a); g.instanceCount = 0; g.setDrawRange(0, Math.max(1, Math.round(r.n * sp)) * g.userData.per);
      const S = makeSurface({ name: `grass-${kind}${i}`, side: THREE.DoubleSide, shadow: i < 1, mirror: false, alphaTest: kind === 'plume', attributes: 'in vec4 iT;', varyings: 'vec2 vR; vec3 vLN; vec4 vK; vec4 vT; vec3 vS', uniforms: this.u, defines: { NEAR: i < 2 ? 1 : 0, TILE: r.T.toFixed(1), RA: r.a.toFixed(1), RB: r.b.toFixed(1), WIDE: r.w.toFixed(4), HEIGHT: (kind === 'plume' ? plumes.height : (kind === 'flower' && flowers.height) || height).toFixed(3), ...(kind === 'plume' ? plumes.spike ? { SPIKE: 1, STIFF: '.32', NOD: '0.', 'SHAPE(x)': '(smoothstep(0., .07, x)*mix(1.15, .16, pow(x, 1.4)))' } : { STIFF: '.85', NOD: '1.', 'SHAPE(x)': '(.25+.95*sin(PI*pow(x, .62)*.93))' } : {}), ...(tuft && i < 2 ? { TUFT: tuft.toFixed(3), GATHER: (kind === 'blade' ? [.14, .55] : kind === 'plume' ? [.30, .60] : [.65, .85])[i].toFixed(2) } : {}) },
        vertexPars: GUST + VERT + pars + cover + (flowers?.cover || '') + (flowers ? flowers.form || 'vec2 flowerForm(vec2 p, vec3 k){ return vec2(1., 0.); }' : ''), fragmentPars: GUST + pars + color + (plumes?.color || '') + (flowers?.color || ''),
        vertex: PLACE + (kind === 'blade' ? /* glsl */`
          float h = HEIGHT*(.50+.62*k.z)*(.72+.56*textureLod(tNoise2, root*.021, 0.).x)*cov*grow; if (h < .03){ P = vec3(root.x, -1e4, root.y); PP = P; } else { float gu, pr, g2, p2; vec2 L = lean(root, land.x, k, al, uTime, 0., gu, pr), O_ = dot(of, of) > 0. ? of/length(of)*(.35+1.0*k.y) : vec2(0.); if (O_ != vec2(0.)) L = L*.45+O_; h *= 1.-.40*pr; vec3 q, T; arc(L, h, position.y, q, T); vec3 B = vec3(root.x, land.x-.02, root.y); P = B+q; PP = P;
            #if NEAR
            { vec3 q2, T2; vec2 M = lean(root, land.x, k, al, uTime-uDt, uDt, g2, p2); if (O_ != vec2(0.)) M = M*.45+O_; arc(M, h, position.y, q2, T2); PP = B+q2; }
            #endif
            float t = position.y, a = k.x*TAU*5.; vec3 S = vec3(cos(a), 0., sin(a)), v = normalize(uCam-P), F = cross(T, v); F /= max(length(F), 1e-3); S = normalize(mix(S*sign(dot(S, F)+1e-5), F, .55)); float px = distance(uCam, P)*uProjInfo.y*2.*uRes.w; float w = max(WIDE*uSparse*(.8+.5*k.y), px*.55)*(1.-t*t*.55); vec3 o_ = S*position.x*w; P += o_; PP += o_; vS = S; N = normalize(cross(S, T)); vT = vec4(position.x, t, gu, pr); }` : kind === 'plume' ? /* glsl */`
          float some = smoothstep(.34, .62, textureLod(tNoise2, root*.0062+.13, 0.).x+.25*(k.x-.5)); float h = HEIGHT*(.74+.42*k.z)*smoothstep(.2, .7, cov)*grow*some; if (h < .12){ P = vec3(root.x, -1e4, root.y); PP = P; } else { float gu, pr, g2, p2; vec2 L = lean(root, land.x, k, al, uTime, 0., gu, pr)*STIFF; float t = position.y, nod = smoothstep(.45, 1., t)*NOD; L *= 1.+.75*nod; h *= 1.-.30*pr; vec3 q, T; arc(L, h, t, q, T); vec3 B = vec3(root.x, land.x-.02, root.y); P = B+q; PP = P;
            #if NEAR
            { vec3 q2, T2; vec2 M = lean(root, land.x, k, al, uTime-uDt, uDt, g2, p2)*STIFF*(1.+.75*nod); arc(M, h, t, q2, T2); PP = B+q2; }
            #endif
            float head = step(.5, position.z), a = k.x*TAU*5.+position.z*1.0472; vec3 S = vec3(cos(a), 0., sin(a)), v = normalize(uCam-P), F = cross(T, v); F /= max(length(F), 1e-3); S = normalize(S-T*dot(S, T)); S = normalize(mix(S*sign(dot(S, F)+1e-5), F, SEGS > 2. ? .35*step(position.z, 1.5) : 1.)); float px = distance(uCam, P)*uProjInfo.y*2.*uRes.w, x = (t-.60)/.40; float w = head > .5 ? max(WIDE*uSparse*(.8+.5*k.y), px*.8)*SHAPE(saturate(x)) : max(.0045, px*.45); vec3 o_ = S*position.x*w; P += o_; PP += o_; vS = S; N = normalize(cross(S, T)); vT = vec4(position.x, head > .5 ? 2.+x : t, gu, pr); }` : /* glsl */`
          float fl = flowerAt(root), op = smoothstep(.45+.4*k.y, .75+.25*k.y, al); float h = HEIGHT*(.62+.5*k.z)*cov*grow*step(k.x, fl); if (h < .08){ P = vec3(root.x, -1e4, root.y); PP = P; } else { float gu, pr; vec2 L = lean(root, land.x, k, al, uTime, 0., gu, pr); vec3 q, T; arc(L, h, 1., q, T); vec2 fm = flowerForm(root, k); vec3 C = vec3(root.x, land.x-.02, root.y)+q; float a = position.z*1.25664+k.y*TAU, px = distance(uCam, C)*uProjInfo.y*2.*uRes.w, z = max(WIDE*(.7+.8*k.z)*fm.x, px*1.1)*mix(.35, 1., op); mat3 M = basis(normalize(T+normalize(uSunDir)*.35)); vec2 d = vec2(cos(a), sin(a)), e = vec2(-d.y, d.x); float lift = mix(1.35, .32+.25*k.z+fm.y, op), rr = position.y; vec3 l = vec3((d*cos(lift)*rr+e*position.x*.40)*z, (sin(lift)*rr-.22*rr*rr*op)*z); P = C+M*l; N = normalize(M*vec3(-d*sin(lift), cos(lift))); vS = N; vT = vec4(position.x, rr, gu, op);
          if (position.z > 8.5){ arc(L, h, position.y, q, T); P = vec3(root.x, land.x-.02, root.y)+q; vec3 S_ = cross(T, normalize(uCam-P)); S_ /= max(length(S_), 1e-3); P += S_*position.x*max(.0032, px*.42)*(1.2-.5*position.y); N = normalize(cross(S_, T)); vS = S_; vT = vec4(position.x, -position.y-1., gu, op); } PP = P;
            #if NEAR
            { vec3 q2, T2; float g2, p2; arc(lean(root, land.x, k, al, uTime-uDt, uDt, g2, p2), h, position.z > 8.5 ? position.y : 1., q2, T2); PP += q2-q; }
            #endif
            }`),
        surface: kind === 'blade' ? /* glsl */`float t = vT.y, al = vK.w, fr = frontAt(vWP)*uWaveGlow, d = distance(uCam, vWP); float far = smoothstep(26., 170., d); vec3 c = grassColor(vR, mix(t, .72, far*.75), vK.xyz, al); c *= 1.+.34*vT.z*al*t; float cl = smoothstep(4.5, .8, d); if (cl > 0.){ float a_ = abs(vT.x); c *= mix(1., (1.-.38*smoothstep(.17, .02, a_))*(.86+.14*cos(vT.x*31.))*(.84+.32*gnoise(vec2(vT.x*2.+vK.x*50., t*9.+vK.y*30.)*vec2(3., 1.))+.1), cl); } if (dot(s.N, V) < 0.) s.N = -s.N; s.N = normalize(s.N+vS*vT.x*.55); s.N = normalize(mix(s.N, vLN, .30+.55*smoothstep(8., 90., d))); s.albedo = c*mix(mix(.42, .84, far), 1., smoothstep(0., .75, t)); s.ao = mix(mix(.22, .46, far), 1.-.35*far, smoothstep(0., .8, t)); s.rough = mix(.42, .96, smoothstep(5., 50., d)); s.model = M_FOLIAGE; s.param = .85; s.emissive = c*(fr*3.2*t+callAt(vWP)*2.)+vec3(1.,.62,.25)*vT.w*t*t*.10*al;` : kind === 'plume' ? /* glsl */`float al = vK.w, fr = frontAt(vWP)*uWaveGlow, d = distance(uCam, vWP); if (vT.y < 1.5){ s.albedo = grassColor(vR, .8, vK.xyz, al)*.8; s.rough = .6; s.model = M_FOLIAGE; s.param = .6; } else { float x = vT.y-2., a = abs(vT.x), px = fwidth(vT.x);
            // hairs leave the stem at an angle and sweep up; the light goes straight through them
            float ln = x*13.-a*2.6, n = textureLod(tNoise2, vec2(ln*.060+vK.x*7.+sign(vT.x)*.21, a*.028+vK.y*3.), 0.).z, m = textureLod(tNoise2, vec2(ln*.21+vK.x*5., a*.06+.5), 0.).x; float hair = smoothstep(.40, .62, n*.65+m*.45), body = smoothstep(1.02, .18, a+.16*(m-.5)); float cov_ = saturate(body*(hair*1.35+.22)); cov_ = mix(cov_, body*.72, saturate(px*1.6-.2));
            
            #ifdef SPIKE
            float row_ = x*(9.+4.*vK.z), rr_ = floor(row_); vec2 e_ = vec2(fract(asin(clamp(vT.x, -.999, .999))*1.45+.5*mod(rr_, 2.)+.19*rr_+vK.x*9.)-.5, fract(row_)-.45); float near_ = saturate(1.3-px*2.6), fl_ = smoothstep(.60, .22, length(e_*vec2(1., .92))); hair = mix(.72, .30+.75*fl_, near_); cov_ = smoothstep(1.02, .84, a+.24*near_*(.5+.5*cos(TAU*row_))); // florets in rings round the stem, each with a pale eye, the topmost still closed
            #endif
            if (cov_ < .12+.75*blueT(ivec2(gl_FragCoord.xy)+ivec2(vK.x*64.)).x) discard; vec3 c = plumeColor(vR, vK.xyz, al); if (dot(s.N, V) < 0.) s.N = -s.N; s.N = normalize(s.N+vS*vT.x*.9+vLN*.5); s.albedo = c*(.72+.28*hair); s.ao = .75+.25*x;
            #ifdef SPIKE
            s.albedo = mix(c*hair, vec3(1.,.86,.93), .62*near_*smoothstep(.17, .06, length(e_-vec2(0., .07)))); s.albedo = mix(s.albedo, grassColor(vR, .9, vK.xyz, al), .75*smoothstep(.74, 1., x)); s.N = normalize(s.N+vS*e_.x*1.1*near_+vec3(0., e_.y*1.1*near_, 0.));
            #endif
             s.rough = .85; s.model = M_FOLIAGE; s.param = 1.; s.emissive = c*fr*3.; }` : /* glsl */`float al = vK.w, fr = frontAt(vWP)*uWaveGlow; if (vT.y < -.5){ if (dot(s.N, V) < 0.) s.N = -s.N; s.albedo = grassColor(vR, .35-.4*vT.y, vK.xyz, al)*.85; s.rough = .6; s.model = M_FOLIAGE; s.param = .6; } else { vec3 c = flowerColor(vR, vK.xyz, al); if (dot(s.N, V) < 0.) s.N = -s.N; float heart = smoothstep(.42, .05, vT.y); s.albedo = mix(vec3(.05,.045,.05), c*(.70+.30*vT.y), vT.w); s.albedo = mix(s.albedo, vec3(.95,.62,.16), heart*vT.w); s.rough = .55; s.model = M_FOLIAGE; s.param = .9; float vein = (.90+.10*cos(vT.x*19.))*(1.-.16*smoothstep(.35, .0, abs(vT.x))*smoothstep(.95, .3, vT.y)); s.albedo *= mix(1., vein, vT.w); s.emissive = (c*.05+vec3(1.,.55,.14)*heart*.35)*vT.w+c*fr*2.4; }` });
      if (kind === 'plume') for (const m of [S.material, S.shadowMaterial]) if (m) m.defines.SEGS = r.seg.toFixed(1);
      const m = surfaceMesh(g, S, { shadow: i < 1 && kind !== 'flower', mirror: false, cull: false }); m.name = 'grass'; m.visible = false; scene.add(m); this.sets.push({ r, g, m, S, a, cap, kind });
    });
  }
  /** which tiles does anyone see? */
  update(cam, dt, player) {
    this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.m4); const land = this.world.terrain, X = cam.position.x, Y = cam.position.y, Z = cam.position.z, cut = this.cut ||= new Map(); cut.clear();
    for (const s of this.sets) {
      const { T, a, b } = s.r, key = T; let list = cut.get(key); if (!list) {
        list = []; const n = Math.ceil(b / T) + 1, I = Math.floor(X / T), J = Math.floor(Z / T), half = T * .7072; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const x = (I + i) * T, z = (J + j) * T, cx = x + T / 2, cz = z + T / 2, d = Math.hypot(cx - X, cz - Z); if (d - half > b || d + half < a * .72) continue; if (this.skip?.(cx, cz, half)) continue; const y = land.heightAt(cx, cz); this.sp.center.set(cx, y + .8, cz); this.sp.radius = half * 1.25 + 1.6; if (d > half + 2 && !this.frustum.intersectsSphere(this.sp)) continue; const h = Math.imul((I + i) * 73856093 ^ (J + j) * 19349663, 2654435761) >>> 0; list.push(x, z, h >>> 29, d); } cut.set(key, list); }
      const N = Math.min(s.cap, list.length / 4); s.g.instanceCount = N; s.m.visible = N > 0; if (N) { s.a.array.set(N * 4 < list.length ? list.slice(0, N * 4) : list); s.a.clearUpdateRanges(); s.a.addUpdateRange(0, N * 4); s.a.needsUpdate = true; } }
    if (player && dt > 0) { const t = this.u.uTrail.value; for (const q of t) q.w = Math.max(0, q.w - dt * .42); const p = player.pos; if (!this.last || this.last.distanceTo(p) > .9) { (this.last ||= new THREE.Vector3()).copy(p); t[this.trailI = (this.trailI + 1) % 10].set(p.x, p.y, p.z, 1); } }
    void Y; void G;
  }
  /** what a frame of it weighs, in triangles (for tuning) */
  weight() { return this.sets.map(s => [s.kind, s.r.T, s.g.instanceCount, Math.round(s.g.instanceCount * s.g.drawRange.count / 3)]); }
  dispose() { for (const s of this.sets) s.S.dispose(); }
}
