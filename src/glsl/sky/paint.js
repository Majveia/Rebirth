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
// the same, crisper: every eddy bends the smaller ones, ridges stay thin all the way down. about -1..1
float fil(vec3 p, int oct){ float a = .42, s = 0., w = 1.; for (int i=0;i<oct;i++){ float n = gn(p), r = .74-3.*abs(n); s += a*w*r; w = saturate(.55+r*.9); p = OCT*p*2.06+3.7+.55*n; a *= .68; } return s; }
float ism(vec3 p, int oct, float ridge){ float a = .55, s = 0., w = 1.; for (int i=0;i<oct;i++){ float n = gn(p), r = .62-2.5*abs(n); s += a*w*mix(n*1.7, r, ridge); w = saturate(.62+r*.75); p = OCT*p*2.06+3.7; a *= .60; } return s; }
`;

// the birthplaces that matter: lon, lat, radius, hue (0 hydrogen rose … 1 starlight on dust, blue) — shared by the painter (their gas) and the catalogue (their newborn stars)
export const NURSERIES = /* glsl */`
const vec4 PLACED[11] = vec4[11](vec4(-.118,.047,.017,.05), vec4(-.158,.070,.007,.0), vec4(-.30,-.062,.012,.0), vec4(-.225,.205,.030,1.), vec4(-.49,.118,.017,.10), vec4(-.63,-.050,.009,.0), vec4(-.93,.040,.026,.04), vec4(-1.13,-.085,.012,1.), vec4(-1.36,.070,.020,.10), vec4(.17,-.050,.015,.05), vec4(-.40,-.135,.011,1.));
vec3 lonlat(float lon, float lat){ return normalize(vec3(sin(lon), lat, cos(lon))); }
`;

// Our galaxy from inside. Frame: +y pole, +z towards the core; X = radians up the visible arm.
export const GALAXY_PAINT = /* glsl */`
float bump(float x, float c, float w){ return exp(-sq((x-c)/w)); }
// The great rift: middle and half-width of its two branches. It leaves the heart as a thread, forks around an island of stars, closes, thins to a hair, swells to a bay.
vec4 rift(float X){ float c = .004+.024*sin(X*2.9+.6)+.018*sin(X*1.2-1.4), f = smoothstep(.06, .36, X)*smoothstep(1.08, .74, X);
  return vec4(c+.105*f, .009+.046*bump(X, .37, .17)+.018*bump(X, .80, .10)+.050*bump(X, 1.20, .13)+.020*bump(X, -.30, .20)+.016*bump(X, 1.75, .10), c-.050*f, .006+.020*bump(X, .15, .07)+.024*bump(X, .60, .10)); }
