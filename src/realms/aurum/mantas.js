// The winged suns. A school of mantas, sixty metres from tip to tip, asleep under the dunes since the kings were buried. Their goldsmiths must have seen them:
// a sun on the back, and from it rays of gold wire run out through wings of clear glass, row after row of feathers in lapis, turquoise, carnelian and amber.
// Before the wave only the sand tells of them: a ridge that runs, and nobody under it. After it they fly, and the evening sun lays the colours of their wings on the dunes.
// Sing: a ridge comes running. The ground lifts, and you are standing on it.
import * as THREE from 'three';
import { makeSurface, surfaceMesh, makeFX } from '../../core/surface.js';
import { G, F } from '../../core/globals.js';
import { rng } from '../../kit/geo.js';
import { BUMP } from '../parts/shapes.js';
import { dubins } from '../parts/road.js';
import { Swimmer, ROAD, clamp, f } from '../parts/swimmer.js';
import { PLACES } from './land.js';

const { max, min, hypot, exp, sin, cos, tan, abs, sqrt, PI, atan2, sign } = Math, TAU = PI * 2;
/** the disc from nose to tail root (m) · half its span in disc lengths · where the sun sits on its back · riders of the sand the land knows about */
export const DISC = 27, SPAN = 1.12, HEART = .40, RIDGES = 5, CROWNS = 6;

const EARLY = ['95.', '.42']; // how far behind the leader the others come out, and how much of their order they keep
/** the knife edge above the valley, and the way out of the sun that leads across it */
export const CREST = [-262, -240], WAY = [.876, .482];

// ------------------------------------------------------------------ the body, in disc lengths: x behind the nose, y up, z to the right; q = how far out on the wing, c = from the front edge to the back
const edge = q => { const s = max(0, (q - .15) / .85); return [.012 + .27 * s + .08 * s * s + .385 * s ** 4, .690 + .245 * (1 - q) ** 2.2 + .080 * q ** 6 + .045 * exp(-((q / .11) ** 2))]; };
const hull = x => sin(PI * min(1, max(0, (x + .04) / 1.10)) ** .62) ** .9, foil = c => 2.6 * sqrt(max(c, 0)) * (1 - c), lid = c => min(1, sqrt(max(c, 0) * 9)) * min(1, sqrt(max(1 - c, 0) * 12));
const top = (c, q, x) => (.086 * hull(x) * exp(-((q * SPAN / .185) ** 2)) + .017 * (1 - q) ** .8 * foil(c)) * lid(c) + .0010, low = (c, q, x) => (.050 * hull(x) * exp(-((q * SPAN / .21) ** 2)) + .009 * (1 - q) ** .8 * foil(c)) * lid(c) + .0010;
/** what the wing does: q, x, phase in beats, seed → height in disc lengths. The shader says the same */
const beat = (q, x, ph, s) => { const e = sin(ph * 1.13 + s * 40), k = clamp((e + .35) / .8, 0, 1); return (.38 + .62 * k * k * (3 - 2 * k)) * .30 * q ** 1.75 * sin(TAU * (ph - .17 * q - .10 * (x - .4))) + .05 * q * q; };

/** two shells, a whip, two streamers and the horns. uv = (c, ±q); aW = (part: 0 back 1 belly 2 whip 3 streamer 4 horn, thickness, along it) */
function shape(nu, nv) {
  const P = [], U = [], W = [], I = [], grid = (a, b, at, flip) => { const o = P.length / 3; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const [p, u, w] = at(i / a, j / b); P.push(...p); U.push(...u); W.push(...w); } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const q = o + j * (a + 1) + i, r = q + a + 1; flip ? I.push(q, r, q + 1, q + 1, r, r + 1) : I.push(q, q + 1, r, q + 1, r + 1, r); } };
  for (const s of [0, 1]) grid(nu, nv, (u, v) => { const e = v * 2 - 1, q = abs(e) ** .92, c = u ** 1.7, [a, b] = edge(q), x = a + (b - a) * c, t = top(c, q, x), l = low(c, q, x); return [[x, s ? -l : t, sign(e) * q * SPAN], [c, sign(e) * q], [s, t + l, 0]]; }, !s);
  grid(6, 26, (u, v) => { const a = u * TAU, r = .017 * (1 - v) ** 1.4 + .0014; return [[.955 + 1.35 * v, sin(a) * r, cos(a) * r], [u, v], [2, r * 2, v]]; });
  for (const z of [1, -1]) {
    grid(2, 30, (u, v) => [[.800 + 2.05 * v, .004, z * (.085 + .04 * v) + (u - .5) * (.034 + .030 * sin(PI * v ** .7)) * (1 - v ** 6)], [u, v], [3, .002, v]]);
    grid(8, 10, (u, v) => { const a = u * TAU, w = .046 * (1 - v * .55) * sqrt(1 - v ** 5) + .002, t = .011 * (1 - v * .6); return [[.052 - .225 * v + cos(a) * w * .75, .004 - .040 * v * v + cos(a) * w * .35, z * (.170 - .075 * v * v) + sin(a) * t], [u, v], [4, .02, v]]; }); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 3)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal.array; for (let i = 0; i < P.length / 3; i++) { const k = W[i * 3], up = k === 0 ? 1 : k === 1 ? -1 : 0; if (up && N[i * 3 + 1] * up < 0) for (let j = 0; j < 3; j++) N[i * 3 + j] *= -1; } return g;
}

/** glass between gold wires, radiating from the sun on its back. l: behind the nose, to the side (disc lengths) */
export const ENAMEL = /* glsl */`
  vec3 glassOf(float row, float pal){ // what each kind of glass lets through. The light here is orange: blue has to be very blue
    if (pal < 1.) return row < .5 ? vec3(.012,.045,.95) : row < 1.5 ? vec3(.006,.30,.62) : row < 2.5 ? vec3(.62,.022,.016) : vec3(.88,.46,.13);
    if (pal < 2.) return row < .5 ? vec3(.10,.015,.85) : row < 1.5 ? vec3(.46,.015,.30) : row < 2.5 ? vec3(.80,.17,.030) : vec3(.92,.58,.30);
    return row < .5 ? vec3(.006,.09,.80) : row < 1.5 ? vec3(.008,.26,.16) : row < 2.5 ? vec3(.03,.42,.62) : vec3(.80,.55,.20); }
  vec3 enamel(vec2 l, float px, float seed, out float wire, out vec3 cell){
    vec2 w = vec2(${f(HEART)}-l.x, abs(l.y)); float r = length(w)+1e-5, th = atan(w.x, w.y)/PI+.5, row = 3., e = 1e3; // th: 0 straight behind, 1 straight ahead
    for (int j = 2; j >= 0; j--){ float n = j < 1 ? 18. : 36., R = j < 1 ? .295 : j < 2 ? .515 : .770, x = fract(th*n+(j == 1 ? .5 : 0.))-.5, h = PI*R/n*(j < 1 ? .62 : .95), b = R+h*(sqrt(max(0., 1.-4.*x*x))-.45); e = min(e, abs(r-b)); if (r < b) row = float(j); }
    float n = row < .5 ? 18. : 36., a = th*n+(row == 1. ? .5 : 0.), x = fract(a)-.5, cw = PI*r/n, d = (.5-abs(x))*cw; float big = step(.5-.5/6., abs(fract(th*n/(row < .5 ? 3. : 6.)+(row == 1. ? .5/6. : 0.))-.5)), wh = mix(.0030, .0052, big), ww = max(wh, px*.55), dd = min(e*.8-.0014, d); wire = smoothstep(ww+px*.75, ww-px*.75, dd)*min(1., wh/ww*1.25);
    float h = hash12(vec2(floor(a)+row*61., seed*31.+3.+step(0., l.y)*7.)), pal = seed < .001 ? 0. : floor(fract(seed*7.31)*3.); vec3 c = glassOf(row, pal); if (h > .90) c = glassOf(mod(row+1., 4.), pal); 
    float s1 = textureLod(tNoise2, vec2(a*.37, r*.9+seed), 0.).x, s2 = textureLod(tNoise2, vec2(a*2.3+h*5., r*5.), 0.).x*smoothstep(.02, .004, px)+.5*smoothstep(.004, .02, px), thick = 1.45-.72*smoothstep(0., cw*.62, dd)+(s1-.5)*.55+(s2-.5)*.38+(fract(h*7.7)-.5)*.55; c = pow(c, vec3(max(thick, .35)))*(.80+.30*fract(h*13.1)); cell = vec3(x, dd, row); return c; }
  vec2 wingEdge(float q){ float s = max(0., (q-.15)/.85); return vec2(.012+.27*s+.08*s*s+.385*s*s*s*s, .690+.245*pow(max(1.-q, 0.), 2.2)+.080*q*q*q*q*q*q+.045*exp(-sq(q/.11))); }
  float wingBeat(float q, float x, float ph, float s){ return (.38+.62*smoothstep(-.35, .45, sin(ph*1.13+s*40.)))*.30*pow(q, 1.75)*sin(TAU*(ph-.17*q-.10*(x-.4)))+.05*q*q; }`;

