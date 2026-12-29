// The land of Aurum. Wind blows towards -Z: every dune climbs gently ahead of you and drops steeply behind its crest, so the desert is one long run downhill in waves.
export const PLACES = { arrival: [0, 905], valley: [0, -170], king: [0, -640], eye: [0, -360], hand: [-150, 60], hall: [-590, -430], oasis: [560, -760], observatory: [590, -60] };
const P = Object.fromEntries(Object.entries(PLACES).map(([k, v]) => [k, `vec2(${v[0].toFixed(1)},${v[1].toFixed(1)})`]));
export const POOL_Y = -21;
export const LAND = /* glsl */`
  vec2 dw(vec2 p, vec2 c){ vec2 d = p-c; return d-uSize*floor(d/uSize+.5); }
  // one dune in section: f runs downwind 0..1. A long concave climb, a knife crest, a straight slip face with a soft toe
  float dune(float f, float lee){ float up = 1.-lee, a = f/up, b = saturate((f-up)/lee); return f < up ? a*a*(1.62-.62*a) : mix(1.-b, sq(1.-b), .45*b); }
  float field(vec2 p, float n, float lee, float warp, float seed){ float x = -p.y/uSize*n; x += warp*(pn(p+seed, 5.)*1.25+pn(p.yx+seed*1.7, 11.)*.55+pn(p+seed*2.3, 29.)*.20); float amp = .62+.62*pn(vec2(p.x, p.y*.5)+seed*3.1, 13.)+.22*pn(p+seed, 31.); return dune(fract(x), lee)*clamp(amp, .12, 1.15); }
  float landHeight(vec2 p){
    vec2 v = dw(p, ${P.valley}); float valley = smoothstep(1.12, .30, length(v/vec2(760., 700.)));
    // the great dunes run with the wind like the hulls of ships: knife crests that wander in long S-curves, all pointing at the king
    float mz = p.y/uSize*TAU; float me = (70.*sin(mz*6.+.6)+34.*sin(mz*11.+2.1+p.x*0.)+150.*pn(p, 5.)+48.*pn(p+500., 17.)); float un = (p.x+me*mix(1., .55, valley))/uSize*7., du = abs(fract(un)-.5)*2., cr = 1.-du; float tall = clamp(.78+.75*pn(vec2(p.x*.5, p.y)+130., 11.)+.35*pn(p+77., 23.), .22, 1.25)*mix(96., 58., valley);
    float side = smoothstep(-.35, .35, sin(mz*6.+.6+.8)); float edge = mix(sq(cr), cr*cr*(.72+.28*cr), side); float mega = edge*tall; float crest = smoothstep(.55, 1., cr); mega += field(p, 6., .24, .62, 71.)*34.*(1.-valley)*(1.-.6*crest);
    float mid = field(p, 23., .27, .42, 311.)*mix(15., 10., valley); mid *= 1.-.80*crest; float small = field(p.xy+40., 71., .3, .35, 907.)*2.3*(1.-.85*crest);
    float h = mega+mid+small-9.*valley;
    // the first dune: you wake on its crest, and it lets you go for seven hundred metres
    vec2 a = dw(p, ${P.arrival}); float ridge = 46.*sin(a.x*.0062)+26.*sin(a.x*.017+1.)+14.*pn(p, 37.); float s = ridge-a.y, env = exp(-pow(abs(a.x)/760., 2.6)); float face = s > 0. ? pow(saturate(1.-s/760.), 1.55) : pow(saturate(1.+s/430.), 1.25); float big = 172.*env*face; float ride = s > 0. ? smoothstep(20., 150., s) : 0.; // smaller dunes ride on the long face and give it rhythm
    h = mix(h, big+mid*(.35+1.0*ride)+small*.6, smoothstep(.02, .30, env*face));
    { vec2 k = dw(p, ${P.king}); float r = length(k*vec2(1., 1.15)); h = mix(h, 30.*exp(-sq(r/150.))+h*.35, exp(-sq(r/210.))); }
    { vec2 k = dw(p, ${P.eye}); float r = length(k); h = mix(h, -12.+r*.012, smoothstep(150., 78., r)); }
    { vec2 k = dw(p, ${P.hand}); float r = length(k); h = mix(h, 9.*exp(-sq(r/46.))-2., smoothstep(105., 35., r)); }
    { vec2 k = rot2(.42)*dw(p, ${P.hall}); float r = max(abs(k.x)/150., abs(k.y)/52.); h = mix(h, 1.5+1.6*sin(k.x*.045)*sin(k.y*.09), smoothstep(1.35, .8, r)); }
    { vec2 k = dw(p, ${P.observatory}); float r = length(k); h = mix(h, 3.+6.*smoothstep(60., 130., r), smoothstep(200., 95., r)); }
    { vec2 k = dw(p, ${P.oasis}); float r = length(k)*(1.+.16*sin(atan(k.y, k.x)*3.+1.)+.07*sin(atan(k.y, k.x)*7.)); float bowl = ${(POOL_Y - 9).toFixed(1)}+sq(max(r-14., 0.)/92.)*17.; h = mix(max(h, -14.), bowl, smoothstep(185., 118., r)); }
    return h; }`;
