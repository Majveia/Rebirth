// The floor of the forest: a black mirror down the middle of the nave, moss on both sides, and outside it hollows, roots and still pools.
import { NX, OUT, Z0, Z1, POOL, PLACES } from './plan.js';
export { PLACES };
const v = p => `vec2(${p[0].toFixed(1)}, ${p[1].toFixed(1)})`;
export const LAND = /* glsl */`
  float landHeight(vec2 p){
    float big = 5.5*pn(p, 13.)+2.6*pn(p+300., 37.)+1.1*pn(p+77., 90.), fine = .55*pn(p, 260.)+.28*pn(p+50., 610.)+.12*pn(p+9., 1500.); float wild = 1.6+big+fine; wild = mix(wild, max(wild, .25+.5*wild), .35);
    float ax = abs(p.x), zin = smoothstep(${(Z0 + 60).toFixed(1)}, ${(Z0 + 14).toFixed(1)}, p.y)*smoothstep(${(Z1 - 60).toFixed(1)}, ${(Z1 - 12).toFixed(1)}, p.y);
    float bank = 5.4+.8*pn(p+20., 190.)+.45*pn(p, 700.); float r = length(p-vec2(0., ${POOL.z.toFixed(1)}))+1.1*pn(p, 240.); float dry = min(ax-bank, r-${POOL.r.toFixed(1)}); dry = p.y < ${(POOL.z - 14).toFixed(1)} ? r-${POOL.r.toFixed(1)} : dry; float ends = p.y-${(Z0 + 2).toFixed(1)}; dry = max(dry, ends > 0. ? ends*.8 : -99.);
    float nave = dry > 0. ? .05+.42*(1.-exp(-dry*.42))+.30*fine*saturate(dry*.3) : max(-.55, dry*.34)-3.8*smoothstep(${POOL.r.toFixed(1)}, 5., r); nave += .55*exp(-sq((ax-${NX.toFixed(1)})/3.2))+.3*exp(-sq((ax-${OUT.toFixed(1)})/3.));
    float side = smoothstep(${(OUT + 30).toFixed(1)}, ${(OUT + 3).toFixed(1)}, ax); float h = mix(wild, nave, zin*side);
    { float d = length(p-${v(PLACES.undercroft)})+2.*pn(p, 130.); h = mix(h, -1.6-1.2*smoothstep(16., 4., d)+4.*smoothstep(15., 30., d), smoothstep(46., 30., d)); }
    { float d = length(p-${v(PLACES.clearing)})+3.*pn(p, 90.); h = mix(h, .5+.4*fine-1.5*smoothstep(13., 6., d), smoothstep(60., 34., d)); }
    return h; }`;