const FLY = /* glsl */`${ROAD} ${ENAMEL} uniform float uGate; // where on the road the school opens out
  float lagOf(vec4 A, float head){ return A.w > .99 ? 0. : mix(${EARLY[0]}+${EARLY[1]}*A.x, A.x, smoothstep(0., 460., head-uGate)); } // the leader breaks out first; on the way the others find their places around it
  // A: metres behind the leader · to the side · above · size   B: phase · seed · pace of the wings · how far it rises and sinks   C: sand still on it · wings open · when it broke out · what falls from it
  vec3 fly(vec3 l, float part, vec4 A, vec4 B, float open, float head, float beats, out mat3 M){
    float sc = A.w*${f(DISC)}, ph = beats*B.z+B.x, q = min(abs(l.z)/${f(SPAN)}, 1.), sd = sign(l.z), fo = 1.-open;
    if (part < 1.5){ float y = wingBeat(q, l.x, ph, B.y); l.y += y*(1.-.75*fo)-.16*q*q*fo; l.x += .60*q*q*fo; l.z *= (1.-.46*q*fo)*(1.-.9*y*y*q); }
    else if (part < 2.5){ float k = saturate((l.x-.955)/1.35); l.y += .10*k*sin(TAU*(ph*.8-k*.75)); l.z += .09*k*sin(TAU*(ph*.41-k*.6)+1.); }
    else if (part < 3.5){ float k = saturate((l.x-.80)/2.05); l.y += .17*k*sin(TAU*(ph-k*1.15)+sd)+wingBeat(.11, .95, ph, B.y)*(1.-k); l.z += sd*.10*k+.07*k*sin(TAU*(ph*.63-k*.8)+sd*2.); }
    float u = head-lagOf(A, head)-l.x*sc, g = smoothstep(uGate-15., uGate+150., u); vec3 c; M = stance(u, c); vec3 T = M[0], H = normalize(vec3(-T.z, 0., T.x)); float a1 = u*.0090+B.y*20., a2 = u*.0113+B.y*37., S = A.y*(.62+.38*g);
    c += H*(S*(1.+.28*sin(a1)))+vec3(0., (A.z+B.w*sin(a2))*g, 0.); T = normalize(T+H*(S*.28*.0090*cos(a1))+vec3(0., B.w*.0113*cos(a2)*g, 0.)); vec3 R = normalize(M[2]-T*dot(M[2], T)); M = mat3(T, cross(R, T), R);
    return c+M*vec3(0., l.y, l.z)*sc; }`;

