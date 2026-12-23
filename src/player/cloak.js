// The cloak. Outside: midnight wool with an orrery in gold thread. Inside: the sky it was cut from.
// Real cloth: position based dynamics in small steps, in a frame that travels with the hero (so speed, distance and teleports never stretch it).
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { B, LAM, mantleAt } from './skeleton.js';
import { SIDE, clamp, mix, mix3, ss, qrot } from './anim.js';
import { hero, dataTex, HERO, VPARS } from './body.js';

const { sin, cos, sqrt, hypot, min, max, ceil, PI } = Math, TAU = PI * 2, C = 16, R = 36, H = C * R, N = H * 2, SP = 17, YS = .60; // two halves of C columns × R rows, sewn together down to row SP
const PHI = [[-112, 0], [0, 80]], LEN = [t => 1.04 + .34 * ss(0, .66, t) - .09 * ss(.74, 1, t), t => 1.17 - .15 * ss(0, .4, t) - .25 * ss(.35, 1, t)], FULL = [1.48, 1.30]; // it hangs from the crescent at the back, wraps the left shoulder, leaves the right arm free. the hem sweeps from a long tail on the left up to the right hip
const downOf = (h, t, r) => r <= SP ? r * YS / SP : YS + (LEN[h](t) - YS) * (r - SP) / (R - 1 - SP);
const id = (h, c, r) => (h * R + r) * C + c, W0 = [0, 0], width = (h, y) => W0[h] + (FULL[h] - W0[h]) * y / 1.2;
const ANCHOR = []; for (let h = 0; h < 2; h++) for (let c = 0; c < C; c++) { const p = mantleAt(LAM[2], mix(PHI[h][0], PHI[h][1], c / (C - 1)) * PI / 180, .86); p[1] -= .006; ANCHOR.push({ p, w: ss(.06, .20, Math.abs(p[0])) * .85, b: p[0] >= 0 ? B.clavR : B.clavL }); if (c) { const q = ANCHOR[ANCHOR.length - 2].p; W0[h] += hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); } }

// ---- springs: a, b, rest length, stiffness when stretched, when squeezed. cloth hates to stretch and loves to fold
const LINK = { v: [], s: [] }; {
  const y = (h, c, r) => downOf(h, c / (C - 1), r), dx = (h, c, r) => width(h, y(h, c, r)) / (C - 1), put = (k, a, b, l, s, q) => k.push([a, b, l, s, q]);
  for (let r = 1; r < R; r++) for (let h = 0; h < 2; h++) for (let c = 0; c < C; c++) put(LINK.v, id(h, c, r - 1), id(h, c, r), y(h, c, r) - y(h, c, r - 1), 1, 1);
  for (let r = 1; r < R; r++) { for (let h = 0; h < 2; h++) for (let c = 1; c < C; c++) put(LINK.s, id(h, c - 1, r), id(h, c, r), (dx(h, c, r) + dx(h, c - 1, r)) / 2, 1, .04); if (r <= SP) { put(LINK.s, id(0, C - 1, r), id(1, 0, r), 0, 1, 1); put(LINK.s, id(0, C - 2, r), id(1, 1, r), dx(0, C - 1, r) + dx(1, 0, r), .5, .12); } }
  for (let r = 1; r < R; r++) for (let h = 0; h < 2; h++) for (let c = 1; c < C; c++) { const f = (r + c) & 1, l = y(h, c, r) - y(h, c, r - 1); put(LINK.s, id(h, c - f, r - 1), id(h, c - 1 + f, r), hypot(dx(h, c, r), l), .22, .02); }
  for (let r = 2; r < R; r++) for (let h = 0; h < 2; h++) for (let c = 0; c < C; c++) put(LINK.s, id(h, c, r - 2), id(h, c, r), y(h, c, r) - y(h, c, r - 2), 0, .05); for (let r = 1; r < R; r++) for (let h = 0; h < 2; h++) for (let c = 2; c < C; c++) put(LINK.s, id(h, c - 2, r), id(h, c, r), dx(h, c - 1, r) * 2, 0, .02);
}
const bake = L => ({ n: L.length, a: Int32Array.from(L, q => q[0] * 3), b: Int32Array.from(L, q => q[1] * 3), l: Float64Array.from(L, q => q[2]), s: Float64Array.from(L, q => q[3]), q: Float64Array.from(L, q => q[4]), wa: Float64Array.from(L, q => q[0] % H < C ? 0 : 1), wb: Float64Array.from(L, q => q[1] % H < C ? 0 : 1) }), VL = bake(LINK.v), SL = bake(LINK.s);
const solve = (x, L, g) => { const { n, a, b, l, s, q, wa, wb } = L; for (let i = 0; i < n; i++) { const j = a[i], k = b[i], dx = x[k] - x[j], dy = x[k + 1] - x[j + 1], dz = x[k + 2] - x[j + 2], d2 = dx * dx + dy * dy + dz * dz, r = l[i] * g; const st = d2 > r * r ? s[i] : q[i]; if (st === 0) continue; const w = wa[i] + wb[i]; if (w === 0) continue; const d = sqrt(d2) + 1e-9, e = st * (d - r) / (d * w), p = e * wa[i], o = e * wb[i]; x[j] += dx * p; x[j + 1] += dy * p; x[j + 2] += dz * p; x[k] -= dx * o; x[k + 1] -= dy * o; x[k + 2] -= dz * o; } };

