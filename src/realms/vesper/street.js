// The streets: asphalt that has been mended with gold, stone walks, water in every hollow. Wet ground reads the mirror world itself, so a dead avenue already shows the living one at your feet.
import { PLAN_GLSL, NAVE, PLAZA } from './plan.js';
import { BUMP, SEAM } from '../parts/shapes.js';
import { GLYPH_GLSL, textGLSL } from '../../kit/glyphs.js';
import { HUE_GLSL } from './towers.js';
import * as THREE from 'three';
import { G } from '../../core/globals.js';
const f = v => (+v).toFixed(2);
export const streetU = { tMir: { value: null }, tMirV: { value: null }, tMirSky: { value: null }, uMPad: { value: new THREE.Vector4(1, 1, 0, 0) }, uRain: { value: 1 } };
export const LAND = PLAN_GLSL + 'float landHeight(vec2 p){ return streetH(p); }';
export const DETAIL = PLAN_GLSL + 'float landDetail(vec2 p, vec3 n, float dist){ float k = smoothstep(90., 40., dist); if (k <= 0.) return 0.; return (streetH(p)-landS(p).x)*k; }';
export const PARS = BUMP + SEAM + GLYPH_GLSL + HUE_GLSL + textGLSL('PRAYER', 'REMEMBER·THE·LIGHT·') + /* glsl */`
  uniform float uRain;
#ifndef MIRROR_FRAG
  uniform sampler2D tMir, tMirV; uniform samplerCube tMirSky; uniform vec4 uMPad;
  // what stands over there, upside down. stretch: how far wet stone draws a light towards you (fraction of the screen height); near the foot of a wall it stays sharp
  vec3 wetMirror(vec2 uv, vec2 bend, float stretch, float t, vec3 R, vec4 bn){ const int N = 5; vec3 a = vec3(0); float wa = 0.; for (int i=0;i<N;i++){ float k = (float(i)+bn.x)/float(N)*2.-1.; vec2 q = clamp(uv+bend+vec2((bn.y-.5)*stretch*.10, k*stretch), .001, .999)*uMPad.xy+uMPad.zw; vec4 dv = textureLod(tMirV, q, 0.); float D = dv.z/max(dv.w, .05), far = D > .1 ? saturate((D-t)/max(D, 1.)*1.6) : 1.; q = clamp(uv+bend*(.2+.8*far)+vec2((bn.y-.5)*stretch*.10, k*stretch*far), .001, .999)*uMPad.xy+uMPad.zw; vec4 m = textureLod(tMir, q, 0.); vec3 c = m.rgb/(1.-min(max3(m.rgb), .984))+(m.a < .99 ? textureLod(tMirSky, R, 1.5+stretch*30.).rgb*(1.-m.a) : vec3(0)); float w = 1.-.75*k*k; c *= 1./(1.+lum(c)*.05); a += c*w; wa += w; } a /= wa; return a/(1.-min(lum(a)*.05, .9)); }
#endif
  // rain on water: rings that are born, widen and are forgotten
  vec3 rainRings(vec2 p, float px){ vec3 a = vec3(0); float k = saturate(.020/px-.2)*uRain; if (k <= 0.) return a; for (int L=0;L<3;L++){ float cs = .26+.17*float(L); vec2 q = p/cs+float(L)*17.3, i = floor(q), e = fract(q)-.5; vec3 h = hash32(i+float(L)*9.); float t = fract(uTime*(.75+.5*h.z)+h.x*9.), id = floor(uTime*(.75+.5*h.z)+h.x*9.); h = hash32(i+id*7.7); vec2 d = (e-(h.xy-.5)*.55)*cs; float r = length(d), w = .010+.010*t, x = (r-t*.13)/w; float s = sin(clamp(x, -3.14, 3.14))*exp(-x*x*.5)*(1.-t)*step(h.z, .82); a.xy += d/max(r, 1e-3)*s; a.z += exp(-sq(r/.012))*smoothstep(.10, 0., t); } return a*k; }
  // eleven circles, one way in: the floor of Chartres, near enough to walk
  float labyrinth(vec2 p, float w, float px){ float r = length(p)/w, a = atan(p.x, p.y), k = floor(r+.5), l = 9.; if (r > 1.6 && r < 12.5){ float ga = mod(k, 4.) < 1. ? 0. : mod(k, 4.) < 2. ? 1.5708 : mod(k, 4.) < 3. ? 3.1416 : -1.5708; float da = abs(mod(a-ga+3.1416, TAU)-3.1416)*r; if (k < 12. ) l = da < .55 && k > 1.5 ? 9. : abs(r-k)*w; else l = abs(r-12.)*w; for (int i=0;i<4;i++){ float b = float(i)*1.5708, e = abs(sin(a-b))*r, s = cos(a-b); if (s > 0. && mod(k+float(i), 2.) < 1. && r < 12.) l = min(l, max(e*w, (abs(r-k)-.5)*w)); } } return l; }
`;
export const STREET = /* glsl */`
  vec2 p = cwrap(vWP.xz); vec4 R4 = road(p); float d = R4.x, inner = R4.z, pf = dist*uProjInfo.y*2.*uRes.w, px = pf/max(.10, V.y); float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow; vec2 kk = floor(p/64.+.5);
  float ff = textureLod(tNoise2, p*.43, max(0., log2(px*.43*256.))).z, fg = textureLod(tNoise2, p*3.1, max(0., log2(px*3.1*256.))).z, big = fbm(p*.085, 4), mid = gnoise(p*.55)*.5+gnoise(p*1.7)*.25; float wet, h = 0., gold = 0.; vec3 em = vec3(0); s.N = vec3(0., 1., 0.); float up = 1.;
  bool drowned = vWP.y < -.4;
  if (d < 0.){ // asphalt, laid, dug up, laid again
    vec2 pg = floor(vec2(p.x*.16+.3*floor(p.y*.021), p.y*.105)); float ph = hash12(pg+31.); vec2 pe = abs(fract(vec2(p.x*.16+.3*floor(p.y*.021), p.y*.105))-.5)*vec2(6.25, 9.5); float seamL = ph > .55 ? lineAA(min(3.125-pe.x, 4.75-pe.y), .025, px) : 0.;
    vec3 base = vec3(.038,.039,.042)*(.72+.75*fg)*(ph > .55 ? .72 : 1.); vec2 cr = voroEdge(p*.42+.22*vec2(gnoise(p*.9), gnoise(p.yx*1.1+3.))); float cw = smoothstep(.05, .42, big+.22*mid), crack = lineAA(cr.x/.42, .010, px)*cw; vec2 c2 = voroEdge(p*2.1+.2*mid); crack = max(crack, lineAA(c2.x/2.1, .005, px)*smoothstep(.30, .52, big+.2*mid)*.8);
    gold = crack*smoothstep(.02, .22, fbm(p*.05+9., 3)+.12); base *= 1.-.75*crack*(1.-gold); base *= 1.-.55*seamL;
    // worn paint: a prayer down the middle, bars where the streets cross, a line that keeps you off the walk
    float wear = smoothstep(.22, .62, ff+.45*fg+.25*mid), pnt = 0.; if (kk.x == 0. && abs(p.x) < 8.){ float gy = p.y/7.2, gi = floor(gy); vec2 g = vec2(p.x/.62+2., (fract(gy)-.5)*7.2/.62*-1.+3.); if (abs(g.x-2.) < 4. && px < .5) pnt = smoothstep(px*1.4, -px*1.4, glyph(g, PRAYERAt(int(gi)), .5)); pnt = max(pnt, lineAA(abs(abs(p.x)-7.15), .06, px)); float zc = abs(abs(p.y-kk.y*64.)-wayZ(kk.y).x-2.6); if (abs(p.x) < 7.6) pnt = max(pnt, smoothstep(px, -px, zc-1.3)*smoothstep(px, -px, abs(fract(p.x/1.1)-.5)*1.1-.29)); }
    else { float a = abs(kk.x == 0. ? 9. : (abs(p.x-kk.x*64.) < abs(p.y-kk.y*64.) ? p.x-kk.x*64. : p.y-kk.y*64.)); float l = abs(p.x-kk.x*64.) < abs(p.y-kk.y*64.) ? p.y : p.x; pnt = lineAA(a, .06, px)*step(.5, fract(l/6.)); }
    pnt *= wear; base = mix(base, vec3(.20,.197,.19)*(.55+.7*fg), pnt); em += vec3(1.,.72,.40)*pnt*al*(.008+.26*pow(.5+.5*sin(p.y*.10+uBeat*1.5708), 8.));
    // iron lids: a sign on each, steam from below
    vec2 mg = vec2(kk.x*64.+(kk.x == 0. ? 4.2 : 1.8), (floor(p.y/23.)+.5)*23.+3.); vec2 md = p-mg; float mr = length(md); if (mr < .52){ float a = atan(md.y, md.x), rr = mr/.46; float rel = max(max(lineAA(abs(rr-.93), .03, px), lineAA(abs(rr-.62), .03, px)), step(.64, rr)*step(rr, .92)*smoothstep(-.2, .2, sin(a*24.))); rel = max(rel, smoothstep(.2, -.2, glyph(md/.085+vec2(2., 3.), int(hash12(floor(mg))*26.), .42))*step(rr, .6)); base = mix(base, vec3(.05,.047,.045)*(1.+1.4*rel*fine_(px)), step(mr, .47)); h += rel*.006*step(mr, .46); em += vec3(1.,.5,.16)*rel*al*.35*step(mr, .46); }
    s.albedo = base; h += (fg-.5)*.0075-crack*.012; float low = .55*smoothstep(-1.3, -.15, d)+.62*smoothstep(.05, -.35, big+.35*mid)+.18*(ff-.5)+(kk.x == 0. ? .13 : .05)+.24*(1.-al)+.05*al; wet = smoothstep(.385, .475, low); float damp_ = smoothstep(.16, .385, low); s.albedo *= 1.-.45*damp_*(1.-wet); s.rough = mix(mix(.40+.25*fg, .20+.10*fg, damp_), .05, wet); // a puddle has an edge, and around it the stone is dark
  } else if (d < .32){ float along = abs(p.x-kk.x*64.)-wayX(kk.x).x < abs(p.y-kk.y*64.)-wayZ(kk.y).x ? p.x : p.y; along = abs(abs(p.x-kk.x*64.)-wayX(kk.x).x) < .4 ? p.y : p.x; float j = lineAA(abs(fract(along/1.2)-.5)*1.2-.0, .008, px); j = lineAA((.5-abs(fract(along/1.2)-.5))*1.2, .009, px); s.albedo = vec3(.16,.158,.155)*(.6+.7*fg)*(1.-.6*j); s.rough = .34+.3*fg; wet = 0.; h += (fg-.5)*.006-j*.008; if (d < .25){ vec2 g = vec2(road(p+vec2(.05, 0.)).x-road(p-vec2(.05, 0.)).x, road(p+vec2(0., .05)).x-road(p-vec2(0., .05)).x); s.N = normalize(vec3(-g.x*9., .35+smoothstep(.12, .25, d)*3., -g.y*9.)); up = .3; }
    float strip = lineAA(abs(d-.27), .018, px); vec3 hu = hueOf(mod(kk.y+9., 6.)); em += hu*strip*al*(1.2+7.*pow(.5+.5*sin(along*.16+uBeat*3.1416), 8.)); em += vec3(1.,.6,.25)*strip*fr*6.;
  } else { // stone underfoot
    bool sq_ = R4.w > .5; vec2 b = sq_ ? vec2(2.4, 1.6) : inner < 0. ? vec2(.90, .60) : vec2(1.8, 1.8); float row = floor(p.y/b.y); vec2 q = vec2(p.x/b.x+.5*mod(row, 2.), p.y/b.y), id = floor(q), e = (.5-abs(fract(q)-.5))*b; float gap = lineAA(min(e.x, e.y), .008, px), r = hash12(id+3.), tilt = hash12(id+77.); vec3 stone = mix(vec3(.105,.105,.112), vec3(.200,.188,.172), r)*(.62+.6*ff*fg*1.6); if (inner > 0. && !sq_) stone = vec3(.075,.074,.076)*(.6+.8*ff); if (sq_) stone = mix(vec3(.030,.031,.036), vec3(.085,.082,.080), r*r)*(.7+.6*ff); s.albedo = stone*(1.-.7*gap); h += (tilt-.5)*.006*step(gap, .1)-gap*.009+(fg-.5)*.004; float low = (tilt-.5)*.5+.8*smoothstep(.10, -.30, big+.35*mid)+.1*(ff-.5); wet = smoothstep(.40, .62, low)*(sq_ ? 1. : .8); s.rough = mix(.42+.2*fg, .055, wet); s.N = normalize(vec3((tilt-.5)*.020, 1., (r-.5)*.020));
    if (!sq_ && inner < 0. && hash12(id+191.) > .985){ vec2 g = (fract(q)-.5)*b/.075+vec2(2., 3.); float gl = smoothstep(.3, -.3, glyph(g, int(r*26.), .45))*saturate(.05/px); s.albedo = mix(s.albedo, vec3(1.,.70,.31), gl); s.metal = gl; em += vec3(1.,.55,.18)*gl*(.12+2.*al); }
    vec2 c3 = voroEdge(p*.31+.2*mid); gold = lineAA(c3.x/.31, .013, px)*smoothstep(.16, .34, big+.1);
    if (sq_){ vec2 c = p-vec2(${f(NAVE.x)}, ${f((PLAZA.z0 + PLAZA.z1) / 2)}); float lb = labyrinth(c, 2.55, px), l = lineAA(lb, .045, px), near = exp(-length(vWP-uPlayer)*.16), run = pow(.5+.5*sin(length(c)*.42-uBeat*1.5708), 5.); s.albedo = mix(s.albedo, vec3(1.,.70,.31), l*.8); s.metal = max(s.metal, l*.8); vec3 lc = mix(vec3(1.,.55,.16), hueOf(mod(floor(length(c)/2.55), 5.)), .65*al); em += lc*l*(near*3.*(.25+al)+al*(.6+5.*run)+.02+6.*fr); }
  }
  vec3 mend = vec3(1.,.70,.31); s.albedo = mix(s.albedo, mend, gold*.95); s.metal = max(s.metal, gold*.95); s.rough = mix(s.rough, .24, gold); { float near = length(vWP-uPlayer), ring = pow(.5+.5*sin(near*.55-uTime*3.), 10.)*exp(-near*.05); em += vec3(1.,.52,.15)*gold*(.03+al*(.22+1.6*ring)+7.*fr); } em += vec3(1.,.58,.22)*fr*.10;
  float e1 = saturate(.045/px-.12); if (up > .5) s.N = normalize(mix(s.N, bumpN(s.N, vWP, h), e1*(1.-wet))); s.albedo *= mix(.62, .42, wet); s.ao = 1.;
  // ---- the mirror in the ground
#ifndef MIRROR_FRAG
  if (!drowned && up > .5){ vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 rr = rainRings(p, px); float nv = saturate(V.y), F = .025+.975*pow5(1.-nv); vec2 g = rr.xy*.9+(1.-wet)*vec2(s.N.x, s.N.z)*.55+vec2(gnoise(p*1.3+uTime*.35), gnoise(p*1.3-uTime*.31+7.))*.0045*wet; vec3 N2 = normalize(vec3(g.x, 1., g.y)), Rf = reflect(-V, N2); vec4 bn = blueT(ivec2(gl_FragCoord.xy));
    vec2 bend = vec2(dot(vec3(g.x, 0., g.y), uCamRight), dot(vec3(g.x, 0., g.y), uCamFwd)*.8)*(.42/max(.4, uProjInfo.y*2.)); float damp = (1.-wet)*(1.-gold*.6); vec3 m = wetMirror(uv, bend, mix(.003, .058+.03*fg, damp), dist, vec3(Rf.x, abs(Rf.y), Rf.z), bn); float k = mix(F*mix(.42, .30, fg)+.012, F*.92+.055, wet); em += min(m, vec3(40.))*k*(1.-.35*gold)*(1.+.9*(1.-al)*wet); em += vec3(.5,.55,.65)*rr.z*wet*.05; s.ao = mix(.22, .08, wet); }
#endif
  s.emissive = em;
`.replaceAll('fine_(px)', 'saturate(.05/px)');
void G;
