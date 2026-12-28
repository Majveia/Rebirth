// The hand of the engraver. Everything the Pilgrim is made of breaks into drawn lines where light turns into shadow: black cloth like a scratchboard
// (grey lines scratched out of ink where light falls), pale skin like a pen drawing (dark lines where it does not).
export const INK = /* glsl */`
const vec3 INKED = vec3(.0052, .0054, .0066), CHALK = vec3(.138, .138, .144);
/** engraved strokes. x: across the lines, y: along them (any unit, both the same). tone 0 no line … 1 broad lines. Spacing is chosen in pixels and moves in octaves:
    every other line fades before the next octave takes over, so nothing swims and nothing crowds */
float strokes(float x, float y, float tone, float space){
  x += (vnoise(vec2(y*9., x*5.))-.5)*.0042+(vnoise(vec2(y*31., x*23.))-.5)*.0011; float w = max(length(vec2(dFdx(x), dFdy(x))), 1e-6), l = log2(w*space), k = floor(l), f = l-k, s = exp2(k), u = x/s, i = floor(u+.5), d = abs(u-i)*s/w, id = hash12(vec2(i*s*8191., 3.));
  float gap = mix(vnoise(vec2(y/(s*13.)+id*77., id*31.)), vnoise(vec2(y/(s*26.)+id*77., id*31.)), f), t = saturate(tone*1.25-gap*.55+.08); if (t <= 0.) return 0.; float hw = mix(.28, 1.75, t*t);
  return (1.-smoothstep(hw-.45, hw+.55, d))*saturate(t*3.2)*(mod(i, 2.) > .5 ? 1.-smoothstep(.15, .95, f) : 1.); }
float strokes(float x, float y, float tone){ return strokes(x, y, tone, 5.6); }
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
// how much is drawn here at all. 0: solid ink … 1: every line. most of the cloth stays black, the lines gather where it gathers
float hatch = 1.;
// black cloth, drawn by three hands: fine lines along its fall, finer ones across them towards the shadow, long ones on the crests of the folds; a web of thread over all of it.
// q: metres across and along the fall. web: how much of the web. crest: the line on a fold if the cloth knows its folds (0..1), below 0: draw some
void inkCloth(vec2 q, float px, float web, float crest, inout Surface s, vec3 V){
  matt(s, V); s.model = M_LIT; s.rough = .84; s.metal = .72; s.albedo = INKED; float open_ = s.ao, l = lightness(vWP, s.N, open_), nv = saturate(dot(s.N, V)), near = saturate(1.30-px/.0036), far = smoothstep(.0050, .0098, px), play = smoothstep(.0045, .0100, px), lit = smoothstep(.22, .95, l), dry = vnoise(vec2(q.x*46., q.y*5.));
  float a = strokes(q.x, q.y, max(lit*.85, mix(.66, .38, l))*mix(mix(.36, .95, smoothstep(.22, .72, dry)), .80, play)*(1.-far)*hatch, 7.4), b = strokes(q.x*.62+q.y*.78, q.y*.62-q.x*.78, max(smoothstep(.55, .08, l)*.60, smoothstep(.60, 1., l)*.8*near)*(1.-far)*sq(hatch), 6.6), c = 0.; web *= mix(.30, 1., hatch);
  if (crest < 0.) crest = strokes(q.x+.004*sin(q.y*9.), q.y, mix(mix(.45, 1., dry), .9, play)*hatch, 19.); crest *= 1.-far;
  s.albedo = mix(s.albedo, CHALK, max(max(a, b*.7)*mix(.24, .78, near), crest*.6)*(.45+.55*lit));
  if (web > 0.){ vec2 w = webOf(q/.086, px/.086); c = hairline(w.x*.086, .00030*(.7+.9*fract(w.y*7.)), px)*web*mix(.55, 1., near); float heat = uLive.x*1.6+uLive.y; s.albedo = mix(s.albedo, mix(vec3(.108, .106, .106), GOLD*.8, saturate(heat)), c*.85); s.emissive += FIRE*c*uGlow.x*heat*mix(.55, 1.3, near); }
  s.ao *= mix(.28, .62, max(a, b)); // between the lines there is nothing for a glow to fall on: ink answers no light
  float form = mix(.40, 1.15, smoothstep(.12, .80, nv))*mix(.30, 1., open_), turn = contour(normalize(vN), V, 1.3), own = (max(max(a*.42, b*.28), crest*mix(.85, 1.35, play))*mix(form, max(form, .75), play)+c*.27*mix(.5, 1., form))*mix(1., .34, lit)*mix(1.20, .30, smoothstep(.0080, .0032, px))+turn*mix(1.25, .60, near)*smoothstep(.22, .62, vnoise(vWP*7.)+.12); /* a contour is drawn, lifted, and set down again */
  // the big folds, washed in with a broad brush, as if from a lamp over the left shoulder of whoever looks: this is what one sees of them from afar and in motion
  vec3 big = normalize(vN); if (dot(big, V) < 0.) big = -big; float wash = pow(saturate(dot(big, normalize(uCamUp*.75-uCamRight*.85+V*.35))*.72+.28), 2.2)*mix(.30, 1., open_)*mix(.018, .050, play);
  s.emissive += max(around(V), .055)*(BONE*own+vec3(.86, .90, 1.)*wash*.6)+rimLight(vWP, s.N, V, 12., .42, 1.25)*mix(.10, 1., open_)*mix(1., .30+1.5*a, near);
#ifdef GBUFFER_PASS
  s.param = -10.; // see own() in lighting.js
#endif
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