// wool remembers how it was cut: at rest it settles into a fluted bell. offsets from the seam, in the frame of the shoulders
const BELL = new Float64Array(N * 3); for (let h = 0; h < 2; h++) for (let c = 0; c < C; c++) { const t = c / (C - 1), q = ANCHOR[h * C + c].p, l = hypot(q[0], q[2] - .02) || 1, ox = q[0] / l, oz = (q[2] - .02) / l, n = h ? 3.5 : 4.5; let fall = 0, last = 0; for (let r = 1; r < R; r++) { const y = downOf(h, t, r), g = .115 * y + .060 * y * y, w = 2 * PI * n * (h ? t : 1 - t), A = (h ? .058 : .050) * ss(.10, 1, y); fall += sqrt(max(0, (y - last) ** 2 - (g - (.115 * last + .060 * last * last)) ** 2)); last = y; const a = g + A * cos(w), b = A * .62 * sin(w) * (h ? -1 : 1), j = id(h, c, r) * 3; BELL[j] = ox * a + oz * b; BELL[j + 1] = -fall; BELL[j + 2] = oz * a - ox * b; } }
// ---- what the cloth touches: capsules [bone, point] → [bone, point], radii, rows, half (-1 both)
const CAPS = []; { const cap = (a, p, b, q, ra, rb, r0, r1, h = -1, k = .4) => CAPS.push({ a, p, b, q, ra: ra + .013, rb: rb + .013, r0, r1, h, k });
  for (const x of [-.052, .052]) cap(B.spine, [x, 1.03, .010], B.chest, [x, 1.40, .008], .092, .100, 2, 18); cap(B.chest, [-.150, 1.452, .016], B.chest, [.150, 1.452, .016], .060, .060, 1, 6); cap(B.pelvis, [-.066, .945, .030], B.pelvis, [.066, .945, .030], .108, .108, 9, 24); cap(B.head, [0, 1.735, .004], B.head, [0, 1.765, .016], .095, .095, 1, 9);
  SIDE.forEach((S, i) => { const m = v => [v[0] * S.s, v[1], v[2]], e = [.359, 1.250, .014], w = [.502, 1.042, -.019]; cap(S.thigh, m([.090, .93, .006]), S.thigh, m([.096, .53, -.004]), .088, .064, 11, R - 1, -1, 1.6); cap(S.shin, m([.096, .52, .004]), S.shin, m([.096, .13, .016]), .064, .048, 17, R - 1, -1, 1.6); cap(S.arm, m([.172, 1.455, .014]), S.arm, m(e), .060, .052, 2, 24, 1 - i); cap(S.fore, m(e), S.hand, m([.545, .972, -.028]), .052, .046, 7, 32, 1 - i); });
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
uniform highp sampler2D tCloth; const int CC = ${C}, RR = ${R};
vec4 bs(float f){ float g = 1.-f, a = f*f, b = a*f; return vec4(g*g*g, 3.*b-6.*a+4., -3.*b+3.*a+3.*f+1., b)/6.; }
vec4 ds(float f){ float g = 1.-f; return vec4(-g*g, 3.*f*f-4.*f, -3.*f*f+2.*f+1., f*f)*.5; }
vec3 cloth(vec3 g, int row, out vec3 tu, out vec3 tv){ vec2 c = min(floor(g.xy), vec2(CC-2, RR-2)), f = g.xy-c; vec4 wx = bs(f.x), wy = bs(f.y), dx = ds(f.x), dy = ds(f.y); ivec2 o = ivec2(int(g.z+.5)*(CC+2)+int(c.x), row*(RR+2)+int(c.y)); vec3 p = vec3(0); tu = vec3(0); tv = vec3(0);
  for (int a = 0; a < 4; a++) for (int b = 0; b < 4; b++){ vec3 q = texelFetch(tCloth, o+ivec2(b, a), 0).xyz; p += q*(wx[b]*wy[a]); tu += q*(dx[b]*wy[a]); tv += q*(wx[b]*dy[a]); } return p; }
`;
const VERT = inner => /* glsl */`vec3 tu, tv, a_, b_; P = uOrg+cloth(position, 0, tu, tv); N = normalize(cross(tv, tu)+vec3(0., 1e-7, 0.))${inner ? '*-1.' : ''}; PP = ${inner ? 'uOrgPrev+beyond(P-uOrg, normalize(P-uCam), 2.4)' : 'uOrgPrev+cloth(position, 1, a_, b_)'}; vF = aF; vD = aD;`; // the lining is a window: what is seen through it lies on spheres far behind the cloth and moves like them, not like the cloth
const BEYOND = `vec3 beyond(vec3 p, vec3 rd, float R){ p.y -= 1.; float b = dot(p, rd); p += rd*(-b+sqrt(max(b*b-dot(p, p)+R*R, 0.))); p.y += 1.; return p; }\n`;
const TRIM = /* glsl */`
uniform float uReveal;
// gold braid along every edge, one line down the spine that parts into two tails
float trim(vec4 f, vec3 e, float a){ float s = min(e.x, e.z), w = max(.0070, a*.74), m = 1.-smoothstep(w-a*.4, w+a*.5, s); w = f.y > ${YS.toFixed(2)} ? max(.0050, a*.80) : max(.0026, a*.55); m = max(m, 1.-smoothstep(w-a*.4, w+a*.5, e.y)); return max(m, hairline(abs(s-.026), .0010, a)*.9); }
void unfurl(vec4 f, inout Surface s){ if (uReveal > .999) return; float q = uReveal*1.12-f.w-(vnoise(f.xy*26.)*.6+vnoise(f.xy*71.)*.4)*.10; if (q < 0.) discard; s.emissive += FIRE*exp(-q*26.)*5.; }
`;
const OUTER = /* glsl */`
  float px = pxAt(vWP), a = clamp(max(fwidth(vF.x), fwidth(vF.y)), px*.7, px*1.7); float m = trim(vF, vD, a);
  vec2 q = vF.xy+vec2(0., .07); float r = length(q), an = atan(q.x, q.y), t = 0., fine = saturate(1.5-px/.0009);
  t = max(hairline(abs(r-.34), .0010, a), hairline(abs(r-.362), .0006, a)); t = max(t, max(hairline(abs(r-.60), .0010, a), hairline(abs(r-.90), .0010, a))); t = max(t, max(hairline(abs(r-.925), .0006, a), hairline(abs(r-1.24), .0010, a)));
  float k1 = 28.65, k2 = 5.73; t = max(t, step(.34, r)*step(r, .362)*hairline(abs(fract(an*k1+.5)-.5)/k1*r, .0006, a)); t = max(t, step(.60, r)*step(r, .90)*hairline(abs(fract(an*k2+.5)-.5)/k2*r, .0006, a)*.5*fine);
  vec3 W[5]; W[0] = vec3(.34, -.62, .012); W[1] = vec3(.60, .30, .019); W[2] = vec3(.60, -.95, .010); W[3] = vec3(.90, -.34, .026); W[4] = vec3(1.24, .12, .014);
  for (int i = 0; i < 5; i++){ float d = distance(q, W[i].x*vec2(sin(W[i].y), cos(W[i].y))), z = W[i].z; t = mix(t, 0., 1.-smoothstep(z*1.9, z*1.9+a, d)); t = max(t, max(1.-smoothstep(z-a*.5, z+a*.5, d), hairline(abs(d-z*1.9), .0008, a))); }
  t *= 1.-.68*saturate((px-.0020)/.0050); float tw = sin((vF.x+vF.y)*2900.)*sin((vF.x-vF.y)*2900.*.5+1.);
  s.albedo = vec3(.0050, .0070, .0175)*(1.+.5*tw*fine); s.rough = .66; s.model = M_CLOTH; s.param = .12; s.emissive += rimLight(vWP, s.N, V, 9., .15, .85*mix(.35, 1., smoothstep(.02, .50, vF.y))); m *= mix(1., saturate(.0080/px), .6);
  gild(s, max(m, t*.80), s.N, .36+.10*sin(an*r*3000.)*fine); s.emissive += mix(FIRE, LIGHT, .4)*uGlow.x*max(m*.34, t*.10)*(1.+.8*max(uGlow.y-1., 0.));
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
  vec3 c = vec3(.0018, .0036, .0125)+n*n*mix(vec3(.018, .135, .36), vec3(.27, .045, .24), smoothstep(-.12, .30, w1))*.62; c += pow(saturate(1.-abs(f-.02)*3.6), 5.)*smoothstep(-.1, .3, big+w2*.5)*vec3(1., .50, .17)*.40; c *= 1.-.85*smoothstep(.02, .34, fbm(d1*9.5+vec3(w2)*1.6, 4));
  const vec3 G0[6] = vec3[6](vec3(.10, .12, -.98), vec3(-.42, -.28, -.86), vec3(.62, .30, -.72), vec3(-.12, .05, .99), vec3(.50, -.30, .81), vec3(-.66, .28, .70));
  for (int i = 0; i < 6; i++){ float k = float(i); c += galaxy(d, normalize(G0[i]), .105+.05*fract(k*.618), k*1.9, 1.3+1.7*fract(k*.37), mix(vec3(.42, .58, 1.), vec3(1., .66, .46), fract(k*.77)))*.8; }
  return c + starfield(d, 34., 1., p0, .85)*1.2 + starfield(d1, 58., 2., p1, .7)*.8 + starfield(d2, 26., 3., p2, .5)*1.5 + starfield(d, 120., 4., p0, .55)*.35; }