// clouds of stars: X, b, size, light
const vec4 KNOTS[10] = vec4[10](vec4(.12,-.060,.040,.26), vec4(.27,-.074,.040,.22), vec4(.41,.022,.036,.20), vec4(.60,.044,.055,.21), vec4(.86,-.046,.050,.17), vec4(1.12,-.080,.070,.13), vec4(1.56,.026,.080,.12), vec4(2.05,-.030,.11,.08), vec4(-.38,-.035,.070,.16), vec4(-1.05,.010,.11,.09));
vec4 skyPaint(vec3 q){
  float l = atan(q.x, q.z), b = q.y, al = abs(l); vec3 w0 = vn3(q*2.3+9.);
  // one turbulent flow bends all the dust: each eddy carries the smaller ones, so lanes fray, fold and shed islands
  vec3 W = q+.066*w0; W += .044*vn3(W*5.3+2.); W += .021*vn3(W*11.7+5.); W += .0095*vn3(W*26.+1.); W += .0042*vn3(W*57.+8.); float X = -atan(W.x, W.z), B = W.y; vec4 R = rift(X);
  // starlight: a burning heart, a thin disc, clouds of stars, a wide breath of halo, and far away the light of everything else
  vec3 cw = q*vec3(5.,8.,5.)+w0*.7; cw += .5*vn3(cw*1.4); float cl = ism(cw, 6, .30), cf = gn(q*31.+cl)*.6+gn(q*67.)*.4, mid = b+.012+.018*sin(l*1.7+1.)+.030*w0.x*smoothstep(.1, .9, al), rb = length(vec2(l*.80, b*1.25));
  float S = exp(-abs(mid)/mix(.040, .076, exp(-al*al*1.4)))*(.058+.172*exp(-al*1.25))+.050*exp(-length(vec2(b*1.9, l*.50))/.30);
  for (int i=0;i<10;i++){ vec4 C = KNOTS[i]; vec2 e = (vec2(-l, b)-C.xy+.7*C.z*w0.yz)/vec2(C.z*1.6, C.z); S += 1.35*C.w*exp(-pow(dot(e, e), .8)); }
  S = S*exp2(cl*2.5+cf*1.7)+(.72*exp(-pow(rb/.105, 1.15))+3.0*exp(-rb*rb/.0030))*exp2(cl*1.0+cf*.6); S = S*S/(S+.022)+.0016*exp2(2.6*w0.y+2.2*cl+.9*cf);
  // dust in three sheets. Far: fine lanes low in the plane, drawn only before the light that lies behind them
  float n3 = fil(q*vec3(17.,34.,17.)+w0*2.4, 6), far = 1.3*exp(-abs(b+.006)/.030)*exp2(3.6*n3)*exp(-al*.35); S *= mix(1., exp(-far), .70);
  // the rift, clotted by turbulence (its density is log-normal, as in nature): black hearts, thin red shores, islands, breaks. Over the heart it is only threads
  float n1 = fil(W*vec3(9.,14.,9.)+3.1, 7), n2 = fil(W*5.7+11., 8), clear = 1.-.80*exp(-rb*rb/.0046);
  float tau = (.25+.75*smoothstep(2.7, 1.4, abs(X)))*exp2(4.2*n1-.25)*(2.0*exp(-pow(abs((B-R.x)/(R.y*1.35)), 1.5))+1.7*exp(-pow(abs((B-R.z)/(R.w*1.35)), 1.5))) + .25*far;
  // fingers combed out of the plane, and lone dark clouds with their veils
  { float up = B-R.x, t = max(up, 0.); vec3 p = vec3((X+up*.95)*13., t*3.4+b*1.5, 1.7+l*.3)+w0*.9+.5*vn3(q*9.7+4.); tau += 1.6*exp2(4.6*fil(p, 7)-1.)*smoothstep(-.03, .02, up)*exp(-t/(.045+.055*bump(X, .25, .30)))*(.15+bump(X, .28, .30)+.5*bump(X, 1.2, .2)); }
  tau += 1.0*exp(-sq((b-.02)/.105))*exp2(5.6*n2-1.7); tau *= clear;
  // nurseries live in the walls of the dust: gas glows where a cloud is being eaten, never on its own. All sizes, strung along both branches
  float ha = 0., bl = 0., shore = exp(-sq((log2(tau+.04)-.2)/1.1));
  for (int j=0;j<46;j++){ vec3 h = h3(ivec3(j, 41, 7)), g = h3(ivec3(j, 3, 19)); vec4 P; if (j < 11) P = PLACED[j]; else { float x = sq(h.x*.5+.5)*2.7-.2; vec4 r = rift(x); P = vec4(-x, g.x > 0. ? r.x+sign(h.y)*r.y*1.25 : r.z+sign(h.y)*r.w*1.3, mix(.0016, .0085, pow(g.y*.5+.5, 3.)), g.z > .82 ? 1. : .1*sq(g.z)); }
    vec3 v = (q-lonlat(P.x, P.y))/P.z; if (dot(v, v) > 9.) continue; vec3 s = v*.9+h*20.; v += 1.1*vn3(v*.7+h*9.)+.4*vn3(v*1.9+h*5.); float r2 = dot(v, v), n = fil(s+.8*vn3(s*1.1), 6), k = (j < 11 ? 1. : .5+.5*abs(h.z))*exp(-tau*.55);
    tau += .8*exp2(4.*fil(s*1.4+4., 6)-1.4)*exp(-r2*.6); ha += k*(1.-P.w)*(.16*exp(-r2*.75+n*1.3)*(.35+.9*shore)+.42*exp(-r2*4.5+n*1.6)); bl += k*P.w*(.050*exp(-r2*.7+n*.5)+.14*exp(-r2*6.)); }
  { vec3 c = lonlat(-1.52, -.27); ha += .040*exp(-sq((distance(q+.014*w0, c)-.17)/.012))*exp2(2.6*cl+1.6*cf)*smoothstep(-.4, .7, (b+.27)/.17); }   // the shell of an old explosion, almost gone
  return vec4(S, tau, ha*exp(-tau*.10), bl*exp(-tau*.10)); }`;

// The last sky (Omega): no galaxy of our own any more, only the light of all the others, strung along the web that holds them.
export const WEB_PAINT = /* glsl */`
float rope(ivec3 i, ivec3 j){ float h = h3((i+j)*7+13).x*.5+.5; return .085+1.15*pow(max(h-.30, 0.)/.70, 2.3); }   // every wall between two voids has its own strength: all carry a breath of gas, a few are ropes
vec4 skyPaint(vec3 q){ vec3 w0 = vn3(q*1.6+3.), W = q+.20*w0; W += .085*vn3(W*3.7+2.); W += .034*vn3(W*8.9+5.); W += .014*vn3(W*21.+1.);
  // walls between great voids: where the two nearest of a scattered crowd of centres are equally far away. Three equally far: a knot. The five nearest are kept, and every pair of them has its say, so that nothing breaks off where one neighbour takes over from another
  vec3 p = W*3.9, g = floor(p); ivec3 I[5]; float D[5]; for (int i=0;i<5;i++) D[i] = 9.; for (int z=-1;z<=1;z++) for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ ivec3 i = ivec3(g)+ivec3(x,y,z); float d = distance(p, vec3(i)+.5+.48*h3(i+31)); for (int k=0;k<5;k++) if (d < D[k]){ float e = D[k]; ivec3 j = I[k]; D[k] = d; I[k] = i; d = e; i = j; } }
  float quiet = (1.-.70*exp(-sq(distance(q, vec3(-.109,.592,-.798))/.34)))*sq(.30+1.05*smoothstep(-.50, .55, gn(q*2.7+61.)+.5*gn(q*6.3+9.))), thread = 0., veil = 0.;   // it comes and goes along its length, and above the hole the sky is nearly empty
  for (int i=0;i<4;i++) for (int j=i+1;j<5;j++){ float s = rope(I[i], I[j])*quiet, e = D[j]-D[i], m = D[i]+D[j]-2.*D[0]; thread += s*exp(-sq(e/.066)-m/.075); veil += s*exp(-e/.17-m/.22); }
  float a = D[0], b = D[1], c = D[2], s1 = rope(I[0], I[1])*quiet, s2 = rope(I[0], I[2])*quiet, s3 = rope(I[1], I[2])*quiet, gas = fil(W*7.+4., 7), fine = gn(q*41.)*.6+gn(q*89.)*.4, big = smoothstep(-.55, .75, w0.z+.6*gn(q*3.1+8.)), wall = b-a, wal2 = c-a, node = min(s1*s2+s2*s3+s1*s3, 1.)*exp(-sq(wal2/.085))*exp2(1.7*gas+1.3*fine); thread *= exp2(1.9*gas+1.7*fine); veil *= exp2(1.7*gas);   // ropes of gas with a rounded back: a sharp spine reads as lightning
  // where three ropes meet: a small round glow. r = how far away that place is, from the way the three distances change here
  vec3 t[3]; for (int k=0;k<3;k++){ vec3 e = (p-vec3(I[k])-.5-.48*h3(I[k]+31))/max(D[k], 1e-3); t[k] = e-q*dot(e, q); } vec3 T = (t[0]+t[1]+t[2])/3., A = vec3(a, b, c)-(a+b+c)/3.; float r = dot(A, A)/(length(A.x*(t[0]-T)+A.y*(t[1]-T)+A.z*(t[2]-T))+1e-5), knot = sqrt(min(s1*s2+s2*s3+s1*s3, 1.))*.60*exp(-sq(r/.017));
  // inside every rope one thread of light. x = distance to the spine in texels. It wanders, swells from a hair to six of them and fades to a tenth
  float s = dot(vec3(I[0]-I[1]), vec3(1.,7.1,43.)) > 0. ? wall : -wall, x = s/clamp(length(vec2(dFdx(s), dFdy(s))), 1e-4, .05)-15.*gn(q*6.1+17.3)-4.*gn(q*17.+3.), v = gn(q*7.3+40.)+.5*gn(q*19.+9.), wd = mix(.60, 1.9, smoothstep(-.10, .55, gn(q*4.9+71.)+.5*v));
  float light = s1*(exp(-sq(x/wd))+.05*exp(-abs(x)/6.))*exp2(3.2*v-.1)*smoothstep(.0, .05, c-b)*smoothstep(.30, .10, wall);
  return vec4(.0010+.012*thread*big+.040*node, .50*min(light, 1.9)*(.35+.65*big), .012*node+.0016*thread*big*big+knot, .0085*veil*(.25+big)+.024*thread*(.15+big)+.055*node); }`;

// Stars. Three times as many with every fainter magnitude, in one unbroken law over the three layers, and as many as there is light left after the dust.
export const CATALOGUE = /* glsl */`
void main(){ ivec2 px = ivec2(gl_FragCoord.xy); bool A = px.y < ${STAR_GRID.A}, B = !A && px.y < ${STAR_GRID.A + STAR_GRID.B}; float N = A ? SK_A : B ? SK_B : SK_C, row = A ? 0. : B ? SK_A : SK_A+SK_B; if (float(px.x) >= 6.*N){ o = vec4(0); return; }
  float f = floor(float(px.x)/N); vec2 c = vec2(float(px.x)-f*N, float(px.y)-row); vec3 h = vec3(pcg3(uvec3(px, 5)))*U2F, g = vec3(pcg3(uvec3(px, 91)))*U2F;
  vec2 q = A || B ? .3+.4*h.xy : clamp(h.xy, c.x < .5 || c.y < .5 ? .3 : 0., c.x > N-1.5 || c.y > N-1.5 ? .7 : 1.); vec3 d = skDir((c+q)/N, f); vec4 m = skyPaint(d);
  float crowd = .36*exp2(gn(d*2.1+4.)*2.2+gn(d*5.3)*2.+gn(d*13.)*1.4)*(.06+.94*exp(-m.y*.8)) + 4.4*pow(m.x*exp(-m.y), .75)*exp2(2.6*gn(d*23.+9.)+2.*gn(d*57.));   // even in the thick of it they stand in clusters, with gaps between
  for (int j=0;j<36;j++){ vec3 q = normalize(h3(ivec3(j, 17, 3))), z = h3(ivec3(j, 5, 77))*.5+.5; float r = distance(q, d)/mix(.012, .05, z.x*z.x); crowd += mix(3., 12., z.y)*exp(-r*r); } // open clusters
  for (int j=0;j<11;j++) crowd += 12.*exp(-sq(distance(d, lonlat(PLACED[j].x, PLACED[j].y))/(PLACED[j].z*.45)));
  float lo = A ? 14. : B ? 2.2 : .012, hi = A ? 700. : B ? 14. : 2.2, p = A ? .055*clamp(crowd, .7, 1.7) : (B ? .015*min(crowd, 1.3) : .40*crowd), al = 1.2;
  if (h.z > p){ o = vec4(0); return; }
  float F = lo*pow(mix(pow(lo/hi, al), 1., g.y), -1./al)*pow(max(p, 1.), 1./al), t = (g.x < .06 ? .08+g.x*2. : g.x < .28 ? .22+(g.x-.06)*.7 : g.x < .80 ? .40+(g.x-.28)*.34 : .60+(g.x-.80)*1.3)*(1.-.40*(1.-exp(-m.y*.7))); o = vec4(q, clamp((log2(F)+8.)/18., 1./255., 1.), t); }`;

/** √-encoding ranges shared by the painter and the shader that reads it */
export const FIELD_MAX = 'vec4(4.,6.,2.,1.5)';
