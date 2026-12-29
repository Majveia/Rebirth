// The hair: black, heavy, dead straight. A blunt fringe at the brows, side locks cut square at the jaw, one long curtain to the small of the back.
// A few dozen guides are simulated (every strand is solved whole, so it keeps its length and feels the weight below it); hundreds of strips
// hang between them in the vertex shader. A strip is a lock. Its strands are drawn inside it, as many as the picture can hold: never thinner than a pixel, never noise.
// The curtain falls in uneven tresses to a soft point above the sash; in the wind it parts into four streams and thins into wisps.
// All light on it is its own (`hair()` below): black first, then a narrow gloss made of single lines, a ring round the crown, colour only at the rim.
//   update(dt, a, e, energy, show, player)   show 0..1: the hair grows as if drawn with ink, stroke by stroke        present(fresh)   called right before a frame is drawn      guest: two points (relative to the hero) of something that sits on them, hair makes room for it
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { B, BIND } from './skeleton.js';
import { SIDE, clamp, mix, ss, qrot } from './anim.js';
import { hero, dataTex, HERO, VPARS } from './body.js';
import { INK } from './ink.js';

const { sin, cos, sqrt, hypot, min, max, abs, floor, ceil, exp, atan2, PI } = Math, TAU = PI * 2, D = PI / 180;

// ------------------------------------------------------------------------------------------------ the head it stands on, and how it is cut
const SK = [.07213, .00529, .01013, -.01642, .01383, .01682, .00275, .00102, -.02299, .01909, .0268, .00065, -.00421, .02974, .00075, -.02418, .01033, .0013, .03453, -.00649], C = [0, 1.768, .010], W = [0, .900, .436];
/** radius of the skull seen from C in the direction of a unit vector (fitted to the HEAD loft of tools/sculpt/pilgrim.mjs, 1 mm rms) */
const skull = ([, y, z]) => { let r = 0, i = 0; for (let a = 0, p = 1; a < 5; a++, p *= y) for (let b = 0, q = p; a + b < 6; b++, q *= z) r += SK[i++] * q; return r; };
/** hair flows away from the whorl W. al: angle from it, th: which way (0 back, 90° right, 180° over the brow) */
const flow = (al, th) => { const c = cos(al), s = sin(al), u = s * cos(th); return [s * sin(th), W[1] * c - W[2] * u, W[2] * c + W[1] * u]; }, over = (d, h) => { const r = skull(d) + h; return [C[0] + d[0] * r, C[1] + d[1] * r, C[2] + d[2] * r]; }, leave = th => atan2(W[1], W[2] * cos(th));
// how the curtain hangs when nothing moves: height, half width, z at the back, z at the sides, flat (0 round the skull, 1 laid on the back)
const FALL = [[1.768, .085, .1265, .010, 0], [1.70, .087, .1275, .020, .05], [1.62, .099, .130, .048, .3], [1.55, .117, .134, .084, .62], [1.48, .132, .140, .110, .85], [1.40, .137, .145, .123, 1], [1.27, .108, .150, .134, 1], [1.16, .069, .160, .147, 1], [1.05, .042, .168, .156, 1], [.9, .026, .172, .160, 1]], aside = y => .062 * ss(1.56, 1.14, y); // aside: how far the whole of it has slid to one side
const fall = y => { let i = 0; while (i < FALL.length - 2 && y < FALL[i + 1][0]) i++; const a = FALL[i], b = FALL[i + 1], k = clamp((a[0] - y) / (a[0] - b[0])); return a.map((v, j) => mix(v, b[j], k)); };
const REACH = 102, CUT = 1.105, JAW = 1.660, BROW = 1.7485, M = 18; // the curtain spans ±REACH degrees; heights of the cuts; most nodes a guide can have
/** groups of guides, side by side in th: n guides from th0 to th1, m nodes, `on` of them on the skull. pad: how far they stay off the body */
const SETS = [{ id: 'long', n: 17, a: -REACH, b: REACH, m: 18, on: 4, pad: .015 }, { id: 'nape', n: 9, a: -84, b: 84, m: 14, on: 1, pad: .004 }, { id: 'left', n: 4, a: -131, b: -REACH, m: 10, on: 5, pad: .008 }, { id: 'right', n: 4, a: REACH, b: 131, m: 10, on: 5, pad: .008 }, { id: 'brow', n: 9, a: 131, b: 229, m: 10, on: 6, pad: .006 }];
const GUIDES = []; for (const s of SETS) { s.g0 = GUIDES.length; for (let i = 0; i < s.n; i++) {
  const th = mix(s.a, s.b, i / (s.n - 1)) * D, u = th / (REACH * D), P = [], hang = (y, th_, in_) => { const [, w, zb, zs, f] = fall(y); return [(w - in_ * .8) * mix(sin(th_), th_ / (REACH * D), f) + aside(y), y, zs + (zb - zs) * mix(cos(th_), 1 - (th_ / (REACH * D)) ** 2, f) - in_]; }; let on = 0;
  if (s.id === 'nape') { const d = [sin(th) * .95, -.30, cos(th) * .95], l = hypot(...d), p = over(d.map(v => v / l), .002); for (let k = 0; k <= 160; k++) { const y = mix(p[1], CUT + .03, k / 160), q = hang(y, th, .013), f = ss(0, .12, p[1] - y); P.push([mix(p[0], q[0], f), y, mix(p[2], q[2], f)]); } on = .03; }
  else { const e = leave(th), a0 = .055; for (let k = 0; k <= 60; k++) { const al = mix(a0, e, k / 60); P.push(over(flow(al, th), mix(.0085, s.id === 'brow' ? .0145 : .0175, ss(0, 1.3, al)))); } const p = P[60]; on = 0; for (let k = 1; k <= 60; k++) on += hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]);
    if (s.id === 'long') { const ph = atan2(p[0], p[2] - C[2]), q0 = hang(C[1], ph, 0), y1 = CUT - .022 + .062 * abs(u) ** 2.4; for (let k = 1; k <= 160; k++) { const y = mix(p[1], y1, k / 160), q = hang(y, mix(ph, th, ss(0, .25, p[1] - y)), 0), f = 1 - ss(0, .10, p[1] - y); P.push([q[0] + (p[0] - q0[0]) * f, y, q[2] + (p[2] - q0[2]) * f]); } }
    else { const y1 = s.id === 'brow' ? BROW - .010 * abs(th / PI - 1) ** 2 * 13 : JAW - .006 * ss(110 * D, 131 * D, abs(th)), side = s.id === 'brow' ? 0 : 1; for (let k = 1; k <= 60; k++) { const f = k / 60, y = mix(p[1], y1, f); P.push([p[0] * (1 - .10 * f * side), y, p[2] + (side ? .004 : .003) * f]); } } }
  let L = 0; const S = P.map((p, k) => k ? L += hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1], p[2] - P[k - 1][2]) : 0), at = l => { let k = 1; while (k < S.length - 1 && S[k] < l) k++; const f = clamp((l - S[k - 1]) / (S[k] - S[k - 1] || 1)); return [0, 1, 2].map(c => mix(P[k - 1][c], P[k][c], f)); };
  GUIDES.push({ s, th, m: s.m, L, free: on, seg: (L - on) / (s.m - 1 - s.on), rest: Array.from({ length: s.m }, (_, j) => { const l = j <= s.on ? on * j / s.on : on + (L - on) * (j - s.on) / (s.m - 1 - s.on); return { p: at(l), l }; }) });
} }
/** the curtain is not one sheet: it falls in uneven tresses. c, h: middle and half width in t · cut: metres longer or shorter · pull: how much it gathers · out: which one lies on top */
const TRESS = (() => { const w = [.9, 1.3, .7, 1.5, .8, 1.1, 1.6, .7, 1.2, .9, 1.5, .6, 1.2, .8, 1.1], cut = [.06, -.01, -.085, .03, -.10, .05, -.02, .11, -.07, .015, .07, -.12, .02, -.05, .08], pull = [.7, .5, .85, .55, .8, .6, .5, .9, .6, .75, .5, .9, .6, .8, .6], sum = w.reduce((a, b) => a + b), T = []; let t = 0; w.forEach((v, i) => { const h = v / sum / 2; T.push({ c: t + h, h, cut: cut[i], pull: pull[i], out: (i * .618034) % 1, i }); t += 2 * h; }); return T; })();
const tress = t => TRESS.find(q => t < q.c + q.h) || TRESS[TRESS.length - 1], BUNDLE = [0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]; // in the wind the guides of the curtain fly in four bundles
const WEIGHT = 11.5; // what hair weighs
// The cut is remembered as a field of forces, not as a shape to be glued to: at rest the pull on every node points where the hair was combed, just so that the hanging chain comes to rest on that line
for (const g of GUIDES) { const { rest, m } = g, d = rest.map((q, j) => { const a = rest[max(j - 1, 0)].p, b = rest[max(j, 1)].p, v = [0, 1, 2].map(k => b[k] - a[k]), l = 1 / hypot(...v); return v.map(c => c * l); }); rest.forEach((q, j) => { const e = d[min(j + 1, m - 1)]; q.f = d[j].map((c, k) => WEIGHT * ((m - j) * c - (m - j - 1) * e[k])); }); }
const NG = GUIDES.length, N = NG * M; // nodes are kept in rows of M, whether a guide needs them all or not

