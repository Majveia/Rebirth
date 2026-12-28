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
/** what the pen does in one movement of the wrist: up to five hairlines side by side, one of them heavier. x: metres across (or pleats).
    gives x: pixels to the nearest line · y: number of the bundle, 0..1 · z: number of the line in it, 0..1 · w: how much of the bundle is here (every other one goes as the cloth recedes) */
vec4 comb(float x, float least){ float n = nib(), w = max(length(vec2(dFdx(x), dFdy(x))), 1e-6), l = max(log2(w*30.*n), least), k = floor(l), f = l-k, s = exp2(k), i = floor(x/s+.5), at = i*s, id = hash12(vec2(at*811.7, 3.1)), q = (x-at)/w+(id-.5)*7.*n, gap = 3.3*n, j = clamp(floor(q/gap+.5), -2., 2.);
  return vec4(abs(q-j*gap-(hash12(vec2(j, at*37.1))-.5)*1.1*n), id, hash12(vec2(j+5., at*513.3)), mod(i, 2.) > .5 ? 1.-smoothstep(.10, .90, f) : 1.); }
/** one line of a comb with the pressure a (0 lifted … 1 pressed). the picture is put together from many frames: lines may be finer than a pixel of one of them */
float drawn(vec4 c, float a){ float hw = (.13+.36*a+(fract(c.z*7.7) > .80 ? .42*a : 0.))*nib(); return smoothstep(.0, .10, a)*c.w*(1.-smoothstep(hw-.34, hw+.38, c.x)); }
/** a stroke from y0 to y1 (y0 < y1): set down, pressed in the middle, lifted; every line of the comb begins and ends a little elsewhere */
float stroke(vec4 c, float y, float y0, float y1){ float L = y1-y0; y0 += L*.22*c.z; y1 -= L*.38*fract(c.z*5.3); return smoothstep(y0, mix(y0, y1, .36), y)*smoothstep(y1, mix(y0, y1, .55), y); }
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
  float a = crest, c = 0.; if (crest < 0.){ vec4 k = comb(q.x+.004*sin(q.y*9.), -14.); float v = q.y/.40+3.1*k.y, h = floor(v), t = v-h, r = hash12(vec2(h, k.y*977.)); a = r < tone ? drawn(k, stroke(k, t, .06+.20*fract(r*9.), .62+.34*fract(r*17.))) : 0.; }
  if (web > 0.){ vec2 w = webOf(q/.086, px/.086); c = hairline(w.x*.086, .00034*(.7+.9*fract(w.y*7.)), px)*web*(1.-smoothstep(.0035, .0090, px)); float heat = uLive.x*1.6+uLive.y; s.albedo = mix(s.albedo, GOLD*.8, saturate(heat)*c*.85); s.emissive += FIRE*c*uGlow.x*heat; }
  // in a black world a contour parts them from the night: drawn, lifted, and set down again. by day they are the darkest thing there is, and need none
  float turn = contour(normalize(vN), V, 1.2*nib())*(1.-smoothstep(.36, .60, white))*smoothstep(.22, .62, vnoise(vWP*7.)+.16);
  vec3 Lh = uHalo.xyz-vWP; float sun_ = smoothstep(.10, .80, dot(normalize(vN), normalize(Lh)))*exp(-dot(Lh, Lh)*7.); s.emissive += mix(BONE, vec3(1., .60, .20), sun_*.85)*white*max(a*.92*mix(.55, 1., open_), max(turn*.80, c*.10))+rimLight(vWP, s.N, V, 12., 0., .16)*open_;
}
// blood-red satin: it shines in its own colour, and it is red even where everything else is black. q: metres across the lines, metres along them
void silk(vec2 q, float px, inout Surface s, vec3 V){
  matt(s, V); s.model = M_LIT; s.metal = .82; s.rough = .50; float open_ = s.ao, l = lightness(vWP, s.N, open_), nv = saturate(dot(s.N, V)), pen = strokes(q.x, q.y, smoothstep(.70, .12, l))*mix(.35, 1., saturate(1.35-px/.0026)), A = paper()*.42; // the one colour of the drawing: as red by night as by day
  s.albedo = vec3(.150, .0016, .0044)*(1.-.72*pen)*mix(.45, 1.1, smoothstep(.1, .8, l)); s.ao *= .42;
  s.emissive += BLOOD*(A*1.0*mix(.30, 1.15, smoothstep(.10, .85, nv))*mix(.35, 1., open_)*(1.-.60*pen)*mix(1., .45, smoothstep(.3, .9, l)))+vec3(1., .20, .13)*(A*.75*contour(normalize(vN), V, 1.1))+rimLight(vWP, s.N, V, 14., .22, .25)*open_;
#ifdef GBUFFER_PASS
  s.param = -10.;
#endif
}
`;
