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
/** lines of a pen. x across them, y along them (metres), tone: how many of its strokes are really drawn, gap: pixels from line to line. They keep that distance from wherever one looks: as cloth
    comes closer new ones appear between the old. Every stroke is set down, swells, and is lifted again; neighbours begin and end together, like the teeth of a comb. least: no line between two that are 2^least apart; comb: how fast that changes across */
float penned(float x, float y, float tone, float gap, float least, float comb){
  float n = nib(), w = max(length(vec2(dFdx(x), dFdy(x))), 1e-6), l = max(log2(w*gap*n), least), k = floor(l), f = l-k, s = exp2(k), i = floor(x/s+.5), at = i*s, id = hash12(vec2(at*811.7, 3.1)), d = abs(x-at)/w;
  float ph = 3.1*vnoise(vec2(at*comb+7.3, 5.)), v = y/mix(.44, .74, vnoise(vec2(at*comb*.6, 9.)))+ph+.30*id, c = floor(v), t = (v-c)*mix(1., 1.35, id), h = mix(hash12(vec2(c, at*977.3+5.)), vnoise(vec2(at*comb*1.7, c*3.7+1.)), .55), a = smoothstep(0., .34, t)*smoothstep(1., .42, t), hw = (.22+.60*a)*n;
  return smoothstep(h-.05, h+.02, tone)*smoothstep(.02, .16, a)*(mod(i, 2.) > .5 ? 1.-smoothstep(.10, .90, f) : 1.)*(1.-smoothstep(hw-.5, hw+.5, d)); }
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
/** how many strokes belong here. The lamp every engraver assumes stands over the left shoulder of whoever looks; and lines keep company: a few together, then nothing */
float inkTone(vec2 q, vec3 V, float open_){ vec3 big = normalize(vN); if (dot(big, V) < 0.) big = -big; float lit = smoothstep(.05, .90, dot(big, normalize(uCamUp*.55-uCamRight*.80+V*.50))), group = smoothstep(.30, .62, vnoise(vec2(q.x*4.3+3.7, q.y*.9+1.3)));
  return saturate(mix(.14, .95, lit)*mix(.34, 1., group)*mix(.5, 1., open_)+hatch); }
// black cloth: solid ink that answers no light, and out of it single white lines scratched along its fall, a few across them on what stands out; a web of thread over all of it.
// q: metres across and along the fall. web: how much of the web. crest: the lines on the folds if the cloth knows its folds (0..1), below 0: draw some
void inkCloth(vec2 q, float px, float web, float crest, inout Surface s, vec3 V){
  float open_ = s.ao, white = paper(), tone = inkTone(q, V, open_); matt(s, V); blot(s);
  float a = crest >= 0. ? crest : penned(q.x+.004*sin(q.y*9.), q.y, tone, 10., -14., 7.), b = penned(q.x*.89+q.y*.454, q.y*.89-q.x*.454, (tone-.62)*.9, 8., -14., 7.)*step(crest, -.5), c = 0.;
  if (web > 0.){ vec2 w = webOf(q/.086, px/.086); c = hairline(w.x*.086, .00034*(.7+.9*fract(w.y*7.)), px)*web*(1.-smoothstep(.0035, .0090, px)); float heat = uLive.x*1.6+uLive.y; s.albedo = mix(s.albedo, GOLD*.8, saturate(heat)*c*.85); s.emissive += FIRE*c*uGlow.x*heat; }
  // in a black world a contour parts them from the night: drawn, lifted, and set down again. by day they are the darkest thing there is, and need none
  float turn = contour(normalize(vN), V, 1.2*nib())*(1.-smoothstep(.36, .60, white))*smoothstep(.22, .62, vnoise(vWP*7.)+.16);
  s.emissive += BONE*white*max(max(a, b*.75)*.85*mix(.55, 1., open_), max(turn*.80, c*.17))+rimLight(vWP, s.N, V, 12., 0., .16)*open_;
}
// blood-red satin: it shines in its own colour, and it is red even where everything else is black. q: metres across the lines, metres along them
void silk(vec2 q, float px, inout Surface s, vec3 V){
  matt(s, V); s.model = M_LIT; s.metal = .82; s.rough = .50; float open_ = s.ao, l = lightness(vWP, s.N, open_), nv = saturate(dot(s.N, V)), pen = strokes(q.x, q.y, smoothstep(.70, .12, l))*mix(.35, 1., saturate(1.35-px/.0026)), A = around(V)*.80+min(lum(uSunColor)*.11, .42); // the one colour of the drawing: red by day, too, when the sun stands behind it
  s.albedo = vec3(.150, .0016, .0044)*(1.-.72*pen)*mix(.45, 1.1, smoothstep(.1, .8, l)); s.ao *= .42;
  s.emissive += BLOOD*(A*1.0*mix(.30, 1.15, smoothstep(.10, .85, nv))*mix(.35, 1., open_)*(1.-.60*pen)*mix(1., .45, smoothstep(.3, .9, l)))+vec3(1., .20, .13)*(A*.75*contour(normalize(vN), V, 1.1))+rimLight(vWP, s.N, V, 14., .22, .25)*open_;
#ifdef GBUFFER_PASS
  s.param = -10.;
#endif
}
`;
