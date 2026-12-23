// The floor of the forest: a black mirror down the middle of the nave, moss on both sides, and outside it hollows, roots and still pools.
import { NX, OUT, Z0, Z1, POOL } from './plan.js';
export const PLACES = { undercroft: [-112, -196], clearing: [128, -236] };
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
export const MOSS = /* glsl */`
  float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow; vec2 p = vWP.xz; float px = dist*uProjInfo.y*2.*uRes.w/max(.15, dot(V, LN)); float e1 = saturate(.09/px-.2), e2 = saturate(.018/px-.2);
  // cushions of moss, each its own small hill, over leaf mould
  vec2 c1 = worley(p*1.35+.25*vec2(gnoise(p*.9), gnoise(p*.9+7.))).xy, c2 = worley(p*4.6).xy; float n = fbm(p*.33, 4), f = textureLod(tNoise2, p*.71, 0.).z, ff = textureLod(tNoise2, p*3.7, max(0., log2(px*3.7*256.))).z; float cush = 1.-sq(saturate(c1.x*1.05)), tuft = 1.-saturate(c2.x);
  float wetb = smoothstep(.34, .02, vWP.y+n*.12), path = smoothstep(.10, .42, n+.24*sin(p.y*.13)+.10*f)*.75; float moss = saturate(1.-path*.9-wetb*.35);
  float h = cush*.085*moss+tuft*.024*moss*e1+(ff-.5)*.012*e2; s.N = bumpN(s.N, vWP, h*e1);
  vec3 green = mix(vec3(.022,.056,.010), vec3(.10,.175,.026), saturate(cush*.55+f*.45-.1)); green = mix(green, vec3(.16,.17,.035), smoothstep(.55,.8,f)*.5); green *= .45+.75*ff*mix(1., 1.3, tuft); vec3 mould = mix(vec3(.030,.020,.012), vec3(.115,.072,.036), ff*.7+f*.4);
  vec3 dead = mix(vec3(.24,.235,.23), vec3(.52,.52,.53), saturate(cush*.5+f*.6-.1))*(.72+.4*ff); s.albedo = mix(dead, mix(mould, green, moss), al); s.albedo *= mix(1., .38, wetb); s.rough = mix(mix(.95, .92, al), .18, wetb*.9); s.ao = mix(.45+.55*saturate(cush*1.1), 1., .35)*(1.-.35*(1.-tuft)*e1);
  // fallen petals of glass, brighter where the light comes from
  if (px < .06){ vec2 g = p*2.1, i = floor(g), k = fract(g)-.5; vec3 r = hash32(i+3.); if (r.x < .16+.2*al){ vec2 q = rot2(r.y*6.28)*(k-(r.yz-.5)*.6); float leaf = length(vec2(q.x*2.2+q.y*q.y*2., q.y*1.05))-.17; float m = smoothstep(px*2.1, -px*2.1, leaf); vec3 jc = jewel(along(p.y)+(r.z-.5)*.35); s.albedo = mix(s.albedo, mix(vec3(.42,.42,.43), jc*.6+.02, al), m); s.rough = mix(s.rough, .32, m); s.emissive += jc*m*al*.10; s.N = normalize(mix(s.N, LN, m*.7)); } }
  // the wave leaves threads of light in the ground: roots that remember
  float vein = abs(gnoise(p*.10+gnoise(p*.31)*.5)); s.emissive += vec3(1.,.52,.14)*(lineAA(vein*3., .02, px)*(.10*al+3.5*fr)+.12*fr);`;

/** what the height map is too coarse to know: cushions of moss, a shoreline with bays and tongues */
export const DETAIL = /* glsl */`float landDetail(vec2 p, vec3 n, float dist){ float k = smoothstep(46., 12., dist); if (k <= 0.) return 0.; return k*(.115*gnoise(p*.62)+.075*gnoise(p*1.7+3.)+.030*gnoise(p*4.3+9.)); }`;