export class Mantas extends Swimmer {
  constructor(o) {
    const { scene, fx, engine, world, player, uniforms } = o, tier = engine.quality.id, n = { low: 7, medium: 13, high: 21, ultra: 29 }[tier] || 13, posts = [['king', 175, 300], ['hand', 62, 90], ['hall', 168, 46], ['oasis', 120, 34], ['observatory', 116, 80]].map(([k, r, h]) => [...PLACES[k], r, (world.terrain?.heightAt(...PLACES[k]) || 0) + h]);
    const at = world.realm?.spawn || [0, 0, 0], X = at[0] + 150, Z = at[2] - 170; super({ size: 84, speed: 14, hue: [1, .62, .22], hue2: [.2, .7, .9], hears: 900, from: [X, world.terrain.heightAt(X, Z) - 11, Z], dir: [-1, 0, -.25], ...o, posts, way: null, mind: null, avoid: null }); delete this.mind; delete this.avoid; // it has its own mind
    this.asleep = true; this.stirs = 1; this.k = uniforms; this.R = rng(1907); this.n = n; this.legs = 0; this.under = true; this.v = this.pace = 9; this.beats = 0; this.sense = 1; this.hum = 0; this.u.uGate = { value: -1e6 }; this.u.uNow = { value: 0 }; this.u.uV = { value: 9 }; this.u.uRate = { value: .16 }; this.girth = 6;
    // ---- the school: its leader, and the others where the golden angle puts them
    const R = this.R, A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = this.C = new Float32Array(n * 4); this.I = [];
    for (let i = 0, k = 0; i < n; i++, k++) { let a, r, back = 0; do { a = k * 2.39996 + .6; r = 27 * sqrt(k); back = 84 + r * 1.25 * cos(a); } while (back < 16 && ++k); const s = i ? .34 + .40 * R() ** 1.4 : 1; A.set(i ? [back, r * sin(a) + 9 * sign(sin(a)), 4 + 15 * sin(k * 1.7) + .05 * r, s] : [0, 0, 0, 1], i * 4); /* nobody flies ahead of the leader: the road is laid only 40 m in front of it */ B.set(i ? [R(), .02 + .97 * R(), 1 / sqrt(s) * (.92 + .16 * R()), 7 + 13 * R()] : [0, 0, 1, 0], i * 4); C.set([1, 1, -99, 0], i * 4); this.I.push({ A: [...A.subarray(i * 4, i * 4 + 4)], B: [...B.subarray(i * 4, i * 4 + 4)], pos: new THREE.Vector3(), T: new THREE.Vector3(), H: new THREE.Vector3(), lean: 0, slope: 0, deep: -99, was: -99, out: -99, open: 1, dust: 0, i }); }
    const give = (g, i0, m) => { const a = (k, src) => { const q = new THREE.InstancedBufferAttribute(src.slice(i0 * 4, (i0 + m) * 4), 4); g.setAttribute(k, q); return q; }; a('iA', A); a('iB', B); const c = a('iC', C); c.setUsage(THREE.DynamicDrawUsage); g.instanceCount = m; return c; };
    this.surf = makeSurface({ name: 'manta', side: THREE.DoubleSide, attributes: 'in vec3 aW; in vec4 iA, iB, iC;', varyings: 'vec3 vL; vec3 vK; flat vec4 vS; vec3 vT', uniforms: this.u, vertexPars: FLY, fragmentPars: ENAMEL + BUMP + ' uniform float uWake;', vertex: /* glsl */`mat3 M, M2; vec3 l = position; float q = min(abs(l.z)/${f(SPAN)}, 1.), sd = l.z < 0. ? -1. : 1.; P = fly(l, aW.x, iA, iB, iC.y, uWhale.x, uWhale.w, M); vec3 n_ = normal;
      if (aW.x < 1.5){ float ph = uWhale.w*iB.z+iB.x, h0 = wingBeat(q, l.x, ph, iB.y), hz = (wingBeat(min(q+.02, 1.), l.x, ph, iB.y)-h0)/(.02*${f(SPAN)})*sd*step(q, .98), hx = (wingBeat(q, l.x+.02, ph, iB.y)-h0)/.02; n_ = normalize(n_-n_.y*vec3(hx, 0., hz*iC.y)); }
      N = normalize(M*vec3(-n_.x, n_.y, n_.z)); vL = l; vK = vec3(aW); vS = vec4(iA.w, iB.y, iC.x, iC.z); vT = M[0]; vUV = uv;
      #ifdef SHADOW_PASS
      PP = P;
      #else
      PP = fly(l, aW.x, iA, iB, iC.y, uWhale.y, uWhale.w-uBeatW, M2);
      #endif
      `, surface: /* glsl */`
      float al = max(lifeAt(vWP), .35*uWake), fr = frontAt(vWP)*uWaveGlow, part = floor(vK.x+.5), thick = vK.y, seed = vS.y, dist = distance(uCam, vWP); vec3 N = normalize(vN); if (dot(N, V) < 0.) N = -N; float NV = saturate(dot(N, V)), px = dist*uProjInfo.y*2.*uRes.w/(vS.x*${f(DISC)}*max(NV, .22)); vec2 l = vL.xz; float lit = terrainSun(vWP), S = dot(N, uSunDir), mu = saturate(dot(-V, uSunDir)), q = abs(l.y)/${f(SPAN)};
      float through = S < 0. ? (-S)*.62+.12+pow(mu, 5.)*1.5+pow(mu, 60.)*3. : .0; vec3 sunny = uSunColor*lit; s.model = M_CLEARCOAT; s.param = .4; s.param2 = .1; s.N = N; float wire = 0.; vec3 cell = vec3(0.);
      vec3 leaf = vec3(1.,.70,.30); // gold
      if (part < 1.5){
        float seen = max(px, .0006); vec3 g = enamel(l, seen, seed, wire, cell); float body = smoothstep(.026, .070, thick), rim = min(vUV.x, 1.-vUV.x)*(wingEdge(q).y-wingEdge(q).x), rw = max(.0085, seen*.6); float hem = smoothstep(rw+seen, rw-seen, rim)*min(1., .0085/rw*1.2); wire = max(wire, hem);
        vec3 back = mix(vec3(.010,.030,.20), vec3(.020,.075,.40), textureLod(tNoise2, l*2.3+seed, 0.).x); { float fleck = textureLod(tNoise2, l*9.1, 0.).z*textureLod(tNoise2, l*31., 0.).z; back = mix(back, vec3(.75,.50,.20), smoothstep(.40, .46, fleck)*.8*smoothstep(.004, .001, seen)); } // lapis, with its fool's gold
        if (part > .5){ float iv = textureLod(tNoise2, l*1.7+.4, 0.).x; back = mix(vec3(.80,.70,.56), vec3(.93,.87,.74), iv)*(1.-.22*smoothstep(.47, .50, abs(textureLod(tNoise2, l*3.1+.7, 0.).x-.5)+.47)); // the belly is alabaster
          for (int i = 0; i < 5; i++){ float fi = float(i), gz = abs(l.y)-.105, e = l.x-(.235+.052*fi)-gz*.45*(1.-fi*.28); float gill = smoothstep(.0065+seen, .0045-seen*.5, abs(e+.2*gz*gz))*smoothstep(.052, .040, abs(gz)); back = mix(back, vec3(.06,.018,.010), gill); s.emissive += vec3(1.,.34,.07)*gill*al*(1.5+3.*uAudio.x); }
          float dots = 0.; { vec2 u = l*17., i2 = floor(u); vec2 h2 = hash22(i2+seed*77.); float dd = length(fract(u)-.2-.6*h2)/17.; dots = smoothstep(.0052*h2.x+seen, .0052*h2.x-seen*.4, dd)*step(.55, h2.y); } back = mix(back, vec3(.018,.05,.26), dots*.85); if (l.x < .05) back = mix(back, vec3(.02,.010,.008), smoothstep(.055, .012, l.x)*smoothstep(.165, .13, abs(l.y))); }
        else { vec2 w = vec2(${f(HEART)}-l.x, l.y); float r = length(w), a = atan(w.y, w.x)/TAU, d = 1e3; // the sun on its back: sixteen petals round a boss, a string of beads round them
          float x16 = fract(a*16.)-.5, x48 = fract(a*48.)-.5, pet = .058+.044*sqrt(max(0., 1.-4.*x16*x16)); float line = min(min(abs(r-pet), abs(r-.112)), abs(r-.134)); line = min(line, r < pet && r > .040 ? abs(x16)*r*TAU/16. : 1e3); float lw = .0016, aw = max(lw, seen*.55); float gl = smoothstep(aw+seen*.8, aw-seen*.8, line)*min(1., lw/aw*1.3); gl = max(gl, smoothstep(.0365+seen, .0365-seen, r)); gl = max(gl, smoothstep(.0052+seen, .0052-seen, length(vec2((r-.123), x48*r*TAU/48.)))); vec3 in_ = r < pet ? mix(vec3(.75,.080,.025), vec3(.95,.34,.05), smoothstep(.04, pet, r)) : r < .112 ? vec3(.015,.36,.36) : vec3(.012,.03,.19); if (r < .134){ back = in_; s.param2 = .3; } wire = mix(wire, gl, smoothstep(.142, .136, r)); s.emissive += leaf*gl*step(r, .14)*al*(.06+.55*uAudio.w*uAudio.x)+vec3(1.,.30,.05)*smoothstep(pet, .0, r)*al*(.10+.5*uAudio.x)*(1.-gl); }
        wire *= mix(1., (.30+smoothstep(.150, .138, length(vec2(${f(HEART)}-l.x, l.y)))*.70)*step(part, .5), body); vec3 c = mix(g*.42+g*g*.25, back, body);
        // glass bulges between its wires, and is ribbed like a feather when you kneel on it
        float fine = smoothstep(.0035, .0008, seen)*(1.-body), rib = sin((abs(cell.x)*46.+cell.y*900.)*1.)*fine; N = normalize(N+vT*(cell.x*.20*(1.-body))+cross(N, vT)*(rib*.05)); s.N = N; { float r3 = smoothstep(.0042, .0014, seen)*(1.-vS.z*.6); if (r3 > .01) s.N = N = normalize(mix(N, bumpN(N, vWP, wire*.055*vS.x), r3)); }
        s.albedo = mix(c, leaf, wire); s.metal = wire; s.rough = mix(mix(.20, .30, body*step(.5, part)), .38, wire); s.emissive += leaf*wire*sunny*(.035+.12*saturate(dot(N, uSunDir))); s.param2 = max(s.param2, .10*(1.-body)); s.ao = mix(1., .82+.18*smoothstep(0., .012, cell.y), 1.-body);
        vec3 glow = pow(g, vec3(.82))*(1.-body)*(1.-wire); s.emissive += glow*(sunny*through*.46+vec3(.030,.034,.050)*al)+vec3(1.,.36,.10)*sunny*through*body*(1.-wire)*exp(-thick*26.)*.55; if (part > .5) s.emissive += back*body*uSunColor*lit*vec3(.92,1.,1.30)*(.085+.115*max(0., -N.y))*(1.-.35*smoothstep(.0, .5, l.x)); // the desert below shines up at it
        s.emissive += leaf*wire*(fr*5.+al*.10*uAudio.x*exp(-sq(fract(length(l-vec2(${f(HEART)},0.))*1.2-uBeat*.25)*3.))); s.emissive += g*fr*2.2*(1.-body);
      } else if (part < 2.5){ float a = vK.z; float band = smoothstep(.10, .16, abs(fract(a*17.)-.5)); s.albedo = mix(leaf, vec3(.016,.06,.34), band); s.metal = 1.-band; s.rough = .34; s.emissive += s.albedo*sunny*(.05+.16*(1.-band)*saturate(S)+.55*pow(mu, 6.)); }
      else if (part < 3.5){ float a = vK.z, e = abs(vUV.x-.5)*2., hem = smoothstep(.80, .90, e); vec3 g = mix(glassOf(1., 0.), glassOf(3., 0.), smoothstep(.1, .8, a)); g = mix(g, glassOf(2., 0.), smoothstep(.75, 1., a)); float fold = .72+.28*sin(a*61.+e*2.); s.albedo = mix(pow(g, vec3(.7))*fold, leaf, hem); s.metal = hem*.8; s.rough = .3; s.emissive = pow(g, vec3(.62))*sunny*(through*.95+.20)*(1.-hem)*fold+leaf*hem*sunny*(.06+.5*pow(mu, 6.))+g*fr*2.; } // silk of glass: light goes through it from either side
      else { s.albedo = mix(vec3(.012,.035,.21), leaf, smoothstep(.72, .80, vK.z)); s.metal = smoothstep(.72, .80, vK.z); s.rough = .28; }
      // two eyes, wide apart, ringed with gold like everything here that ever looked at the sun
      if (part < 1.5 && l.x < .16 && l.x > .03){ vec2 e = vec2((l.x-.094)*1.0, abs(l.y)-.190); float r = length(e), a = max(px, .0008); float ball = smoothstep(.0135+a, .0135-a, r), ring = smoothstep(.0205+a, .0205-a, r)*(1.-ball); s.albedo = mix(s.albedo, leaf, ring); s.metal = mix(s.metal, 1., ring); s.albedo = mix(s.albedo, vec3(.004), ball); s.metal *= 1.-ball; s.rough = mix(s.rough, .04, ball); s.emissive *= 1.-max(ball, ring); s.emissive += ball*vec3(1.,.55,.18)*al*smoothstep(.006, .0, length(e-vec2(-.004, .003)))*1.2; }
      // sand that has not slid off yet
      float du = vS.z; if (du > .003){ float L2 = log2(max(px, 1e-5)*512.)+1., thin = 1.-smoothstep(.12, .75, du), run = uTime*.05; vec2 p1 = vec2(l.y*1.3+seed*9., l.x*.80-run), p2 = vec2(l.y*4.6, l.x*.9-run*4.); float n1 = textureLod(tNoise2, p1, max(0., L2+.4)).x, n2 = textureLod(tNoise2, p2+n1*.5, max(0., L2+2.2)).x, n3 = textureLod(tNoise2, l*5.+vec2(0., -run*2.4), max(0., L2+2.6)).x, up = part > .5 && part < 1.5 ? .25 : 1.;
        float lie = exp(-sq(l.y/.40))*.20+.08*smoothstep(.2, .9, l.x), h = n1*.70+n2*.34+n3*.14*(1.-thin)+lie, a0 = 1.08-du*.80, c = smoothstep(a0-.05*thin, a0+.13+.22*thin, h)*up*smoothstep(0., .16, du), rl = sin((l.x*2.1+l.y*sign(l.y)*.4+n1*.35)*170.)*smoothstep(.0045, .0012, px)*(1.-thin);
        s.albedo = mix(s.albedo, vec3(.60,.365,.175)*(.74+.26*n3+.24*(n2-.4)+.10*rl), c); s.metal *= 1.-c; s.rough = mix(s.rough, .85, c); s.emissive *= 1.-c*.97; s.param2 *= 1.-c; s.N = normalize(mix(s.N, bumpN(N, vWP, (min(h-a0, .30)*(1.1-.75*thin)+n1*.25)*vS.x+rl*.010), saturate(c*1.4)*(1.-.5*thin))); }` });
    const mesh = (g, i0, m, name) => { const c = give(g, i0, m), q = surfaceMesh(g, this.surf, { shadow: true, cull: false, dynamic: false, name }); q.userData.i0 = i0; scene.add(q); return [q, c]; }, hi = { low: [16, 40], medium: [22, 60] }[tier] || [28, 88], lo = { low: [8, 20], medium: [10, 28] }[tier] || [14, 40];
    this.meshes = [mesh(shape(...hi), 0, 1, 'manta'), mesh(shape(...lo), 1, n - 1, 'mantas')];
    // ---- what the sand does when it is lifted into the sky and let go: it hangs behind the wing in a curtain. Every thread falls from where the wing was when it left
    { const nv = tier === 'low' ? 36 : 72, nw = tier === 'low' ? 9 : 16, P = [], I = []; for (let j = 0; j <= nw; j++) for (let i = 0; i <= nv; i++) P.push(i / nv * 2 - 1, j / nw, 0); for (let j = 0; j < nw; j++) for (let i = 0; i < nv; i++) { const a = j * (nv + 1) + i, b = a + nv + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); this.cc = give(g, 0, n);
      this.veil = makeFX({ name: 'sand-veil', blend: 'over', uniforms: this.u, side: THREE.DoubleSide, attributes: 'in vec4 iA, iB, iC;', varyings: 'vec4 vQ; float vD; float vLit', vertexPars: `${FLY} uniform float uNow, uV, uRate;`, vertex: /* glsl */`
        float ago = position.y*position.y*3.4+position.y*.25, q = abs(position.x), sd = sign(position.x), since = uNow-ago-iC.z; float d = step(0., since)*exp(-since*.36)*iC.w; vQ = vec4(position.x, position.y, uNow-ago, iB.y); vD = d; vLit = 1.;
        if (d < .004 && uNow-iC.z > 14.) { P = vec3(0., -1e4, 0.); } else { mat3 M; vec3 l = vec3(wingEdge(q).y-.012-.25*fract(sin(floor(position.x*36.)*12.9898)*43758.5)*.12, 0., position.x*${f(SPAN)}); vec3 p = fly(l, 0., iA, iB, iC.y, uWhale.x-uV*ago, uWhale.w-uRate*ago, M); float fall = 11.*(ago-(1.-exp(-ago*.9))/.9); vec3 nz = textureLod(tNoise3, p*.021+vec3(0., uNow*.03, 0.), 0.).xyz-.5; p += M[0]*uV*(1.-exp(-ago*1.3))/1.3*.42; p.y -= fall; p += (nz*vec3(9., 3., 9.)+vec3(uWind.x, 0., uWind.y)*1.6*uWind.z)*ago*.55; P = p; vLit = terrainSun(p); }`,
      fragment: /* glsl */`float n1 = textureLod(tNoise2, vec2(vQ.x*3.1+vQ.w*7., vQ.z*.11), 0.).x, n2 = textureLod(tNoise2, vec2(vQ.x*11.+vQ.w*3., vQ.z*.21), 0.).z, n3 = textureLod(tNoise2, vec2(vQ.x*37., vQ.z*.8), 0.).z; float th = n1*.55+n2*.40+n3*.22, k = smoothstep(.54+.34*vQ.y, .98, th+.32*vD), tip = abs(vQ.x)+(n1-.5)*.5; float a = k*vD*(1.-smoothstep(.30, .95, vQ.y+(n2-.5)*.35))*smoothstep(1.02, .55, tip)*.88*softFade(1.6); if (a < .003) discard; vec3 V = normalize(uCam-vWP); float mu = saturate(dot(-V, uSunDir)); vec3 c = vec3(.66,.42,.21)*(shIrr(vec3(0.,1.,0.))*uAmbient*.42+uSunColor*vLit*(.22+.55*pow(mu, 3.)+1.1*pow(mu, 24.))*(.75+.5*n3)); o = vec4(applyFog(c, uCam, vWP)*a, a);` });
      const m = this.vm = new THREE.Mesh(g, this.veil); m.frustumCulled = false; m.name = 'sand-veil'; m.renderOrder = 6; fx.add(m); }
    // ---- and where it broke through, the dune throws up a crown, like milk when a drop falls in: sheets of sand that tear into threads, and fall
    { const na = tier === 'low' ? 72 : 160, nr = tier === 'low' ? 8 : 14, P = [], I = []; for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) P.push(i / na, j / nr, 0); for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + na + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I);
      const E = this.crowns = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(CROWNS * 4).fill(-99), 4)); g.setAttribute('iE', E[0]); g.setAttribute('iF', E[1]); g.instanceCount = CROWNS; this.crownAt = 0;
      this.crown = makeFX({ name: 'sand-crown', blend: 'over', uniforms: this.u, side: THREE.DoubleSide, attributes: 'in vec4 iE, iF;', varyings: 'vec4 vQ; float vLit', vertexPars: 'uniform float uNow;', vertex: /* glsl */`
        float t = uNow-iE.w, a = position.x*TAU, v = position.y, S = length(iF.xy), sd = iF.z; vec2 d = iF.xy/max(S, .01), e = vec2(-d.y, d.x); vLit = 1.; vQ = vec4(position.x, v, t, sd); if (t < 0. || t > 6.5 || S < .1) P = vec3(0., -1e4, 0.); else {
          float n1 = textureLod(tNoise2, vec2(position.x*2.+sd, .13+sd), 0.).x, n2 = textureLod(tNoise2, vec2(position.x*7.+sd, .61), 0.).x, k = sqrt(S/${f(DISC)}), up = (13.+20.*n1+12.*(n2-.5))*k*iF.w, out_ = (3.+7.*v+4.*(n1-.5))*k; vec2 r = d*cos(a)*S*.34+e*sin(a)*S*.62, rd = normalize(r+1e-4), q = iE.xz+r*(.72+.28*v)+rd*out_*t*(.35+.65*v)+d*t*5.*v*k; q += (vec2(textureLod(tNoise2, vec2(position.x*5., v*.7+t*.07+sd), 0.).x, textureLod(tNoise2, vec2(position.x*5.+.5, v*.7-t*.06+sd), 0.).x)-.5)*(1.+t)*2.2*k+uWind.xy*uWind.z*t*t*.16*v;
          float y = up*pow(v, .72)*t-.5*6.2*t*t*mix(.55, 1., v); P = vec3(q.x, terrainH(q)-1.2+max(y, -1.)*smoothstep(0., .12, v+.02), q.y); vLit = terrainSun(P); }`,
        fragment: /* glsl */`float n1 = textureLod(tNoise2, vec2(vQ.x*4.+vQ.w, vQ.y*.35-vQ.z*.05), 0.).x, n2 = textureLod(tNoise2, vec2(vQ.x*19.+vQ.w*3., vQ.y*.55-vQ.z*.10), 0.).z, n3 = textureLod(tNoise2, vec2(vQ.x*61., vQ.y*1.7-vQ.z*.2), 0.).z, tear = saturate(vQ.z*.26), th = n1*.60+n2*.42+n3*.24; float a = smoothstep(.10+tear*.60+vQ.y*.20, .40+tear*.60+vQ.y*.20, th)*smoothstep(1.02, .74, vQ.y+(n2-.5)*.5)*smoothstep(6.2, 2.4, vQ.z)*.96*softFade(2.2); if (a < .003) discard; vec3 V = normalize(uCam-vWP); float mu = saturate(dot(-V, uSunDir)); vec3 c = vec3(.66,.42,.21)*(shIrr(vec3(0.,1.,0.))*uAmbient*.42+uSunColor*vLit*(.17+.62*pow(mu, 3.)*(1.25-1.15*a)+1.7*pow(mu, 20.)*(1.10-1.05*a))*(.62+.70*n3)); o = vec4(applyFog(c, uCam, vWP)*a, a);` });
      const m = this.cm = new THREE.Mesh(g, this.crown); m.frustumCulled = false; m.name = 'sand-crown'; m.renderOrder = 5; fx.add(m); }
    this.mind(); while (this.laid < this.head + 40) this.lay(); this.update(0, 0);
  }

  // ------------------------------------------------------------------ where they go
  land(x, z) { return this.world.terrain.bare(x, z); }
  /** asleep they circle whoever walks above them, near enough to be noticed. Awake they fly where they are looked at, and every third turn goes through a dune instead of over it */
  mind() {
    const P = this.player.pos, R = this.R || rng(5), p = this.p, a = atan2(p.z - P.z, p.x - P.x), d = hypot(p.x - P.x, p.z - P.z); this.legs++; if (R() < .22) this.sense *= -1;
    if (this.asleep) { const n = a + this.sense * (.9 + .5 * R()), r = d > 420 ? 90 : 62 + 120 * R(), x = P.x + cos(n) * r, z = P.z + sin(n) * r; this.go([x, this.land(x, z) - 11, z], { reach: 34, pace: 9 + 3 * R(), tight: .9 }); return; }
    const n = a + this.sense * (.75 + .7 * R()), r = 120 + 170 * R(), x = P.x + cos(n) * r, z = P.z + sin(n) * r, h = this.land(x, z); this.under = this.legs % 3 === 2 && h > -4; this.go([x, h + (this.under ? -13 : 20 + 34 * R()), z], { reach: 46, pace: this.speed * (this.under ? 1.35 : .85 + .3 * R()), steep: .40, tight: .95 });
  }
  floor(x, z) { const h = this.land(x, z); return this.asleep || this.under || this.pass ? h - 40 : h + (this.ridden ? 6.5 : 13); }
  avoid(p, W, d) { if (this.asleep) { const l = hypot(d.x, d.z) || 1; W.y = clamp((this.land(p.x + d.x / l * 26, p.z + d.z / l * 26) - 11 - p.y) / 26, -.8, .8) * hypot(W.x, W.z); } }
  /** somebody sings. It comes through the sand, where nobody sees it, and rises exactly there */
  answer(p) {
    if (this.ridden || hypot(p.x - this.pos.x, p.z - this.pos.z) > this.hears || this.t < (this.due || -99) + 9 || (this.pass && this.t - this.pass.t < 60 && p.distanceTo(this.pass.c) < 25)) return; this.called = this.t; this.next = min(this.next, this.t + 1.2);
    const o = this.p, a0 = atan2(this.d.z, this.d.x), run = 46, S = this.size, h0 = this.land(p.x, p.z); let best = null;
    for (let i = 0; i < 24; i++) { const a = a0 + i / 12 * PI, ux = cos(a), uz = sin(a); for (const e of [0, 70, 170]) { const q = dubins(o.x + cos(a0) * e, o.z + sin(a0) * e, a0, p.x - ux * run, p.z - uz * run, a, .80 * S), len = e + q.len; let cost = len + max(0, 170 - len) * 3; const g = (this.land(p.x + ux * 60, p.z + uz * 60) - h0) / 60, g0 = (h0 - this.land(p.x - ux * 40, p.z - uz * 40)) / 40; cost += max(0, g - .1) * 700 + max(0, -g0 - .25) * 500; if (best && cost >= best.cost) continue;
      const P = [], put = (x, z, s) => P.push([x, 0, z, s]); let u = e; if (e) put(o.x + cos(a0) * e * .5, o.z + sin(a0) * e * .5, e * .5 - len - run); q.trace(9, (x, z) => { u += 9; put(x, z, u - len - run); }); for (let k = -run + 6; k <= 150; k += 8) put(p.x + ux * k, p.z + uz * k, k);
      let hit = 0; for (const [x, , z, s] of P) if (this.posts.some(([X, Z, r, H]) => r < 170 && s < 0 && hypot(X - x, Z - z) < r * .8 && h0 < H - 40)) hit++; cost += hit * 90; if (!best || cost < best.cost) best = { cost, P, len }; } }
    const y0 = o.y, L = best.len + run, sm = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, low_ = this.asleep ? -8 : -10; // down, along under the sand, and up: its back is where the feet are when the middle of it is there
    for (const q of best.P) { const [x, , z, s] = q, h = this.land(x, z), dn = sm(0, min(150, max(70, L * .45)), s + L), lift = this.asleep ? 2.2 * exp(-sq(s / 34)) : sm(-46, 0, s) * (.4 - low_); let y = (y0 + (h + low_ - y0) * dn) + lift; if (s > 0 && !this.asleep) y = max(h0 + .4 + s * .24, h + sm(4, 60, s) * 16); q[1] = y; } // the ground swells, sinks again, and by then its back is there
    this.pass = { c: p.clone(), t: this.t, P: best.P.map(q => q.slice(0, 3)), i: 0 }; this.under = false;
  }
  /** the great wave has left from pos. It crosses the crest above the valley, the light falls on the sand there, one breath, and then */
  rise(pos) { if (!this.asleep) return this.due; const c = CREST, far = hypot(pos.x - c[0], pos.z - c[1]); this.due = this.t + max(3.4, far / 120 + 1.5); this.burst(c, WAY, this.due - this.t); return this.due; }
  /** the crest it will come out of, the way it goes then, and when (seconds from now) */
  burst(c, dir, when, pace = 19) {
    const l = hypot(...dir), ux = dir[0] / l, uz = dir[1] / l, top = this.land(c[0], c[1]), path = s => { const x = c[0] + ux * s, z = c[1] + uz * s, h = this.land(x, z), k = clamp((s + 58) / 100, 0, 1), y = h - 12 + (top + 17 - h + 12) * k * k * (3 - 2 * k); const d = clamp((s - 46) / 88, 0, 1), over = top + 17 + 5 * (1 - exp(-max(0, s - 42) / 20)), low_ = h + 21 + max(0, s - 150) * .16; return [x, s < 42 ? y : max(over + (low_ - over) * d * d * (3 - 2 * d), h + 18), z]; };
    this.u.uGate.value = this.pave(path, -490, 400, when, pace); this.asleep = false; this.under = false; this.stirs = 1; this.wake = 1; this.go([c[0] + ux * 520 + 60, 60, c[1] + uz * 520 - 200], { pace, reach: 80 }); this.I.forEach(q => { q.was = -20; q.out = -99; q.open = 0; q.dust = 1; });
  }
  /** it comes to look at somebody: out of the sun, over his head in so many seconds. The light through its wings gets there first. Answers the way it goes */
  visit(p, when, pace = 21) {
    const h0 = p.y; let best = null; for (const a of [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6]) for (const o of [7, -34, 40]) { const ux = WAY[0] * cos(a) - WAY[1] * sin(a), uz = WAY[1] * cos(a) + WAY[0] * sin(a), at = s => { const x = p.x + ux * s - uz * o, z = p.z + uz * s + ux * o; return [x, max(h0 + 21 + max(0, abs(s) - 90) * .10, this.land(x, z) + 17), z]; }; let cost = abs(a) * 1.4 + abs(o) / 24; for (let s = -260; s <= 260; s += 10) { const [x, y, z] = at(s); for (const [X, Z, r, H] of this.posts) if (y < H + 8 && hypot(x - X, z - Z) < r * .92) cost += 1; if (abs(s) < 60) cost += max(0, y - h0 - 26) * .05; } if (!best || cost < best.cost) best = { cost, at, way: [ux, uz] }; }
    this.u.uGate.value = -1e6; this.asleep = this.under = false; this.pave(best.at, -430, 200, when, pace); this.mind(); this.I.forEach(q => { q.was = 1; q.open = 1; q.dust = min(q.dust, .35); q.out = min(q.out, this.t - 9); q.deep = 1; }); return best.way;
  }
  rouse() { this.asleep = false; this.under = false; if (this.t < 1 || this.u.uGate.value < 0) { this.u.uGate.value = this.head + 60; this.wake = max(this.wake, .3); } this.world.emit('rouse', this); this.mind(); }

  /** only the great wave wakes them, not a single bell */
  ready() { const s = this.world.story.state; return s === 'wave' || s === 'alive'; }

  // ------------------------------------------------------------------ what each of them does
  /** the middle of animal i, as the shader has it */
  whereabouts(q) {
    const { A, B } = q, sc = A[3] * DISC, gt = this.u.uGate.value, lag = h => { if (!q.i) return 0; const k = clamp((h - gt) / 460, 0, 1), e = +EARLY[0] + EARLY[1] * A[0]; return e + (A[0] - e) * k * k * (3 - 2 * k); }, l0 = lag(this.head), u = this.head - l0 - .42 * sc, k = clamp((u - gt + 15) / 165, 0, 1), g = k * k * (3 - 2 * k), L = this.frame(u), a1 = u * .0090 + B[1] * 20, a2 = u * .0113 + B[1] * 37, S = A[1] * (.62 + .38 * g), T = q.T.copy(this.fT), H = q.H.copy(this.fR); q.pos.copy(this.fC).addScaledVector(H, S * (1 + .28 * sin(a1))); q.pos.y += (A[2] + B[3] * sin(a2)) * g; T.addScaledVector(H, S * .28 * .0090 * cos(a1)); T.y += B[3] * .0113 * cos(a2) * g; T.normalize(); q.lean = L; q.sc = sc; q.u = u; q.run = 1 - l0 + lag(this.head - 1); return q;
  }
  ground(x, z, y) {
    if (this.asleep) return null; let best = null; const o = this.out;
    for (const q of this.I) { const sc = q.sc; if (!sc || abs(q.pos.y - y) > 26 || hypot(x - q.pos.x, z - q.pos.z) > SPAN * sc) continue; const T = q.T, H = q.H, tl = hypot(T.x, T.z) || 1, tx = T.x / tl, tz = T.z / tl, dx = x - q.pos.x, dz = z - q.pos.z, on = dx * tx + dz * tz, e = dx * H.x + dz * H.z, X = .42 - on / sc / tl, Zl = e / cos(q.lean) / sc, k = abs(Zl) / SPAN; if (k > .97) continue; const [a, b] = edge(k), c = (X - a) / (b - a); if (c < .01 || c > .985) continue;
      const ph = this.beats * q.B[2] + q.B[0], h = beat(k, X, ph, q.B[1]), hs = (beat(min(1, k + .03), X, ph, q.B[1]) - h) / (.03 * SPAN) * sign(Zl), cy = T.y / tl, Y = q.pos.y + on * cy + (top(c, k, X) + h * q.open) * sc / max(.5, cos(q.lean) * tl) - tan(q.lean) * e; if (Y < y - 14 || (best !== null && Y < best)) continue; best = Y;
      const side = hs * q.open - tan(q.lean) + (top(c, min(1, k + .02), X) - top(c, k, X)) / (.02 * SPAN) * sign(Zl), rise = (beat(k, X, ph + .02, q.B[1]) - h) / .02 * this.rate * q.B[2] * sc * q.open; o.y = Y; o.normal.set(-tx * cy - H.x * side, 1, -tz * cy - H.z * side).normalize(); o.vel.set(T.x * this.v * q.run, T.y * this.v * q.run + rise, T.z * this.v * q.run); o.who = q;
      if (abs(Y - y) < 1.4 && !q.i) this.touched = this.t; const still = 1 - min(1, this.player.I?.m || 0); if (k > .06) { const m = -sign(e) * min(1, (k - .06) * 4) * (1.2 + 4.2 * still); o.vel.x += H.x * m; o.vel.z += H.z * m; } if (abs(X - .46) > .22) { const m = sign(X - .46) * (abs(X - .46) - .22) * 9 * still; o.vel.x += tx * m; o.vel.z += tz * m; } }
    return best === null ? null : o;
  }
  update(dt, t) {
    const u = this.u, sing = this.pass; if (this.asleep && dt > 0) { const P = this.player.pos, far = hypot(this.pos.x - P.x, this.pos.z - P.z); if (far > 430) { const c = G.uCamFwd.value, l = hypot(c.x, c.z) || 1, X = P.x - c.x / l * 120 + c.z / l * 90, Z = P.z - c.z / l * 120 - c.x / l * 90; this.place([X, this.land(X, Z) - 11, Z], [c.x / l, 0, c.z / l]); this.mind(); } } this.swim(dt, t); // whoever walks here, some of them are always near
    if (sing && this.pass) { const q = hypot(this.pos.x - this.pass.c.x, this.pos.z - this.pass.c.z); this.pace = q > 260 ? 34 : q > 110 ? 20 : 8.5; this.v += (this.pace - this.v) * min(1, dt * .7); } else if (this.asleep) this.v += (this.pace - this.v) * min(1, dt * .5);
    this.rate = .165 * (.62 + .38 * this.v / this.speed) * (this.d.y > .12 ? 1.35 : 1) * (this.ridden ? .82 : 1); const b = dt * this.rate; this.beats += b; u.uWhale.value.w = this.beats; u.uBeatW.value = b; u.uNow.value = t; u.uV.value = this.v; u.uRate.value = this.rate;
    // each of them: over the sand or under it, wings folded for the plunge, sand on its back
    let any = false; const K = this.k, C = this.C, shown = [];
    for (const q of this.I) { this.whereabouts(q); const h = this.land(q.pos.x, q.pos.z), sc = q.sc, d = q.deep = (q.pos.y - h) / sc, up = q.T.y; if (dt > 0) {
        const wet = d < .02; if (wet) { q.dust = min(1, q.dust + dt * 1.5); } else q.dust = max(0, q.dust - dt * (q.dust > .5 ? .13 : .055)); if (q.was < .02 && d >= .02 && !this.asleep) { q.out = t; q.sand = 1; this.erupt(q, h, 1); } else if (q.was >= .02 && d < .02 && !this.asleep) this.erupt(q, h, -1); if (q.was === -20) q.was = d; else q.was = d;
        const want = d < .10 && !(this.ridden && !q.i) ? (up > -.1 ? .30 : .12) : up < -.50 ? .6 : 1; q.open += (want - q.open) * min(1, dt * (want > q.open ? 1.05 : 1.6)); if (!this.asleep && abs(d) < .20) this.plough(q, h, d, dt); }
      const j = q.i * 4; C[j] = q.dust; C[j + 1] = q.open; C[j + 2] = q.out; C[j + 3] = t - q.out < 16 ? 1 : 0; if (d > -.25) any = true; if (d > .04) shown.push(q); }
    for (const [m, c] of this.meshes) { m.visible = !this.asleep && any; const i0 = m.userData.i0; c.array.set(C.subarray(i0 * 4, i0 * 4 + c.array.length)); c.needsUpdate = true; } this.cc.array.set(C); this.cc.needsUpdate = true; this.vm.visible = !this.asleep && this.I.some(q => t - q.out < 15); this.cm.visible = t - (this.lastCrown ?? -99) < 7;
    this.ridges(dt, t, K); this.cast(shown, K);
    const s = this.next; if (dt > 0 && t > s) { this.next = t + (this.asleep ? 21 : 26) + 13 * sin(t * 5.3); this.audio?.play?.('manta', { pos: this.head3, gain: this.asleep ? .7 : 1, deep: this.asleep }); }
  }
  /** the ridges that run through the dunes: up to five of them, nearest first, read by the land itself */
  ridges(dt, t, K) {
    const cam = this.engine.camera.position, a = K.uRise.value, b = K.uRiseB.value, L = this.ridgeOf ||= []; let n = 0; const list = this.asleep ? this.I.slice(0, 3) : this.I.filter(q => q.deep < .12 && q.deep > -1.1).sort((p, q) => p.pos.distanceToSquared(cam) - q.pos.distanceToSquared(cam)).slice(0, RIDGES);
    for (let i = 0; i < RIDGES; i++) { const q = list[i]; if (!q) { b[i].x = 0; continue; } const st = this.asleep ? this.stirs * (i ? .55 : 1) : clamp((.12 - q.deep) / .12, 0, 1) * clamp((q.deep + 1.1) / .5, 0, 1), tl = hypot(q.T.x, q.T.z) || 1, X = q.T.x / tl, Z = q.T.z / tl, old = q.head2 || [X, Z], w = dt > 0 ? (X * old[1] - Z * old[0]) / max(dt * this.v, .02) : 0; q.bend = (q.bend || 0) + (clamp(-w, -.02, .02) - (q.bend || 0)) * min(1, dt * 1.5); q.head2 = [X, Z]; const f0 = q.sc * .30; a[i].set(q.pos.x + X * f0, q.pos.z + Z * f0, X, Z); b[i].set(3.0 * st * sqrt(q.sc / DISC), .46 * q.sc, q.bend || 0, q.sc); n++; }
    K.uRiseN.value = n;
    if (this.asleep && dt > 0 && F.fx) for (let i = 0; i < min(n, 3); i++) { const q = list[i], fx = F.fx, w = b[i].y, H = b[i].x; for (let k = fx.owed('ridge' + i, 90 * (i ? .5 : 1), dt); k-- > 0;) { const back = Math.random() ** 1.5 * 34, s = Math.random() < .5 ? 1 : -1, off = s * (1.5 + back * .30 + Math.random() * 1.2), x = a[i].x - q.head2[0] * back - q.head2[1] * off, z = a[i].y - q.head2[1] * back + q.head2[0] * off, y = this.world.terrain.heightAt(x, z); if (Math.random() < .16) fx.put(3, x, y + .2, z, q.head2[0] * 2 - q.head2[1] * s * 1.2, .5 + .5 * Math.random(), q.head2[1] * 2 + q.head2[0] * s * 1.2, 1.4 + 1.6 * Math.random(), .8 + 1.3 * Math.random(), 1.1, .12, fx.dust, null); else fx.put(4, x, y + .05, z, -q.head2[1] * s * (1 + 2 * Math.random()) + q.head2[0] * 2, .8 + 2 * Math.random(), q.head2[0] * s * (1 + 2 * Math.random()) + q.head2[1] * 2, .6 + .8 * Math.random(), .010 + .03 * Math.random() ** 2, .7, 9.8, fx.dust, null); } }
  }
  /** the wings nearest to us throw their colours on the ground */
  cast(L, K) {
    const cam = this.engine.camera.position, sun = G.uSunDir.value, S = (this.casting ||= []); S.length = 0; for (const q of L) { if (this.asleep || q.deep < .03) continue; const h = max(0, q.pos.y - this.land(q.pos.x, q.pos.z)), s = h / max(sun.y, .1), x = q.pos.x - sun.x * s, z = q.pos.z - sun.z * s; S.push([hypot(x - cam.x, z - cam.z) / q.sc, q]); } S.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < 3; i++) { const q = S[i]?.[1], c = K.uCast.value[i], d = K.uCastT.value[i], r = K.uCastR.value[i], p = K.uCastP.value[i]; if (!q) { c.w = 0; continue; } const T = q.T, H = q.H, Q = this.fQ.crossVectors(H, T).normalize(), l = q.lean; c.set(q.pos.x, q.pos.y, q.pos.z, q.sc); d.set(T.x, T.y, T.z); r.set(H.x * cos(l) - Q.x * sin(l), H.y * cos(l) - Q.y * sin(l), H.z * cos(l) - Q.z * sin(l)); p.set(this.beats * q.B[2] + q.B[0], q.B[1], q.open * (1 - q.dust * .8) * clamp((q.deep - .03) / .12, 0, 1), 0); }
  }
  /** it breaks through the crest, or dives home into it */
  erupt(q, h, way) {
    const fx = F.fx, cam = this.engine.camera.position; if (!fx || q.pos.distanceTo(cam) > 620) return; const k = q.sc / DISC, S = q.sc, T = q.T, H = q.H, big = k * (way > 0 ? 1 : .7); this.audio?.play?.('dune', { pos: q.pos, gain: min(1, .4 + .6 * k) * (way > 0 ? 1 : .7) }); this.world.emit('dune', q); const c = fx.dust, [E, D] = this.crowns, n = this.crownAt++ % CROWNS, tl = hypot(T.x, T.z) || 1; E.setXYZW(n, q.pos.x + T.x * S * .1, 0, q.pos.z + T.z * S * .1, this.u.uNow.value); D.setXYZW(n, T.x / tl * S, T.z / tl * S, Math.random(), way > 0 ? (q.i ? 1 : 1.35) : .62); E.needsUpdate = D.needsUpdate = true; this.lastCrown = this.t;
    for (let i = 0; i < 260 * big; i++) { const a = Math.random() * TAU, r = sqrt(Math.random()) * S * .42, x = q.pos.x + H.x * cos(a) * r * 1.5 + T.x * sin(a) * r * .7, z = q.pos.z + H.z * cos(a) * r * 1.5 + T.z * sin(a) * r * .7, y = this.world.terrain.heightAt(x, z), up = (4 + 15 * Math.random() ** 1.5) * sqrt(k), out = 2 + 6 * Math.random(); fx.put(4, x, y + .1, z, T.x * this.v * .5 + H.x * cos(a) * out, up, T.z * this.v * .5 + H.z * cos(a) * out, 2 + 2 * Math.random(), .02 + .12 * Math.random() ** 4, .25, 9.8, c.map(v => v * (.8 + .4 * Math.random())), null); }
    for (let i = 0; i < 64 * big; i++) { const a = Math.random() * TAU, r = sqrt(Math.random()) * S * .45, x = q.pos.x + H.x * cos(a) * r * 1.4 + T.x * sin(a) * r * .6, z = q.pos.z + H.z * cos(a) * r * 1.4 + T.z * sin(a) * r * .6, y = this.world.terrain.heightAt(x, z), s = Math.random(); fx.put(3, x, y + 1, z, T.x * this.v * .35 + H.x * cos(a) * 5, (3 + 9 * s) * sqrt(k), T.z * this.v * .35 + H.z * cos(a) * 5, 2.6 + 3 * Math.random(), S * (.07 + .15 * Math.random()), .9, .40, c, null); }
  }
  /** half in, half out: the sand boils along both wings */
  plough(q, h, d, dt) {
    const fx = F.fx, cam = this.engine.camera.position; if (!fx || q.pos.distanceTo(cam) > 420) return; const T = q.T, H = q.H, S = q.sc, k = 1 - abs(d) / .20;
    for (let n = fx.owed('plough' + q.i, 260 * k * S / DISC, dt); n-- > 0;) { const e = (Math.random() * 2 - 1), w = e * SPAN * (.25 + .75 * q.open), back = (Math.random() - .35) * .8, x = q.pos.x + H.x * w * S - T.x * back * S, z = q.pos.z + H.z * w * S - T.z * back * S, y = this.world.terrain.heightAt(x, z); if (Math.random() < .13) fx.put(3, x, y + .6, z, T.x * this.v * .4 + H.x * e * 3, 1.5 + 3 * Math.random(), T.z * this.v * .4 + H.z * e * 3, 1.8 + 2.2 * Math.random(), S * (.03 + .07 * Math.random()), .9, .4, fx.dust, null); else fx.put(4, x, y + .05, z, T.x * this.v * .55 + H.x * e * (2 + 5 * Math.random()), 2 + 7 * Math.random() ** 2, T.z * this.v * .55 + H.z * e * (2 + 5 * Math.random()), 1.2 + 1.4 * Math.random(), .015 + .07 * Math.random() ** 3, .35, 9.8, fx.dust, null); }
  }
  dispose() { this.surf.dispose(); this.veil.dispose(); this.crown.dispose(); this.k.uRiseN.value = 0; for (const c of this.k.uCast.value) c.w = 0; super.dispose(); }
}
const sq = x => x * x;