// ------------------------------------------------------------------------------------------------ what it touches: capsules [bone, point] → [bone, point], radii, nodes of the long guides that can reach it
const AWAY = [0, -99, 0], CAPS = []; { const cap = (a, p, b, q, r, r0 = 0, r1 = M) => CAPS.push({ a, p, b, q, r, r0, r1 });
  cap(B.head, [0, 1.766, -.015], B.head, [0, 1.768, .022], .078, 3, 12); cap(B.head, [0, 1.700, -.022], B.head, [0, 1.690, .004], .056, 3, 12); cap(B.neck, [0, 1.52, .024], B.neck, [0, 1.600, .024], .071, 4, 12); cap(B.chest, [-.150, 1.462, .016], B.chest, [.150, 1.462, .016], .070, 5, 15);
  for (const x of [-.056, .056]) cap(B.spine, [x, 1.03, .010], B.chest, [x, 1.41, .010], .104, 6, M); cap(B.pelvis, [-.066, .945, .030], B.pelvis, [.066, .945, .030], .108, 11, M); cap(B.pelvis, [-.15, 1.045, .150], B.pelvis, [.15, 1.045, .150], .040, 12, M);
  for (const S of SIDE) cap(S.arm, [S.s * .180, 1.445, .014], S.fore, [S.s * .359, 1.250, .014], .052, 7, M);
  cap(-1, null, -1, null, .085, 4, 15); } // a guest: see `guest`