`;
const INNER = /* glsl */`
  float px = pxAt(vWP), a = clamp(max(fwidth(vF.x), fwidth(vF.y)), px*.7, px*1.7), m = trim(vF, vD, a); s.model = M_UNLIT; s.albedo = vec3(0); s.emissive = mix(cosmos(vWP-uOrg, normalize(vWP-uCam))*(.55+.35*uGlow.w+.8*max(uGlow.y-1., 0.)), mix(FIRE, LIGHT, .4)*uGlow.x*.55, m);
  unfurl(vF, s);
`;

export class Cloak {
  constructor() {
    Object.assign(this, { x: new Float64Array(N * 3), v: new Float64Array(N * 3), o: new Float64Array(N * 3), n: new Float64Array(N * 3), gu: new Float64Array(N), A0: new Float64Array(C * 6), A1: new Float64Array(C * 6), K0: new Float64Array(CAPS.length * 6), K1: new Float64Array(CAPS.length * 6), K: new Float64Array(6), T: new Float64Array(N * 3), G: new Float64Array(N), ph: 0, wv: 0, fresh: true, ms: 0, steps: 0 });
    this.down = new Float64Array(N); this.far = new Float64Array(N); for (let h = 0; h < 2; h++) for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = id(h, c, r); this.down[i] = downOf(h, c / (C - 1), r); this.far[i] = (h ? 1 : -1) * (h ? c : C - 1 - c) / (C - 1) * width(h, this.down[i]); }
    this.tex = dataTex((C + 2) * 2, (R + 2) * 2); const uReveal = this.reveal = { value: 1 }, uniforms = { ...hero, tCloth: { value: this.tex }, uReveal }, base = { uniforms, attributes: 'in vec4 aF; in vec3 aD;', varyings: 'vec4 vF; vec3 vD', vertexPars: GRID + BEYOND, alphaTest: true };
    this.outer = makeSurface({ ...base, name: 'cloak', vertex: VERT(false), fragmentPars: HERO + TRIM, surface: OUTER }); this.inner = makeSurface({ ...base, name: 'cosmos', vertex: VERT(true), fragmentPars: COSMOS, surface: INNER, side: THREE.BackSide, shadow: false });
    const g = new THREE.BufferGeometry(), U = (C - 1) * 5, V = 88, pos = [], F = [], E = [], T = []; for (let h = 0; h < 2; h++) { const o = pos.length / 3; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const gx = i / U * (C - 1), gy = j / V * (R - 1), t = i / U, y = downOf(h, t, gy), w = width(h, y), ce = (h ? t : 1 - t) * w; pos.push(gx, gy, h); F.push(h ? ce : -ce, y, h, y / LEN[h](t)); E.push(w - ce, ce, LEN[h](t) - y); } for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = o + j * (U + 1) + i, c = a + U + 1; T.push(a, c, c + 1, a, c + 1, a + 1); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 4)); g.setAttribute('aD', new THREE.Float32BufferAttribute(E, 3)); g.setIndex(T); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
    this.group = new THREE.Group(); this.group.add(surfaceMesh(g, this.outer, { cull: false, name: 'cloak' }), surfaceMesh(g, this.inner, { cull: false, shadow: false, name: 'cosmos' }));
  }
  pose(a) { // where the seams and the body are now
    this.A0.set(this.A1); this.K0.set(this.K1); ANCHOR.forEach((q, i) => { const p = a.at(q.b, q.p), c = a.at(B.chest, q.p); for (let k = 0; k < 3; k++) this.A1[i * 3 + k] = mix(c[k], p[k], q.w); }); CAPS.forEach((q, i) => { this.K1.set(a.at(q.a, q.p), i * 6); this.K1.set(a.at(q.b, q.q), i * 6 + 3); });
  }
  drape(a, g) { this.pose(a); this.pose(a); const c = a.at(B.chest, [0, 1.45, .01]); for (let i = 0; i < N; i++) { const h = i < H ? 0 : 1, k = i % C, q = (h * C + k) * 3, A = this.A1, dx = A[q] - c[0], dz = A[q + 2] - c[2], l = hypot(dx, dz) + 1e-6, d = this.down[i] * g; this.x[i * 3] = A[q] + dx / l * d * .20; this.x[i * 3 + 1] = A[q + 1] - d * .97; this.x[i * 3 + 2] = A[q + 2] + dz / l * d * .20; } this.v.fill(0); }
  normals() { const { x, n } = this; for (let h = 0; h < 2; h++) for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = id(h, c, r) * 3, a = id(h, max(c - 1, 0), r) * 3, b = id(h, min(c + 1, C - 1), r) * 3, d = id(h, c, max(r - 1, 0)) * 3, e = id(h, c, min(r + 1, R - 1)) * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[e] - x[d], vy = x[e + 1] - x[d + 1], vz = x[e + 2] - x[d + 2], X = vy * uz - vz * uy, Y = vz * ux - vx * uz, Z = vx * uy - vy * ux, l = 1 / (hypot(X, Y, Z) + 1e-12); n[i] = X * l; n[i + 1] = Y * l; n[i + 2] = Z * l; } }
  /** the shape the cloth would like to take: a fluted bell at rest, a banner in the wind, wings in a glide. the physics only has to fall around it */
  aim(a, wind, raw, still, grow) {
    const { T, G, A1, down, far, wv } = this, wing = a.wing, dive = a.w.dive, F = stream(a, wind, .10, .55, clamp(.74 * wing + .85 * dive)), { S, R: X, U, bs, bc } = F, be = still * (1 - wing), fl = (1 - still) * (1 - wing), gust = min(1, raw / 8), frac = .52 - .20 * dive;
    for (let h = 0; h < 2; h++) {
      const s = h ? 1 : -1, m = (h ? C : C - 1) * 3, M = [A1[m], A1[m + 1], A1[m + 2]], o = (h ? 2 * C - 1 : 0) * 3, O = [A1[o], A1[o + 1], A1[o + 2]], arm = SIDE[1 - h], E = a.P[arm.fore], D = a.P[arm.hand], l1 = hypot(E[0] - O[0], E[1] - O[1], E[2] - O[2]), l2 = l1 + hypot(D[0] - E[0], D[1] - E[1], D[2] - E[2]);
      for (let c = 0; c < C; c++) { const q = (h * C + c) * 3, t = h ? c / (C - 1) : 1 - c / (C - 1), P = [A1[q] - M[0], A1[q + 1] - M[1], A1[q + 2] - M[2]], pS = P[0] * S[0] + P[1] * S[1] + P[2] * S[2], pR = P[0] * X[0] + P[1] * X[1] + P[2] * X[2], pU = P[0] * U[0] + P[1] * U[1] + P[2] * U[2], cf = cos(TAU * (h ? 2.5 : 3) * t), cw = cos(TAU * 2.5 * t), tt = t ** 2.2, arch = sin(PI * t);
        for (let r = 1; r < R; r++) { const i = id(h, c, r), j = i * 3, y = down[i] * grow, u = far[i]; let tx = 0, ty = 0, tz = 0, k;
          if (be > 1e-3) { const bx = BELL[j] * grow, bz = BELL[j + 2] * grow; tx = (A1[q] + bx * bc + bz * bs) * be; ty = (A1[q + 1] + BELL[j + 1] * grow) * be; tz = (A1[q + 2] - bx * bs + bz * bc) * be; }
          if (fl > 1e-3) { k = ss(0, .6, y); const p = y * .975 + pS, e = mix(pR, u * frac, k), n = mix(pU, .03, k) + .060 * ss(.08, 1, y) * (cf - 1) - .26 * tt * ss(.1, 1.2, y) + ss(.15, 1.2, y) * gust * (.075 * sin(wv - 5.6 * y + u * 1.2) + .022 * sin(wv * 1.7 - 11 * y - u * 2.3 + 1)); tx += (M[0] + S[0] * p + X[0] * e + U[0] * n) * fl; ty += (M[1] + S[1] * p + X[1] * e + U[1] * n) * fl; tz += (M[2] + S[2] * p + X[2] * e + U[2] * n) * fl; }
          if (wing > 1e-3) { k = max(y - l2, 0); const n = .035 * ss(0, .3, y) * (1 - t) + .075 * arch * ss(0, .5, y) + .024 * (cw - 1) * ss(.15, 1, y) * (1 - t * .6) + .045 * ss(.35, 1.25, y) * gust * sin(wv * 1.2 - 6 * y + u * 2); const w = (b, z) => mix(M[b] + S[b] * y * .985, y < l1 ? mix(O[b], E[b], y / l1) : y < l2 ? mix(E[b], D[b], (y - l1) / (l2 - l1)) : D[b] + S[b] * k + X[b] * s * .14 * k, t) + U[b] * n; tx += w(0) * wing; ty += w(1) * wing; tz += w(2) * wing; }
          T[j] = tx; T[j + 1] = ty; T[j + 2] = tz; G[i] = ss(0, .25, y) * (.0048 * be + .0065 * fl + .018 * wing); } } }
    this.damp = .7 + 10 * be + 3 * fl; return F.back;
  }
  /** e: { wind: air velocity in the hero's frame, floor: height of the ground, slope: its normal, run: velocity of the hero } */
  step(dt, a, e, grow = 1) {
    if (dt <= 0) return; const t0 = performance.now(), { x, v, o, n, gu, A0, A1, K0, K1, K, down, far } = this, sub = clamp(ceil(dt * 240 - .02), 1, 8), h = dt / sub; this.pose(a); this.normals();
    const [wx, wy, wz] = e.wind, raw = hypot(wx, wy, wz), ws = 1 / (1 + raw / 14), U0 = raw * ws, fx = -clamp(a.acc.x, -34, 34), fy = -9.4 - clamp(a.acc.y, -34, 34), fz = -clamp(a.acc.z, -34, 34); this.ph += (U0 * .30 + .5) * 10.5 * dt; this.wv += TAU * (.75 + .16 * U0) * dt; const ph = this.ph; // waves run down the cloth and grow towards the hem
    for (let i = 0; i < N; i++) { const y = down[i], q = far[i]; gu[i] = U0 * y * (.10 * sin(ph - 10.5 * y + q * 2.6) + .07 * sin(ph * 1.63 - 17 * y - q * 6.1 + 1.3)); }
    if (a.puff > 0) { for (let i = 0; i < N; i++) { const j = i * 3, k = a.puff * clamp(down[i] - .25), l = 1 / (hypot(x[j], x[j + 2]) + .05); v[j] += x[j] * l * 5 * k; v[j + 1] += 4.2 * k; v[j + 2] += x[j + 2] * l * 5 * k; } a.puff = 0; }
    const late = this.air ||= [wx, wy, wz], lk = 1 - Math.exp(-dt * 4.5); for (let m = 0; m < 3; m++) late[m] += (e.wind[m] - late[m]) * lk; const slow = hypot(...late); // heavy silk: it hears of every change a moment later
    const wing = a.wing, back = this.aim(a, late, slow, 1 - ss(2.5, 7, slow), grow), { T, G } = this, keep = 1 - this.damp * h, sl = e.slope, [rx_, ry_, rz_] = e.run;
    for (let s = 1; s <= sub; s++) {
      const k = s / sub; for (let hh = 0; hh < 2; hh++) for (let c = 0; c < C; c++) { const j = id(hh, c, 0) * 3, q = (hh * C + c) * 3; for (let m = 0; m < 3; m++) x[j + m] = mix(A0[q + m], A1[q + m], k); }
      for (let i = 0; i < N; i++) { if (i % H < C) continue; const j = i * 3; let X = v[j], Y = v[j + 1], Z = v[j + 2]; const rx = wx * ws - X, ry = wy * ws - Y, rz = wz * ws - Z, u = sqrt(rx * rx + ry * ry + rz * rz), nx = n[j], ny = n[j + 1], nz = n[j + 2]; let kn = .46 * u * h; kn /= 1 + kn; const kt = .13 * u * h, vn = (rx * nx + ry * ny + rz * nz + gu[i]) * kn; X += nx * vn + rx * kt + fx * h; Y += ny * vn + ry * kt + fy * h; Z += nz * vn + rz * kt + fz * h; const q = sqrt(X * X + Y * Y + Z * Z), d = (q > 15 ? 15 / q : 1) * keep; o[j] = x[j]; o[j + 1] = x[j + 1]; o[j + 2] = x[j + 2]; x[j] += X * d * h; x[j + 1] += Y * d * h; x[j + 2] += Z * d * h; }
      for (let i = 0, j = 0; i < N; i++, j += 3) { const g = G[i]; if (g > 0) { x[j] += (T[j] - x[j]) * g; x[j + 1] += (T[j + 1] - x[j + 1]) * g; x[j + 2] += (T[j + 2] - x[j + 2]) * g; } }
      solve(x, VL, grow); solve(x, SL, grow > .98 ? 1 : max(grow, .5));
      for (let i = 0; i < N; i++) { const r = i % H; if (r < C) continue; const j = i * 3, q = ((i < H ? 0 : H) + r % C) * 3, dx = x[j] - x[q], dy = x[j + 1] - x[q + 1], dz = x[j + 2] - x[q + 2], l = down[i] * grow * 1.004 + .002, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l * l) { const f = l / sqrt(d2); x[j] = x[q] + dx * f; x[j + 1] = x[q + 1] + dy * f; x[j + 2] = x[q + 2] + dz * f; } }
      if (wing > .02) for (const S of SIDE) { const hh = 1 - S.i, c = hh ? C - 1 : 0, q = id(hh, c, 0) * 3, E = a.P[S.fore], Hn = a.P[S.hand], l1 = hypot(E[0] - x[q], E[1] - x[q + 1], E[2] - x[q + 2]), l2 = hypot(Hn[0] - E[0], Hn[1] - E[1], Hn[2] - E[2]); for (let r = 1; r < R; r++) { const j = id(hh, c, r) * 3, y = down[id(hh, c, r)]; if (y > l1 + l2 + .07) break; for (let m = 0; m < 3; m++) { const p = y < l1 ? mix(x[q + m], E[m], y / l1) : mix(E[m], Hn[m], (y - l1) / l2); x[j + m] += (p + back[m] * .03 - x[j + m]) * wing * .45; } } }
      for (let m = 0; m < CAPS.length; m++) { const q = CAPS[m], w = m * 6; for (let i = 0; i < 6; i++) K[i] = mix(K0[w + i], K1[w + i], k); const ax = K[0], ay = K[1], az = K[2], bx = K[3] - ax, by = K[4] - ay, bz = K[5] - az, inv = 1 / (bx * bx + by * by + bz * bz + 1e-9), rm = max(q.ra, q.rb), L = sqrt(1 / inv) + rm;
        for (let hh = q.h < 0 ? 0 : q.h, he = q.h < 0 ? 1 : q.h; hh <= he; hh++) for (let i = id(hh, 0, q.r0), z = id(hh, C - 1, q.r1); i <= z; i++) { const j = i * 3, px = x[j] - ax, py = x[j + 1] - ay, pz = x[j + 2] - az; if (px * px + py * py + pz * pz > L * L) continue; let t = (px * bx + py * by + pz * bz) * inv; t = t < 0 ? 0 : t > 1 ? 1 : t; let dx = px - bx * t, dy = py - by * t, dz = pz - bz * t; const r = q.ra + (q.rb - q.ra) * t, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= r * r) continue; dx += back[0] * r * q.k; dy += back[1] * r * q.k; dz += back[2] * r * q.k; const f = r / (sqrt(dx * dx + dy * dy + dz * dz) + 1e-6); x[j] = ax + bx * t + dx * f; x[j + 1] = ay + by * t + dy * f; x[j + 2] = az + bz * t + dz * f; o[j] += (x[j] - o[j]) * .3; o[j + 1] += (x[j + 1] - o[j + 1]) * .3; o[j + 2] += (x[j + 2] - o[j + 2]) * .3; } }
      const ih = 1 / h; for (let i = 0; i < N; i++) { const j = i * 3; if (i % H < C) continue; const g = e.floor + .012 - (x[j] * sl[0] + x[j + 2] * sl[2]) / sl[1]; if (x[j + 1] < g) { x[j + 1] = g; o[j] = mix(o[j], x[j] + rx_ * h, .12); o[j + 2] = mix(o[j + 2], x[j + 2] + rz_ * h, .12); } v[j] = (x[j] - o[j]) * ih; v[j + 1] = (x[j + 1] - o[j + 1]) * ih; v[j + 2] = (x[j + 2] - o[j + 2]) * ih; }
    }
    if (!(Math.abs(x[H * 3 - 2]) < 9 && Math.abs(x[N * 3 - 2]) < 9)) this.drape(a, grow); this.ms += performance.now() - t0; this.steps++;
  }
  update(dt, a, e, reveal) {
    this.group.visible = reveal > .004; this.reveal.value = reveal; const g = mix(.10, 1, ss(0, .9, reveal)); if (!this.group.visible) { this.fresh = true; return; } if (this.fresh) { this.air = null; this.drape(a, g); if (reveal > .9) for (let i = 0; i < 50; i++) this.step(1 / 60, a, e, g); this.first = true; this.fresh = false; } this.step(dt, a, e, g);
  }
  present() {
    if (!this.group.visible) return; const d = this.tex.image.data, W = (C + 2) * 2, half = W * (R + 2) * 4, { x } = this; d.copyWithin(half, 0, half);
    for (let h = 0; h < 2; h++) for (let r = -1; r <= R; r++) for (let c = -1; c <= C; c++) { const q = ((r + 1) * W + h * (C + 2) + c + 1) * 4, rr = clamp(r, 0, R - 1), cc = clamp(c, 0, C - 1), i = id(h, cc, rr) * 3, sewn = r <= SP && (h ? c < 0 : c === C); for (let m = 0; m < 3; m++) { let p = x[i + m]; if (r !== rr) p += p - x[id(h, cc, r < 0 ? 1 : R - 2) * 3 + m]; else if (sewn) p = x[id(1 - h, h ? C - 2 : 1, rr) * 3 + m]; else if (c !== cc) p += p - x[id(h, c < 0 ? 1 : C - 2, rr) * 3 + m]; d[q + m] = p; } }
    if (this.first) { d.copyWithin(half, 0, half); this.first = false; } this.tex.needsUpdate = true;
  }
}