// ------------------------------------------------------------------ what the land has to know about them
export const mantaUniforms = () => { const V = (n, w) => Array.from({ length: n }, () => new (w === 3 ? THREE.Vector3 : THREE.Vector4)()); return { uRiseN: { value: 0 }, uRise: { value: V(RIDGES) }, uRiseB: { value: V(RIDGES) }, uCast: { value: V(3) }, uCastT: { value: V(3, 3) }, uCastR: { value: V(3, 3) }, uCastP: { value: V(3) } }; };
/** the height of a ridge around (0,0) running along +x: a wave before the bow, two arms, a furrow. Metres; JS and GLSL agree */
const RIDGE = /* glsl */`
  uniform float uRiseN; uniform vec4 uRise[${RIDGES}], uRiseB[${RIDGES}];
  float ridge(vec2 q, vec4 b){ float w = b.y, k = b.w/${f(DISC)}, a = max(-q.x, 0.), r = q.y-b.z*q.x*q.x*.5, m = abs(r)-(.10*w+.30*a), arm = exp(-sq(m/(1.7*k+.075*a)))*exp(-a/(38.*k))*.62; float bow = exp(-sq(max(q.x, 0.)/(3.4*k)))*exp(-sq((q.x+2.*k)/(15.*k))*step(q.x, -2.*k))*exp(-sq(r/(w*.55))); return b.x*(bow+arm*smoothstep(6.*k, -3.*k, q.x)-.30*exp(-sq(r/(.18*w+.16*a+.5)))*smoothstep(-6.*k, -22.*k, q.x)*exp(-a/(52.*k))); }
  float ridges(vec2 p){ float h = 0.; if (uRiseN < .5) return h; for (int i = 0; i < ${RIDGES}; i++){ vec4 b = uRiseB[i]; if (b.x < .01) continue; vec4 a = uRise[i]; vec2 d = p-a.xy, q = vec2(dot(d, a.zw), dot(d, vec2(-a.w, a.z))); if (q.x > 22. || q.x < -150. || abs(q.y) > 62.) continue; h += ridge(q, b)*smoothstep(150., 100., -q.x)*smoothstep(62., 48., abs(q.y)); } return h; }`;
