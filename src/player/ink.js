// The hand of the engraver. Everything the Pilgrim is made of breaks into drawn lines where light turns into shadow: black cloth like a scratchboard
// (grey lines scratched out of ink where light falls), pale skin like a pen drawing (dark lines where it does not).
export const INK = /* glsl */`
const vec3 INKED = vec3(.0052, .0054, .0066), CHALK = vec3(.138, .138, .144);
/** engraved strokes. x: across the lines, y: along them (any unit, both the same). tone 0 no line … 1 broad lines. Spacing is chosen in pixels and moves in octaves:
    every other line fades before the next octave takes over, so nothing swims and nothing crowds */
float strokes(float x, float y, float tone, float space){
  x += (vnoise(vec2(y*9., x*5.))-.5)*.0042+(vnoise(vec2(y*31., x*23.))-.5)*.0011; float w = max(length(vec2(dFdx(x), dFdy(x))), 1e-6), l = log2(w*space), k = floor(l), f = l-k, s = exp2(k), u = x/s, i = floor(u+.5), d = abs(u-i)*s/w, id = hash12(vec2(i*s*8191., 3.));
  float gap = mix(vnoise(vec2(y/(s*13.)+id*77., id*31.)), vnoise(vec2(y/(s*26.)+id*77., id*31.)), f), t = saturate(tone*1.25-gap*.55+.08); if (t <= 0.) return 0.; float hw = mix(.30, 1.15, t);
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
// what is left of a black figure far away: a breath of the light around it, so that it stays a shape
vec3 far_(vec3 P, vec3 N){ float px = pxAt(P), k = smoothstep(.012, .055, px); if (k <= 0.) return vec3(0); vec3 c = textureLod(tEnv, normalize(N+vec3(0., .35, 0.)), 5.).rgb*uAmbient*.080; return c*min(1., .016/max(lum(c), 1e-5))*k; }
// a fold never shows the eye its far side; and fibres standing up at the edge of a form swallow the sky that a polished black would mirror there
void matt(inout Surface s, vec3 V){ float nv = dot(s.N, V); if (nv < 0.) { s.N = -s.N; nv = -nv; } if (nv < .12) s.N = normalize(s.N+V*(.12-nv)); s.ao *= mix(.25, 1., smoothstep(.02, .50, nv)); }
// black cloth: grey lines scratched out of ink where light falls, a web of thread over it. q: metres across and along the fall of the cloth
void inkCloth(vec2 q, float px, float web, inout Surface s, vec3 V){
  matt(s, V);
  s.model = M_LIT; s.rough = .84; s.metal = .72; float l = lightness(vWP, s.N, s.ao), e = 1.-saturate(dot(s.N, V)), near = saturate(1.30-px/.0036), t = max(.30, smoothstep(.22, .95, l)); s.albedo = INKED; // a few lines even in the shade: hair is solid black, cloth never quite
  float dry = vnoise(vec2(q.x*46., q.y*5.)), a = strokes(q.x, q.y, max(t, .8*smoothstep(.35, .9, e))*mix(.30, .86, smoothstep(.22, .72, dry))), b = strokes(q.x*.62+q.y*.78, q.y*.62-q.x*.78, smoothstep(.60, 1., l)*.8)*near; s.albedo = mix(s.albedo, CHALK, max(a, b*.7)*mix(.22, .74, near)*(.16+.84*t));
  if (web > 0.){ vec2 w = webOf(q/.086, px/.086); float c = hairline(w.x*.086, .00030*(.7+.9*fract(w.y*7.)), px)*web*mix(.55, 1., near), heat = uLive.x*1.6+uLive.y; vec3 th = mix(vec3(.108, .106, .106), GOLD*.8, saturate(heat)); s.albedo = mix(s.albedo, th, c*.85); s.emissive += FIRE*c*uGlow.x*heat*mix(.55, 1.3, near); }
  float open_ = s.ao; s.ao *= mix(.30, 1., max(a, b)); // between the lines there is nothing for a glow to fall on: ink answers no light
  s.emissive += (rimLight(vWP, s.N, V, 12., .42, 1.25)*mix(.10, 1., open_)+far_(vWP, s.N))*mix(1., .30+1.5*a, near); // where the form turns away the light is drawn too
}
// blood-red satin: it shines in its own colour, and keeps a glimmer of it where everything else is black. q: metres across the lines, metres along them
void silk(vec2 q, float px, inout Surface s, vec3 V){ matt(s, V); s.model = M_LIT; s.metal = .82; s.rough = .50; float l = lightness(vWP, s.N, s.ao), pen = strokes(q.x, q.y, smoothstep(.70, .12, l))*mix(.35, 1., saturate(1.35-px/.0026)); s.albedo = vec3(.150, .0016, .0044)*(1.-.72*pen)*mix(.45, 1.1, smoothstep(.1, .8, l)); float open_ = s.ao; s.ao *= .42;
  s.emissive += vec3(1., .012, .030)*min(.085*lum(textureLod(tEnv, normalize(s.N+vec3(0., .4, 0.)), 5.).rgb*uAmbient)+.0040*uHalo.w, .070)*(1.+1.2*smoothstep(.012, .055, px))*open_*(1.-.6*pen); } // never so bright that the film turns it orange
`;
