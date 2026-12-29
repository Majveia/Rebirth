// The gown: a narrow skirt that opens into a train, and two bell sleeves. Outside ink-black cloth full of drawn lines, inside the night it was cut from.
// Real cloth: position based dynamics in small steps, in a frame that travels with the hero (so speed, distance and teleports never stretch it).
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { B, ARM } from './skeleton.js';
import { SIDE, clamp, mix, mix3, ss, qrot } from './anim.js';
import { hero, dataTex, HERO, VPARS } from './body.js';
import { INK, CLOTH } from './ink.js';

const { sin, cos, sqrt, hypot, min, max, ceil, abs, pow, PI } = Math, TAU = PI * 2;
// ---- three sheets in one list of particles: the skirt (columns from front edge around the back to front edge × rows waist to hem), the sleeves (closed rings around the arm × rows shoulder to hem)
export const SKIRT = { C: 32, R: 26 }, SLEEVES = [{ C: 12, R: 12, ring: true, side: 0 }, { C: 12, R: 12, ring: true, side: 1 }], SHEETS = [SKIRT, ...SLEEVES]; let N = 0, TW = 0, COLS = 0;
for (const S of SHEETS) { S.at = N; S.x = TW; S.col = COLS; N += S.C * S.R; TW += S.C + (S.ring ? 3 : 2); COLS += S.C; } const TH = max(...SHEETS.map(S => S.R)) + 2; export const id = (S, c, r) => S.at + r * S.C + (S.ring ? (c + S.C) % S.C : c);
const HIP = [0, 1.036, .010], EDGE = 187 * PI / 180, angle = c => { const u = 2 * c / (SKIRT.C - 1) - 1; return EDGE * u * (.70 + .30 * u * u); }; // more threads in the back, where the folds are
/** length of the cloth by direction: the hem just meets the ground all around, and the train is all in the back, broad, its end one shallow curve */
const long = f => 1.118 + .86 * pow(max(0, cos(min(abs(f) * 1.32, PI / 2))), .80) * (1 + .020 * sin(6.1 * f + 1.1) + .010 * sin(13.7 * f + .4)) + .012 * sin(5 * f + 2); export const TRAIN = long(0);
/** the cut of the skirt: close over the hip, narrow at the knee, then open like a lily; what is longer than the hero is tall lies on the ground */
function skirtAt(f, y) {
  const bk = max(0, cos(f)), D = .012; let o = 0, h = HIP[1], lie = 0; for (let q = 0; q < y - 1e-9; q += D) { const e = min(D, y - q), a = .27 * (1 - ss(.05, .16, q)) - .05 * ss(.16, .28, q) * (1 - ss(.30, .46, q)) + (.53 + .17 * bk) * ss(.28, .92, q); if (h <= .014) { o += e; lie = 1; } else { o += sin(a) * e; h = max(.014, h - cos(a) * e); } }
  const A = (.050 + .012 * bk) * ss(.40, 1.0, y), w = 11 * f + 1.3 * sin(2 * f + .6), g = pow(bk, .5) * ss(.85, 1.45, y), way = mix(f, -.48 + f * .36, g), dx = sin(way), dz = cos(way); o += A * cos(w) + .015 * ss(EDGE * .86, EDGE, f); const t = A * .6 * sin(w);
  return [sin(f) * .150 * mix(1, .80, ss(1.05, 1.8, y)) + dx * o + dz * t * .8, h + lie * A * .62 * (1 + cos(w)), HIP[2] + cos(f) * (cos(f) > 0 ? .100 : .094) + dz * o - dx * t];
}
const L1 = hypot(...ARM.e.map((v, k) => v - ARM.s[k])), L2 = hypot(...ARM.w.map((v, k) => v - ARM.e[k])), ARMLEN = L1 + L2, along = r => mix(.058, ARMLEN - .004, r / 11), WIDE = [.150, .80, 1.40, .90, 1.12], deep = (r, side) => mix(WIDE[0], WIDE[1], pow(r / 11, WIDE[2])) * WIDE[3 + side]; // where a ring hangs on the arm, and half its girth: no two sleeves end at the same height
const REST = new Float64Array(N * 3), down = new Float64Array(N), far = new Float64Array(N), free = new Float64Array(N).fill(1), tie = new Int32Array(N), reach = new Float64Array(N);
for (let c = 0; c < SKIRT.C; c++) for (let r = 0; r < SKIRT.R; r++) { const i = id(SKIRT, c, r), f = angle(c), y = long(f) * r / (SKIRT.R - 1); REST.set(skirtAt(f, y), i * 3); down[i] = y; tie[i] = id(SKIRT, c, 0); reach[i] = y * 1.004 + .002; if (!r) free[i] = 0; }
const apart = (i, j) => hypot(REST[i * 3] - REST[j * 3], REST[i * 3 + 1] - REST[j * 3 + 1], REST[i * 3 + 2] - REST[j * 3 + 2]);
for (let r = 0; r < SKIRT.R; r++) { let l = 0; const m = SKIRT.C / 2; for (let c = m; c < SKIRT.C; c++) { l += c === m ? apart(id(SKIRT, m, r), id(SKIRT, m - 1, r)) / 2 : apart(id(SKIRT, c, r), id(SKIRT, c - 1, r)); far[id(SKIRT, c, r)] = l; far[id(SKIRT, SKIRT.C - 1 - c, r)] = -l; } }
for (const S of SLEEVES) for (let r = 0; r < S.R; r++) for (let c = 0; c < S.C; c++) { const i = id(S, c, r), k = (1 - cos(c / S.C * TAU)) / 2; down[i] = deep(r, S.side) * k; far[i] = along(r); tie[i] = id(S, 0, r); reach[i] = min(c, S.C - c) * 2 * deep(r, S.side) / S.C * 1.004 + .002; if (!r || !c) free[i] = 0; }