// ------------------------------------------------------------------------------------------------ the picture of it
const VERT = /* glsl */`${VPARS}
uniform highp sampler2D tHair; uniform vec4 uCut, uTurn; // uCut: show, widening, –, how much the air is moving it · uTurn: cos and sin of the way the head looks, now and a frame ago
vec3 strand(float row, float g, float last, out vec3 t){ float c = min(floor(g), last-1.), f = g-c, a = f*f, b = a*f, h = 1.-f; vec4 w = vec4(h*h*h, 3.*b-6.*a+4., -3.*b+3.*a+3.*f+1., b)/6., d = vec4(-h*h, 3.*a-4.*f, -3.*a+2.*f+1., a)*.5; vec3 p = vec3(0); t = vec3(0);
  for (int k = 0; k < 4; k++){ vec3 q = texelFetch(tHair, ivec2(int(c)+k, int(row+.5)), 0).xyz; p += q*w[k]; t += q*d[k]; } return p; }
// where a strip runs. X: across the hair, O: out of it. The frame is carried from the head down the strand, so it holds even where guides cross in the wind
void place(float past, float g, float more, vec2 yaw, out vec3 p, out vec3 T, out vec3 X, out vec3 O){
  vec3 t0, t1, p0 = strand(iA.x+past, g, iD.z, t0), p1 = strand(iA.y+past, g, iD.z, t1), y = p1-p0; float d = dot(y, y), z = mix(iA.z, iA.z < .5 ? iA.z*.30 : 1.-(1.-iA.z)*.30, smoothstep(.0014, .0080, d)*iE.z); T = normalize(mix(t0, t1, z)+vec3(0., -1e-5, 0.)); p = mix(p0, p1, z)+T*more; // between two bundles that fly apart hair keeps to the nearer one, and the curtain opens
  float az = iD.x*mix(1., .30, smoothstep(4.5, 9.5, g)*step(14., iD.z)); X = vec3(cos(az), 0., -sin(az)); X = vec3(yaw.x*X.x+yaw.y*X.z, 0., yaw.x*X.z-yaw.y*X.x); vec3 k = T-vec3(0., 1., 0.); X -= k*(dot(T, X)/max(1.-T.y, .05)); X = normalize(X*.55+y*inversesqrt(d+1e-5)); O = normalize(cross(T, X)+vec3(1e-6)); X = cross(O, T); }
`;
const PLACE = lite => /* glsl */`
  float grow = saturate((uCut.x*1.36-iC.y*.36)), fly = step(iB.w, .0005), px0 = max(distance(uCam, uOrg+vec3(0., 1.4, 0.)), .05)*uProjInfo.y*2.*uRes.w;
  float v = position.y, end = iB.x, keep = mix(1., saturate(1.9-(px0/.0040+.25)*(.25+iC.w*1.5)), fly); { // in the wind the curtain is six pointed locks, the longest twice the shortest: the middle of each runs on where its edges have long ended
    float q6 = (iA.x+iA.z)*.375, u6 = abs(fract(q6)-.5)*2.; end -= step(14., iD.z)*(1.-fly)*(.26+.74*uCut.w)*iD.z*((.5-.5*fract(floor(q6)*.618+.35))*.72+.27*pow(u6, 1.35)); }
  end = mix(iA.w, end, grow*mix(1., keep, fly)); float g = mix(iA.w, end, v), more = max(g-iD.z, 0.), gg = min(g, iD.z);
  float from = (g-iA.w)*iC.z, left = (end-g)*iC.z, tip = smoothstep(.45, 1., v), rise = smoothstep(0., .050, from);
  vec3 p, T, X, O, p1, T1, X1, O1; place(0., gg, more*iC.z, uTurn.xy, p, T, X, O); place(${NG}., gg, more*iC.z, uTurn.zw, p1, T1, X1, O1);
  float a = iB.y*mix(1., (iC.w*.9+.25)*mix(1., .5, uCut.w), tip*(1.-fly)), b = mix(-.013*smoothstep(0., .5, iA.w), iB.z, rise), wob = iC.x*6.283/65536.; vec2 w = iD.y*vec2(sin(from*(17.+9.*iC.w)+wob*7.), cos(from*(13.+11.*iC.w)+wob*3.))*smoothstep(0., .20, from); float low = smoothstep(7., 16.5, g), part = low*mix(1., 1.3, uCut.w); a = a*mix(1., mix(.46, 1.25, uCut.w*(.35+.65*iC.y)), low*step(.0001, abs(iE.y)))+iE.x*part*mix(1., .35, uCut.w)+w.x*(1.+2.5*uCut.w*low); b += w.y+(iE.w-.5)*.013*low; vec3 On = normalize(O+X*iE.y*.85*smoothstep(4.5, 10., g));
  P = uOrg+p+X*a+O*b; PP = uOrgPrev+p1+X1*a+O1*b; vec3 vw = normalize(uCam-P), sd = cross(T, vw); float l = length(sd); sd = normalize(sd+X*(dot(sd, X) < 0. ? -1. : 1.)*max(.30-l, 0.)); float px = distance(uCam, P)*uProjInfo.y*2.*uRes.w;
  float hw = iB.w*uCut.y*mix(.45, 1., smoothstep(0., .045, from))*mix(1., mix(.60, .10, max(uCut.w, smoothstep(.0011, .0024, px0))*.9), smoothstep(mix(.075, .30, uCut.w), 0., left)*(1.-fly))*smoothstep(-.002, .004+.012*(1.-grow), left+.002); hw = max(hw, px*${lite ? '.75' : '.52'})*step(.002, grow*keep);
#ifdef SHADOW_PASS
  hw *= 1.15;
#endif
  P += sd*hw*position.x; PP += sd*hw*position.x; N = O; vT = T; vO = On; vH = vec4(position.x, left+(1.-grow)*9., from, hw); vS = vec4(iC.x, iB.z+w.y-.0075*iE.y*iE.y*low, (1.-grow)*step(.001, grow), fly); vR = vec2(iD.w, iA.x+iA.z);
#if defined(LO) && !defined(SHADOW_PASS)
  if (uMirrorPass < .5) P = vec3(0); // the light copy only lives in shadows and mirrors
#endif
`;
export const SUNSEEN = /* glsl */`
#ifdef GBUFFER_PASS
float shadeTap(vec2 uv, int c){ return texelFetch(tShadow, ivec2(clamp(uv, .001, .999)*uShadowInfo.y)+ivec2(c&1, c>>1)*int(uShadowInfo.y), 0).x; }
/** the sun, seen from inside the hair: smooth, no noise, blind to the topmost two centimetres that cast this very shadow */
float sunSeen(vec3 P){ P += uSunDir*.030; for (int c = 0; c < 2; c++){ vec3 q = (uShadowVP[c]*vec4(P, 1.)).xyz; vec2 m = abs(q.xy*2.-1.); if (max(m.x, m.y) > .96 || q.z > 1.) continue; vec2 t = q.xy*uShadowInfo.y-.5, f = fract(t), b = floor(t)+.5; float n = 1./uShadowInfo.y, z = q.z-.00002;
    vec4 s = step(vec4(z), vec4(shadeTap(b*n, c), shadeTap((b+vec2(1, 0))*n, c), shadeTap((b+vec2(0, 1))*n, c), shadeTap((b+1.)*n, c))); return mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y)*terrainSun(P); } return terrainSun(P); }
#else
float sunSeen(vec3 P){ return terrainSun(P); }
#endif
`;
const LIGHT = /* glsl */`${HERO}${INK}
uniform vec4 uRing[3], uLamp[4], uCut;
float bell(float x, float b){ return exp(-.5*x*x/(b*b))*.39894/b; }
// how a black strand answers a light: once off its outside (cool, tilted towards the root), once from its inside (dark, broader, tilted towards the tip), and a little straight through
vec3 answer(vec3 T, vec3 V, vec3 L, float b){ float sl = dot(T, L), sv = dot(T, V), q = sl+sv; vec3 l = L-T*sl, v = V-T*sv; float cp = clamp(dot(l, v)*inversesqrt(dot(l, l)*dot(v, v)+1e-5), -1., 1.), ch = sqrt(.5+.5*cp), f = .050+.95*pow5(1.-sqrt(saturate(.5+.5*dot(V, L))));
  return vec3(.55, .84, 1.)*bell(q-.075, b*(.35+ch))*.25*ch*f + vec3(.42, .34, .46)*bell(q+.17, b*2.1)*exp(10.*cp-10.)*.018 + vec3(.55, .24, .12)*bell(q, b*.8)*exp(-3.65*cp-3.98)*.014; }
${SUNSEEN}// f: three random numbers of this strand · deep: 0 topmost … 1 buried · out of it comes light only
void hair(inout Surface s, vec3 V, vec3 T0, vec3 O, vec3 f, float deep, float line){
  vec3 T = normalize(T0+O*(f.z-.5)*.17), Nc = normalize(V-T*dot(V, T)+1e-5), sum = vec3(0); float occ = mix(1., .22, deep), b = mix(.115, .19, f.x), up = dot(O, V);
  // the ring of light behind the head: so near that every strand sees its own part of it
  vec3 ring = vec3(0); if (uRing[0].w > .002){ vec3 A = uRing[1].xyz, e1 = normalize(abs(A.y) < .9 ? cross(A, vec3(0., 1., 0.)) : cross(A, vec3(1., 0., 0.))), e2 = cross(A, e1); for (int i = 0; i < 6; i++){ float an = float(i)*1.0472+.35; vec3 L = uRing[0].xyz+uRing[1].w*(e1*cos(an)+e2*sin(an))-vWP; float d2 = dot(L, L); if (d2 > 4.) continue; float len = sqrt(d2); L /= len; float t = dot(uRing[2].xyz-vWP, L), near = length(vWP+L*clamp(t, 0., len)-uRing[2].xyz), open = 1.-(1.-smoothstep(uRing[2].w*.55, uRing[2].w*1.1, near))*smoothstep(0., .07, t); ring += vec3(1., .80, .56)*uRing[0].w*open*saturate(dot(O, L)*.8+.35)/(d2+.030)*answer(T, V, L, b*1.2); } sum += ring*.42/(1.+lum(ring)*5.)*mix(.45, 1., smoothstep(-.35, .25, up)); }
  for (int i = 0; i < 4; i += 2) if (uLamp[i].w > 0.){ vec3 L = uLamp[i].xyz-vWP; float d2 = dot(L, L), at = sq(saturate(1.-sq(d2/sq(uLamp[i].w))))/(d2+.04); if (at < 1e-5) continue; L *= inversesqrt(d2+1e-5); sum += uLamp[i+1].rgb*PI*at*saturate(dot(O, L)*.75+.42)*answer(T, V, L, b); } // the two lamps nearest to the head: a bolt, a star, a lantern
  // two soft lights any painter would put there, coloured by the sky they stand in: one over the crown draws a ring round the head, one beside draws a long gloss down the curtain
  float ref = lum(textureLod(tEnv, vec3(0., .35, -1.), 6.).rgb*uAmbient), dim = 1./(1.+26.*ref); vec3 star = min(dim*dim*1.7, 1.)*vec3(.60, .69, .86), sd = normalize(cross(vec3(0., 1., 0.), V)+vec3(1e-5)), L1 = normalize(vec3(0., 1., 0.)+V*.55), L2 = V*.62+sd*clamp(dot(uSunDir, sd)*2.5, -1., 1.)*.52, up2 = normalize(vec3(L2.x, .16, L2.z)); L2 = normalize(vec3(L2.x, .05-V.y*.55, L2.z)); // the second one stands as low as the eye stands high, so the gloss runs the whole length of what hangs straight
  vec3 far = (textureLod(tEnv, L1, 4.).rgb*uAmbient+star*.45)*answer(T, V, L1, b*.52)*19.*saturate(.35+.9*O.y+.35*up)+.34*(textureLod(tEnv, up2, 4.5).rgb*uAmbient+star*.38)*answer(T, V, L2, b*1.5)*pow(saturate(dot(O, normalize(V+L2))), 12.)*12.5;
  float sun = sunSeen(vWP)*saturate(dot(O, uSunDir)*.75+.42); if (sun > .002) far += uSunColor*PI*sun*answer(T, V, uSunDir, b); far = mix(lum(far)*vec3(.95, 1., 1.07), far, mix(.48, 1., pow(1.-saturate(abs(up)), 1.5))); sum += far/(1.+lum(far)/(.088*(ref+lum(uSunColor)*.25)+.004)); // nearly neutral, its colour lives at the rim; and the brightest gloss on black hair is still darker than sunlit stone
  // drawn, not painted: a strand is either in the light or it is not, so the edge of every sheen breaks up into lines
  float q = lum(sum), kn = ref*.055+.0016, thr = .30+.24*smoothstep(.40, .95, paper())+1.20*pow(f.y, .8);
#ifdef LO
  thr += .30; // the few broad strips of the light copy would turn grey
#endif
  sum = vec3(1., .985, .95)*paper()*.96*smoothstep(thr, thr+.10, q/(q+kn))*smoothstep(.30, .75, line); // solid ink, and out of it single white hairs: there is no grey in it
  sum += ((textureLod(tEnv, O, 5.).rgb*uAmbient+uSunColor*sun*.30)*vec3(.0215, .0230, .0256)+star*.024*(.7+2.*pow(1.-saturate(abs(up)), 1.5)))*(.06+2.2*pow(f.y, 6.))*mix(.7, 1.2, f.x)*line; // even ink is not nothing: single strands scratched out of the black, by the sky or by starlight
  s.emissive += sum*occ+rimLight(vWP, O, V, 30., 0., .40)*occ*mix(.12, 1., smoothstep(-.25, .10, up)); s.albedo = vec3(0); s.metal = 0.; s.rough = .5; s.model = M_UNLIT; s.param = 0.; s.ao = 1.; s.N = normalize(mix(O, Nc, .5)); }
`;
const FRAG = /* glsl */`
#ifndef SHADOW_FRAG
  float px = pxAt(vWP), u = vH.x*.5+.5, lod = clamp(log2(max(2.*vH.w/px/1.9, 1.)), 0., 4.), o0 = floor(lod), k = smoothstep(.1, .9, lod-o0);
  float n0 = exp2(o0), n1 = n0*2.; vec3 f = mix(hash32(vec2(floor(u*n0)+o0*32., vS.x)), hash32(vec2(floor(u*n1)+(o0+1.)*32., vS.x)), k);
  f = mix(f, vec3(vnoise(vec2(vR.y*1.7, 3.)), saturate(vnoise(vec2(vR.y*2.6, 11.))*1.7-.35), .5), smoothstep(.0020, .0085, px)*mix(.55, .88, uCut.w)); // streaks instead of noise
  if (vS.w < .5 && px < .0022){ if (vH.y < f.x*f.x*.26*vR.x) discard; if (f.y < .60*smoothstep(vR.x, 0., vH.y)) discard; } // the cut: blunt, but no two strands end at the same place
  float c0 = abs(fract(u*n0)-.5)*2., c1 = abs(fract(u*n1)-.5)*2., line = mix(1.-.62*c0*c0, 1.-.62*c1*c1, k), round_ = mix(1., (1.-.72*vH.x*vH.x)*line, smoothstep(1.6, 4., 2.*vH.w/px)); // strands are round: dark where they touch. Edges of black on black cannot flicker
  hair(s, V, normalize(vT), normalize(vO), f, saturate(-vS.y/.0155+.06)*(1.-vS.w)*.9, round_);
  s.emissive += LIGHT*vS.z*smoothstep(.020, 0., vH.y-9.*vS.z)*2.5; // the wet end of a stroke that is being drawn
#endif
`;
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export class Hair {
  constructor() {
    const q = F.quality?.id || 'high', dense = this.dense = { low: .26, medium: .6, high: 1, ultra: 1.5 }[q] || 1, f = n => new Float64Array(n);
    Object.assign(this, { x: f(N * 3), v: f(N * 3), y: f(M * 3), nn: f(M * 3), lam: f(M + 1), cg: f(M + 1), wi: f(N), rest: f(N * 3), T0: f(N * 3), T1: f(N * 3), n: f(N * 3), len: f(N), pin: f(N), calm: f(N), wh: f(N), down: f(N), mask: new Int32Array(N), f: f(N * 3), F1: f(N * 3), K0: f(CAPS.length * 6), K1: f(CAPS.length * 6), kc: f(CAPS.length * 8), air: null, ph: 0, fresh: true, first: true, ms: 0, steps: 0, gap: f(N) });
    GUIDES.forEach((g, i) => { const r = rng(i * 97 + 5); g.drag = .82 + .36 * r(); g.phase = i * .20 + r() * .7 + (g.s.id === 'long' ? BUNDLE[i - g.s.g0] * 1.7 : 0); for (let j = 0; j < M; j++) { const n = i * M + j, p = g.rest[min(j, g.m - 1)], b = g.rest[max(min(j, g.m - 1) - 1, 0)], e = p.l - g.free, s = g.s.id; this.rest.set(p.p, n * 3); this.f.set(p.f, n * 3); this.len[n] = j && j < g.m ? hypot(p.p[0] - b.p[0], p.p[1] - b.p[1], p.p[2] - b.p[2]) : 0; this.down[n] = max(e, 0);
      const base = s === 'brow' ? .16 : s === 'long' || s === 'nape' ? .40 : .22; this.pin[n] = e <= 0 ? mix(base, 1, ss(0, -.10, e)) : base * exp(-e / (s === 'brow' ? .05 : s === 'long' || s === 'nape' ? .018 : .05)); this.calm[n] = s === 'long' ? .010 : s === 'nape' ? .007 : .020; this.wh[n] = ss(1.52, 1.70, p.p[1]); this.wi[n] = 1 - .985 * this.pin[n] ** .35;
      const m = i < NG - 1 && GUIDES[i + 1].s === g.s ? GUIDES[i + 1].rest[min(j, g.m - 1)].p : null; this.gap[n] = m ? hypot(m[0] - p.p[0], m[1] - p.p[1], m[2] - p.p[2]) : 0; } });
    this.tex = dataTex(M + 2, NG * 2); const ring = [new THREE.Vector4(), new THREE.Vector4(0, 0, 1, .24), new THREE.Vector4(0, 0, 0, .1)];
    const u = this.u = { ...hero, tHair: { value: this.tex }, uCut: { value: new THREE.Vector4(1, 1, 1, 0) }, uTurn: { value: new THREE.Vector4(1, 0, 1, 0) }, uRing: { value: ring }, uLamp: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uHeadQ: { value: new THREE.Vector4(0, 0, 0, 1) }, uHeadQp: { value: new THREE.Vector4(0, 0, 0, 1) }, uHeadP: { value: new THREE.Vector3() }, uHeadPp: { value: new THREE.Vector3() } };
    const mk = lo => makeSurface({ name: lo ? 'hair-light' : 'hair', uniforms: u, defines: lo ? { LO: 1 } : {}, doubleSided: true, alphaTest: !lo, attributes: 'in vec4 iA, iB, iC, iD, iE;', varyings: 'vec3 vT; vec3 vO; vec4 vH; flat vec4 vS; flat vec2 vR', vertexPars: VERT, vertex: PLACE(lo), fragmentPars: LIGHT, surface: FRAG, shadow: lo, mirror: lo });
    this.group = new THREE.Group(); this.group.name = 'hair'; const hi = mk(false), lo = mk(true), add = (surf, o) => { const m = surfaceMesh(o.g, surf, { cull: false, shadow: surf === lo, mirror: surf === lo, name: surf.name }); m.userData.n = o.n; this.group.add(m); return m; };
    this.long = add(hi, this.strips(['long', 'nape'], dense, q === 'low' ? 13 : 21, 1, 11)); this.short = add(hi, this.strips(['left', 'right', 'brow'], dense, q === 'low' ? 7 : 11, 1, 23)); this.lite = add(lo, this.strips(['long', 'nape', 'left', 'right', 'brow'], .16, 8, 2.5, 31)); this.cap = this.scalp(u); this.group.add(this.cap);
    this.tris = this.long.userData.n * (q === 'low' ? 26 : 42) + this.short.userData.n * (q === 'low' ? 14 : 22) + this.cap.geometry.index.count / 3; this.trisLite = this.lite.userData.n * 16;
  }
  /** strips between the guides: they stand in locks, every lock has its own depth, length and will */
  strips(ids, dense, rows, fat, seed) {
    const r = rng(seed), out = [], gauss = () => (r() + r() + r() - 1.5) * 1.1, wide = fat / sqrt(min(dense, 1.3) || 1) * (fat > 1 ? sqrt(dense) : 1);
    const many = { long: [104, 6.4, .0033, .0085], nape: [30, 5, .0040, .010], left: [11, 5.5, .0024, .0050], right: [11, 5.5, .0024, .0050], brow: [27, 5.2, .0021, .0042] }; // locks, strips in each, half width, half width of the lock
    for (const id of ids) { const s = SETS.find(q => q.id === id), [locks, each, hw, spread] = many[id], last = s.m - 1, seg = GUIDES[s.g0 + (s.n >> 1)].seg, total = locks * each * dense, loose = id === 'nape' || fat > 1 ? 0 : { long: 30, left: 4, right: 4, brow: 3 }[id] * min(1, dense + .25);
      const put = (t, a, b, w, start, end, wave, clump, E = [0, 0, 0, .5]) => { const f = clamp(t, 0, .9999) * (s.n - 1), i = floor(f), th = mix(s.a, s.b, clamp(t)) * D; out.push({ A: [s.g0 + i, s.g0 + i + 1, f - i, start], B: [end, a, b, w], C: [floor(r() * 65535), r(), seg, clump], D: [th, wave, last, id === 'long' || id === 'nape' ? .10 : .030], E }); };
      const L = Array.from({ length: locks }, (_, k) => ({ t: (k + .5 + (r() - .5) * .9) / locks, b: r(), cut: gauss() * .30, clump: r(), end: r() < .11 ? .3 + r() * .9 : 0 }));
      for (let k = 0; k < total; k++) { const l = L[floor(k / total * locks)], o = r(), a = gauss() * spread, deep = id === 'long' ? .0025 - .0150 * (l.b * .6 + o * .4) ** 1.5 : id === 'nape' ? (o - .5) * .012 : .0020 - .0100 * (l.b * .5 + o * .5) ** 1.4;
        const start = id === 'long' ? r() ** 1.1 * 3.3 : id === 'nape' ? 0 : id === 'brow' ? r() ** 1.3 * 3.6 : r() ** 1.1 * 3.4, tail = id === 'long' ? l.end * (r() < .4 ? 1 : 0) : 0, q = id === 'long' ? tress(l.t) : null, u = q ? clamp((l.t + a * .08 - q.c) / q.h, -1.25, 1.25) : 0, end = last + (q ? l.cut * .5 + gauss() * .16 + tail + (q.cut * 1.25 - .052 * abs(u) ** 1.7 * (.5 + r())) / seg : id === 'nape' ? -(.6 + 2.6 * r()) : (l.cut * .35 + gauss() * .12) * (id === 'brow' ? .021 : .012) / seg - (id === 'brow' && l.clump < .22 ? (.006 + .012 * l.b) / seg : 0));
        put(l.t + a * .08, a, deep, hw * exp(gauss() * .42) * wide * (tail > 0 ? .55 : 1), start, end, tail ? .002 : .0006, l.clump, q ? [-u * q.h * .165 * q.pull, u || .001, BUNDLE[floor(clamp(l.t, 0, .9999) * (s.n - 1))] !== BUNDLE[floor(clamp(l.t, 0, .9999) * (s.n - 1)) + 1] ? .55 + .45 * r() : .30 * r(), q.out] : undefined); }
      if (id === 'brow' && fat === 1) for (let k = 0, n = 46 * max(min(dense, 1), .45); k < n; k++) put((k + .5) / n, gauss() * .001, -.0085, .0052 / max(min(dense, 1), .45) ** .5, 1.5, last - (.0100 + .0060 * r()) / seg, .0003, r());
      for (let k = 0; k < loose; k++) put(r(), gauss() * .004, .001 + .009 * r() ** 2.2, .00022, r() * 2.6, last + (id === 'long' ? gauss() * .8 : gauss() * .3 - (id === 'brow' ? .2 : 0)), .0010 + .0026 * r() ** 2, r()); }
    for (let i = out.length - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } // any part of the list is a thinner head of the same hair
    const g = new THREE.InstancedBufferGeometry(), P = [], T = []; for (let i = 0; i <= rows; i++) P.push(-1, i / rows, 0, 1, i / rows, 0); for (let i = 0; i < rows; i++) { const a = i * 2; T.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setIndex(T);
    for (const k of 'ABCDE') g.setAttribute('i' + k, new THREE.InstancedBufferAttribute(Float32Array.from(out.flatMap(o => o[k])), 4)); g.instanceCount = out.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9); return { g, n: out.length };
  }
  /** the dark under it all, up to the hairline */
  scalp(u) {
    const A = 44, R = 11, P = [], Q = [], T = []; const line = d => { const t = abs(d) / D; return t > 150 ? 1.803 : t > 118 ? mix(1.772, 1.803, (t - 118) / 32) : t > 84 ? mix(1.742, 1.772, (t - 84) / 34) : mix(1.664, 1.742, (t / 84) ** 2); };
    for (let i = 0; i <= A; i++) { const th = (i / A - .5) * TAU, y1 = line(th); let e = .2; while (e < 2.6 && over(flow(e, th), .004)[1] > y1) e += .01; for (let j = 0; j <= R; j++) { const al = e * j / R, p = over(flow(al, th), .0050 * ss(1, .8, j / R) + .0005), q = over(flow(al + .02, th), .005), n = flow(al, th), t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = 1 / hypot(...t); P.push(...p); Q.push(...n, t[0] * l, t[1] * l, t[2] * l); } }
    for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; T.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(), I = new THREE.InterleavedBuffer(Float32Array.from(Q), 6); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(I, 3, 0)); g.setAttribute('aT', new THREE.InterleavedBufferAttribute(I, 3, 3)); g.setIndex(T); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9);
    const surf = makeSurface({ name: 'scalp', uniforms: u, doubleSided: true, attributes: 'in vec3 aT;', varyings: 'vec3 vT; vec3 vO', vertexPars: `${VPARS}uniform vec4 uHeadQ, uHeadQp, uCut; uniform vec3 uHeadP, uHeadPp;`, vertex: `vec3 h = position-vec3(${[0, 1, 2].map(k => BIND[B.head * 3 + k].toFixed(4)).join(', ')}); h *= mix(.9, 1., smoothstep(.0, .3, uCut.x)); P = uOrg+uHeadP+qr(uHeadQ, h); PP = uOrgPrev+uHeadPp+qr(uHeadQp, h); N = vO = qr(uHeadQ, normal); vT = qr(uHeadQ, aT);`, fragmentPars: `${LIGHT}uniform vec3 uOrg;`,
      surface: '#ifndef SHADOW_FRAG\n vec3 T = normalize(vT), c = cross(T, normalize(vO)); hair(s, V, T, normalize(vO), vec3(.5, 1., .5), .55, .8);\n#endif' }); return surfaceMesh(g, surf, { cull: false, name: 'scalp' });
  }
  /** where the head, the shoulders and everything the hair can touch are now */
  pose(a) {
    const { rest, wh, T0, T1, K0, K1, f, F1 } = this; T0.set(T1); K0.set(K1); const m = b => { const q = a.Q[b], p = a.P[b], X = qrot(q, [1, 0, 0]), Y = qrot(q, [0, 1, 0]), Z = qrot(q, [0, 0, 1]), bx = BIND[b * 3], by = BIND[b * 3 + 1], bz = BIND[b * 3 + 2]; return [0, 1, 2].flatMap(k => [X[k], Y[k], Z[k], p[k] - X[k] * bx - Y[k] * by - Z[k] * bz]); }, H = m(B.head), S = m(B.chest);
    for (let i = 0; i < N; i++) { const j = i * 3, x = rest[j], y = rest[j + 1], z = rest[j + 2], w = wh[i], u = 1 - w, X = f[j], Y = f[j + 1], Z = f[j + 2]; for (let k = 0; k < 3; k++) { const q = k * 4; F1[j + k] = (H[q] * X + H[q + 1] * Y + H[q + 2] * Z) * w + (S[q] * X + S[q + 1] * Y + S[q + 2] * Z) * u; T1[j + k] = (H[q] * x + H[q + 1] * y + H[q + 2] * z + H[q + 3]) * w + (S[q] * x + S[q + 1] * y + S[q + 2] * z + S[q + 3]) * u; } }
    this.upright = ss(.86, .97, H[5]) * ss(.86, .97, S[5]); const o = a.at(B.chest, [0, 1.45, .052]), h = a.at(B.head, [0, 1.75, 0]); this.back = [S[2], S[6], S[10], o[0] * S[2] + o[1] * S[6] + o[2] * S[10]]; this.h0 = this.h1 || h; this.h1 = h; CAPS.forEach((c, i) => { const g = c.a < 0; K1.set(g ? this.guest?.[0] || AWAY : a.at(c.a, c.p), i * 6); K1.set(g ? this.guest?.[1] || AWAY : a.at(c.b, c.q), i * 6 + 3); });
  }
  drape(a) { this.h1 = null; this.pose(a); this.pose(a); this.x.set(this.T1); this.v.fill(0); this.air = null; }
  step(dt, a, e) {
    if (dt <= 0) return; const t0 = performance.now(), { x, v, y, nn, lam, cg, wi, T0, T1, F1, n, len, pin, calm, down, mask, K0, K1, kc } = this, sub = clamp(ceil(dt * 120 - .02), 1, 6), h = dt / sub, ih = 1 / h; this.pose(a);
    const air = this.air ||= [...e.wind], lk = 1 - exp(-dt * 7); for (let k = 0; k < 3; k++) air[k] += (e.wind[k] - air[k]) * lk; const [wx, wy, wz] = air, U = hypot(wx, wy, wz), still = (1 - ss(2, 6, U + abs(a.rate || 0) * .6)) * this.upright, heavy = WEIGHT * (1 - still), fx = -clamp(a.acc.x, -30, 30), fy = -clamp(a.acc.y, -12, 24) * .7, fz = -clamp(a.acc.z, -30, 30), wh = hypot(wx, wz) || 1, sx = -wz / wh, sz = wx / wh, gust = min(U, 9) * .80 + max(min(U, 34) - 9, 0) * .20;
    // waves run down the hair and grow towards the ends; every guide hears them a little later than its neighbour
const kw = mix(7, 5.4, ss(4, 24, U)), k2 = kw * 1.9; this.ph += dt * (3.8 + .40 * min(U, 18)); const ph = this.ph; for (let g = 0; g < NG; g++) { const S = GUIDES[g], p = S.phase; for (let j = 2; j < S.m; j++) { const i = g * M + j, s = down[i], A = gust * min(s * 2.6, 1), w = A * (.95 * sin(ph - kw * s + p) + .55 * sin(ph * 1.73 - k2 * s - p * 2.7)), y = A * (.80 * sin(ph * .87 - kw * s + p * 1.3 + 2) + .45 * sin(ph * 2.1 - k2 * s + p * 3.3)); n[i * 3] = sx * w; n[i * 3 + 1] = y; n[i * 3 + 2] = sz * w; } }
    { const { h0, h1 } = this, k = .55 * (1 - ss(.10, .22, hypot(h1[0] - h0[0], h1[1] - h0[1], h1[2] - h0[2]))), X = (h1[0] - h0[0]) * k, Y = (h1[1] - h0[1]) * k, Z = (h1[2] - h0[2]) * k; for (let i = 0; i < N * 3; i += 3) { x[i] += X; x[i + 1] += Y; x[i + 2] += Z; } } // heavy hair does not dance to every step of the head
    const [bkx, bky, bkz, bkd] = this.back, idt = 1 / dt;
    const NC = CAPS.length; for (let g = 0; g < NG; g++) { const S = GUIDES[g]; for (let j = 2; j < S.m; j++) { const i = g * M + j, q = i * 3; let bits = 0; if (S.m > 12 || j > S.s.on) for (let c = 0; c < NC; c++) { const w = CAPS[c]; if (S.m > 12 ? j < w.r0 || j > w.r1 : c > 3) continue; const k = c * 6, ax = K1[k], ay = K1[k + 1], az = K1[k + 2], bx = K1[k + 3] - ax, by = K1[k + 4] - ay, bz = K1[k + 5] - az, px = x[q] - ax, py = x[q + 1] - ay, pz = x[q + 2] - az; let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t; const R = w.r + .10; if ((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2 < R * R) bits |= 1 << c; } mask[i] = bits; } }
    const keep = 1 - .55 * h, floorY = e.floor + .012, moving = this.live = (this.live || 0) + ((1 - still) - (this.live || 0)) * (1 - exp(-dt * 4));
    for (let s = 1; s <= sub; s++) {
      const k = s / sub; for (let c = 0; c < NC; c++) { const q = c * 6, w = c * 8; for (let i = 0; i < 3; i++) kc[w + i] = K0[q + i] + (K1[q + i] - K0[q + i]) * k; let l = 1e-9; for (let i = 0; i < 3; i++) { const d = K0[q + 3 + i] + (K1[q + 3 + i] - K0[q + 3 + i]) * k - kc[w + i]; kc[w + 3 + i] = d; l += d * d; } kc[w + 6] = 1 / l; kc[w + 7] = CAPS[c].r; }
      for (let g = 0; g < NG; g++) {
        const S = GUIDES[g], m = S.m, kk = 1.42 * S.drag * h, pad = S.s.pad, long = m > 12, r0 = g * M * 3; for (let i = 0; i < 6; i++) y[i] = x[r0 + i] = T0[r0 + i] + (T1[r0 + i] - T0[r0 + i]) * k;
        let vx = (T1[r0 + 3] - T0[r0 + 3]) * idt, vy = (T1[r0 + 4] - T0[r0 + 4]) * idt, vz = (T1[r0 + 5] - T0[r0 + 5]) * idt, ux = y[3] - y[0], uy = y[4] - y[1], uz = y[5] - y[2], l = 1 / (sqrt(ux * ux + uy * uy + uz * uz) + 1e-9); ux *= l; uy *= l; uz *= l;
        for (let j = 2; j < m; j++) { // where every node would go if it were alone
          const e = j * 3, q = r0 + e; let X = v[q], Y = v[q + 1], Z = v[q + 2]; if (j < m - 1) { X += (vx + v[q + 3] - 2 * X) * .22; Y += (vy + v[q + 4] - 2 * Y) * .22; Z += (vz + v[q + 5] - 2 * Z) * .22; } else { X += (vx - X) * .30; Y += (vy - Y) * .30; Z += (vz - Z) * .30; } // strands rub against each other: what bends quickly tires quickly
          const dx = wx - X, dy = wy - Y, dz = wz - Z, al = (dx * ux + dy * uy + dz * uz) * .55, b = 1 / (1 + kk); vx = X; vy = Y; vz = Z; // air pushes across a strand, and slips along it
          X = X * keep + (fx + n[q] + F1[q] * still) * h + (dx - ux * al) * kk * b; Y = Y * keep + (fy + n[q + 1] - heavy + F1[q + 1] * still) * h + (dy - uy * al) * kk * b; Z = Z * keep + (fz + n[q + 2] + F1[q + 2] * still) * h + (dz - uz * al) * kk * b;
          const sp = X * X + Y * Y + Z * Z; if (sp > 400) { const f = 20 / sqrt(sp); X *= f; Y *= f; Z *= f; } const gn = min(1, pin[q / 3] + calm[q / 3] * still), f = 1 - gn;
          ux = x[q] - x[q - 3]; uy = x[q + 1] - x[q - 2]; uz = x[q + 2] - x[q - 1]; const L = 1 / len[q / 3]; ux *= L; uy *= L; uz *= L; for (let c = 0; c < 3; c++) y[e + c] = (x[q + c] + (c ? c > 1 ? Z : Y : X) * h) * f + (T0[q + c] + (T1[q + c] - T0[q + c]) * k) * gn; }
        // the whole strand holds its length at once: one small linear system from root to tip, so the weight of the ends is felt at the head and nothing curls up
        for (let it = 0; it < 2; it++) { let px = 0, py = 0, pz = 0, cp = 0, dp = 0; for (let j = 2; j < m; j++) { const e = j * 3, L = len[r0 / 3 + j], w0 = j > 2 ? wi[r0 / 3 + j - 1] : 0, w1 = wi[r0 / 3 + j]; let ex = y[e] - y[e - 3], ey = y[e + 1] - y[e - 2], ez = y[e + 2] - y[e - 1]; const d = sqrt(ex * ex + ey * ey + ez * ez) + 1e-9; ex /= d; ey /= d; ez /= d; const a_ = j > 2 ? -w0 * (ex * px + ey * py + ez * pz) : 0, den = 1 / (w0 + w1 + 1e-5 - a_ * cp); nn[e] = ex; nn[e + 1] = ey; nn[e + 2] = ez; dp = lam[j] = (d - L - a_ * dp) * den; cg[j] = -w1 * den; cp = 0; px = ex; py = ey; pz = ez; const nx = j < m - 1 ? 1 : 0; if (nx) { let fx_ = y[e + 3] - y[e], fy_ = y[e + 4] - y[e + 1], fz_ = y[e + 5] - y[e + 2]; const g_ = 1 / (sqrt(fx_ * fx_ + fy_ * fy_ + fz_ * fz_) + 1e-9); cp = cg[j] = -w1 * (ex * fx_ + ey * fy_ + ez * fz_) * g_ * den; } }
          for (let j = m - 2; j >= 2; j--) lam[j] -= cg[j] * lam[j + 1]; for (let j = 2; j < m; j++) { const e = j * 3, w = wi[r0 / 3 + j], A = lam[j] * w, C_ = j < m - 1 ? lam[j + 1] * w : 0; y[e] += -nn[e] * A + (C_ ? nn[e + 3] * C_ : 0); y[e + 1] += -nn[e + 1] * A + (C_ ? nn[e + 4] * C_ : 0); y[e + 2] += -nn[e + 2] * A + (C_ ? nn[e + 5] * C_ : 0); } }
        let px = y[3], py = y[4], pz = y[5]; for (let j = 2; j < m; j++) {
          const e = j * 3, i = r0 / 3 + j, q = r0 + e, L = len[i]; let nx = y[e], ny = y[e + 1], nz = y[e + 2], hit = 0;
          let bits = mask[i]; while (bits) { const w = (31 - Math.clz32(bits & -bits)) * 8; bits &= bits - 1; const bx = kc[w + 3], by = kc[w + 4], bz = kc[w + 5], rx = nx - kc[w], ry = ny - kc[w + 1], rz = nz - kc[w + 2]; let t = (rx * bx + ry * by + rz * bz) * kc[w + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = rx - bx * t, qy = ry - by * t, qz = rz - bz * t, r = kc[w + 7] + pad, d2 = qx * qx + qy * qy + qz * qz; if (d2 >= r * r) continue; const f = r / (sqrt(d2) + 1e-6); nx = kc[w] + bx * t + qx * f; ny = kc[w + 1] + by * t + qy * f; nz = kc[w + 2] + bz * t + qz * f; hit = 1; }
          if (long && j > 5) { const t = nx * bkx + ny * bky + nz * bkz - bkd; if (t < 0) { const f = -t * .5; nx += bkx * f; ny += bky * f; nz += bkz * f; hit = 1; } } // the curtain belongs behind the shoulders
          if (ny < floorY) { ny = floorY; hit = 1; }
          const ex = nx - px, ey = ny - py, ez = nz - pz, f = L / (sqrt(ex * ex + ey * ey + ez * ez) + 1e-9); nx = px + ex * f; ny = py + ey * f; nz = pz + ez * f;
          const fr = (hit ? .86 : 1) * ih; v[q] = (nx - x[q]) * fr; v[q + 1] = (ny - x[q + 1]) * fr; v[q + 2] = (nz - x[q + 2]) * fr; x[q] = px = nx; x[q + 1] = py = ny; x[q + 2] = pz = nz; } } }
    // hair keeps to its neighbours: never a cloth, never a cloud
    for (const S of SETS) for (let c = 0; c < S.n - 1; c++) { const free = S.n === 17 && BUNDLE[c] !== BUNDLE[c + 1] ? moving : 0; for (let j = S.on + 1; j < S.m; j++) { const i = (S.g0 + c) * M + j, p = i * 3, q = p + M * 3, r = this.gap[i], dx = x[q] - x[p], dy = x[q + 1] - x[p + 1], dz = x[q + 2] - x[p + 2], d = sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, hi = r * (1.45 - .55 * moving + 3.2 * free) + .005 + .035 * free, lo = r * .40; const f = d > hi ? (d - hi) / d * .16 : d < lo ? (d - lo) / d * .16 : 0; if (f) { x[p] += dx * f; x[p + 1] += dy * f; x[p + 2] += dz * f; x[q] -= dx * f; x[q + 1] -= dy * f; x[q + 2] -= dz * f; } for (let k = 0; k < 3; k++) { const w = (v[q + k] - v[p + k]) * (free > .5 ? .015 : .07); v[p + k] += w; v[q + k] -= w; } } }
    const w = (GUIDES[8].m - 1 + 8 * M) * 3; if (!(abs(x[w]) < 6 && abs(x[w + 1]) < 6 && abs(x[w + 2]) < 6)) this.drape(a); this.ms += performance.now() - t0; this.steps++;
  }
  update(dt, a, e, energy, show) {
    this.group.visible = show > .003; this.u.uCut.value.x = show; if (!this.group.visible) { this.fresh = true; return; } this.a = a;
    if (this.fresh) { this.drape(a); for (let i = 0; i < 40; i++) this.step(1 / 60, a, e); this.first = true; this.fresh = false; } this.step(dt, a, e);
  }
  present(fresh) {
    if (!this.group.visible || !this.a) return; const { x, tex, u, a } = this, d = tex.image.data, w = (M + 2) * 4, half = w * NG, first = fresh || this.first; d.copyWithin(half, 0, half);
    for (let g = 0; g < NG; g++) { const m = GUIDES[g].m; for (let i = -1; i <= M; i++) { const c = clamp(i, 0, m - 1), j = (g * M + c) * 3, q = g * w + (i + 1) * 4, z = (g * M + (i < 0 ? 1 : m - 2)) * 3, f = i < 0 ? 1 : i - c; for (let k = 0; k < 3; k++) d[q + k] = x[j + k] + (x[j + k] - x[z + k]) * f; } } if (first) d.copyWithin(half, 0, half); tex.needsUpdate = true;
    const f = qrot(a.Q[B.head], [0, 0, 1]), l = hypot(f[0], f[2]) || 1, t = u.uTurn.value; t.set(f[2] / l, f[0] / l, first ? f[2] / l : t.x, first ? f[0] / l : t.y);
    u.uHeadQp.value.copy(u.uHeadQ.value); u.uHeadPp.value.copy(u.uHeadP.value); u.uHeadQ.value.set(...a.Q[B.head]); u.uHeadP.value.set(...a.P[B.head]); if (first) { u.uHeadQp.value.copy(u.uHeadQ.value); u.uHeadPp.value.copy(u.uHeadP.value); } this.first = false;
    const H = F.engine?.halo; if (H) { const R = u.uRing.value; R[0].copy(H.pos); R[1].copy(H.axis); R[2].copy(H.head); }
    const lamps = u.uLamp.value, h = a.at(B.head, [0, 1.6, .1]), near = (F.engine?.lights || []).filter(l => !l.ring && l.intensity > 0).map(l => { const d = (l.pos.x - h[0] - a.org.x) ** 2 + (l.pos.y - h[1] - a.org.y) ** 2 + (l.pos.z - h[2] - a.org.z) ** 2; return { l, k: d < l.radius ** 2 ? (1 - d / l.radius ** 2) * l.intensity * (l.color.r + l.color.g + l.color.b) / (d + .1) : 0 }; }).sort((p, q) => q.k - p.k);
    for (let i = 0; i < 2; i++) { const n = near[i]; if (n?.k > 0) { const { pos, color: c, radius, intensity: I } = n.l; lamps[i * 2].set(pos.x, pos.y, pos.z, radius); lamps[i * 2 + 1].set(c.r * I, c.g * I, c.b * I, 0); } else lamps[i * 2].w = 0; }
    const cam = F.engine?.camera, z = cam ? cam.position.distanceTo(a.org) * Math.tan(cam.fov * PI / 360) : 2, px = z * 2 / (F.engine?.h || 720), share = clamp(.0052 / px, .14, 1); // far away fewer, wider locks say the same
    for (const m of [this.long, this.short]) m.geometry.instanceCount = max(8, ceil(m.userData.n * share)); u.uCut.value.y = min(2.2, 1 / sqrt(share)); u.uCut.value.w = this.live || 0;
  }
}
