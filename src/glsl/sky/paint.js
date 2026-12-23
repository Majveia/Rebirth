// What runs once per texel and never per frame: the star catalogue and the deep-sky painting.
// The painting is not colour but matter, so realms can relight it: r starlight, g dust depth, b hydrogen glow, a blue glow (all √-encoded).
import { STAR_GRID } from './core.js';

export const FACE_DIR = /* glsl */`
uniform float uFace; uniform vec4 uTile;
vec3 faceDir(vec2 uv){ vec2 p = uv*2.-1.; int f = int(uFace+.5); vec3 d = f==0 ? vec3(1.,-p.y,-p.x) : f==1 ? vec3(-1.,-p.y,p.x) : f==2 ? vec3(p.x,1.,p.y) : f==3 ? vec3(p.x,-1.,-p.y) : f==4 ? vec3(p.x,-p.y,1.) : vec3(-p.x,-p.y,-1.); return normalize(d); }`;

export const NOISE3 = /* glsl */`
vec3 h3(ivec3 i){ return vec3(pcg3(uvec3(i)))*(2.*U2F)-1.; }
#define GC(a,b,c) dot(h3(i+ivec3(a,b,c)), f-vec3(a,b,c))
float gn(vec3 x){ ivec3 i = ivec3(floor(x)); vec3 f = fract(x), u = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(GC(0,0,0),GC(1,0,0),u.x), mix(GC(0,1,0),GC(1,1,0),u.x), u.y), mix(mix(GC(0,0,1),GC(1,0,1),u.x), mix(GC(0,1,1),GC(1,1,1),u.x), u.y), u.z); }
#define VC(a,b,c) h3(i+ivec3(a,b,c))
vec3 vn3(vec3 x){ ivec3 i = ivec3(floor(x)); vec3 f = fract(x), u = f*f*(3.-2.*f);   // three independent smooth noises, for warps
  return mix(mix(mix(VC(0,0,0),VC(1,0,0),u.x), mix(VC(0,1,0),VC(1,1,0),u.x), u.y), mix(mix(VC(0,0,1),VC(1,0,1),u.x), mix(VC(0,1,1),VC(1,1,1),u.x), u.y), u.z); }
const mat3 OCT = mat3(0.,.8,.6, -.8,.36,-.48, -.6,-.48,.64);
// interstellar turbulence: billows that sharpen into filaments. ridge 0..1. about -1..1
float ism(vec3 p, int oct, float ridge){ float a = .55, s = 0., w = 1.; for (int i=0;i<oct;i++){ float n = gn(p), r = .62-2.5*abs(n); s += a*w*mix(n*1.7, r, ridge); w = saturate(.62+r*.75); p = OCT*p*2.06+3.7; a *= .60; } return s; }
`;

// the birthplaces that matter: lon, lat, radius, hue (0 hydrogen rose … 1 starlight on dust, blue) — shared by the painter (their gas) and the catalogue (their newborn stars)
export const NURSERIES = /* glsl */`
const vec4 PLACED[11] = vec4[11](vec4(-.118,.040,.026,.10), vec4(-.150,.068,.010,.45), vec4(-.29,-.062,.019,.0), vec4(-.225,.215,.072,1.), vec4(-.49,.150,.048,.18), vec4(-.63,-.050,.014,.30), vec4(-.93,.055,.088,.06), vec4(-1.13,-.085,.022,1.), vec4(-1.36,.070,.036,.40), vec4(.17,-.050,.040,.10), vec4(-.40,-.135,.016,1.));
vec3 lonlat(float lon, float lat){ return normalize(vec3(sin(lon), lat, cos(lon))); }
`;