// ---- springs: a, b, rest length, stiffness when stretched, when squeezed. cloth hates to stretch and loves to fold
const LINK = { v: [], s: [] }; {
  const put = (k, a, b, l, s, q) => k.push([a, b, l, s, q]), C = SKIRT.C, S = SKIRT, link = (k, a, b, s, q) => put(k, a, b, apart(a, b), s, q);
  for (let r = 1; r < S.R; r++) for (let c = 0; c < C; c++) link(LINK.v, id(S, c, r - 1), id(S, c, r), 1, 1);
  for (let r = 1; r < S.R; r++) for (let c = 1; c < C; c++) { link(LINK.s, id(S, c - 1, r), id(S, c, r), 1, .05); const f = (r + c) & 1; link(LINK.s, id(S, c - f, r - 1), id(S, c - 1 + f, r), .22, .02); if (c > 1) link(LINK.s, id(S, c - 2, r), id(S, c, r), 0, .03); if (r > 1) link(LINK.s, id(S, c, r - 2), id(S, c, r), 0, .05); }
  for (const S of SLEEVES) for (let r = 1; r < S.R; r++) for (let c = 0; c < S.C; c++) { const k = q => (1 - cos(q / S.C * TAU)) / 2, dv = mix(.0455, .102, pow(k(c), .8)), g = 2 * deep(r, S.side) / S.C; put(LINK.v, id(S, c, r - 1), id(S, c, r), dv, 1, .30); put(LINK.s, id(S, c, r), id(S, c + 1, r), g, 1, .05); put(LINK.s, id(S, c + (r & 1), r - 1), id(S, c + 1 - (r & 1), r), hypot(g, dv), .20, .02); put(LINK.s, id(S, c, r), id(S, c + 2, r), g * 2, 0, .03); if (r > 1) put(LINK.s, id(S, c, r - 2), id(S, c, r), dv * 2, 0, .05); }
}
const bake = L => ({ n: L.length, a: Int32Array.from(L, q => q[0] * 3), b: Int32Array.from(L, q => q[1] * 3), l: Float64Array.from(L, q => q[2]), s: Float64Array.from(L, q => q[3]), q: Float64Array.from(L, q => q[4]), wa: Float64Array.from(L, q => free[q[0]]), wb: Float64Array.from(L, q => free[q[1]]) }), VL = bake(LINK.v), SL = bake(LINK.s);
const solve = (x, L, g) => { const { n, a, b, l, s, q, wa, wb } = L; for (let i = 0; i < n; i++) { const j = a[i], k = b[i], dx = x[k] - x[j], dy = x[k + 1] - x[j + 1], dz = x[k + 2] - x[j + 2], d2 = dx * dx + dy * dy + dz * dz, r = l[i] * g; const st = d2 > r * r ? s[i] : q[i]; if (st === 0) continue; const w = wa[i] + wb[i]; if (w === 0) continue; const d = sqrt(d2) + 1e-9, e = st * (d - r) / (d * w), p = e * wa[i], o = e * wb[i]; x[j] += dx * p; x[j + 1] += dy * p; x[j + 2] += dz * p; x[k] -= dx * o; x[k + 1] -= dy * o; x[k + 2] -= dz * o; } };

// ---- what the cloth touches: capsules [bone, point] → [bone, point], radii, sheet, rows. `out`: how strongly it is pushed the way that column faces, so a leg never ends up on the wrong side
const CAPS = []; { const cap = (S, a, p, b, q, ra, rb, r0, r1, out = .4) => CAPS.push({ S, a, p, b, q, ra: ra + .012, rb: rb + .012, r0, r1: min(r1, S.R - 1), out });
  cap(SKIRT, B.pelvis, [-.064, .945, .026], B.pelvis, [.064, .945, .026], .100, .100, 1, 9);
  for (const S of SIDE) { const m = v => [v[0] * S.s, v[1], v[2]]; cap(SKIRT, S.thigh, m([.090, .93, .006]), S.thigh, m([.096, .53, -.004]), .084, .060, 2, 99, .9); cap(SKIRT, S.shin, m([.096, .52, .004]), S.shin, m([.096, .13, .016]), .060, .046, 8, 99, .9); cap(SKIRT, S.foot, m([.0955, .070, .040]), S.foot, m([.103, .030, -.130]), .040, .030, 13, 99, .8);
    const K = SLEEVES[S.i], e = m(ARM.e), w = m(ARM.w); for (const x of [-.052, .052]) cap(K, B.spine, [x, 1.03, .010], B.chest, [x, 1.40, .008], .092, .100, 1, 99, 0); cap(K, B.pelvis, [-.066, .945, .024], B.pelvis, [.066, .945, .024], .112, .112, 4, 99, 0); cap(K, S.thigh, m([.090, .93, .006]), S.thigh, m([.096, .53, -.004]), .092, .070, 5, 99, 0); cap(K, S.arm, m(ARM.s), S.arm, e, .046, .038, 1, 99, .7); cap(K, S.fore, e, S.hand, w, .038, .028, 2, 99, .7); }
}

