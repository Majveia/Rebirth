// A processional dragon as long as the cathedral is high: lacquer, gold leaf, and neon along every line. The dead city has forgotten that it is one; it takes it for a broken sign around the rose.
// When the light comes back the tubes catch, one after the other, from the tail to the brow. Then it lets go of the wall. Sing in the avenue, and it comes to you; stand on its back, and it takes you home through the nave.
import * as THREE from 'three';
import { G, F } from '../../core/globals.js';
import { makeSurface, surfaceMesh } from '../../core/surface.js';
import { BUMP, SEAM } from '../parts/shapes.js';
import { way, DS, LONG, ROSE_Y } from './way.js';
import { dragon, girth, EYE, HINGE, HOLD, ROUND, SADDLE } from './dragonbody.js';
import { NAVE } from './plan.js';
const { sin, cos, abs, hypot, PI, min, max, floor, exp, sqrt, atan2, pow } = Math, PN = 512, LOOP = PN * DS, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mod = (a, n) => ((a % n) + n) % n, mix = (a, b, k) => a + (b - a) * k, f = x => (x < 0 ? `(${(+x).toFixed(4)})` : (+x).toFixed(4));
/** the same colours for the shader and for the lamps: white gold at the brow, then fire, magenta, ultraviolet, and at the tail the blue of a gas flame */
const RAMP = [[0, 1, .66, .24], [.13, 1, .20, .045], [.29, 1, .045, .26], [.56, .42, .06, 1], [.80, .05, .30, 1], [1.02, .04, .85, 1]];
export const ramp = h => { let i = 0; while (i < RAMP.length - 2 && h > RAMP[i + 1][0]) i++; const a = RAMP[i], b = RAMP[i + 1], k = sst(a[0], b[0], h); return [1, 2, 3].map(j => mix(a[j], b[j], k)); };

const BODY = /* glsl */`
  uniform sampler2D tWay; uniform vec4 uDrag, uNeck, uNeckWas, uJaw, uFold, uSink; // metre of the road under its neck now, a frame ago · its own time now, a frame ago — neck: aside, up, turn, nod — jaw, lids, where it looks — legs — how low it lies, where, how far along
  vec3 node(int i){ return texelFetch(tWay, ivec2(((i%${PN})+${PN})%${PN}, 0), 0).xyz; } vec4 back(int i){ return texelFetch(tWay, ivec2(((i%${PN})+${PN})%${PN}, 1), 0); }
  void spine(float u, out vec3 c, out vec4 up){ float x = u*${f(1 / DS)}, i = floor(x), t = x-i; int n = int(i); vec3 a = node(n-1), b = node(n), d = node(n+1), e = node(n+2); c = .5*(2.*b+(d-a)*t+(2.*a-5.*b+4.*d-e)*t*t+(3.*b-a-3.*d+e)*t*t*t); up = mix(back(n), back(n+1), t); }
  vec2 swim(float s, float t){ return vec2(1.25*smoothstep(10., 80., s)*sin(s*.105-t*1.7), .75*smoothstep(10., 70., s)*sin(s*.145-t*1.25+1.3)); }
  // one slice of it, s metres behind the neck: c its middle; columns: forward, back, right
  mat3 slice(float s, int was, out vec3 c){
    float u = (was == 1 ? uDrag.y : uDrag.x)-s, t = was == 1 ? uDrag.w : uDrag.z; vec4 nk = was == 1 ? uNeckWas : uNeck, ua, ub; vec3 a, b; spine(u+.8, a, ua); spine(u-.8, b, ub);
    vec3 T = normalize(a-b), U = normalize(ua.xyz+ub.xyz); U = normalize(U-T*dot(U, T)); vec3 R = cross(T, U); vec2 w1 = swim(s-.8, t)*ua.w, w2 = swim(s+.8, t)*ub.w; float k1 = sq(1.-smoothstep(-6., 26., s-.8)), k2 = sq(1.-smoothstep(-6., 26., s+.8));
    a += R*(w1.x+nk.x*k1)+U*(w1.y+nk.y*k1); b += R*(w2.x+nk.x*k2)+U*(w2.y+nk.y*k2); a.y -= uSink.x*exp(-sq((s-.8-uSink.y)/uSink.z)); b.y -= uSink.x*exp(-sq((s+.8-uSink.y)/uSink.z)); c = (a+b)*.5; T = normalize(a-b); U = normalize(U-T*dot(U, T)); R = cross(T, U);
    float q = smoothstep(12., 0., s), y = nk.z*q, p = nk.w*q; T = T*cos(y)+R*sin(y); R = cross(T, U); vec3 T1 = T*cos(p)+U*sin(p); U = U*cos(p)-T*sin(p); return mat3(T1, U, R); }
  // from the straight dragon of the workshop to the living one. S: slice it hangs on or -1 · how loose · jaw · chance
  void pose(vec3 q, vec3 n, vec4 S, float kind, int was, out vec3 P, out vec3 N, out mat3 M){
    float t = was == 1 ? uDrag.w : uDrag.z, k = S.y; if (S.z > .5){ float a = -uJaw.x, c = cos(a), s = sin(a); vec2 h = vec2(${f(HINGE[0])}, ${f(HINGE[1])}), d = q.xy-h; q.xy = h+vec2(c*d.x-s*d.y, s*d.x+c*d.y); n.xy = vec2(c*n.x-s*n.y, s*n.x+c*n.y); }
    float s = max(-q.x, 0.); vec3 l = vec3(max(q.x, 0.), q.yz);
    if (S.x >= 0.){ s = S.x; l.x = q.x+s; float fr = step(s, 70.), a = (fr > .5 ? uFold.x : uFold.y)+uFold.z*sin(t*1.1+(fr > .5 ? 0. : 1.9)+step(0., q.z)*2.6); a *= .35+.65*k; float c = cos(a), e = sin(a); vec2 h = vec2(0., -.65), d = l.xy-h; l.xy = h+vec2(c*d.x-e*d.y, e*d.x+c*d.y); n.xy = vec2(c*n.x-e*n.y, e*n.x+c*n.y); }
    if (k > 0. && kind > 3.5){ float h = S.w*37., g = k*k; if (kind < 4.5){ l.y += g*(1.3*sin(t*1.5-k*4.2+h)+.45*sin(t*3.3-k*9.+h)); l.z += sign(q.z)*g*1.0*sin(t*1.15-k*3.4+h*1.7); } else { l.y += g*(.42*sin(t*2.3-k*4.6+h)+.20*sin(t*5.1-k*8.+h*2.3)); l.z += g*(.42*sin(t*1.9-k*4.1+h*1.9)+.16*sin(t*4.3-k*7.+h)); } } else if (k > 0. && S.x < 0. && kind > .5) l.z += k*.8*sin(t*2.1-s*.4+S.w*9.);
    vec3 c; M = slice(s, was, c); P = c+M*l; N = M*n; }
`;
const LOOK = /* glsl */`
  uniform vec4 uLit; // metres of it that burn, counted from the tail · seconds since it last raised its voice · how bright · how much of it lives in the glass alone
  vec3 fire(float h){ vec3 c = vec3(${RAMP[0].slice(1).map(f)}); ${RAMP.slice(1).map((r, i) => `c = mix(c, vec3(${r.slice(1).map(f)}), smoothstep(${f(RAMP[i][0])}, ${f(r[0])}, h));`).join(' ')} return c; }
  // a tube that has not been lit for a hundred years: it catches, loses it, catches again
  float strike(float s){ float d = uLit.x-(${f(LONG)}-s), h = hash11(floor(s*.42)+3.), on = step(.30+.5*h, hash11(floor(uTime*19.)+h*57.)); float k = smoothstep(0., 2., d)*mix(on, 1., smoothstep(3.+9.*h, 8.+16.*h, d));
#ifdef MIRROR_FRAG
    k = max(k, uLit.w);
#endif
    return k*uLit.z; }
  // a century of soot. The light washes it off as it passes; in the glass it never settled
  float fresh(float s){
#ifdef MIRROR_FRAG
    return 1.;
#else
    return smoothstep(-2., 2.5, uLit.x-(${f(LONG)}-s));
#endif
  }
  float voice(float s){ float a = uLit.y; return a > 6. ? 0. : exp(-sq((s-a*62.)/9.))*exp(-a*.5); }              // its call runs down its body as light
  float march(float s){ return pow(.5+.5*cos((s/58.-uBeat*.25)*TAU), 9.); }                                       // and so does the beat
`;
const AT = 'in vec4 aS;', VAR = 'vec3 vL; vec3 vM; flat vec4 vS; vec3 vF';