// Our galaxy from inside. Frame: +y pole, +z towards the core; X = radians up the visible arm.
export const GALAXY_PAINT = /* glsl */`
#define WARP 1.
float bump(float x, float c, float w){ return exp(-sq((x-c)/w)); }
// The great rift: middle and half-width of its two branches. It leaves the heart as one river, forks around an island of stars, closes, thins to a hair, swells to a bay.
vec4 rift(float X){ float c = .004+.024*sin(X*2.9+.6)+.018*sin(X*1.2-1.4), f = smoothstep(.06, .36, X)*smoothstep(1.08, .74, X);
  return vec4(c+.118*f, .0075+.062*bump(X, .37, .17)+.018*bump(X, .80, .10)+.058*bump(X, 1.20, .13)+.020*bump(X, -.30, .20)+.016*bump(X, 1.75, .10), c-.052*f, .0055+.020*bump(X, .13, .07)+.026*bump(X, .60, .10)); }
// clouds of stars: X, b, size, light
const vec4 KNOTS[10] = vec4[10](vec4(.10,-.052,.050,.85), vec4(.255,-.066,.046,.72), vec4(.40,.018,.040,.50), vec4(.60,.036,.066,.62), vec4(.86,-.046,.050,.42), vec4(1.12,-.080,.075,.30), vec4(1.56,.026,.085,.30), vec4(2.05,-.030,.11,.17), vec4(-.38,-.035,.080,.50), vec4(-1.05,.010,.12,.26));
vec4 skyPaint(vec3 q){
  float l = atan(q.x, q.z), b = q.y, al = abs(l); vec3 w0 = vn3(q*2.3+9.);
  // one turbulent flow bends all the dust: each eddy carries the smaller ones, so lanes fray, fold and shed islands
  vec3 W = q+WARP*.070*w0; W += WARP*.050*vn3(W*5.3+2.); W += WARP*.027*vn3(W*11.7+5.); W += WARP*.0135*vn3(W*26.+1.); W += WARP*.0065*vn3(W*57.+8.); W += WARP*.0030*vn3(W*121.+3.);
  float X = -atan(W.x, W.z), B = W.y; vec4 R = rift(X);
  // starlight: the bar and its burning heart, a thin disc, clouds of stars, a wide breath of halo, and the faint light of everything else
  vec3 cw = q*vec3(5.,8.,5.)+w0*.7; cw += .5*vn3(cw*1.4); float cl = ism(cw, 6, .30), cf = gn(q*31.+cl)*.6+gn(q*67.)*.4, mid = b+.012+.018*sin(l*1.7+1.)+.030*w0.x*smoothstep(.1, .9, al), rb = length(vec2(l*.80, b*1.25));
  float S = exp(-abs(mid)/mix(.040, .080, exp(-al*al*1.4)))*(.045+.17*exp(-al))+.044*exp(-length(vec2(b*1.8, l*.50))/.30);
  for (int i=0;i<10;i++){ vec4 C = KNOTS[i]; vec2 e = (vec2(-l, b)-C.xy+.7*C.z*w0.yz)/vec2(C.z*1.6, C.z); S += C.w*exp(-pow(dot(e, e), .8)); }
  S = S*exp2(cl*2.9+cf*1.8)+(1.05*exp(-pow(rb/.125, 1.15))+2.5*exp(-rb*rb/.0045))*exp2(cl*1.4+cf*.8); S = S*S/(S+.016)+.0050*exp2(1.9*w0.y+1.7*cl+.8*cf);
  // dust. The rift with its breaks, fingers combed out of the plane, lone dark clouds, a web of hairs, a black thread across the heart
  float grit = pow(saturate(.60+.58*ism(W*vec3(9.,14.,9.)+3.1, 7, .80)), 1.7)*1.8, tau = (.25+.75*smoothstep(2.7, 1.4, abs(X)))*grit*(5.2*smoothstep(-.30, .10, gn(vec3(X*3.7, 2.3, 7.1))*1.3+.12)*exp(-pow(abs((B-R.x)/R.y), 1.7))+4.2*smoothstep(-.20, .15, gn(vec3(X*5.9, 8.3, 1.7))*1.3+.05)*exp(-pow(abs((B-R.z)/R.w), 1.7)));
  { float up = B-R.x, t = max(up, 0.); vec3 p = vec3((X+up*.95)*15., t*3.6+b*1.5, 1.7+l*.3)+w0*.9+.55*vn3(q*9.7+4.); tau += 3.4*pow(saturate(.30+.74*ism(p, 6, .95)), 2.6)*smoothstep(-.03, .02, up)*exp(-t/(.050+.060*bump(X, .25, .30)))*(.22+bump(X, .30, .38)+.5*bump(X, 1.2, .2)); }
  { float dn = R.z-B, t = max(dn, 0.); vec3 p = vec3((X-dn*.6)*24., t*6., 9.1)+w0+.5*vn3(q*15.+2.); tau += 2.2*pow(saturate(.28+.74*ism(p, 5, .95)), 2.6)*smoothstep(-.02, .01, dn)*exp(-t/.030)*(.3+.7*bump(X, .4, .5)); }
  tau += 2.8*smoothstep(.20, .68, ism(W*6.3+11., 6, .30))*(.45+.55*grit)*exp(-sq((b-.015)/.14)) + .50*pow(saturate(.46+.62*ism(W*13.+w0*2., 6, .97)), 4.)*exp(-sq(b/.20)) + 2.*exp(-sq((B-.004-.010*sin(X*7.))/.0045))*(.4+.6*grit)*exp(-sq(X/.55));
  // nurseries live in the walls of the dust: gas glows where a cloud is being eaten, never on its own. All sizes, hues and softnesses, strung along both branches
  float ha = 0., bl = 0.;
  for (int j=0;j<46;j++){ vec3 h = h3(ivec3(j, 41, 7)), g = h3(ivec3(j, 3, 19)); vec4 P; if (j < 11) P = PLACED[j]; else { float x = sq(h.x*.5+.5)*2.7-.2; vec4 r = rift(x); P = vec4(-x, g.x > 0. ? r.x+sign(h.y)*r.y*1.25 : r.z+sign(h.y)*r.w*1.3, mix(.0022, .0120, pow(g.y*.5+.5, 3.)), g.z > .5 ? 1. : .4*sq(g.z)); }
    vec3 v = (q-lonlat(P.x, P.y))/P.z; if (dot(v, v) > 7.) continue; vec3 s = v*1.5+h*20.; v += .75*vn3(v*.8+h*9.); float r2 = dot(v, v); s += .8*vn3(s*1.1); s += .35*vn3(s*3.1); float n = ism(s, 8, .42), m = ism(s*1.3+4., 7, .60);
    tau = tau*(1.-.35*exp(-r2*1.6))+1.6*exp2(4.5*(m-.30))*exp(-r2*.55);
    float e = (j < 11 ? 1. : .5+.5*abs(h.z))*exp(-r2*mix(1.1, 3.0, fract(h.z*7.3))+n*2.6)*(.09+1.3*exp(-sq((log2(tau+.06)-.1)/1.35))); ha += .62*e*(1.-P.w); bl += .46*e*P.w; }
  { vec3 c = lonlat(-1.52, -.27); ha += .050*exp(-sq((distance(q+.014*w0, c)-.17)/.012))*exp2(2.6*cl+1.6*cf)*smoothstep(-.4, .7, (b+.27)/.17); }   // the shell of an old explosion, almost gone
  return vec4(S, tau, ha*exp(-tau*.10), bl*exp(-tau*.10)); }`;

