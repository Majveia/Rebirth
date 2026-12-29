// The hand of the engraver. Everything the Pilgrim is made of breaks into drawn lines where light turns into shadow: black cloth like a scratchboard
// (grey lines scratched out of ink where light falls), pale skin like a pen drawing (dark lines where it does not).
export const INK = /* glsl */`
const vec3 INKED = vec3(.0021, .0016, .0019), CHALK = vec3(.138, .138, .144);
/** engraved strokes. x: across the lines, y: along them (any unit, both the same). tone 0 no line … 1 broad lines. Spacing is chosen in pixels and moves in octaves:
    every other line fades before the next octave takes over, so nothing swims and nothing crowds */
float strokes(float x, float y, float tone, float space){
  x += (vnoise(vec2(y*9., x*5.))-.5)*.0042+(vnoise(vec2(y*31., x*23.))-.5)*.0011; float w = max(length(vec2(dFdx(x), dFdy(x))), 1e-6), l = log2(w*space), k = floor(l), f = l-k, s = exp2(k), u = x/s, i = floor(u+.5), d = abs(u-i)*s/w, id = hash12(vec2(i*s*8191., 3.));
  float gap = mix(vnoise(vec2(y/(s*13.)+id*77., id*31.)), vnoise(vec2(y/(s*26.)+id*77., id*31.)), f), t = saturate(tone*1.25-gap*.55+.08); if (t <= 0.) return 0.; float hw = mix(.28, 1.75, t*t);
  return (1.-smoothstep(hw-.45, hw+.55, d))*saturate(t*3.2)*(mod(i, 2.) > .5 ? 1.-smoothstep(.15, .95, f) : 1.); }
float strokes(float x, float y, float tone){ return strokes(x, y, tone, 5.6); }
/** the white of the page: how bright paper is in this world, by night and by day */
float paper(){ return .30+min(max(lum(textureLod(tEnv, vec3(0., 1., 0.), 6.).rgb*uAmbient), lum(uSunColor)*.36)*.62, .95); }
/** the nib: one line is the same share of the picture on every screen */
float nib(){ return max(1., uRes.y/760.); }
/** one law for every white line on cloth: nine strokes set down side by side with one turn of the wrist, along the fold, each lifted at both ends a little elsewhere. As the cloth recedes every
    second one is left out, and in the end one broad stroke stands for all of them. u: across its cell, -.5 .. .5 (du: one pixel of it) · y runs from y0 to y1 · id: chance · press: 0 .. 1.
    gives x: white · y: a second, grey tone of finer lines beside them, for whoever looks closely */
vec2 sheaf(float u, float du, float y, float y0, float y1, float id, float press){
  if (press < .02 || y < y0 || y > y1) return vec2(0); float n = nib(), cell = 1./max(du, 1e-6); press *= smoothstep(0., .25, cell/(7.*n)-fract(id*5.13)); if (press < .02) return vec2(0);
  float share = .48+.28*fract(id*13.7), p = share*.125*cell, l = log2(3.5*n/max(p, 1e-4)), q = (u-(fract(id*7.3)-.5)*(1.-share)*.8)/share*8., j = clamp(floor(q+.5), -4., 4.), aj = abs(j), lv = aj < .5 ? 9. : aj > 3.5 ? 1.2 : mod(aj, 2.) < .5 ? .6 : 0., one = smoothstep(1.5, 2.2, l), L = y1-y0;
  vec3 h = fract(vec3(97.3, 53.7, 31.1)*(id+.013)+vec3(.381, .617, .271)*(j+5.)*1.37); float a0 = y0+L*.20*h.x, a1 = y1-L*.24*h.y, t = (y-a0)/(a1-a0), pr = smoothstep(0., .34, t)*smoothstep(1., .64, t)*press, d = abs(q-j-(vnoise(vec2(y*6.+h.z*40., h.x*90.))-.5)*.40)*p, hw = (.20+.62*pr)*(h.z > .74 ? 1.55 : 1.)*n;
  float ink = smoothstep(0., .07, pr)*(1.-smoothstep(lv, lv+.55, l))*(1.-smoothstep(hw-.42, hw+.42, d))*(1.-one); if (one > 0.){ float t1 = (y-y0)/L, p1 = smoothstep(0., .40, t1)*smoothstep(1., .55, t1)*press, w1 = min((.15+1.9*p1)*n, .17*cell); ink = max(ink, one*smoothstep(0., .07, p1)*(1.-smoothstep(w1-.42, w1+.42, abs(q)*p))); }
  float near = smoothstep(2.0, 3.1, p/(1.45*n)), g = 0.; if (near > 0.){ float si = fract(id*3.3) > .5 ? 1. : -1., qg = q*si*1.45, jg = floor(qg+.5); if (jg > 6.5){ vec2 k = fract(vec2(.618, .377)*(jg+id*50.)); float tg = (y-y0)/L; g = near*press*.8*smoothstep(.5, .30, abs(u))*smoothstep(.10+.22*k.x, .24+.22*k.x, tg)*smoothstep(.96-.34*k.y, .74-.34*k.y, tg)*(1.-smoothstep(.0, .72*n, abs(qg-jg)*p/1.45)); } }
  return vec2(ink, g); }
/** how light a spot would be if all this were a drawing: 0 shadow … 1 light. independent of exposure */
float lightness(vec3 P, vec3 N, float ao){ float sun = lum(uSunColor), sky = lum(textureLod(tEnv, vec3(0., 1., 0.), 6.).rgb*uAmbient)*3.+.0015; vec3 L = uHalo.xyz-P; float d2 = dot(L, L), h = uHalo.w*.16/(.16+d2);
  return saturate((sun*saturate(dot(N, uSunDir)*.92+.08)*mix(.6, 1., ao)+sky*(.5+.5*N.y)*ao+h*saturate(dot(N, L)*inversesqrt(d2+1e-5)*.8+.2))/(sun*.85+sky+h*.6)); }
/** spider web: distance to the nearest thread, in units of q; .y the number of its cell. some cells hold smaller and smaller copies of themselves, like a web */
vec2 webOf(vec2 q, float px){ q += (vec2(vnoise(q*1.9), vnoise(q*1.9+17.))-.5)*.62; vec2 n = floor(q), f = q-n, mg = vec2(0), mr = vec2(0); float md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(i, j), r = g+hash22(n+g)-f; float d = dot(r, r); if (d < md){ md = d; mr = r; mg = g; } }
  md = 8.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){ vec2 g = mg+vec2(i, j), r = g+hash22(n+g)-f; if (dot(mr-r, mr-r) > 1e-5) md = min(md, dot(.5*(mr+r), normalize(r-mr))); }
  float id = hash12(n+mg+91.); if (id > .62){ float st = .10+.05*fract(id*17.), k = smoothstep(3.5, 7., st/px), m = abs(fract(md/st+.5)-.5)*st; if (md < .30 && md > st*.5) md = m+(1.-k)*st; } return vec2(md, id); }
`;
// needs HERO (body.js) and INK before it
export const CLOTH = /* glsl */`
const vec3 BONE = vec3(1., .955, .87), BLOOD = vec3(1., .014, .030);
// a drawing does not wait for the light of the world: its lines carry a part of what is around them, so they follow every world, asleep and awake, and every exposure
// (saturates: in a bright world a third of white is enough, in a black one a trace of light already counts)
float around(vec3 V){ float a = lum((textureLod(tEnv, vec3(0., 1., 0.), 6.).rgb+textureLod(tEnv, normalize(vec3(-V.x, .12, -V.z)), 6.).rgb)*uAmbient)*.5; return .34*(1.-exp(-max(a, .012)/.18)); }
// the last pixel before a form turns away from the eye. where sleeve, shoulder and skirt overlap this is what parts them
float contour(vec3 N, vec3 V, float wide){ float nv = abs(dot(N, V)), g = length(vec2(dFdx(nv), dFdy(nv)))+1e-5; return (1.-smoothstep(wide*.5, wide*1.5, nv/g))*smoothstep(.66, .40, nv); }
// a fold never shows the eye its far side; and fibres standing up at the edge of a form swallow the sky that a polished black would mirror there
void matt(inout Surface s, vec3 V){ float nv = dot(s.N, V); if (nv < 0.) { s.N = -s.N; nv = -nv; } if (nv < .12) s.N = normalize(s.N+V*(.12-nv)); s.ao *= mix(.25, 1., smoothstep(.02, .50, nv)); }
/** solid ink: it answers no light at all, neither a sheen at its edges nor the glow behind the head */
void blot(inout Surface s){ s.model = M_UNLIT; s.param = 0.; s.albedo = vec3(0); s.metal = 0.; s.rough = .9; s.emissive += INKED*textureLod(tEnv, vec3(0., 1., 0.), 5.).rgb*uAmbient*.8; }
// how closely the hand has gathered its lines in this place: 0 as the light says … 1 every line
float hatch = 0.;
// the second, grey tone of the drawing in this place (sheaf().y)
float second = 0.;
/** how lit a place is for the pen. The lamp every engraver assumes stands over the left shoulder of whoever looks */
float inkLit(vec3 V, float open_){ vec3 big = normalize(vN); if (dot(big, V) < 0.) big = -big; return saturate(mix(.14, .95, smoothstep(.05, .90, dot(big, normalize(uCamUp*.55-uCamRight*.80+V*.50))))*mix(.5, 1., open_)+hatch); }
// black cloth: solid ink that answers no light, and out of it single white lines scratched along its fall, a few across them on what stands out; a web of thread over all of it.
// q: metres across and along the fall. web: how much of the web. crest: the lines on the folds if the cloth knows its folds (0..1), below 0: draw some
void inkCloth(vec2 q, float px, float web, float crest, inout Surface s, vec3 V){
  float open_ = s.ao, white = paper(), tone = inkLit(V, open_); matt(s, V); blot(s);
  float a = crest, c = 0.; if (crest < 0.){ float x_ = q.x/.115+.10*sin(q.y*9.), i = floor(x_), v = q.y/.42+hash11(i+40.)*3., h = floor(v); vec2 r = hash22(vec2(h+.5, i*3.+70.)), k = r.x < .66 ? sheaf(x_-i-.5, length(vec2(dFdx(x_), dFdy(x_))), v-h, .03, .97, r.y, smoothstep(r.y*.5, r.y*.5+.25, tone)) : vec2(0); a = k.x; second = k.y; }
  float heat = uLive.x*1.6+uLive.y; if (web*heat > .01){ vec2 w = webOf(vec2(q.x/.17, q.y/.34), px/.17); a *= 1.-saturate(heat*2.)*smoothstep(.25, .8, web); c = (1.-smoothstep(.0010, .0010+px, w.x*.17-px*(.35+1.5*web*web)*nib()))*step(.30, fract(w.y*13.7+.3*web))*smoothstep(.02, .30, web)*(1.-smoothstep(.0070, .0130, px)); s.albedo = mix(s.albedo, GOLD*.8, saturate(heat)*c*.85); s.emissive += FIRE*c*uGlow.x*heat; }
  // in a black world a contour parts them from the night: drawn, lifted, and set down again. by day they are the darkest thing there is, and need none
  float turn = contour(normalize(vN), V, nib()*mix(1.2, 3.4, vnoise(vWP*2.7+9.)))*(1.-smoothstep(.36, .60, white))*smoothstep(.27, .35, vnoise(vWP*2.3+3.));
  vec3 Lh = uHalo.xyz-vWP; float sun_ = smoothstep(.10, .80, dot(normalize(vN), normalize(Lh)))*exp(-dot(Lh, Lh)*7.); s.emissive += mix(BONE, vec3(1., .60, .20), sun_*.85)*white*max(max(a*.94*mix(.6, 1., open_), second*.36), turn*.80)+rimLight(vWP, s.N, V, 12., 0., .16)*open_;
}
// blood-red satin: it shines in its own colour, and it is red even where everything else is black. q: metres across the lines, metres along them
// the folds of a ribbon: single black strokes along it, set down, pressed, lifted
float pleats(vec2 q, float cell, float len){ float c = q.x/cell, i = floor(c), u = c-i-.5, w = max(length(vec2(dFdx(q.x), dFdy(q.x))), 1e-6), v = q.y/len+hash11(i*1.7+3.)*9., h = floor(v), t = v-h; vec2 r = hash22(vec2(i+.5, h*3.+20.)); float n = nib(), pr = smoothstep(.02, .42, t)*smoothstep(.98, .50, t), hw = min((.25+2.3*pr*(.35+.65*r.y))*n, .22*cell/w), many = smoothstep(3.*n, 7.*n, cell/w);
  return step(.22, r.x)*smoothstep(0., .08, pr)*max(many, step(.5, fract(i*.5)))*(1.-smoothstep(hw-.45, hw+.45, abs(u-(r.y-.5)*.4-.10*sin(v*3.1+i))*cell/w)); }
void silk(vec2 q, float px, inout Surface s, vec3 V){
  matt(s, V); s.model = M_LIT; s.metal = 0.; s.rough = .85; float open_ = s.ao, nv = saturate(dot(s.N, V)), pen = pleats(q, .030, .42), A = paper()*.62; // the one colour of the drawing, laid on flat: as red by night as by day, and its folds are ink
  s.albedo = vec3(.080, .0010, .0024)*(1.-.94*pen); s.ao *= .5;
  s.emissive += BLOOD*A*(1.-.95*pen)*mix(.42, 1., smoothstep(.04, .34, nv))*mix(.55, 1., open_)+vec3(1., .20, .13)*(A*.35*contour(normalize(vN), V, 1.1));
#ifdef GBUFFER_PASS
  s.param = -10.;
#endif
}
`;