export class Dragon {
  constructor({ engine, world, scene, audio, player }) {
    const tier = { low: 0, medium: 1, high: 2, ultra: 3 }[engine.quality.id] ?? 2, W = this.way = way(), D = this.D = new Float32Array(PN * 8), tex = this.tex = new THREE.DataTexture(D, PN, 2, THREE.RGBAFormat, THREE.FloatType);
    Object.assign(this, { engine, world, audio, player, tier, info: new Array(PN), piece: W.r, i: W.bed - 112, head: 0, laid: 0, v: 0, t: 0, own: 0, since: 0, state: 'sleep', goal: null, wish: null, lit: 0, bright: 1, jaw: 0, lid: 0, gaze: [0, 0], neck: [0, -3.1, 0, -.42], sink: 0, sinkAt: 17, fold: [.05, -.05, 0], stood: -9, ridden: false, blind: false, quick: false, rounds: 0, voiced: -9, out: { y: 0, normal: V(0, 1, 0), vel: V() }, a: V(), b: V(), T: V(), U: V(), R: V(), c: V(), p: V(), q: V(), lamps: [], shift: null, pos: V(), called: -99, hears: 420, catch: null });
    const u = this.u = { tWay: { value: tex }, uDrag: { value: new THREE.Vector4() }, uNeck: { value: new THREE.Vector4() }, uNeckWas: { value: new THREE.Vector4() }, uJaw: { value: new THREE.Vector4() }, uFold: { value: new THREE.Vector4() }, uSink: { value: new THREE.Vector4(0, 17, 36, 0) }, uLit: { value: new THREE.Vector4(0, 99, 1, 1) } };
    for (let k = 0; k < 112 + 26; k++) this.lay(); this.head = 112 * DS; this.was = { head: this.head, own: 0, neck: [...this.neck], sink: 0 };
    const geo = dragon(tier), vtx = kind => `mat3 M_, M0_; vec3 N0_, P0_; vec4 S_ = ${kind === 'trunk' ? 'vec4(-1., 0., 0., 0.)' : 'aS'}; float K_ = ${kind === 'neon' ? 'uv.y' : kind === 'skin' ? 'min(floor(uv.x), 3.)' : '0.'}; vec3 q_ = position; ${kind === 'trunk' ? 'q_.yz *= 1.+.012*sin(uDrag.z*.9+q_.x*.06);' : ''} pose(q_, normal, S_, K_, 0, P, N, M_); pose(q_, normal, S_, K_, 1, PP, N0_, M0_); vL = position; vM = normal; vS = S_; vF = M_[0];`;
    // ---------------------------------------------------------------- the trunk: twenty-two rows of lacquered tiles, light behind them
    const trunk = this.trunk = makeSurface({ name: 'dragon-scales', shadow: false, uniforms: u, varyings: VAR, vertexPars: BODY, vertex: vtx('trunk'), fragmentPars: BUMP + SEAM + LOOK, surface: /* glsl */`
      float s0 = -vL.x, h = s0/${f(LONG)}, r = length(vL.yz), a = vUV.y, px = distance(uCam, vWP)*uProjInfo.y*2.*uRes.w/max(.22, abs(dot(s.N, V))), on = strike(s0), beat = march(s0), say = voice(s0); vec3 T = normalize(vF), A = normalize(s.N*dot(T, s.N)-T), B = cross(T, s.N); float m_ = min(a, TAU-a), belly = smoothstep(2.16, 2.20, m_);
      float n1 = textureLod(tNoise2, vec2(vUV.x*.031, a*.9), 0.).z; vec3 gold = vec3(1.,.70,.31); s.rough = .16; s.metal = 0.; s.model = M_CLEARCOAT; s.param = .15+.5*h; s.param2 = .55;
      if (belly < .5){
        vec2 p = vec2(vUV.x, a*${f(ROUND / (2 * PI))}); float i = floor(p.x), o1 = .5*mod(i-1., 2.), o2 = .5*mod(i, 2.), j = floor(p.y-o1), cw = r*${f(2 * PI / ROUND)}; vec2 l = vec2(p.x-i+1., p.y-o1-j-.5), id = vec2(i-1., mod(j, ${f(ROUND)})); float w = .5*(1.-sq(max(l.x-.72, 0.)/1.26)), e = w-abs(l.y), leak = 0., d; // the tile in front lies on top; where it ends one sees the next
        if (e < 0.){ leak = -e*cw; j = floor(p.y-o2); l = vec2(p.x-i, p.y-o2-j-.5); id = vec2(i, mod(j, ${f(ROUND)})); d = .5*cw; } else d = e*cw/sqrt(1.+sq(1.6*max(l.x-.72, 0.)));
        float c1 = hash12(id+7.), c2 = hash12(id*1.7+31.), far = smoothstep(.10, .42, px/cw), tip = l.x*.5, rim = smoothstep(.055*cw+.012, .02*cw, d)*(leak > 0. ? 0. : 1.), keel = 1.-smoothstep(0., .10, abs(l.y));
        vec2 g = vec2(.34+.5*(c1-.5)*.3, sign(l.y)*(.30-.18*keel)); g += vec2(max(l.x-.72, 0.)*1.3, l.y*2.6)*rim*2.2; g += (vec2(n1, c2)-.5)*.12; s.N = normalize(s.N-(A*g.x+B*g.y)*(1.-far)*.62);
        vec3 c = fire(h+.045*(c1-.5)), N0 = normalize(vN), Lc, Lf; float wear = smoothstep(.30, .55, n1+.25*c2), gl = mix(rim*wear, .16, far); vec3 tint = mix(vec3(.030,.008,.009), mix(vec3(.34,.016,.012), c*.26, smoothstep(.05, .5, h)), .35+.65*c1)*(.6+.7*n1); s.albedo = mix(tint*.22, gold*(.55+.4*n1), gl); tint = mix(tint, gold*.35, gl); s.metal = gl; s.rough = mix(.14+.16*(1.-wear), .30, gl); s.ao = mix(mix(1., .45, exp(-leak*22.)*step(.0001, leak)), .85, far);
        // the tubes along its crest and its flanks throw their light over the wet tiles: lines of light, each seen from where the tile lies
        float side = a < 3.14159 ? 1. : -1., rc = r+.45+.45*r, rf = r+.42, df = 2.18-m_; Lc = -B*side*rc*sin(m_)+N0*(rc*cos(m_)-r); Lf = B*side*rf*sin(df)+N0*(rf*cos(df)-r); float lc = length(Lc), lf = length(Lf), own = saturate(dot(s.N, Lc)/lc+.10)/(lc+.35)*1.5*smoothstep(3.5, 6.5, s0)+saturate(dot(s.N, Lf)/lf+.12)/(lf+.25)*1.1;
        float gr = mix(sq(saturate(tip*1.05)), .30, far), up = mix(exp(-leak*15.)*step(.0001, leak), .16, far), low = smoothstep(.5, 2.1, m_), spark = step(.990, hash12(id+floor(uTime*5.+c1*7.)))*(1.-far);
        s.emissive = on*(c*tint*own*(3.0+7.*beat+14.*say)+c*gr*(.012+.10*low*c1+(1.5*beat+6.*say)*(.3+c2))+fire(h-.05)*up*(.12+.62*low+2.2*beat+6.*say)+mix(c, vec3(1.), .4)*spark*3.*gr);
      } else { // under it, the ribs of a paper lantern, and somebody has painted waves and clouds on every sheet
        float y = (a-3.14159)/.98, x = vUV.x*.345, i = floor(x), t = x-i, far = smoothstep(.12, .45, px/(r*.6)), d = min(t, 1.-t)*r*.62, c1 = hash11(i+3.), edge = smoothstep(.06, .02, d); vec2 w = vec2(x*2.2, y*1.35); vec4 nz = textureLod(tNoise2, vec2(x*.23, y*.31), max(0., log2(px*70.)));
        vec2 g = w*vec2(1.6, 2.2); g.x += .5*mod(floor(g.y), 2.); vec2 q = vec2(fract(g.x)-.5, fract(g.y)); float R_ = length(q), wave = smoothstep(.10, .03, abs(fract(R_*4.5)-.5)*.5)*step(R_, .62), cloud = smoothstep(.48, .54, nz.x+.22*nz.y), brush = mix(mix(wave*.75, smoothstep(.06, .0, abs(nz.x+.22*nz.y-.52)), .5+.5*step(.5, c1)), .22, far);
        s.N = normalize(s.N-A*(.6*(t-.35))*(1.-far)); vec3 c = mix(vec3(1.,.40,.09), fire(h), .30+.3*smoothstep(.3, 1., h)); s.albedo = mix(vec3(.060,.034,.016)*(.7+.6*nz.z), gold*.55, mix(edge, .1, far)); s.metal = mix(edge, .1, far); s.rough = .32; s.model = M_LIT; s.ao = 1.-.4*edge*(1.-far);
        float paper = (.16+.84*pow(saturate(cos(y*1.45)), 1.6))*(1.-.85*edge*(1.-far))*(.70+.6*c1)*(.62+.75*nz.z)*(1.-.72*brush)*mix(.72, 1., cloud); s.emissive = on*c*paper*(.50+1.5*beat+3.5*say)*mix(1., .75, h); }
      float cl = fresh(s0); s.albedo *= mix(.13, 1., cl); s.rough = mix(.72, s.rough, cl); s.metal *= cl; s.param2 *= cl; if (cl < .5) s.model = M_LIT;` });
    // ---------------------------------------------------------------- the carving: head, legs, teeth, eyes, fins
    const skin = this.skin = makeSurface({ name: 'dragon-carving', shadow: false, side: THREE.DoubleSide, uniforms: u, attributes: AT, varyings: VAR, vertexPars: BODY, vertex: vtx('skin'), fragmentPars: BUMP + SEAM + LOOK + BODY.split('\n')[1] + '\n float sdSeg(vec3 p, vec3 a, vec3 b, float r1, float r2){ vec3 d = b-a; float t = saturate(dot(p-a, d)/dot(d, d)); return distance(p, a+d*t)-mix(r1, r2, t); }\n', surface: /* glsl */`
      if (dot(s.N, V) < 0.) s.N = -s.N; int kind = int(floor(vUV.x+.001)); bool leg = vS.x >= 0.; float s0 = leg ? vS.x : max(-vL.x, 0.), h = s0/${f(LONG)}, px = distance(uCam, vWP)*uProjInfo.y*2.*uRes.w, on = strike(s0), beat = march(s0), say = voice(s0); vec3 q = vL, gold = vec3(1.,.70,.31), c = fire(h); if (leg) q.x += vS.x;
      if (kind == 0){
        vec3 an = abs(vM), nb = vM; vec2 w = an.y > max(an.x, an.z) ? q.xz : an.z > an.x ? q.xy : q.zy; float cur = vUV.y, n1 = fbm(q*1.3, 3), n2 = textureLod(tNoise2, w*.42, max(0., log2(px*.42*512.))).z, fine = 1.-smoothstep(.02, .08, px), grain = vnoise(vec3(q.x*2.2, q.y*17., q.z*17.)+n1*3.), nape = leg ? 1. : max(smoothstep(1.5, .2, q.x), smoothstep(-.95, -1.25, q.y)*smoothstep(5.8, 4.6, q.x));
        // carved wood under old lacquer; gold leaf on everything that stands out, rubbed through where hands have touched it, and small tiles where the head turns into neck
        vec2 g = vec2(w.x*2.9, w.y*3.3); float col = floor(g.x); g.y += .5*mod(col, 2.); vec2 t2 = vec2(fract(g.x), fract(g.y)-.5); float id = hash12(vec2(col, floor(g.y))), arc = t2.x-.55*(1.-4.*t2.y*t2.y), tile = smoothstep(.0, .22, abs(arc))*nape*fine, lipg = smoothstep(.12, .03, abs(arc-.05))*nape*fine;
        float n3 = textureLod(tNoise2, w*1.9+.3, max(0., log2(px*1.9*512.))).z, ridge = smoothstep(.60, .70, cur+.14*(n2-.5)+.10*(n1-.5)+.20*(n3-.5)), fold = smoothstep(.44, .18, cur), leaf = saturate(ridge*smoothstep(.18, .34, n2+.3*ridge)+lipg*.8), inner = leg ? 0. : max(smoothstep(.05, -.03, sdSeg(q, vec3(2.2,-.70,0.), vec3(6.9,-.42,0.), .76, .47)), vS.z*smoothstep(-.80, -.72, q.y+.05*sin(q.x*2.))*smoothstep(.02, .10, .92-abs(q.z)-.10*max(q.x-4.2, 0.)*1.4));
        vec3 lac = mix(vec3(.26,.014,.010), vec3(.040,.007,.010), smoothstep(-.25, .45, n1)); lac = mix(lac, vec3(.16,.075,.035)*(.6+.8*grain), smoothstep(.76, .90, n2+.2*n1)*.7); vec3 tint = lac*(.75+.5*id*nape); s.albedo = mix(tint*.40, gold*(.40+.45*n3), leaf); s.metal = leaf; s.rough = mix(.12+.20*n2, .20+.30*n3, leaf); s.model = M_CLEARCOAT; s.param = .12; s.param2 = .3; s.ao = mix(1., .22, fold)*mix(1., .7, (1.-tile)*nape*fine);
        s.N = bumpN(s.N, vWP, (tile*.022+(grain-.5)*.004+n2*.006+leaf*(.010+.016*smoothstep(.0, .55, worley(w*5.5).x)*smoothstep(.05, .015, px)))*fine);
        // what its own tubes do to it: from above on the brow and the nose, from the side along the lips; and in the folds the light behind the wood
        float own = leg ? .5 : (.55+.55*nb.y)*exp(-max(0., abs(q.y-1.2)-1.2)*.8)+.6*exp(-abs(q.y+.05)*2.2)*smoothstep(.3, 1., an.z); vec3 rf = reflect(-V, s.N); float glint = .18+1.9*pow(saturate(.55+.45*rf.y), 5.)+.55*pow(saturate(.5-.5*rf.y), 7.); // leaf mirrors the tubes above and the street below
        float foil = .25+1.1*smoothstep(.22, .72, .55*n3+.45*vnoise(q*vec3(7.,11.,9.)))*smoothstep(.0, .5, n2+.25); s.emissive = on*(1.-inner)*(c*(mix(tint*1.25, gold*glint*foil*.75, leaf)*own*(1.+1.2*beat+4.*say)+fold*fold*(.14+.9*beat+2.4*say)*(leg ? .4 : 1.)));
        if (inner > .02){ float deep = smoothstep(6.4, 2.2, q.x), open = smoothstep(.04, .45, uJaw.x); s.albedo = mix(s.albedo, vec3(.20,.018,.026), inner); s.metal *= 1.-inner; s.rough = mix(s.rough, .22, inner); s.emissive += inner*on*mix(vec3(1.,.13,.03), vec3(1.,.62,.24), deep*deep)*(.012+open*(.02+1.5*pow(deep, 4.)+3.4*pow(deep, 3.)*exp(-uLit.y*1.1)*step(uLit.y, 6.))); } }
      else if (kind == 1){ float t = vUV.y; s.albedo = mix(vec3(.42,.27,.13), vec3(.82,.76,.64), smoothstep(.05, .5, t)); s.rough = .18; s.model = M_CLEARCOAT; s.param = 0.; s.param2 = 0.; s.emissive = on*mix(c, vec3(1.,.86,.62), .7)*.22*smoothstep(0., .8, t); }
      else if (kind == 2){ // the eye: gold leaf behind crystal, a slit; the lids are lacquer and close like shutters
        vec3 d = normalize(q-vec3(${EYE.slice(0, 2).map(f)}, ${f(EYE[2])}*vS.w)); vec3 f_ = normalize(vec3(.42,.06,.90*vS.w)), r_ = normalize(cross(vec3(0,1,0), f_)), u_ = cross(f_, r_); vec2 e = vec2(dot(d, r_)*vS.w, dot(d, u_)); float op = uJaw.y, line = .74*op-.50*sq(e.x)-.02; bool lid = abs(e.y-.02) > line || dot(d, f_) < 0.;
        if (lid){ float lip = smoothstep(.09, .0, abs(e.y-.02)-line); s.albedo = mix(vec3(.20,.014,.012), gold*.8, lip*.8); s.metal = lip*.8; s.rough = .22; s.model = M_CLEARCOAT; s.param = .1; s.param2 = .2; s.emissive = on*vec3(1.,.5,.16)*lip*op*1.2; s.N = bumpN(s.N, vWP, .006*sin(e.y*30.)); }
        else { vec2 g = e-vec2(uJaw.z, uJaw.w)-vec2(0., .03); float R_ = length(g), an = atan(g.y, g.x), pup = smoothstep(.018, -.012, abs(g.x)-.120*(1.-sq(min(1., g.y/.50)))), ir = smoothstep(.60, .565, R_), fl = textureLod(tNoise2, vec2(an*1.6, R_*.35), 0.).z; vec3 col = mix(vec3(1.,.30,.02), vec3(1.,.72,.16), smoothstep(.56, .18, R_))*(.72+.5*fl)*(1.-.90*smoothstep(.45, .59, R_)); s.albedo = mix(vec3(.30,.10,.06), vec3(.015), max(pup, ir*.7)); s.rough = .04; s.model = M_CLEARCOAT; s.param = 0.; s.param2 = 0.; s.emissive = on*op*(ir*(1.-pup)*col*(2.9+2.*say)+(1.-ir)*vec3(1.,.16,.04)*.22); } }
      else if (kind == 3){ // a fin: a pane of coloured glass between two bent tubes, ribs of lead
        float v = fract(vUV.x)/.98, t = vUV.y, rib = abs(fract(v*3.+.5)-.5)/3.; float far = smoothstep(.03, .15, px), lead = smoothstep(.030, .012, rib)*(1.-t)*(1.-far); vec3 k = fire(h+.10*t+.05*(vS.w-.5)); s.albedo = mix(k*.08+.01, vec3(.05,.045,.04), lead); s.metal = lead*.8; s.rough = mix(.10, .4, lead); s.model = M_CLEARCOAT; s.param = .3+.4*vS.w; s.param2 = .6; float gl = .03+.34*pow(1.-t, 3.)+.34*(smoothstep(.16, .0, min(v, 1.-v))*(1.-.6*t)); gl *= .7+.6*vnoise(vec3(q.xy*1.7, vS.w*9.)); s.emissive = on*k*(1.-lead)*gl*(.52+2.*beat+5.*say); }
      else { s.albedo = vec3(.30,.02,.03); s.rough = .2; s.emissive = on*vec3(1.,.10,.12)*smoothstep(.04, .45, uJaw.x)*(.08+.5*sq(1.-vUV.y)); }
      float cl = fresh(min(s0, ${f(LONG - 2)})); s.albedo *= mix(.13, 1., cl); s.rough = mix(.72, s.rough, cl); s.metal *= cl; s.param2 *= cl; if (cl < .5) s.model = M_LIT;` });
    // ---------------------------------------------------------------- the neon: never thinner than a pixel, only fainter
    const neon = this.neon = makeSurface({ name: 'dragon-neon', shadow: false, uniforms: u, attributes: AT + ' in vec3 aR;', varyings: VAR + '; vec4 vT', vertexPars: BODY, vertex: vtx('neon') + ` float px_ = distance(uCam, P)*uProjInfo.y*2.*uRes.w, r_ = max(aR.x, px_*.62); vT = vec4(min(1., sqrt(aR.x/r_)), aR.y, aR.z, aR.x); P += N*r_; PP += N0_*r_;`, fragmentPars: SEAM + LOOK, surface: /* glsl */`
      int kind = int(vUV.y+.5); float s0 = vS.x >= 0. ? vS.x : max(-vL.x, 0.), on = strike(min(s0, ${f(LONG - 1)})), t = vT.y, m = vUV.x, beat = march(s0), say = voice(s0), core = pow(saturate(dot(s.N, V)), 1.6); vec3 c = fire(vT.z); float b = 6.;
      if (kind == 0) b = 4.2+3.*beat; else if (kind == 1){ b = 2.4+4.5*beat+3.*pow(.5+.5*sin(m*2.2-uTime*5.+vS.w*20.), 6.); } else if (kind == 2){ c = vec3(1.,.62,.20); b = 4.6; } else if (kind == 3){ c = mix(vec3(1.,.46,.11), vec3(1.,.80,.42), t); b = (.9+3.2*t*t+2.6*pow(.5+.5*sin(t*7.-uBeat*3.1416+vS.w*3.), 6.))*(.35+.9*core); } else if (kind == 4){ b = 4.4*(1.-.55*t); } else if (kind == 5){ b = 3.0*(1.-.72*t)*(.55+.9*vS.w)+2.5*exp(-sq((t-fract(uTime*.6+vS.w*7.)*1.5)*5.)); } else { b = 3.2+6.*pow(.5+.5*cos((m/11.-uTime*1.3)*TAU), 14.); }
      s.albedo = (kind == 3 ? vec3(.55,.36,.16) : vec3(.30))*mix(.25, 1., fresh(min(s0, ${f(LONG - 2)}))); s.metal = kind == 3 ? .7 : 0.; s.rough = .12; float heart = kind == 5 ? .30*core : kind == 3 ? .30*core : smoothstep(.28, .85, core); s.emissive = mix(c*(.22+.28*core), mix(c, vec3(1.), .82), heart)*b*(.45+.95*core)*on*(1.+2.*say)*vT.x;` });
    this.S = [trunk, skin, neon]; const g = this.group = new THREE.Group(); g.name = 'dragon'; for (const [k, s] of [['trunk', trunk], ['skin', skin], ['neon', neon]]) { const m = surfaceMesh(geo[k], s, { shadow: false, cull: false }); m.name = 'dragon-' + k; g.add(m); } scene.add(g);
    for (const s of [-4, 16, 36, 56, 76, 98, 122, 148, 174].slice(0, tier ? 9 : 9)) { if (!tier && [16, 56, 98, 148].includes(s)) continue; const l = { pos: V(), color: new THREE.Color(...ramp(max(s, 0) / LONG)), radius: s < 0 ? 30 : 25, intensity: 0, s }; engine.lights.push(l); this.lamps.push(l); }
    this.mover = { ground: (x, z, y) => this.ground(x, z, y) }; world.movers.push(this.mover); const offs = [world.on('call', p => this.answer(p)), world.on('hero', e => { if (e.type === 'jump') this.offer(); })]; this.off = () => offs.forEach(f => f()); this.commit(0);
  }
  // what the hints and the camera want to know of a creature that can be ridden
  get asleep() { return this.state !== 'fly'; } get pass() { return this.goal || this.wish; }
  /** the next two metres of road */
  lay() {
    if (this.i >= this.piece.length) { this.i = 0; if (this.piece.home) { this.piece = this.ridden || (this.rounds % 3 === 1 && !this.wish) ? this.way.f : this.way.r; this.rounds++; } else this.piece = this.way.n; }
    const q = this.piece[this.i++], n = this.laid++ % PN, D = this.D, h = this.shift; let [x, y, z] = q.p; if (h && y < 9.6 && abs(x) < 9) x = mix(x, h.x, exp(-(((z - h.z) / 46) ** 2))); D[n * 4] = x; D[n * 4 + 1] = y; D[n * 4 + 2] = z; D[n * 4 + 3] = q.pace; const o = (PN + n) * 4; D[o] = q.up[0]; D[o + 1] = q.up[1]; D[o + 2] = q.up[2]; D[o + 3] = q.sway; this.info[n] = q; this.tex.needsUpdate = true;
  }
  /** the slice s metres behind the neck, now or a frame ago → c, T forward, U back, R right (yours to read until the next call) */
  slice(s, was = false) {
    const D = this.D, w = was ? this.was : this, { a, b, T, U, R, c } = this, nk = w.neck, t = w.own; const line = (m, out) => { const x = m / DS, i = floor(x), t = x - i, j = [i - 1, i, i + 1, i + 2].map(k => mod(k, PN) * 4); for (let k = 0; k < 3; k++) { const p = D[j[0] + k], q = D[j[1] + k], r = D[j[2] + k], e = D[j[3] + k]; out.setComponent(k, .5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - e) * t * t + (3 * q - p - 3 * r + e) * t * t * t)); } const o = PN * 4; return [0, 1, 2, 3].map(k => mix(D[o + j[1] + k], D[o + j[2] + k], t)); };
    const u = w.head - s, ua = line(u + .8, a), ub = line(u - .8, b); T.subVectors(a, b).normalize(); U.set(ua[0] + ub[0], ua[1] + ub[1], ua[2] + ub[2]).normalize(); U.addScaledVector(T, -U.dot(T)).normalize(); R.crossVectors(T, U);
    const add = (p, s, k) => { const n = (1 - sst(-6, 26, s)) ** 2; p.addScaledVector(R, 1.25 * sst(10, 80, s) * sin(s * .105 - t * 1.7) * k + nk[0] * n).addScaledVector(U, .75 * sst(10, 70, s) * sin(s * .145 - t * 1.25 + 1.3) * k + nk[1] * n); p.y -= w.sink * exp(-(((s - this.sinkAt) / 36) ** 2)); }; add(a, s - .8, ua[3]); add(b, s + .8, ub[3]);
    c.addVectors(a, b).multiplyScalar(.5); T.subVectors(a, b).normalize(); U.addScaledVector(T, -U.dot(T)).normalize(); R.crossVectors(T, U); const q = 1 - sst(0, 12, s), y = nk[2] * q, p = nk[3] * q; if (q > 0) { T.multiplyScalar(cos(y)).addScaledVector(R, sin(y)); R.crossVectors(T, U); a.copy(T).multiplyScalar(cos(p)).addScaledVector(U, sin(p)); U.multiplyScalar(cos(p)).addScaledVector(T, -sin(p)); T.copy(a); } return this;
  }
  /** a place on it in the world: x forward of the slice at s, y up its back, z to the right */
  at(s, x = 0, y = 0, z = 0, out = V()) { this.slice(s); return out.copy(this.c).addScaledVector(this.T, x).addScaledVector(this.U, y).addScaledVector(this.R, z); }
  eye(side, out = V()) { return this.at(0, EYE[0], EYE[1], EYE[2] * side, out); }
  commit(dt) {
    const u = this.u, m = floor(this.head / LOOP) * LOOP, w = this.was; u.uDrag.value.set(this.head - m, w.head - m, this.own, w.own); u.uNeck.value.set(...this.neck); u.uNeckWas.value.set(...w.neck); u.uJaw.value.set(this.jaw, this.lid, this.gaze[0], this.gaze[1]); u.uFold.value.set(this.fold[0], this.fold[1], this.fold[2], 0); u.uSink.value.set(this.sink, this.sinkAt, 36, 0); u.uLit.value.set(this.lit, this.t - this.voiced, this.bright, this.state === 'sleep' ? .8 : 0); void dt;
    for (const l of this.lamps) { const s = l.s, on = clamp((this.lit - (LONG - s)) / 14) * this.bright; if (s < 0) this.at(0, 12, -3.2, 0, l.pos); else { this.at(s, 0, -girth(s) - 2.0, 0, l.pos); if (l.pos.y < 1.2 && l.pos.y > -4) l.pos.y = 1.2; } const say = this.t - this.voiced, flash = say < 6 ? exp(-(((s - say * 62) / 22) ** 2)) * exp(-say * .5) : 0; l.intensity = on * (s < 0 ? 30 : 58) * (1 + .5 * G.uAudio.value.w + 2.2 * flash) * (this.lit < LONG + 20 && Math.random() < .25 ? .3 : 1); }
  }
  /** its voice: gongs, a throat the size of a street, and every tube brighter for a moment */
  sound(gain = 1, deep = false) { this.voiced = this.t; this.audio?.play?.('dragon', { pos: this.at(0, 6, 0, 0), gain, deep }); }
  rouse() { if (this.state !== 'sleep') return; this.state = 'wake'; this.since = 0; this.world.emit('rouse', this); }
  update(dt, t) {
    const { world, player, was } = this, st = world.story.state, k = r => 1 - exp(-dt * r); was.head = this.head; was.own = this.own; was.neck = [...this.neck]; was.sink = this.sink; if (dt <= 0) { this.commit(0); return; } this.t = t; this.since += dt; const up = t - this.stood < .35 && player.kind === 'mover'; if (up && !this.ridden) world.emit('ride', this); this.ridden = up; this.at(0, 0, 0, 0, this.pos);
    if (this.state === 'sleep' && (st === 'wave' || st === 'alive') && world.lifeAt(0, NAVE.front) > .5) this.rouse(); const s = this.since; let want = 0, ease = 1.2;
    if (this.state === 'wake') { // the tubes catch from the tail to the brow · an eye · the neck rises · it says so · it lets go
      this.lit = max(this.lit, (LONG + 50) * pow(clamp(s / 4.6), 1.15)); this.lid = sst(4.3, 5.3, s) * (1 - this.blink(t)); const up = sst(5.0, 6.9, s); this.neck[1] = mix(-3.1, 1.6, up); this.neck[3] = mix(-.42, .10, up) + .16 * sst(6.7, 7.3, s) - .30 * sst(8.2, 9.2, s); this.jaw = .62 * sst(6.7, 7.2, s) * (1 - sst(8.3, 9.0, s)); if (s > 6.8 && !this.said) { this.said = true; this.sound(1.2); } if (s > 8.2) { want = this.pace(); ease = .7; this.fold = [mix(.05, -.55, sst(8.2, 11, s)), mix(-.05, -.75, sst(8.2, 11, s)), .16]; } if (s > 12) this.state = 'fly';
    } else if (this.state === 'fly') { this.lit = LONG + 90; this.lid += (1 - this.blink(t) - this.lid) * k(30); this.jaw += ((t - this.voiced < 1.5 ? .5 : .05 + .04 * sin(t * .7)) - this.jaw) * k(6); want = this.pace(); if (this.wish) { if (t - this.wish.t > 50 || this.ridden) this.wish = null; else if (t - this.wish.look > 1) this.come(); } [want, ease] = this.mind(dt, t, k, want); const lie = this.info[mod(floor((this.head - 70) / DS), PN)]?.wall || 0, low = this.sink > .6 ? 1 : 0; this.fold[0] += (mix(-.55, .05, lie) - .35 * low - this.fold[0]) * k(.8); this.fold[1] += (mix(-.75, -.05, lie) - .3 * low - this.fold[1]) * k(.8); this.fold[2] += ((1 - lie) * .16 - this.fold[2]) * k(1); }
    else { this.neck[1] = -3.1 + .10 * sin(t * .5); this.neck[3] = -.42; this.lid = 0; this.lit = 0; }
    if (this.catch) this.carry(dt); this.v += (want - this.v) * k(ease); if (this.v < .02 && want === 0) this.v = 0; this.head += this.v * dt; this.own += dt * (.25 + .75 * clamp(this.v / 9)) * (this.state === 'sleep' ? .3 : 1); while (this.laid * DS < this.head + 48) this.lay(); this.commit(dt); this.sparks(dt);
  }
  blink(t) { const c = t % 7.3; return c < .22 ? sin(c / .22 * PI) : 0; }
  pace() { const h = this.info[mod(floor(this.head / DS), PN)]; return h ? h.pace : 18; }
  /** where to next, and where it looks */
  mind(dt, t, k, want) {
    const P = this.player.pos, g = this.goal; let ease = 1.2, look = [0, 0], lift = .6 + .5 * sin(t * .31), sink = 0; this.at(0, 0, 0, 0, this.p); const d = this.p.distanceTo(P);
    if (this.ridden && !g) want *= this.t - this.voiced < 4 ? 1.35 : 1.08;
    if (g) { const left = g.at - this.head; if (g.phase === 0) { want = min(46, sqrt(2 * 6.5 * max(0, left))); ease = 6; if (left < .8) { g.phase = 1; g.t = t; this.sound(.5, true); } } else if (g.phase === 1) { want = 0; ease = 5; lift = -1.9; if (t - g.t > 3.4) { g.phase = 2; g.at += 14 + SADDLE - 5; } if (this.ridden) g.phase = 3; } else if (g.phase === 2) { want = min(5.2, sqrt(2 * 2 * max(0, left))); ease = 3; sink = sst(26, 8, left); if (left < .4 && !g.wait) { g.wait = true; g.t = t; } if (this.ridden) { g.phase = 3; g.t = t; } else if (g.wait && t - g.t > 15) { this.goal = null; this.shift = null; } } else { want = t - g.t < 1.4 ? 0 : want; ease = .8; sink = 1 - sst(1.2, 3.4, t - g.t); if (t - g.t > 3.6) { this.goal = null; this.shift = null; this.sound(1); } } }
    if (d < 95 && !this.ridden && !this.blind) { this.slice(0); const x = P.x - this.c.x, y = P.y + 1.2 - this.c.y, z = P.z - this.c.z, l = hypot(x, y, z) || 1, fw = (x * this.T.x + y * this.T.y + z * this.T.z) / l, rt = (x * this.R.x + y * this.R.y + z * this.R.z) / l, upw = (x * this.U.x + y * this.U.y + z * this.U.z) / l, n = sst(95, 40, d) * sst(-.25, .15, fw); look = [this.neck[2] + clamp(atan2(rt, max(fw, .05)), -.9, .9) * n * k(2), this.neck[3] + (clamp(atan2(upw, max(fw, .05)), -.6, .4) - .16) * n * k(2)]; }
    this.neck[1] += (lift - this.neck[1]) * k(1.1); const q = k(1.4), n = d < 95 && !this.ridden && !this.blind ? 1 : 0; this.neck[2] = n ? clamp(mix(look[0], 0, k(.35)), -1.0, 1.0) : this.neck[2] * (1 - q); this.neck[3] = n ? clamp(mix(look[1], 0, k(.35)), -.6, .45) : this.neck[3] + (.05 * sin(t * .43) - this.neck[3]) * q; this.gaze[0] += (clamp(this.neck[2] * .2, -.16, .16) + .03 * sin(t * .9) - this.gaze[0]) * k(4); this.gaze[1] += (.03 * sin(t * .63 + 1) - this.gaze[1]) * k(3); this.sink += (sink * 4.4 - this.sink) * k(1.1); return [want, ease];
  }
  /** somebody sings. It always answers; and if they stand in the avenue, it does not forget it */
  answer(p) {
    if (this.state !== 'fly') return; const d = this.at(0).distanceTo(p); if (d < 520 && this.t - this.voiced > 6) this.sound(d < 160 ? .8 : 1.1); if (this.ridden || this.goal || abs(p.x) > 13 || p.y > 13 || p.z > 520 || p.z < -165) return; this.called = this.t; this.wish = { x: p.x, z: p.z, t: this.t, look: 0 }; this.come();
  }
  /** the place where its road will pass them next; if that is far and nobody can see it now, it is already turning in at the end of the avenue */
  come() {
    const w = this.wish, base = floor(this.head / DS); w.look = this.t; let piece = this.piece, i = this.i, far = this.laid - base; for (let n = 0; n < 330; n++, far++) { if (i >= piece.length) { piece = piece.home ? this.way.r : this.way.n; i = 0; } const q = piece[i++]; if (far > 62 && abs(q.p[2] - w.z) <= 1.01 && abs(q.p[0]) < 8 && q.p[1] < 9.5) { this.meet(base + far); return; } }
    const cam = this.engine.camera.position; for (let s = 0; s < LONG; s += 12) if (this.at(s, 0, 0, 0, this.q).distanceTo(cam) < 150) return; const N = this.way.n, turn = N.findIndex((q, j) => j > 60 && q.p[0] < 62 && q.p[2] < 592 && q.p[1] < 12), m = N.findIndex((q, j) => j > turn && abs(q.p[2] - w.z) <= 1.01 && abs(q.p[0]) < 8); if (turn < 0 || m < turn + 40) return; this.place(N, turn); this.v = 38; this.meet(floor(this.head / DS) + m - turn);
  }
  meet(node) { const w = this.wish; this.wish = null; this.shift = { x: clamp(w.x > 0 ? w.x - 4.5 : w.x + 4.5, -4.4, 4.4), z: w.z }; this.goal = { at: node * DS - 14, phase: 0, t: this.t }; }
  /** its neck at node i of a piece of its road, its body on what comes before */
  place(piece, i) { this.laid = (floor(this.laid / PN) + 2) * PN; const base = this.laid, short = 112 - i; if (short > 0) { this.piece = this.way.r; this.i = this.way.r.length - short; } else { this.piece = piece; this.i = i - 112; } for (let j = 0; j < 112 + 24; j++) { if (j === short) { this.piece = piece; this.i = 0; } this.lay(); } this.head = (base + 112) * DS; this.was.head = this.head; }
  /** the avenue makes room: in 64 strips of the street the middle of its body, how wide it is there, how much that matters; and where its head is */
  aisle(tex, head, dt) {
    const D = tex.image.data, n = 64, A = this.strips ||= new Float32Array(n * 3), now = this.quick, k = now ? 1 : 1 - exp(-dt * 3.2), fly = this.state === 'fly'; D.copyWithin(n * 4, 0, n * 4); A.fill(0); if (fly) for (let s = -40; s < LONG - 12; s += 4) { const { c } = this.slice(s); if (abs(c.x) > 9 || c.y > 11 || c.z < -186 || c.z > 414) continue; const low = sst(10, 6.4, c.y), w = low * (s < 0 ? sst(-40, -8, s) : 1 - .75 * sst(120, 172, s)), wide = 1.1 + (s < 0 ? 0 : girth(s) * .5) + 2.1 * sst(5.6, 2.6, c.y), i = floor((c.z + 186) / 600 * n); if (w > A[i * 3 + 2]) { A[i * 3] = c.x; A[i * 3 + 1] = wide; A[i * 3 + 2] = w; } }
    for (let i = 0; i < n; i++) { const w = A[i * 3 + 2], r = now || w > D[i * 4 + 2] ? k : k * .22; D[i * 4] += (A[i * 3] * w - D[i * 4]) * r; D[i * 4 + 1] += (A[i * 3 + 1] * w - D[i * 4 + 1]) * r; D[i * 4 + 2] += (w - D[i * 4 + 2]) * r; if (D[i * 4 + 2] < 1e-3) D[i * 4 + 2] = D[i * 4] = D[i * 4 + 1] = 0; } tex.needsUpdate = true; this.quick = false; this.at(0, 4.5, .5, 0, this.p); head.set(this.p.x, this.p.y, this.p.z, head.w + ((this.state === 'sleep' ? 0 : 1) - head.w) * k);
  }
  /** glass that has been cold for a century spits when it catches */
  sparks(dt) {
    const fx = F.fx; if (!fx || this.state !== 'wake' || this.lit > LONG + 30) return; const v = this.p, R = Math.random, front = LONG - this.lit; for (let n = fx.owed('strike', 150, dt); n-- > 0;) { const s = front + 14 * R(); if (s < 0 || s > LONG) continue; const a = R() * 2 * PI, g = girth(s) + .1; this.at(s, 0, cos(a) * g, sin(a) * g, v); const c = ramp(s / LONG); fx.put(0, v.x, v.y, v.z, (R() - .5) * 5, R() * 3, 1 + R() * 5, .7 + 1.1 * R(), .02 + .02 * R(), .6, 9.8, c.map(x => (x * .6 + .4) * 7), null); }
  }
  /** it lies there and somebody leaps beside it: then its neck is where they come down */
  offer() {
    if (this.sink < 2 || this.ridden) return; const P = this.player.pos; let best = 1e9, at = 0; for (let s = 10; s <= 64; s += 2) { const q = this.at(s, 0, girth(s), 0, this.q), d = hypot(q.x - P.x, q.z - P.z) + abs(s - SADDLE) * .14; if (d < best) { best = d; at = s; } } if (best > 12) return;
    const top = this.at(at, 0, girth(at), 0, this.q).y, rise = max(top + 1.3 - P.y, 1.6), up = sqrt(46 * rise); this.catch = { s: at, t: 0, up, T: up / 23 + sqrt(2 * 1.3 / 23) };
  }
  carry(dt) {
    const c = this.catch, P = this.player, v = P.vel, q = this.at(c.s, 0, girth(c.s), 0, this.q); c.t += dt; if (c.t > c.T + .4 || this.ridden || (P.grounded && c.t > .25)) { this.catch = null; return; } const left = max(c.T - c.t, .1), k = 1 / left; v.set((q.x - P.pos.x) * k, c.up - 23 * c.t, (q.z - P.pos.z) * k); const h = hypot(v.x, v.z); if (h > 16) { v.x *= 16 / h; v.z *= 16 / h; }
  }
  /** lying down it is as solid as it looks */
  collide(p) {
    if (this.sink < 1 || this.catch) return; const D = this.D, n0 = floor(this.head / DS); let best = 49, s = -1; for (let k = 0; k < 46; k++) { const j = mod(n0 - k, PN) * 4, d = (D[j] - p.x) ** 2 + (D[j + 2] - p.z) ** 2; if (d < best) { best = d; s = k * DS; } } if (s < 0) return;
    const { c, T } = this.slice(s), g = girth(s) * .97, lo = p.y + .1, hi = p.y + 1.7; if (hi < c.y - g || p.y > c.y + g * .3) return; const y = clamp(c.y, lo, hi), half = sqrt(max(0, g * g - (y - c.y) ** 2)) + .42, l = 1 / (hypot(T.x, T.z) || 1), hx = -T.z * l, hz = T.x * l, off = (p.x - c.x) * hx + (p.z - c.z) * hz; if (abs(off) >= half) return; const to = (off < 0 ? -half : half) - off; p.x += hx * to; p.z += hz * to;
  }
  /** its back under a foot */
  ground(x, z, y) {
    const D = this.D, n0 = floor(this.head / DS); let best = null; for (let k = 2; k < LONG / DS - 8; k += 2) { const j = mod(n0 - k, PN) * 4, dx = D[j] - x, dz = D[j + 2] - z, dy = D[j + 1] - y; if (dx * dx + dz * dz > 49 || abs(dy) > 11) continue; let s = k * DS + (this.head / DS - n0) * DS; for (let q = 0; q < 4; q++) { this.slice(s); const e = (x - this.c.x) * this.T.x + (min(y, this.c.y + 3) - this.c.y) * this.T.y + (z - this.c.z) * this.T.z; s = clamp(s - e, 1.2, LONG - 20); if (abs(e) < .02) break; } if (best !== null && abs(best - s) < 1) continue; const h = this.top(x, z, y, s); if (h && (!best || h > this.out.y)) best = s; }
    if (best === null || !this.top(x, z, y, best)) return null; const o = this.out, s = best, l = this.l, p = this.p.set(x, o.y - .04, z), dt = max(F.dt || 1 / 60, 1 / 240); this.slice(s, true); const q = this.q.copy(this.c).addScaledVector(this.T, l[0]).addScaledVector(this.U, l[1]).addScaledVector(this.R, l[2]); o.vel.subVectors(p, q).multiplyScalar(1 / dt); if (o.vel.length() > 60) o.vel.setLength(60); this.slice(s); // and the hollow of its neck draws whoever stands on it
    const along = clamp((s - SADDLE) * .5, -1.8, 1.8) * (s < 60 ? 1 : 0); o.vel.addScaledVector(this.R, clamp(-l[2] * 1.6, -2, 2)); o.vel.x += this.T.x * along; o.vel.z += this.T.z * along; const P = this.player.pos; if (abs(o.y - y) < 1.4 && hypot(P.x - x, P.z - z) < .7) this.stood = this.t; return o;
  }
  /** the highest point of slice s above (x, z), below y + 1.2 */
  top(x, z, y, s) { this.slice(s); if (this.U.y < .42) return false; const g = girth(s), { c, T, U, R } = this; let Y = min(y + 1.2, c.y + g + 1.5), hit = false, u = 0, r = 0, t = 0; for (let n = 0; n < 24; n++) { const dx = x - c.x, dy = Y - c.y, dz = z - c.z; u = dx * U.x + dy * U.y + dz * U.z; r = dx * R.x + dy * R.y + dz * R.z; t = dx * T.x + dy * T.y + dz * T.z; const d = hypot(u / 1.05, r / .97) - g; if (d < .03) { hit = n > 0 || d > -.6; break; } Y -= max(d * .85, .02); if (Y < c.y - g) break; } if (!hit || u < g * .30) return false; const o = this.out; o.y = Y + .04; o.normal.copy(U).multiplyScalar(u).addScaledVector(R, r).normalize(); o.normal.y += .55; o.normal.normalize(); this.l = [t, u, r]; return true; }
  dispose() { this.off?.(); for (const s of this.S) s.dispose(); this.tex.dispose(); const L = this.engine.lights; for (const l of this.lamps) { const i = L.indexOf(l); if (i >= 0) L.splice(i, 1); } const M = this.world.movers, i = M.indexOf(this.mover); if (i >= 0) M.splice(i, 1); this.group.removeFromParent(); this.group.traverse(o => o.geometry?.dispose()); }
}
void ROSE_Y; void HOLD;