export const MANTA_DETAIL = `${RIDGE} float landDetail(vec2 p, vec3 n, float dist){ return ridges(p); }`;
/** goes first in the land's surface: tilts it where a ridge runs, and answers how freshly it was turned over */
export const MANTA_LAND = /* glsl */`float turned = 0.; if (uRiseN > .5){ float e = .30+dist*.004, m0 = ridges(vWP.xz); if (abs(m0) > .004){ vec2 g_ = vec2(ridges(vWP.xz+vec2(e, 0.))-m0, ridges(vWP.xz+vec2(0., e))-m0)/e; T_.yz += g_; LN = normalize(vec3(-T_.y, 1., -T_.z)); s.N = LN; slope = 1.-LN.y; turned = smoothstep(.05, .7, abs(m0)+length(g_)*1.2); } }`;
export const MANTA_PARS = /* glsl */`${ENAMEL} uniform vec4 uCast[3], uCastP[3]; uniform vec3 uCastT[3], uCastR[3];
  // sunlight that came through a wing: the rose window walks over the dunes
  vec3 windows(vec3 p){ vec3 c = vec3(0.); for (int i = 0; i < 3; i++){ vec4 C = uCast[i]; if (C.w < 1.) continue; vec3 T = uCastT[i], R = uCastR[i], N = cross(R, T); float nd = dot(uSunDir, N); if (abs(nd) < .05) continue; float t = dot(C.xyz-p, N)/nd; if (t < 0.) continue; vec2 l; float q = 0.; for (int k = 0; k < 2; k++){ vec3 h = p+uSunDir*t-C.xyz; l = vec2(.42-dot(h, T)/C.w, dot(h, R)/C.w); q = abs(l.y)/${f(SPAN)}; if (q > 1.08 || l.x < -.2 || l.x > 1.2) break; t = dot(C.xyz+N*(wingBeat(min(q, 1.), l.x, uCastP[i].x, uCastP[i].y)*uCastP[i].z*C.w)-p, N)/nd; }
    if (q > 1.) continue; vec2 e = wingEdge(q); float in_ = smoothstep(-.012, .035, min(l.x-e.x, e.y-l.x))*smoothstep(1., .94, q), body = exp(-sq(q*${f(SPAN)}/.17)); if (in_ <= 0.) continue; float w; vec3 cell; vec3 g = enamel(l, .004+t*.0045/C.w, uCastP[i].y, w, cell); c += pow(g, vec3(.82))*vec3(1.05,1.35,2.7)*(in_*(1.-body)*(1.-w)*uCastP[i].z*exp(-t*.0022)); } return c; }`;
