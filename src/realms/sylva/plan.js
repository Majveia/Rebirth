// SYLVA: the plan of the cathedral. One set of numbers for the wood, the glass, the light that falls through it and the feet that walk in it.
// The nave runs along -Z. A pier-tree stands every 24 m; every rib of the vault is one shaft of such a tree, bent over like a palm.
export const NX = 18, BAY = 24, HB = 12, Z0 = 48, PIERS = 15, Z1 = -300, SPR = 28, ARC = 60, SILL = 27, OUT = 34, ASPR = 7.5, AARC = 16, ROSE = { y: 42, r: 14.3 }, POOL = { z: -262, r: 15 };
export const PLACES = { undercroft: [-112, -196], clearing: [128, -236] };
export const zOf = i => Z0 - BAY * i;
/** height of the vault d metres from the axis of a nave pier */
export const gv = d => { const q = Math.min(40, Math.max(0, d - 1.6)); return SPR + Math.sqrt(ARC * ARC - (ARC - q) ** 2); };
export const ga = d => { const q = Math.min(15.9, Math.max(0, d - 1.6)); return ASPR + Math.sqrt(AARC * AARC - (AARC - q) ** 2); };
const f = v => v.toFixed(3);
export const PLAN = /* glsl */`
#ifndef SYLVA_PLAN
#define SYLVA_PLAN
const float NX = ${f(NX)}, HB = ${f(HB)}, Z0 = ${f(Z0)}, Z1 = ${f(Z1)}, SPR = ${f(SPR)}, ARC = ${f(ARC)}, SILL = ${f(SILL)}, ROSEY = ${f(ROSE.y)}, ROSER = ${f(ROSE.r)};
float gv(float d){ d = clamp(d-1.6, 0., 40.); return SPR+sqrt(ARC*ARC-sq(ARC-d)); }
float bayZ(float z){ float k = clamp(floor((Z0-z)/(2.*HB)+.5), 0., ${f(PIERS - 1)}); return z-(Z0-2.*HB*k); }        // z measured from the nearest pier
float vaultY(vec2 p){ return gv(length(vec2(NX-abs(p.x), bayZ(p.y)))); }
float inNave(vec3 P){ return smoothstep(NX+.6, NX-.4, abs(P.x))*smoothstep(Z1-1., Z1+1., P.z)*smoothstep(Z0+26., Z0+2., P.z)*smoothstep(3., 0., P.y-vaultY(P.xz)); }
float along(float z){ return saturate((Z0-z)/(Z0-Z1)); }                                        // 0 at the west door … 1 at the Rose
// the colours of the glass, in the order the light walks through them
vec3 jewel(float k){ k = saturate(k)*6.; const vec3 J[7] = vec3[7](vec3(.010,.42,.15), vec3(.0,.33,.46), vec3(.015,.10,.98), vec3(.26,.035,.86), vec3(.86,.010,.11), vec3(1.,.17,.015), vec3(1.,.58,.09)); int i = int(min(k, 5.)); return mix(J[i], J[i+1], smoothstep(.1, .9, k-float(i))); }
#endif
`;
// Living glass. A light of the window is one great leaf: a midrib, veins that climb away from it, panes of colour between.
// Everything takes b, the blur in metres: a pixel's footprint when you look at the glass, the width of the penumbra when you look at what falls through it.
export const GLASS = /* glsl */`
#ifndef SYLVA_GLASS
#define SYLVA_GLASS
float leadA(float d, float w, float b){ float W = max(w, b*.55); return smoothstep(W+b*.6, max(0., W-b*.6), d)*saturate(w/W); }
/** u -1..1 across a leaf, y metres along it, w half its width in metres. returns lead 0..1; id = which pane, at = place inside the pane */
float leafPanes(float u, float y, float w, float seed, float b, out vec3 id, out vec2 at){
  float side = step(0., u), x = abs(u)*w, st = 1.42; float bend = x*1.12-x*x*.15; float h0 = hash11(seed*7.13+3.7); float v = (y-bend)/st+h0*.7+.16*sin(y*.55+seed*4.1)+(side-.5)*.46;
  float row = floor(v), q = v-row; vec2 h = hash22(vec2(row+17.*side, seed*3.1+9.)); float slope = 1.12-.30*x; float dv = min(q, 1.-q)*st/sqrt(1.+slope*slope), e1 = .40+.17*(h.x-.5), e2 = .74+.10*(h.y-.5), a = abs(u);
  float cell = a < e1 ? 0. : a < e2 || w < 1.1 ? 1. : 2.; float ds = min(abs(a-e1), w < 1.1 ? 9. : abs(a-e2))*w; id = vec3(row, cell+4.*side, seed); at = vec2(min(min(dv, ds), min(x, (1.-a)*w)), v*st+x*.6);
  return max(max(leadA(dv, .035, b), leadA(ds, .028, b)), max(leadA(x, .065, b), leadA((1.-a)*w, .06, b))); }
/** colour of a pane near k on the scale */
vec3 paneTint(vec3 id, float k, float mood){ vec3 h = hash32(vec2(id.x*3.7+id.y*11.3+.5, id.z*5.9+1.5)); float kk = k+(h.x-.5)*.17+mood; float acc = step(.885, h.y); kk = mix(kk, fract(k+.42+.2*h.z), acc); vec3 c = jewel(kk); c = mix(c, vec3(lum(c))+vec3(.52,.50,.44), step(h.y, .055)*.75); return c*(.42+1.05*h.z*h.z+.25*h.x); }
/** window between two piers: q = (metres from the middle of the bay, height). returns light that comes through, 0 where lead or wood stops it */
vec3 windowGlass(vec2 q, float zc, float k, float b, out float lead, out vec3 id, out vec2 at){
  float top = gv(HB-abs(q.x))-.35; float sc = 5.1, i = clamp(floor((q.x+10.2)/sc), 0., 3.), u = ((q.x+10.2)/sc-i)*2.-1.; float seed = zc*.37+i*1.7; vec3 c; float inner = step(.5, i)*step(i, 2.5), head = mix(41., 45.2, inner);
  vec2 r = q-vec2(0., 50.6); float rr = length(r);                                                // the little rose in the head of the window
  float arch = head-(1.-sqrt(max(0., 1.-.93*u*u)))*4.6;
  if (rr < 4.45){ float an = atan(r.x, r.y)/TAU*8., s = floor(an+.5), f = (an-s)*TAU/8.*rr; float ring = step(2.05, rr); id = vec3(s, ring, seed); at = vec2(min(abs(rr-2.05), abs(TAU/16.*rr-abs(f))), rr); lead = max(max(leadA(abs(rr-2.05), .05, b), leadA(rr-.62 < 0. ? 9. : abs(TAU/16.*rr-abs(f)), .05, b)), max(leadA(abs(rr-.62), .05, b), leadA(abs(rr-4.4), .09, b))); c = rr < .62 ? vec3(1.6,1.1,.45) : paneTint(id, k, ring > .5 ? .13 : -.10)*1.25; }
  else if (q.y < arch){ lead = leafPanes(u, q.y-SILL, sc*.5-.14, seed, b, id, at); c = paneTint(id, k, (q.y-36.)*.0035); lead = max(lead, leadA(arch-q.y, .10, b)); lead = max(lead, leadA(q.y-SILL, .1, b)); }
  else { vec2 ve = voroEdge(q*vec2(.78,.52)+seed*3.); id = vec3(floor(ve.y*97.), floor(fract(ve.y*13.7)*53.), 3.); at = vec2(ve.x*1.5, q.y); lead = leadA(ve.x*1.5, .035, b); c = paneTint(id, k+.05, 0.); lead = max(lead, leadA(max(rr-4.45, 0.), .12, b)); lead = max(lead, leadA(q.y-arch, .12, b)); }   // above the lights: the fine cells of a leaf
  float cut = smoothstep(-b*.5, b*.5+.02, min(min(top-q.y, q.y-SILL), 10.25-abs(q.x))); return c*(1.-lead)*cut; }
/** the vault: leaves hang between the ribs. p = place on the plan */
const float RIBS[7] = float[7](0., .21867, .41822, .58800, .78540, 1.10715, 1.57080);
vec3 vaultGlass(vec2 p, float k, float b, out float lead, out vec3 id, out vec2 at, out float u, out float hw){
  float dz = bayZ(p.y), dx = NX-abs(p.x), d = length(vec2(dx, dz)), th = atan(abs(dz), max(dx, 1e-3)); int i = 0; for (int j=1;j<6;j++) if (th > RIBS[j]) i = j; float t0 = RIBS[i], t1 = RIBS[i+1]; u = (th-t0)/(t1-t0)*2.-1.; hw = d*(t1-t0)*.5;
  float seed = float(i)+13.*sign(dz)+floor((Z0-p.y)/(2.*HB)+.5)*3.1+(p.x > 0. ? 50. : 0.); float s = d*1.35; lead = leafPanes(u, s, max(hw-.12, .05), seed, b, id, at); vec3 c = paneTint(id, k, .10*smoothstep(8., 20., d)-.03); return c*(1.-lead)*smoothstep(1.8, 4.5, d); }
/** the Rose. q = metres from its heart */
vec3 roseGlass(vec2 q, float b, out float lead, out vec3 id, out vec2 at){
  q *= 15.4/ROSER; float r = length(q), an = atan(q.x, q.y)/TAU; lead = 0.; vec3 c; float turn = uTime*.006;
  float n = r < 2.5 ? 12. : r < 7.4 ? 12. : r < 11.7 ? 24. : 24., off = r > 7.4 && r < 11.7 ? .5 : 0.; float a = an*n+off, s = floor(a+.5), f = (a-s)*TAU/n, hw = PI/n*r, x = abs(f)*r; id = vec3(s, r < 2.5 ? 0. : r < 7.4 ? 1. : r < 11.7 ? 2. : 3., 5.); at = vec2(f*r, r);
  if (r < 1.05){ c = vec3(5.,3.6,1.9); lead = leadA(1.05-r, .06, b); }
  else if (r < 2.5){ c = mix(vec3(2.6,1.15,.20), vec3(2.0,.46,.04), mod(s, 2.)); lead = leadA(hw-x, .05, b); }
  else if (r < 7.4){ float w = hw*sqrt(saturate((7.25-r)/1.5)); float in_ = step(x, w); float vv = (r-x*.9)*.95+.3*hash11(s+3.), v = fract(vv), row = floor(vv); vec3 h = hash32(vec2(s*2.+sign(f), row)); vec3 g = mix(jewel(.80), jewel(.97), saturate(1.15-(r-2.5)/4.4+(h.x-.5)*.5))*(.5+1.1*h.y); g = mix(g, jewel(.63)*1.1, step(.80, h.z)); c = mix(jewel(.35)*(.35+.4*h.x), g, in_); lead = max(max(leadA(abs(x-w), .07, b), leadA(x, .035, b)), leadA(min(v, 1.-v)/.95*.74, .03, b)*in_); lead = max(lead, leadA(hw-x, .10, b)); }
  else if (r < 11.7){ float w = hw*sqrt(saturate((11.55-r)/1.3)); float in_ = step(x, w); float vv = (r-x*.8)*1.05+.4*hash11(s+31.), v = fract(vv), row = floor(vv); vec3 h = hash32(vec2(s*2.+sign(f)+90., row)); vec3 g = mix(jewel(.36), jewel(.55), saturate((h.x-.35)*2.+.5*mod(s, 2.)))*(.40+1.0*h.y); g = mix(g, jewel(.70)*.9, step(.84, h.z)); c = mix(jewel(.72)*(.35+.35*h.y), g, in_); lead = max(max(leadA(abs(x-w), .06, b), leadA(x, .03, b)), leadA(min(v, 1.-v)/1.05*.78, .028, b)*in_); lead = max(lead, leadA(hw-x, .08, b)); }
  else { vec2 m = vec2(f*13.55, r-13.55); float o_ = length(m), in_ = step(o_, 1.55); float a6 = atan(m.x, m.y)/TAU*6., sx = floor(a6+.5); vec3 h = hash32(vec2(s, sx+7.)); vec3 g = o_ < .5 ? vec3(2.2,1.0,.18) : mix(jewel(.34), jewel(mod(s, 2.) > .5 ? .18 : .04), saturate(h.x*.8))*(.45+.8*h.y); c = mix(jewel(.45)*.25, g, in_); lead = max(leadA(abs(o_-1.55), .07, b), in_*max(leadA(abs(o_-.5), .035, b), step(.5, o_)*leadA(abs(.5-abs(a6-sx))*TAU/6.*o_, .03, b))); }
  lead = max(lead, max(max(leadA(abs(r-2.5), .12, b), leadA(abs(r-7.4), .12, b)), max(leadA(abs(r-11.7), .12, b), leadA(abs(r-15.25), .16, b))));
  c *= .86+.14*sin(uTime*.35+r*.5-s*1.3); return c*(1.-lead)*smoothstep(15.4+b, 15.4-b, r); }
/** the whole east wall. q = (x, y). kind 0 wood, 1 glass, 2 open door */
vec3 eastGlass(vec2 q, float b, out float lead, out vec3 id, out vec2 at, out float kind){
  kind = 0.; lead = 1.; id = vec3(0); at = vec2(0); float R = length(q-vec2(0., ROSEY)); if (R < ROSER){ kind = 1.; return roseGlass(q-vec2(0., ROSEY), b, lead, id, at); }
  float i = clamp(floor(q.x/4.+.5), -3., 3.), u = (q.x-i*4.)/1.55, head = 25.6-abs(i)*.55-(1.-sqrt(max(0., 1.-.93*u*u)))*2.9;
  if (abs(u) < 1. && q.y > 11.2 && q.y < head){ kind = 1.; lead = leafPanes(u, (q.y-11.2)*1.25, 1.5, i+40., b, id, at); lead = max(lead, max(leadA(head-q.y, .08, b), leadA(q.y-11.2, .08, b))); return paneTint(id, .90-abs(i)*.09, 0.)*1.5*(1.-lead); }
  float j = clamp(floor(q.x/9.+.5), -1., 1.), v = (q.x-j*9.)/(j == 0. ? 3.4 : 2.6), h = (j == 0. ? 8.8 : 6.8)-(1.-sqrt(max(0., 1.-.95*v*v)))*4.6; if (abs(v) < 1. && q.y < h) kind = 2.; return vec3(0); }
#endif
`;
// The light inside. Computed, not guessed: where a ray of sun crosses the glass, and what a wall of glass gives to everything that faces it.
export const ROOM = /* glsl */`
#define ROOM_TINT
#define ROOM_IRR
#define ROOM_SPEC
#define ROOM_AIR
const vec2 UC = vec2(${f(PLACES.undercroft[0])}, ${f(PLACES.undercroft[1])}), CL = vec2(${f(PLACES.clearing[0])}, ${f(PLACES.clearing[1])});
float crypt(vec3 P){ float d = length(P.xz-UC); return smoothstep(30., 23., d)*smoothstep(27., 20., P.y); }
// sun through leaves: wide rooms of light, and inside them the small round coins every gap in the crown throws on the ground
vec3 canopy(vec3 P){ vec3 L = uSunDir; vec2 h = P.xz+L.xz*(70.-P.y)/max(L.y, .1); float a = textureLod(tNoise2, h*.0061, 0.).x, c = textureLod(tNoise2, h*.047+uTime*.0009, 0.).x, e = textureLod(tNoise2, h*.13-uTime*.0021, 0.).x; float n = a*.52+c*.33+e*.15; float op = smoothstep(44., 30., length(h-L.xz*4.-CL)); float d = max(smoothstep(.505, .60, n), op); return mix(vec3(.80,1.05,.42), vec3(1.18,1.,.72), d)*d*1.3*(1.-crypt(P)); }
vec3 pale(vec3 c, float al){ return mix(vec3(lum(c)*.55+.10)*vec3(.92,.97,1.06), c*1.55, al); }
vec3 shaftTint(vec3 P){
  vec3 L = uSunDir; if (abs(P.x) > NX+17. || P.z < Z1 || P.z > Z0+40. || P.x < -NX-.2) return canopy(P);
  float t = (-NX-P.x)/min(L.x, -.05); vec3 q = P+L*t; float tz = (Z1-P.z)/min(L.z, -.05); if (tz < t){ q = P+L*tz; float ld, kd; vec3 id; vec2 at; vec3 e = eastGlass(q.xy, .5, ld, id, at, kd); return kd > 1.5 ? vec3(.8) : pale(e, lifeAt(q))*1.4; }
  float zc = q.z-bayZ(q.z), dz = bayZ(q.z), mid = zc+(dz > 0. ? HB : -HB); vec2 w = vec2(q.z-mid, q.y); float top = gv(HB-abs(w.x)); float ld, u, hw; vec3 id; vec2 at; float b = .10+.009*t;
  if (q.y < SILL-.5) return q.y < 23. ? canopy(P)*.8 : vec3(0);
  if (q.y < top) return pale(windowGlass(w, mid, along(q.z), b, ld, id, at), lifeAt(q));
  float a = max((SPR-P.y)/L.y, 0.), e = t; for (int i=0;i<6;i++){ float m = .5*(a+e); vec3 s = P+L*m; if (s.y < vaultY(s.xz)) a = m; else e = m; } q = P+L*a; return pale(vaultGlass(q.xz, along(q.z), b, ld, id, at, u, hw), lifeAt(q))*.8; }
// average light of a stretch of wall
vec3 wallGlow(float z, float side){ float k = along(z); vec3 c = jewel(k)*.62+jewel(k+.10)*.20+jewel(k-.10)*.20+vec3(.07,.065,.055); float al = lifeAt(vec3(side*NX, 40., z)); return mix(vec3(.25,.265,.295), c*(side < 0. ? 2.1 : 1.35), al); }
vec3 vaultGlow(float z){ vec3 c = jewel(along(z)+.07)*.50+vec3(.07,.06,.045); return mix(vec3(.20,.21,.235), c*1.5, lifeAt(vec3(0., 60., z))); }
vec3 roseGlow(){ return mix(vec3(.30,.32,.36), vec3(2.6,1.25,.62), lifeAt(vec3(0., ROSEY, Z1))); }
float strip(vec2 n, vec2 a, vec2 b){ a = normalize(a); b = normalize(b); vec2 m = normalize(a+b); float w = acos(clamp(dot(a, b), -1., 1.)); return w/PI*saturate(dot(n, m)*.72+.28*(.5+.5*dot(n, m))); }   // light from an endless band, seen in section
vec3 roomIrr(vec3 sky, vec3 P, vec3 N){
  float in_ = inNave(P); float al_ = lifeAt(P); vec3 wood = sky*mix(.62, .36, saturate(P.y/40.))*(.66+.34*N.y)*mix(vec3(1.), vec3(.95,1.10,.72), al_); { float k = crypt(P); if (k > .003){ float d = length(P.xz-UC); wood = mix(wood, sky*mix(.05, .16, smoothstep(12., 27., d)*(.5+.5*dot(N.xz, normalize(P.xz-UC+1e-3))))+vec3(.012,.42,.40)*al_*(.62-.38*N.y)*smoothstep(13., 1., P.y)*(.35+.65*smoothstep(8., 20., d))*.30, k); } } if (in_ < .003) return wood; vec2 n = N.xy, p = P.xy; vec3 E = vec3(0); float zz = P.z-6.;
  E += wallGlow(zz, -1.)*strip(n, vec2(-NX, SILL)-p, vec2(-NX, 57.)-p); E += wallGlow(zz, 1.)*strip(n, vec2(NX, SILL)-p, vec2(NX, 57.)-p); E += vaultGlow(zz)*strip(n, vec2(-NX, 57.)-p, vec2(NX, 57.)-p);
  vec3 r = vec3(0., ROSEY, Z1)-P; float d2 = dot(r, r); E += roseGlow()*(ROSER*ROSER/(d2+ROSER*ROSER))*saturate(dot(N, r)/sqrt(d2)*.8+.2)*2.2; { vec3 g = textureLod(tEnv, vec3(-1.,.04,0.), 4.).rgb*uAmbient, h = textureLod(tEnv, vec3(1.,.04,0.), 4.).rgb*uAmbient; float open_ = smoothstep(26., 4., P.y); E += open_*(g*strip(n, vec2(-NX-8., -1.)-p, vec2(-NX-8., 16.)-p)+h*strip(n, vec2(NX+8., -1.)-p, vec2(NX+8., 16.)-p))*.55; } return mix(wood, E*1.55, in_); }
// mist in the nave wears the colour of the windows beside it; under the roots it is night
vec3 roomAir(vec3 amb, vec3 P){ float al = lifeAt(P), in_ = inNave(P); vec3 c = mix(amb, (wallGlow(P.z-6., -1.)*.6+wallGlow(P.z-6., 1.)*.4+vaultGlow(P.z-6.)*.5)*mix(.16, .30, smoothstep(0., 40., P.y)), in_); return mix(c, amb*.035+vec3(.0,.050,.055)*al*smoothstep(16., 2., P.y), crypt(P)); }
// where a reflected ray ends inside the nave
vec3 roomSpec(vec3 sky, vec3 P, vec3 R, float rough){
  float in_ = inNave(P); if (in_ < .003) return sky*mix(.45, .05, crypt(P)); float side = R.x < 0. ? -1. : 1., t = (side*NX-P.x)/(abs(R.x) < 1e-3 ? 1e-3*side : R.x), tz = R.z < 0. ? (Z1-P.z)/min(R.z, -1e-3) : 1e4; float b = .25+rough*14.; vec3 c;
  if (tz < t && P.y+R.y*tz < vaultY(vec2(P.x+R.x*tz, Z1))){ vec3 q = P+R*tz; c = roseGlow()*smoothstep(ROSER+b, ROSER-b, length(q.xy-vec2(0., ROSEY))); }
  else { vec3 q = P+R*t; float top = 57.; if (q.y > top){ t = (62.-P.y)/max(R.y, .05); q = P+R*t; c = vaultGlow(q.z); } else c = wallGlow(q.z, side)*smoothstep(SILL-b, SILL+b, q.y)*smoothstep(11.5+b, 9.-b*.3, abs(abs(bayZ(q.z))-HB)); }
  return mix(sky*.35, c*1.6, in_); }
`;