/** distance in metres to the zero line of a noise */
export const METRIC = 'float metric(float v, float px){ return abs(v)*px/max(length(vec2(dFdx(v), dFdy(v))), 1e-5); }';
export const MOSS = /* glsl */`
  float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow; vec2 p = vWP.xz; float px = dist*uProjInfo.y*2.*uRes.w/max(.15, dot(V, LN)); float e1 = saturate(.09/px-.2), e2 = saturate(.018/px-.2);
  // cushions of moss, each its own small hill, over leaf mould
  vec2 c1 = worley(p*1.35+.25*vec2(gnoise(p*.9), gnoise(p*.9+7.))).xy, c2 = worley(p*4.6).xy; float n = fbm(p*.33, 4), f = textureLod(tNoise2, p*.71, 0.).z, ff = textureLod(tNoise2, p*3.7, max(0., log2(px*3.7*256.))).z; float cush = 1.-sq(saturate(c1.x*1.05)), tuft = 1.-saturate(c2.x);
  float wetb = smoothstep(.34, .02, vWP.y+n*.12), path = smoothstep(.10, .42, n+.24*sin(p.y*.13)+.10*f)*.75; float moss = saturate(1.-path*.9-wetb*.35);
  float h = cush*.085*moss+tuft*.024*moss*e1+(ff-.5)*.012*e2; s.N = bumpN(s.N, vWP, h*e1);
  vec3 green = mix(vec3(.034,.085,.016), vec3(.135,.225,.040), saturate(cush*.55+f*.45-.1)); green = mix(green, vec3(.21,.21,.05), smoothstep(.55,.8,f)*.45); green = mix(green, vec3(.07,.15,.075), smoothstep(.1,.45,gnoise(p*.21+31.))*.6); green *= .45+.75*ff*mix(1., 1.3, tuft); vec3 mould = mix(vec3(.030,.020,.012), vec3(.115,.072,.036), ff*.7+f*.4);
  vec3 dead = mix(vec3(.24,.235,.23), vec3(.52,.52,.53), saturate(cush*.5+f*.6-.1))*(.72+.4*ff); s.albedo = mix(dead, mix(mould, green, moss), al); s.albedo *= mix(1., .38, wetb); s.rough = mix(mix(.95, .92, al), .18, wetb*.9); s.ao = mix(.45+.55*saturate(cush*1.1), 1., .35)*(1.-.35*(1.-tuft)*e1); if (moss > .5 && wetb < .4){ s.model = M_CLOTH; s.param = .75*al; }
  if (px < .03){ // what has fallen: beech leaves by the thousand, and among them petals of coloured glass
    for (int k=0;k<2;k++){ float cs = k == 0 ? .105 : .19; vec2 g = rot2(float(k)*.9+.3)*p/cs, i = floor(g), f_ = fract(g)-.5; vec3 r = hash32(i+float(k)*57.3); float dens = k == 0 ? mix(.30, .16, moss)   : .05+.07*al; if (r.x > dens) continue; vec2 q = rot2(r.y*6.2832)*(f_-(r.yz-.5)*.42)*cs; float l = k == 0 ? .042 : .034, y = q.y/l, w = l*(k == 0 ? .46 : .62)*(1.-y*y)*(k == 0 ? 1.-.18*y : 1.), e = abs(q.x)-max(w, 0.); float m = smoothstep(px*.7, -px*.7, e)*step(abs(y), 1.)*saturate(.02/px); if (m <= 0.) continue; vec3 t = normalize(vec3((r.z-.5)*1.1, 1., (r.x*9.-.5)*.5)); float mid = lineAA(abs(q.x), .0012, px);
      vec3 col = k == 0 ? mix(vec3(.085,.046,.020), vec3(.20,.115,.045), r.z)*(1.-.35*mid) : jewel(along(p.y)+(r.z-.5)*.35)*.6+.02; col = mix(vec3(lum(col))*1.1+.10, col, al); s.albedo = mix(s.albedo, col, m); s.rough = mix(s.rough, k == 0 ? .62 : .25, m); s.N = normalize(mix(s.N, t, m*.8)); if (k == 1) s.emissive += col*m*al*.10; } }
  // threads of light in the ground: roots that remember. They answer every step.
  { float v = gnoise(p*.105+.5*gnoise(p*.31)), e = metric(v, px), c = gnoise(p*.23+9.+.4*gnoise(p*.7)), e2 = metric(c, px); float d = length(p-uPlayer.xz), ring_ = pow(.5+.5*sin(d*.55-uTime*3.), 10.)*exp(-d*.045), run_ = pow(.5+.5*sin(p.x*.21+p.y*.16-uTime*1.1), 12.); float l = lineAA(e, .022, px)+.6*lineAA(e2, .011, px); s.emissive += vec3(1.,.52,.14)*(l*(al*(.05+.9*ring_+.5*run_)+5.*fr)+.10*fr); }
  { float d = length(p-vec2(${PLACES.undercroft[0].toFixed(1)}, ${PLACES.undercroft[1].toFixed(1)})); if (d < 44.){ vec2 ve = voroEdge(p*.62+.35*vec2(gnoise(p*.8), gnoise(p*.8+5.))); float be = pow(.5+.5*sin(uTime*1.15-d*.33), 7.), l = lineAA(ve.x*1.6, .010, px)+.5*lineAA(voroEdge(p*1.9+3.).x*.52, .005, px); s.emissive += vec3(.04,.80,.72)*l*(al*(.10+1.9*be)+4.*fr)*smoothstep(44., 24., d); } }
`;

/** what the height map is too coarse to know: cushions of moss, a shoreline with bays and tongues */
export const DETAIL = /* glsl */`float landDetail(vec2 p, vec3 n, float dist){ float k = smoothstep(46., 12., dist); if (k <= 0.) return 0.; return k*(.115*gnoise(p*.62)+.075*gnoise(p*1.7+3.)+.030*gnoise(p*4.3+9.)); }`;