// Stars. Three times as many with every fainter magnitude, in one unbroken law over the three layers, and as many as there is light left after the dust.
export const CATALOGUE = /* glsl */`
void main(){ ivec2 px = ivec2(gl_FragCoord.xy); bool A = px.y < ${STAR_GRID.A}, B = !A && px.y < ${STAR_GRID.A + STAR_GRID.B}; float N = A ? SK_A : B ? SK_B : SK_C, row = A ? 0. : B ? SK_A : SK_A+SK_B; if (float(px.x) >= 6.*N){ o = vec4(0); return; }
  float f = floor(float(px.x)/N); vec2 c = vec2(float(px.x)-f*N, float(px.y)-row); vec3 h = vec3(pcg3(uvec3(px, 5)))*U2F, g = vec3(pcg3(uvec3(px, 91)))*U2F;
  vec2 q = A ? .3+.4*h.xy : clamp(h.xy, c.x < .5 || c.y < .5 ? .3 : 0., c.x > N-1.5 || c.y > N-1.5 ? .7 : 1.); vec3 d = skDir((c+q)/N, f); vec4 m = skyPaint(d);
  float crowd = .55*exp2(gn(d*2.1+4.)*2.2+gn(d*5.3)*2.+gn(d*13.)*1.4)*(.06+.94*exp(-m.y*.8)) + 5.5*pow(m.x*exp(-m.y), .75);
  for (int j=0;j<36;j++){ vec3 q = normalize(h3(ivec3(j, 17, 3))), z = h3(ivec3(j, 5, 77))*.5+.5; float r = distance(q, d)/mix(.012, .05, z.x*z.x); crowd += mix(6., 26., z.y)*exp(-r*r); } // open clusters
  for (int j=0;j<11;j++) crowd += 12.*exp(-sq(distance(d, lonlat(PLACED[j].x, PLACED[j].y))/(PLACED[j].z*.45)));
  float lo = A ? 14. : B ? 2.2 : .012, hi = A ? 700. : B ? 14. : 2.2, p = (A ? .0145 : B ? .0083 : .40)*(A ? min(crowd, 2.) : crowd), al = 1.2;
  if (h.z > p){ o = vec4(0); return; }
  float F = lo*pow(mix(pow(lo/hi, al), 1., g.y), -1./al)*pow(max(p, 1.), 1./al), t = A ? g.x : (g.x < .16 ? g.x*1.7 : g.x < .80 ? .30+(g.x-.16)*.52 : .64+(g.x-.80)*1.8)*(1.-.45*(1.-exp(-m.y*.7))); o = vec4(q, clamp((log2(F)+8.)/18., 1./255., 1.), t); }`;

/** √-encoding ranges shared by the painter and the shader that reads it */
export const FIELD_MAX = 'vec4(4.,6.,2.,1.5)';