export const SAND_PARS = /* glsl */`
  // wind ripples as phasor noise: long wandering crests with the forks and dislocations real sand has. returns phase; w = local coherence
  vec2 ripplePhase(vec2 p, float cells, float freq, float seed){ vec2 q = p*cells, i = floor(q), f = q-i; vec2 z = vec2(0); float W = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(x, y), h = hash22(i+g+seed), c = f-g-h; float w = exp(-dot(c, c)*2.6); float an = 1.5708+(h.x-.5)*.75; vec2 d = vec2(cos(an), sin(an)); float a = TAU*freq*dot(d, c)/cells+(h.y-.5)*1.7+TAU*freq*(i.y+g.y+h.y)/cells; z += w*vec2(cos(a), sin(a)); W += w; } return vec2(atan(z.y, z.x), length(z)/W); }
  // slope and shade of an asymmetric ripple
  vec2 rippleShape(float ph){ float s = sin(ph), c = cos(ph); return vec2(c*(1.+.55*s)*.9, .5+.5*sin(ph+.45*c)); }`;
export const SAND = /* glsl */`
  vec2 p = vWP.xz; float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow; vec2 dn = T_.yz; float sl = length(dn); vec2 dd = dn/max(sl, 1e-4); float lee = smoothstep(.30, .52, sl)*smoothstep(-.2, .6, dn.y); // slip faces look downwind
  float px = dist*uProjInfo.y*2.*uRes.w/max(.12, dot(V, LN)); float macro = textureLod(tNoise2, p*.0031, 0.).x, mott = textureLod(tNoise2, p*.021+.3, 0.).x, fine = texture(tNoise2, p*.37).z; float high = saturate(vWP.y*.006+.35);
  vec3 cold = mix(vec3(.185,.132,.098), vec3(.40,.315,.235), high*.8+macro*.35), warm = mix(vec3(.50,.215,.075), vec3(.76,.50,.245), high*.75+macro*.4); vec3 c = mix(cold, warm, .18+.82*al); c *= .86+.28*mott; c = mix(c, c*vec3(1.08,1.03,.98)+.02, lee*.7); vec2 g = vec2(0); float shade = 0.;
  // two generations of wind ripples, each let go before it could alias
  float w1 = saturate(1.3-px*6.5)*(1.-lee); if (w1 > .01){ vec2 r = ripplePhase(p*vec2(1., 1.)+vec2(0., .12*gnoise(p*.5)), 1.35, 5.2, 3.); vec2 k = rippleShape(r.x); float st = smoothstep(.12, .5, r.y)*(.55+.45*smoothstep(.3,.7,mott)); g.y += k.x*.30*w1*st; shade += (k.y-.5)*w1*st; }
  float w2 = saturate(1.7-px*5.2)*(1.-lee)*smoothstep(.36,.60, macro+.12*mott); if (w2 > .01){ vec2 r = ripplePhase(p, .21, .78, 41.); vec2 k = rippleShape(r.x); float st = smoothstep(.1, .5, r.y); g.y += k.x*.20*w2*st; shade += (k.y-.5)*w2*st*.8; }
  // slip faces: tongues of sand that ran down and stopped
  if (lee > .01){ float x = p.x*.55+gnoise(p*.11)*1.6, run = p.y*.085; float a = gnoise(vec2(x, run)), b = gnoise(vec2(x*2.7+7., run*1.8)); float n = a+.5*b; g.x += (gnoise(vec2(x+.12, run))-a)*3.2*lee*saturate(1.6-px*.7); shade += n*.35*lee; }
  c *= 1.+shade*mix(.34, .26, al); c = mix(c, c*vec3(.42,.36,.36), saturate(-shade*1.6-.25)*.5*w1); // heavy dark grains gather in the troughs
  g += (vec2(texture(tNoise2, p*1.9).z, texture(tNoise2, p*1.9+.5).z)-.5)*.16*saturate(1.2-px*22.);
  // the desert is never still: skeins of sand running over the ground
  vec2 q = vec2(p.x+gnoise(p*.018+uTime*.05)*9., p.y+uTime*13.); float sk = textureLod(tNoise2, q*vec2(.030, .0042), 0.).x*.62+textureLod(tNoise2, q*vec2(.11, .013)+uTime*.01, 0.).z*.38; sk = smoothstep(.565, .72, sk)*(1.-lee)*smoothstep(260., 30., dist)*(.35+.65*uWind.z); g *= 1.-sk*.75; c = mix(c, mix(vec3(.46,.38,.30), vec3(.92,.66,.38), al), sk*.42);
  s.albedo = c; s.N = normalize(LN+vec3(-g.x, 0., -g.y)); s.rough = .68; s.model = M_SAND; s.param = 1.-.6*sk; s.ao = 1.-.18*saturate(-shade*2.);
  // when life returns, water remembers the way: threads of gold run under the sand, and the hollows flower
  float vein = abs(gnoise(p*.017+gnoise(p*.05)*.35)); vein = smoothstep(.030, .0, vein)*smoothstep(.0, .5, mott); s.emissive = vec3(1.,.48,.10)*(vein*(1.6*fr+.05*al)+.18*fr);
  // the hall's floor: under the drifts lies a pavement of stars, and the wind keeps uncovering it
  { vec2 k = rot2(.42)*(p-${P.hall}); float mid_ = smoothstep(17.5, 11., abs(k.y))*smoothstep(134., 112., abs(k.x)); if (mid_ > 0.){ float dr = fbm(k*vec2(.085, .13)+3., 4)+.42*(textureLod(tNoise2, k*.37, 0.).z-.5)+.18*sin(k.x*.31+k.y*.2); float ed = dr+.62*mid_-.30, bare = smoothstep(-.02, .05, ed);
    if (bare > 0.){ vec2 cell = floor(k/2.06+.5), u = (k/2.06-cell)*2.06, a = abs(u); float alt = mod(cell.x+cell.y, 2.), hs = hash12(cell+7.); float so = max(max(a.x, a.y), (a.x+a.y)*.70711), si = min(max(a.x, a.y), (a.x+a.y)*.70711), pf = max(length(dFdx(k)), length(dFdy(k)));
      float star = si-.60, w = .014, ln = 0.; ln = max(ln, smoothstep(w+pf, w*.3, abs(star))*saturate(w*2./pf)); ln = max(ln, smoothstep(w+pf, w*.3, abs(si-.34))*saturate(w*2./pf)*step(.5, alt)); ln = max(ln, smoothstep(w+pf, w*.3, abs(abs(a.x-a.y)*.70711-.18))*step(.02, star)*saturate(w*2./pf)); ln = max(ln, smoothstep(w+pf, w*.3, abs(a.x+a.y-1.52))*step(.02, star)*saturate(w*2./pf));
      vec3 tl = star < 0. ? (alt > .5 ? vec3(.016,.055,.30) : vec3(.014,.30,.29)) : vec3(.62,.54,.44); tl *= .75+.5*hs; tl *= .82+.36*textureLod(tNoise2, k*.11, 0.).x; float worn = smoothstep(.45, .75, textureLod(tNoise2, k*.053+.4, 0.).x); tl = mix(tl, vec3(.42,.33,.24), worn*.55); float film = saturate(1.-ed*3.2)*.75; tl = mix(tl, c, film);
      ln *= 1.-film; s.albedo = mix(s.albedo, mix(tl, vec3(1.,.72,.33), ln), bare); s.N = normalize(mix(s.N, LN, bare)); s.rough = mix(s.rough, mix(mix(.36, .6, worn), .30, ln), bare*(1.-film*.8)); s.metal = ln*bare; if (bare > .5){ s.model = M_LIT; s.param = 0.; } s.ao *= mix(1., .72, smoothstep(.09, .0, ed)*bare); s.emissive += vec3(1.,.52,.15)*ln*bare*(.10*al+5.*fr); } } }`;