/** and last: what the wings let through */
export const MANTA_LIGHT = /* glsl */`if (uCast[0].w+uCast[1].w+uCast[2].w > 1.){ vec3 w_ = windows(vWP); s.emissive += s.albedo*w_*uSunColor*(saturate(dot(s.N, uSunDir))*.95+.05)*terrainSun(vWP+vec3(0., .3, 0.)); }`;
/** the same ridge for feet and cameras */
export function ridgeAt(U, x, z) {
  let h = 0; if (U.uRiseN.value < .5) return 0; for (let i = 0; i < RIDGES; i++) { const b = U.uRiseB.value[i]; if (b.x < .01) continue; const a = U.uRise.value[i], dx = x - a.x, dz = z - a.y, X = dx * a.z + dz * a.w, Y = -dx * a.w + dz * a.z; if (X > 22 || X < -150 || abs(Y) > 62) continue; const w = b.y, k = b.w / DISC, A = max(-X, 0), r = Y - b.z * X * X * .5, m = abs(r) - (.10 * w + .30 * A), st = (p, q, v) => { const s = clamp((v - p) / (q - p), 0, 1); return s * s * (3 - 2 * s); }, arm = exp(-sq(m / (1.7 * k + .075 * A))) * exp(-A / (38 * k)) * .62, bow = exp(-sq(max(X, 0) / (3.4 * k))) * (X < -2 * k ? exp(-sq((X + 2 * k) / (15 * k))) : 1) * exp(-sq(r / (w * .55))); h += b.x * (bow + arm * st(6 * k, -3 * k, X) - .30 * exp(-sq(r / (.18 * w + .16 * A + .5))) * st(-6 * k, -22 * k, X) * exp(-A / (52 * k))) * st(150, 100, A) * st(62, 48, abs(Y)); } return h;
}