const unit = v => { const l = 1 / (hypot(...v) || 1); return v.map(c => c * l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** the frame of everything that flies behind the hero. S along the stream, R across, U outwards. heavy things hang, light things fly, and never quite level: seen from behind they would vanish.
    drag: how light it is, flat: least fall per metre, own 0..1: follow the spine instead of the wind, lift: a drift backwards that needs no wind */
export function stream(a, [wx, wy, wz], drag, flat, own, lift = 0) {
  const q = a.Q[B.chest], back = qrot(q, [0, 0, 1]), bl = hypot(back[0], back[2]) || 1, bs = back[0] / bl, bc = back[2] / bl, k = hypot(wx, wy, wz) * drag, wh = hypot(wx, wz), wk = ss(3, 8, wh), sg = (wz * bc + wx * bs < 0 ? -1 : 1) / (wh || 1); let x = wx * k + bs * lift, y = wy * k - 9.4, z = wz * k + bc * lift;
  const h = hypot(x, z), d = .25 * h - x * bs - z * bc; if (d > 0) { x += bs * d; z += bc * d; } y = mix(min(y, -flat * hypot(x, z)), y, ss(.3, 1.2, wy / (wh + .5)));
  let S = unit([x, y, z]), R = [mix(bc, wz * sg, wk), 0, mix(-bs, -wx * sg, wk)]; if (own > 0) { S = unit(mix3(S, qrot(q, [0, -1, 0]), own)); R = mix3(unit(R), qrot(q, [1, 0, 0]), own); } const U = unit(cross(S, R)); return { S, R: cross(U, S), U, back, bs, bc };
}

const GRID = /* glsl */`${VPARS}
uniform highp sampler2D tCloth; const int ROWS = ${TH};
vec4 bs(float f){ float g = 1.-f, a = f*f, b = a*f; return vec4(g*g*g, 3.*b-6.*a+4., -3.*b+3.*a+3.*f+1., b)/6.; }
vec4 ds(float f){ float g = 1.-f; return vec4(-g*g, 3.*f*f-4.*f, -3.*f*f+2.*f+1., f*f)*.5; }
vec3 cloth(vec3 g, int row, out vec3 tu, out vec3 tv){ vec2 c = floor(g.xy), f = g.xy-c; vec4 wx = bs(f.x), wy = bs(f.y), dx = ds(f.x), dy = ds(f.y); ivec2 o = ivec2(int(g.z+.5)+int(c.x), row*ROWS+int(c.y)); vec3 p = vec3(0); tu = vec3(0); tv = vec3(0);
  for (int a = 0; a < 4; a++){ if (wy[a] == 0. && dy[a] == 0.) continue; for (int b = 0; b < 4; b++){ if (wx[b] == 0. && dx[b] == 0.) continue; vec3 q = texelFetch(tCloth, o+ivec2(b, a), 0).xyz; p += q*(wx[b]*wy[a]); tu += q*(dx[b]*wy[a]); tv += q*(wx[b]*dy[a]); } } return p; }
`;
// pleats, finer than the simulated threads: x metres across from the middle of the back, half: half the width of the cloth here, y metres down. returns height and its slope across
const PLEAT = /* glsl */`
vec3 pleat(vec4 f, float edge){ if (f.z > .5) return vec3(0); float half_ = abs(f.x)+edge, a = f.x/max(half_, .05)*3.26, p = 25.*a+1.7*sin(3.1*a+.7)+1.1*sin(7.3*a), A = .0015+.0115*smoothstep(.22, 1.0, f.y), k = 25.+5.3*cos(3.1*a+.7)+8.*cos(7.3*a); return vec3(A*(cos(p)*.65+.35*cos(1.63*p+1.)), -A*(sin(p)*.65+.57*sin(1.63*p+1.))*k*3.26/max(half_, .05), .5-.5*cos(p))*vec3(1., 1., smoothstep(.15, .9, f.y)); }
`;
const CREST = /* glsl */`
// the skirt: strokes run down the crests of the pleats, and they are rooted where cloth is held or stands on something: they rise from the hem, fall from the knot at the waist, and a few gather at the knee
float crestLine(vec4 f, float edge, float down, float tone){ float c = f.x/(2.*max(abs(f.x)+edge, .05))*11.; c += .26*sin(c*1.9+.6); float i = floor(c+.5), u = c-i, du = length(vec2(dFdx(c), dFdy(c))), len = f.y+down; vec3 r = hash32(vec2(i*7.7+60., 3.)), q = hash32(vec2(i*3.1+90., 7.)); vec2 s = vec2(0); float on = max(smoothstep(r.z*.34-.06, r.z*.34+.14, tone), .55), hs = .34+.50*q.x*q.x;
  if (abs(i) > 3.5){ if (i != 5.) s = sheaf(u, du, f.y, len*(.03+.12*q.x), len*(.62+.18*q.y), r.x, max(on, .8)); } // before the body three long ones and nothing else
  else { s = sheaf(u, du, f.y, -.10+.16*q.y, min(.62+.38*q.z, len), r.z, on);                               // seven families fall from the bow over hip and thigh
    s = max(s, sheaf(u*1.12-.06*r.y, du*1.12, -down, -hs, hs*.56, r.y, on));                                // seven rise from the hem to meet them
    if (f.y > 1.12 && down > hs*.7){ float v = (f.y+r.z)/.80, h = floor(v); vec2 g = hash22(vec2(h+.5, i*3.+50.)); if (g.x < .85) s = max(s, sheaf(u, du, v-h, .02, .98, g.y, on)); } } // and over everything that lies on the ground
  second = s.y; return s.x; }
float halfOf(vec4 f){ return mix(${WIDE[0].toFixed(3)}, ${WIDE[1].toFixed(3)}, pow(f.w, ${WIDE[2].toFixed(3)}))*(f.z > 1.5 ? ${WIDE[4].toFixed(3)} : ${WIDE[3].toFixed(3)}); }   // half the way round a sleeve
// one spider has worked in each sleeve: from the corner of the cuff eight threads run out, and between them five more sag towards the corner
float cobweb(vec4 f, float hem, float px){ float dp = halfOf(f), u = f.x-dp; vec2 q = vec2(abs(u)+.012, hem+.012); float r = length(q), pe = max(px, .6*length(vec2(length(dFdx(q)), length(dFdy(q))))), an = atan(q.y, q.x)/1.5708*7.5+(u < 0. ? .25 : 0.), i = floor(an+.5), g = fract(an), w = max(.0009, pe*.42*nib()), thread = 0., R = .62+.10*sin(i*2.7+f.z*3.);
  if (r < R) thread = (1.-smoothstep(w, w+pe, abs(an-i)/7.5*1.5708*r))*smoothstep(R, R-.12, r); float sag = r*(1.+.16*(1.-sq(2.*g-1.))), k = sqrt(max(sag, 0.)/.62)*5.6, m = floor(k+.5); if (m > .5 && m < 5.5) thread = max(thread, 1.-smoothstep(w, w+pe, abs(sag-sq(m/5.6)*.62)*.92)); return thread*smoothstep(.0080, .0040, pe); }
`;
const VERT = inner => /* glsl */`vec3 tu, tv, a_, b_, n_; P = uOrg+cloth(position, 0, tu, tv); n_ = normalize(cross(tv, tu)+vec3(0., 1e-7, 0.)); vec3 lift = n_*pleat(aF, aD.x).x; P += lift; N = n_${inner ? '*-1.' : ''}; PP = ${inner ? 'uOrgPrev+beyond(P-uOrg, normalize(P-uCam), 2.4)' : 'uOrgPrev+cloth(position, 1, a_, b_)+lift'}; vF = aF; vD = aD;`; // the lining is a window: what is seen through it lies on spheres far behind the cloth and moves like them, not like the cloth
const BEYOND = `vec3 beyond(vec3 p, vec3 rd, float R){ p.y -= 1.; float b = dot(p, rd); p += rd*(-b+sqrt(max(b*b-dot(p, p)+R*R, 0.))); p.y += 1.; return p; }\n`;
const TRIM = /* glsl */`
uniform float uReveal;
void unfurl(vec4 f, inout Surface s){ if (uReveal > .999) return; float q = uReveal*1.12-f.w-(vnoise(f.xy*26.)*.6+vnoise(f.xy*71.)*.4)*.10; if (q < 0.) discard; s.emissive += FIRE*exp(-q*26.)*5.; }
`;
const OUTER = /* glsl */`
  float px = pxAt(vWP), hem = min(vD.x, vD.y), deep = 0.; { vec3 c = pleat(vF, vD.x); vec3 X = dFdx(vWP)*dFdy(vF.x)-dFdy(vWP)*dFdx(vF.x); if (vF.z < .5 && dot(X, X) > 1e-20){ X = normalize(X-s.N*dot(X, s.N)); X *= dot(dFdx(vWP), X)*dFdx(vF.x)+dot(dFdy(vWP), X)*dFdy(vF.x) < 0. ? -1. : 1.; s.N = normalize(s.N-X*c.y); deep = c.z; } }
  float flat_ = smoothstep(.60, .94, s.N.y), fold; s.ao *= 1.-.55*deep;
  // a sleeve hangs from the arm whichever way the arm points: its lines always run down, never round it like rungs
  float across = 0.; if (vF.z > .5){ vec2 fx = dFdx(vF.xy), fy = dFdy(vF.xy), hy = vec2(dFdx(vWP.y), dFdy(vWP.y)); float det = fx.x*fy.y-fx.y*fy.x; vec2 gr = abs(det) > 1e-14 ? vec2(hy.x*fy.y-hy.y*fx.y, fx.x*hy.y-fy.x*hy.x)/det : vec2(1., 0.); across = sq(gr.y)/max(dot(gr, gr), 1e-6); }
  if (vF.z > .5){ float tone_ = inkLit(V, s.ao), hf = halfOf(vF), drop_ = min(vF.x, 2.*hf-vF.x), c0 = atan(vF.y-.34, drop_+.30)*3.1+.3, c1 = vF.x/.15, i0 = floor(c0), i1 = floor(c1), side_ = smoothstep(.42, .58, across); vec3 r0 = hash32(vec2(i0+31., 3.+vF.z)), r1 = hash32(vec2(i1+57., 5.+vF.z)); vec2 k0 = r0.x < .74 ? sheaf(c0-i0-.5, length(vec2(dFdx(c0), dFdy(c0))), drop_, -.22+.20*r0.x, .12+.55*r0.y*r0.y+.12*r0.z, r0.z, smoothstep(r0.z*.4, r0.z*.4+.2, tone_)) : vec2(0), k1 = r1.x < .74 ? sheaf(c1-i1-.5, length(vec2(dFdx(c1), dFdy(c1))), vF.y, -.05, .30+.42*r1.y, r1.z, smoothstep(r1.z*.4, r1.z*.4+.2, tone_)) : vec2(0); k0 = mix(k0, k1, side_); second = k0.y; // rooted at the arm it hangs from
    fold = max(cobweb(vF, vD.y, px)*.80, k0.x); }
  else fold = crestLine(vF, vD.x, vD.y, inkLit(V, s.ao));
  inkCloth(vF.z > .5 ? vF.yx : vF.xy, px, (vF.z > .5 ? .7 : 1.)*(1.-.6*deep)*smoothstep(.42, .10, vD.y/(vF.y+vD.y+.05)), fold, s, V); 
  // two gold threads sewn round every edge; from a few steps away they are one, and never thinner on the picture than two pixels, from whatever side
  float fw = length(vec2(dFdx(hem), dFdy(hem)))+1e-6, slit = step(vD.x, vD.y), cuff = step(.5, vF.z), thick = mix(mix(.45+smoothstep(.006, .011, px)*.30, .25, slit), .10, cuff), band = 1.-smoothstep(thick, thick+1., (abs(hem-.0060)-.0038)/fw), rim = mix(max(hairline(abs(hem-.0028), .0007, fw), hairline(abs(hem-.0105), .0005, fw)), band*mix(1., .8, smoothstep(.006, .04, fw)), smoothstep(.0028, .0066, px));
  { float pen = vnoise(vec2(vF.x*6.3+vF.z*17., 3.)), wide_ = smoothstep(.30, .85, pen)*2.3*nib(); rim = mix(rim, smoothstep(.30, .40, pen)*(1.-smoothstep(wide_-.2, wide_+.8, abs(hem-.004)/fw)), cuff); } s.emissive = mix(s.emissive, mix(vec3(1., .58, .17)*1.10, BONE*.95, cuff)*paper(), rim)+FIRE*rim*uGlow.x*(.02+uLive.x*.8);
  unfurl(vF, s);
`;
const COSMOS = /* glsl */`${HERO}${TRIM}${BEYOND}uniform vec3 uOrg;
vec3 starfield(vec3 d, float n, float seed, float px, float dens){ float vis = smoothstep(3., 11., 1./(n*px)); if (vis <= 0.) return vec3(0); vec3 a = abs(d); float m = max3(a), f; vec2 uv; if (m == a.x){ uv = d.yz/d.x; f = d.x > 0. ? 0. : 1.; } else if (m == a.y){ uv = d.zx/d.y; f = d.y > 0. ? 2. : 3.; } else { uv = d.xy/d.z; f = d.z > 0. ? 4. : 5.; }
  vec2 c = floor(uv*n); vec3 h = hash33(vec3(c, f*17.+seed)); if (h.z > dens) return vec3(0); float e = hash13(vec3(c, f*31.+seed+5.)), b = pow(e, 9.), l = length(uv-(c+.2+.6*h.xy)/n)*m*m, w = px*mix(.50, .95, b); return mix(vec3(1., .72, .46), vec3(.62, .78, 1.), fract(e*53.))*exp(-sq(l/w)*1.2)*(.10+2.6*b)*vis*(.8+.2*sin(uTime*2.+e*90.)); }
vec3 galaxy(vec3 d, vec3 c, float size, float turn, float flat_, vec3 tint){ float k = dot(d, c); if (k < .7) return vec3(0); mat3 b = basis(c); vec2 p = rot2(turn)*vec2(dot(d, b[0]), dot(d, b[1]))/(k*size); p.y *= flat_; float r = length(p); if (r > 1.5) return vec3(0); float a = atan(p.y, p.x), arm = pow(.5+.5*cos(2.*a-6.2*log(r+.05)), 1.6), gr = .6+.8*vnoise(vec3(p*22., 3.)); return (tint*exp(-r*3.4)*(.10+1.1*arm)*gr + vec3(1., .78, .50)*exp(-r*15.)*2.6)*smoothstep(1.5, .8, r); }
vec3 turn(vec3 d){ d.xz = rot2(uTime*.013)*d.xz; d.xy = rot2(.42)*d.xy; return d; }
vec3 layer(vec3 rel, vec3 rd, float R, out float px){ vec3 q = beyond(rel, rd, R); px = (distance(uCam, vWP)+distance(q, rel))*uProjInfo.y*2.*uRes.w/R; q.y -= 1.; return turn(q/R); }
vec3 cosmos(vec3 rel, vec3 rd){ float p0, p1, p2; vec3 d = normalize(layer(rel, rd, 2.4, p0)), d1 = normalize(layer(rel, rd, 1.9, p1)), d2 = normalize(layer(rel, rd, 1.6, p2));
  float w1 = fbm(d*4.6+7., 4), w2 = fbm(d*4.6-11., 4), f = fbm(d*6.8+vec3(w1, w2, w1-w2)*2.1, 5), big = fbm(d*2.1+3., 3), n = smoothstep(-.10, .60, f+big*.5);
  vec3 c = vec3(.0018, .0036, .0125)+n*n*mix(vec3(.018, .135, .36), vec3(.27, .045, .24), smoothstep(-.12, .30, w1))*.40; c += pow(saturate(1.-abs(f-.02)*3.6), 5.)*smoothstep(-.1, .3, big+w2*.5)*vec3(1., .50, .17)*.10; c *= 1.-.85*smoothstep(.02, .34, fbm(d1*9.5+vec3(w2)*1.6, 4));
  const vec3 G0[6] = vec3[6](vec3(.10, .12, -.98), vec3(-.42, -.28, -.86), vec3(.62, .30, -.72), vec3(-.12, .05, .99), vec3(.50, -.30, .81), vec3(-.66, .28, .70));
  for (int i = 0; i < 6; i++){ float k = float(i); c += galaxy(d, normalize(G0[i]), .105+.05*fract(k*.618), k*1.9, 1.3+1.7*fract(k*.37), mix(vec3(.42, .58, 1.), vec3(1., .66, .46), fract(k*.77)))*.8; }
  return c + starfield(d, 34., 1., p0, .85)*1.2 + starfield(d1, 58., 2., p1, .7)*.8 + starfield(d2, 26., 3., p2, .5)*1.5 + starfield(d, 120., 4., p0, .55)*.35; }
`;
const INNER = /* glsl */`
  float px = pxAt(vWP), hem = min(vD.x, vD.y), fw = length(vec2(dFdx(hem), dFdy(hem)))+1e-6, m = max(hairline(abs(hem-.004), .0010, px), (1.-smoothstep(.70, 1.70, (abs(hem-.0060)-.0038)/fw))*smoothstep(.0028, .0066, px)); s.model = M_UNLIT; s.albedo = vec3(0); vec3 rd = normalize(vWP-uCam), night = vec3(0); float open_ = smoothstep(.02, .45, uLive.x); vec3 ink = vec3(.0012, .0012, .0016); if (open_ > 0.) night = cosmos(vWP-uOrg, rd)*(.50+.35*uGlow.w+.9*uLive.x)*(1.-.94*smoothstep(.0024, .0055, px)); /* from further away stars would be confetti */
  s.emissive = mix(mix(ink, night, open_), mix(FIRE, LIGHT, .4)*uGlow.x*.40*open_, m)*mix(.30, 1., smoothstep(0., .16, vF.w));
  unfurl(vF, s);
`;

export class Gown {
  constructor(tier = 'high') {
    Object.assign(this, { x: new Float64Array(N * 3), v: new Float64Array(N * 3), o: new Float64Array(N * 3), n: new Float64Array(N * 3), gu: new Float64Array(N), A0: new Float64Array(N * 3), A1: new Float64Array(N * 3), K0: new Float64Array(CAPS.length * 6), K1: new Float64Array(CAPS.length * 6), K: new Float64Array(6), T: new Float64Array(N * 3), G: new Float64Array(N), U: new Float64Array(COLS * 3), ph: 0, wv: 0, fresh: true, ms: 0, steps: 0 });
    this.pins = []; for (let i = 0; i < N; i++) if (!free[i]) this.pins.push(i); this.pins = Int32Array.from(this.pins); this.yaw = [0, 1];
    this.tex = dataTex(TW, TH * 2); const uReveal = this.reveal = { value: 1 }, uniforms = { ...hero, tCloth: { value: this.tex }, uReveal }, base = { uniforms, attributes: 'in vec4 aF; in vec2 aD;', varyings: 'vec4 vF; vec2 vD', vertexPars: GRID + PLEAT + BEYOND, alphaTest: true };
    this.outer = makeSurface({ ...base, name: 'gown', vertex: VERT(false), fragmentPars: HERO + INK + CLOTH + TRIM + PLEAT + CREST, surface: OUTER }); this.inner = makeSurface({ ...base, name: 'gown-night', vertex: VERT(true), fragmentPars: COSMOS, surface: INNER, side: THREE.BackSide, shadow: false });
    this.group = new THREE.Group(); const g = new THREE.BufferGeometry(); this.group.add(surfaceMesh(g, this.outer, { cull: false, name: 'gown' }), surfaceMesh(g, this.inner, { cull: false, shadow: false, name: 'gown-night' })); this.tier(tier);
  }
  /** how finely the grid is drawn; the cloth behind it is the same */
  tier(q) {
    const k = q === 'low' ? .5 : 1, pos = [], F = [], E = [], T = [];
    for (const S of SHEETS) { const U = Math.round((S.ring ? S.C * 3.4 : (S.C - 1) * 3.3) * k), V = Math.round((S.R - 1) * (S.ring ? 2.5 : 2.4) * k), o = pos.length / 3; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const u = i / U, gx = u * (S.ring ? S.C : S.C - 1), gy = j / V * (S.R - 1); pos.push(gx, gy, S.x);
      if (S.ring) { const len = mix(.50, 1.12, pow((1 - cos(u * TAU)) / 2, .8)), y = gy / (S.R - 1) * len; F.push(u * 2 * deep(gy, S.side), y, 1 + S.side, gy / (S.R - 1)); E.push(9, len - y); }
      else { const f = angle(gx), L = long(f), c = min(Math.floor(gx), S.C - 2), r = min(Math.floor(gy), S.R - 2), a = gx - c, b = gy - r, w = mix(mix(far[id(S, c, r)], far[id(S, c + 1, r)], a), mix(far[id(S, c, r + 1)], far[id(S, c + 1, r + 1)], a), b), half = mix(far[id(S, S.C - 1, r)], far[id(S, S.C - 1, r + 1)], b), y = L * gy / (S.R - 1); F.push(w, y, 0, y / TRAIN); E.push(half - abs(w), L - y); } }
      for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = o + j * (U + 1) + i, c = a + U + 1; T.push(a, c, c + 1, a, c + 1, a + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 4)); g.setAttribute('aD', new THREE.Float32BufferAttribute(E, 2)); g.setIndex(T); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4); for (const m of this.group.children) { m.geometry.dispose(); m.geometry = g; }
  }
  /** where the seams and the body are now, and the shape the cloth would like to take: a lily with a train at rest, a banner in the wind, wings in a glide. the physics only has to fall around it */
  aim(a, wind, raw, grow, run) {
    const { T, G, A0, A1, K0, K1, U, wv } = this, wing = a.wing, dive = a.w.dive, still = 1 - ss(2.2, 6.5, raw), own = clamp(.74 * wing + .85 * dive), F = stream(a, wind, .085, .55, own); let { S: D, R: X, U: O } = F; const gust = min(1, raw / 8);
    A0.set(A1); K0.set(K1); CAPS.forEach((q, i) => { K1.set(a.at(q.a, q.p), i * 6); K1.set(a.at(q.b, q.q), i * 6 + 3); });
    { // the skirt. in the air it lies along the legs
      if (own > .02) { const m = a.at(B.pelvis, HIP), f = [0, 1, 2].map(k => (a.P[SIDE[0].foot][k] + a.P[SIDE[1].foot][k]) / 2 - m[k]); D = unit(mix3(D, unit(f), own)); const q = X[0] * D[0] + X[1] * D[1] + X[2] * D[2]; X = unit([X[0] - D[0] * q, X[1] - D[1] * q, X[2] - D[2] * q]); O = cross(D, X); }
      const S = SKIRT, back = qrot(a.Q[B.pelvis], [0, 0, 1]), bl = hypot(back[0], back[2]) || 1, bs = back[0] / bl, bc = back[2] / bl, be = still * (1 - wing) * (1 - dive), fl = 1 - be, open = ss(3, 8, run), M = a.at(B.pelvis, HIP); this.yaw[0] = bs; this.yaw[1] = bc;
      for (let c = 0; c < S.C; c++) { const f = angle(c), i0 = id(S, c, 0), j0 = i0 * 3, q = a.at(B.pelvis, [REST[j0], REST[j0 + 1], REST[j0 + 2]]); A1[j0] = q[0]; A1[j0 + 1] = q[1]; A1[j0 + 2] = q[2]; const sf = sin(f), cf = cos(f), k = (S.col + c) * 3; U[k] = sf * bc + cf * bs; U[k + 1] = 0; U[k + 2] = cf * bc - sf * bs;
        const px = q[0] - M[0], py = q[1] - M[1], pz = q[2] - M[2], pS = px * D[0] + py * D[1] + pz * D[2], pR = px * X[0] + py * X[1] + pz * X[2], pU = px * O[0] + py * O[1] + pz * O[2], w7 = 11 * f + 1.3 * sin(2 * f + .6), cw = cos(w7), sw = sin(w7);
        for (let r = 1; r < S.R; r++) { const i = id(S, c, r), j = i * 3, y = down[i] * grow; let tx = 0, ty = 0, tz = 0;
          if (be > 1e-3) { const bx = (REST[j] - REST[j0]) * grow, bz = (REST[j + 2] - REST[j0 + 2]) * grow; tx = (q[0] + bx * bc + bz * bs) * be; ty = (q[1] + (REST[j + 1] - REST[j0 + 1]) * grow) * be; tz = (q[2] - bx * bs + bz * bc) * be; }
          if (fl > 1e-3) { const fo = f * (1 - .24 * open * ss(.15, .7, y)), g = ss(0, .55, y), am = .050 * ss(.25, 1, y), p = y * .97 + pS, e = mix(pR, sin(fo) * (.155 + (.27 + .13 * open) * y), g) + am * .6 * sw * cos(fo) + open * y * y * (.17 * sin(wv * .11) - .17) /* the train swings out to one side, and a leg is free */, n = mix(pU, cos(fo) * (.105 + .10 * y) + .035, g) + am * cw + ss(.2, 1.4, y) * gust * (.085 * sin(wv - 5.2 * y + e * 1.6) + .024 * sin(wv * 1.7 - 11 * y - e * 3 + 1)); tx += (M[0] + D[0] * p + X[0] * e + O[0] * n) * fl; ty += (M[1] + D[1] * p + X[1] * e + O[1] * n) * fl; tz += (M[2] + D[2] * p + X[2] * e + O[2] * n) * fl; }
          T[j] = tx; T[j + 1] = ty; T[j + 2] = tz; G[i] = ss(0, .25, y) * mix(.0070, .0075, fl); } } }
    for (const S of SLEEVES) { // sleeves hang from the arm like a bell from its yoke. the ring at the hem is cut long at the back
      const s = SIDE[S.side], q = a.Q[B.chest], back = qrot(q, [0, 0, 1]), sh = a.at(s.arm, ARM.s.map((v, k) => k ? v : v * s.s)), E = a.P[s.fore], H = a.P[s.hand], b1 = unit([E[0] - sh[0], E[1] - sh[1], E[2] - sh[2]]), b2 = unit([H[0] - E[0], H[1] - E[1], H[2] - E[2]]), W = F.S, lie = pow(abs(b2[0] * W[0] + b2[1] * W[1] + b2[2] * W[2]), 3) * .62 * (1 - gust), d = unit([W[0] + back[0] * lie, W[1] + back[1] * lie, W[2] + back[2] * lie]);
      const fr = A => { let e = [d[0], d[1], d[2]], k = e[0] * A[0] + e[1] * A[1] + e[2] * A[2]; e = [e[0] - A[0] * k + back[0] * .12, e[1] - A[1] * k + back[1] * .12, e[2] - A[2] * k + back[2] * .12]; k = e[0] * A[0] + e[1] * A[1] + e[2] * A[2]; e = unit([e[0] - A[0] * k, e[1] - A[1] * k, e[2] - A[2] * k]); return [e, cross(A, e)]; }, [e1, n1] = fr(b1), [e2, n2] = fr(b2);
      const up = ss(.35, .92, b2[1]) * (1 - wing), slid = 1 - .40 * up; /* an arm goes up: the sleeve slides to the elbow and becomes a bell */ for (let r = 0; r < S.R; r++) { const s0 = along(r) * slid, k = ss(L1 - .07, L1 + .07, s0), e = unit(mix3(e1, e2, k)), n = unit(mix3(n1, n2, k)), R_ = mix(.052, .034, r / (S.R - 1)), c0 = s0 < L1 ? [0, 1, 2].map(m => sh[m] + b1[m] * s0) : [0, 1, 2].map(m => E[m] + b2[m] * (s0 - L1)), dp = deep(r, S.side) * grow, w = r / (S.R - 1), ho = dp * (.96 - .27 * w * up), wd = mix(mix(.050, .040 + .085 * (1 - .55 * gust) * (1 - .8 * wing), pow(w, .8)) * (1 - .55 * pow(w, 2) * gust), .050 + .165 * pow(w, .8), up);
        for (let c = 0; c < S.C; c++) { const i = id(S, c, r), j = i * 3, t = c / S.C * TAU, ct = cos(t), st = sin(t), h = (1 - ct) / 2;
          if (r === S.R - 1 || !r) { const u = (S.col + c) * 3; if (!r) { U[u] = -e2[0] * ct + n2[0] * st; U[u + 1] = -e2[1] * ct + n2[1] * st; U[u + 2] = -e2[2] * ct + n2[2] * st; } }
          if (!free[i]) { A1[j] = c0[0] + (n[0] * st - e[0] * ct) * R_; A1[j + 1] = c0[1] + (n[1] * st - e[1] * ct) * R_; A1[j + 2] = c0[2] + (n[2] * st - e[2] * ct) * R_; if (!r) continue; }
          const y = ho * h * (1 + .17 * w * w * pow(h, 9)), z = st * wd * (1.30 - mix(1.22, .42, up) * pow(h, .85)) + .020 * w * cos(3 * t + 1 + S.side) * h + w * h * gust * (.055 * sin(wv * 1.1 - 7 * y + S.side * 2) + .018 * sin(wv * 1.9 - 13 * y + 1)); for (let m = 0; m < 3; m++) T[j + m] = c0[m] - e[m] * R_ * ct * (1 - h) + d[m] * y + n[m] * z; G[i] = free[i] ? h * mix(.030, .024, wing) * (1 + 4.5 * up) : 0; /* cut like a kimono: the sleeve ends in a corner, however it swings */ } } }
    this.hook = still * (1 - wing) * (1 - dive); this.damp = mix(8, 3, 1 - still) * (1 - .7 * wing) + .8;
  }
  drape(a, e, grow) { this.aim(a, [0, 0, 0], 0, grow, 0); this.A0.set(this.A1); this.K0.set(this.K1); this.x.set(this.T); for (const i of this.pins) for (let k = 0; k < 3; k++) this.x[i * 3 + k] = this.A1[i * 3 + k]; this.v.fill(0); }
  normals() { const { x, n } = this; for (const S of SHEETS) for (let r = 0; r < S.R; r++) for (let c = 0; c < S.C; c++) { const i = id(S, c, r) * 3, a = id(S, S.ring ? c + S.C - 1 : max(c - 1, 0), r) * 3, b = id(S, S.ring ? c + 1 : min(c + 1, S.C - 1), r) * 3, d = id(S, c, max(r - 1, 0)) * 3, e = id(S, c, min(r + 1, S.R - 1)) * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[e] - x[d], vy = x[e + 1] - x[d + 1], vz = x[e + 2] - x[d + 2], X = vy * uz - vz * uy, Y = vz * ux - vx * uz, Z = vx * uy - vy * ux, l = 1 / (hypot(X, Y, Z) + 1e-12); n[i] = X * l; n[i + 1] = Y * l; n[i + 2] = Z * l; } }
  /** e: { wind: air velocity in the hero's frame, floor: height of the ground, slope: its normal, run: velocity of the hero } */
  step(dt, a, e, grow = 1) {
    if (dt <= 0) return; const t0 = performance.now(), { x, v, o, n, gu, A0, A1, K0, K1, K, T, G, U, pins } = this, sub = clamp(ceil(dt * 240 - .02), 1, 8), h = dt / sub; this.normals();
    const [wx, wy, wz] = e.wind, raw = hypot(wx, wy, wz), ws = 1 / (1 + raw / 14), U0 = raw * ws, fx = -clamp(a.acc.x, -34, 34), fy = -9.4 - clamp(a.acc.y, -34, 34), fz = -clamp(a.acc.z, -34, 34); this.ph += (U0 * .30 + .5) * 10.5 * dt; this.wv += TAU * (.75 + .16 * U0) * dt; const ph = this.ph; // waves run down the cloth and grow towards the hem
    for (let i = 0; i < N; i++) { const y = down[i], q = far[i]; gu[i] = U0 * y * (.085 * sin(ph - 10.5 * y + q * 2.6) + .06 * sin(ph * 1.63 - 17 * y - q * 6.1 + 1.3)); }
    if (a.puff > 0) { for (let i = 0; i < N; i++) { const j = i * 3, k = a.puff * clamp(down[i] - .25), l = 1 / (hypot(x[j], x[j + 2]) + .05); v[j] += x[j] * l * 5 * k; v[j + 1] += 4.2 * k; v[j + 2] += x[j + 2] * l * 5 * k; } a.puff = 0; }
    const late = this.air ||= [wx, wy, wz], lk = 1 - Math.exp(-dt * 4.5); for (let m = 0; m < 3; m++) late[m] += (e.wind[m] - late[m]) * lk; // heavy silk: it hears of every change a moment later
    const [rx_, ry_, rz_] = e.run, sl = e.slope; this.aim(a, late, hypot(...late), grow, hypot(rx_, rz_)); const keep = 1 - this.damp * h;
    for (let s = 1; s <= sub; s++) {
      const k = s / sub; for (let p = 0; p < pins.length; p++) { const j = pins[p] * 3; x[j] = A0[j] + (A1[j] - A0[j]) * k; x[j + 1] = A0[j + 1] + (A1[j + 1] - A0[j + 1]) * k; x[j + 2] = A0[j + 2] + (A1[j + 2] - A0[j + 2]) * k; }
      for (let i = 0; i < N; i++) { if (free[i] === 0) continue; const j = i * 3; let X = v[j], Y = v[j + 1], Z = v[j + 2]; const rx = wx * ws - X, ry = wy * ws - Y, rz = wz * ws - Z, u = sqrt(rx * rx + ry * ry + rz * rz), nx = n[j], ny = n[j + 1], nz = n[j + 2]; let kn = .40 * u * h; kn /= 1 + kn; const kt = .12 * u * h, vn = (rx * nx + ry * ny + rz * nz + gu[i]) * kn; X += nx * vn + rx * kt + fx * h; Y += ny * vn + ry * kt + fy * h; Z += nz * vn + rz * kt + fz * h; const q = sqrt(X * X + Y * Y + Z * Z), d = (q > 15 ? 15 / q : 1) * keep, g = G[i]; o[j] = x[j]; o[j + 1] = x[j + 1]; o[j + 2] = x[j + 2]; x[j] += X * d * h; x[j + 1] += Y * d * h; x[j + 2] += Z * d * h; if (g > 0) { x[j] += (T[j] - x[j]) * g; x[j + 1] += (T[j + 1] - x[j + 1]) * g; x[j + 2] += (T[j + 2] - x[j + 2]) * g; } }
      solve(x, VL, grow); solve(x, SL, grow > .98 ? 1 : max(grow, .5));
      if (this.hook > .01) for (let r = 1; r < 18; r++) { const i = id(SKIRT, 0, r) * 3, j = id(SKIRT, SKIRT.C - 1, r) * 3, w = this.hook * .45 * (1 - ss(11, 18, r)), dx = REST[j] - REST[i], dz = REST[j + 2] - REST[i + 2], [bs, bc] = this.yaw, ex = (x[j] - x[i] - dx * bc - dz * bs) * w, ey = (x[j + 1] - x[i + 1]) * w, ez = (x[j + 2] - x[i + 2] + dx * bs - dz * bc) * w; x[i] += ex; x[i + 1] += ey; x[i + 2] += ez; x[j] -= ex; x[j + 1] -= ey; x[j + 2] -= ez; } // standing still, the slit is closed
      for (let i = 0; i < N; i++) { if (free[i] === 0) continue; const j = i * 3, q = tie[i] * 3, dx = x[j] - x[q], dy = x[j + 1] - x[q + 1], dz = x[j + 2] - x[q + 2], l = reach[i] * grow, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l * l) { const f = l / sqrt(d2); x[j] = x[q] + dx * f; x[j + 1] = x[q + 1] + dy * f; x[j + 2] = x[q + 2] + dz * f; } }
      for (let m = 0; m < CAPS.length; m++) { const q = CAPS[m], S = q.S, w = m * 6; for (let i = 0; i < 6; i++) K[i] = K0[w + i] + (K1[w + i] - K0[w + i]) * k; const ax = K[0], ay = K[1], az = K[2], bx = K[3] - ax, by = K[4] - ay, bz = K[5] - az, inv = 1 / (bx * bx + by * by + bz * bz + 1e-9), rm = max(q.ra, q.rb), L = sqrt(1 / inv) + rm;
        for (let r = q.r0; r <= q.r1; r++) for (let c = 0, i = S.at + r * S.C; c < S.C; c++, i++) { if (free[i] === 0) continue; const j = i * 3, px = x[j] - ax, py = x[j + 1] - ay, pz = x[j + 2] - az; if (px * px + py * py + pz * pz > L * L) continue; let t = (px * bx + py * by + pz * bz) * inv; t = t < 0 ? 0 : t > 1 ? 1 : t; let dx = px - bx * t, dy = py - by * t, dz = pz - bz * t; const R = q.ra + (q.rb - q.ra) * t, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R * R) continue; const u = (S.col + c) * 3, b = R * q.out; dx += U[u] * b; dy += U[u + 1] * b; dz += U[u + 2] * b; const f = R / (sqrt(dx * dx + dy * dy + dz * dz) + 1e-6); x[j] = ax + bx * t + dx * f; x[j + 1] = ay + by * t + dy * f; x[j + 2] = az + bz * t + dz * f; o[j] += (x[j] - o[j]) * .3; o[j + 1] += (x[j + 1] - o[j + 1]) * .3; o[j + 2] += (x[j + 2] - o[j + 2]) * .3; } }
      const ih = 1 / h; for (let i = 0; i < N; i++) { const j = i * 3; if (free[i] === 0) continue; const g = e.floor + .012 - (x[j] * sl[0] + x[j + 2] * sl[2]) / sl[1]; if (x[j + 1] < g) { x[j + 1] = g; o[j] = mix(o[j], x[j] + rx_ * h, .12); o[j + 2] = mix(o[j + 2], x[j + 2] + rz_ * h, .12); } v[j] = (x[j] - o[j]) * ih; v[j + 1] = (x[j + 1] - o[j + 1]) * ih; v[j + 2] = (x[j + 2] - o[j + 2]) * ih; }
    }
    let bad = false; for (let i = 0; i < N; i += 7) if (!(abs(x[i * 3]) < 9 && abs(x[i * 3 + 1]) < 9)) bad = true; if (bad) this.drape(a, e, grow); this.ms += performance.now() - t0; this.steps++;
  }
  update(dt, a, e, reveal) {
    this.group.visible = reveal > .004; this.reveal.value = reveal; const g = mix(.10, 1, ss(0, .9, reveal)); if (!this.group.visible) { this.fresh = true; return; } if (this.fresh) { this.air = null; this.drape(a, e, g); if (reveal > .9) for (let i = 0; i < 50; i++) this.step(1 / 60, a, e, g); this.first = true; this.fresh = false; } this.step(dt, a, e, g);
  }
  present() {
    if (!this.group.visible) return; const d = this.tex.image.data, half = TW * TH * 4, { x } = this; d.copyWithin(half, 0, half);
    for (const S of SHEETS) for (let r = -1; r <= S.R; r++) for (let c = -1, C = S.ring ? S.C + 1 : S.C; c <= C; c++) { const q = ((r + 1) * TW + S.x + c + 1) * 4, rr = clamp(r, 0, S.R - 1), cc = S.ring ? (c + S.C) % S.C : clamp(c, 0, S.C - 1), i = id(S, cc, rr) * 3; for (let m = 0; m < 3; m++) { let p = x[i + m]; if (r !== rr) p += p - x[id(S, cc, r < 0 ? 1 : S.R - 2) * 3 + m]; else if (!S.ring && c !== cc) p += p - x[id(S, c < 0 ? 1 : S.C - 2, rr) * 3 + m]; d[q + m] = p; } }
    if (this.first) { d.copyWithin(half, 0, half); this.first = false; } this.tex.needsUpdate = true;
  }
}
