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

// the birthplaces that matter: lon, lat, radius, blue? — shared by the painter (their gas) and the catalogue (their newborn stars)
export const NURSERIES = /* glsl */`
const vec4 PLACED[11] = vec4[11](vec4(-.115,.044,.046,0.), vec4(-.265,-.052,.034,0.), vec4(-.215,.185,.075,1.), vec4(-.405,.052,.017,0.), vec4(-.52,-.066,.052,0.), vec4(-.66,.030,.014,0.), vec4(-.86,.050,.080,0.), vec4(-1.08,-.07,.030,1.), vec4(-1.32,.03,.026,0.), vec4(.17,-.055,.040,0.), vec4(-.37,-.15,.026,1.));
vec3 lonlat(float lon, float lat){ return normalize(vec3(sin(lon), lat, cos(lon))); }
`;

export const CATALOGUE = /* glsl */`
void main(){ ivec2 px = ivec2(gl_FragCoord.xy); bool A = px.y < ${STAR_GRID.A}, B = !A && px.y < ${STAR_GRID.A + STAR_GRID.B}; float N = A ? SK_A : B ? SK_B : SK_C, row = A ? 0. : B ? SK_A : SK_A+SK_B; if (float(px.x) >= 6.*N){ o = vec4(0); return; }
  float f = floor(float(px.x)/N); vec2 c = vec2(float(px.x)-f*N, float(px.y)-row); vec3 h = vec3(pcg3(uvec3(px, 5)))*U2F, g = vec3(pcg3(uvec3(px, 91)))*U2F; vec3 d = skDir((c+.5)/N, f);
  float crowd = exp2(gn(d*2.1+4.)*2.6+gn(d*5.3)*2.4+gn(d*13.)*1.6);                                   // voids and rivers
  for (int j=0;j<36;j++){ vec3 q = normalize(h3(ivec3(j, 17, 3))), z = h3(ivec3(j, 5, 77))*.5+.5; float r = distance(q, d)/mix(.012, .05, z.x*z.x); crowd += mix(6., 26., z.y)*exp(-r*r); } // open clusters
  for (int j=0;j<11;j++) crowd += 12.*exp(-sq(distance(d, lonlat(PLACED[j].x, PLACED[j].y))/(PLACED[j].z*.45)));
  float lo = A ? 40. : B ? 2.2 : .012, hi = A ? 700. : B ? 40. : 2.2, p = (A ? .046 : B ? .015 : .42)*(A ? min(crowd, 2.) : crowd), al = 1.24;
  if (h.z > p){ o = vec4(0); return; }
  float F = lo*pow(mix(pow(lo/hi, al), 1., g.y), -1./al)*pow(max(p, 1.), 1./al); vec2 q = A ? .3+.4*h.xy : clamp(h.xy, c.x < .5 || c.y < .5 ? .3 : 0., c.x > N-1.5 || c.y > N-1.5 ? .7 : 1.);
  float t = g.x < .16 ? g.x*1.7 : g.x < .80 ? .30+(g.x-.16)*.52 : .64+(g.x-.80)*1.8; o = vec4(q, clamp((log2(F)+8.)/18., 1./255., 1.), t); }`;

// Our galaxy from inside. Frame: +y pole, +z towards the core. Dust in five shells of distance, each with its own scale, so the lanes have depth.
export const GALAXY_PAINT = /* glsl */`
vec4 skyPaint(vec3 q){
  float l = atan(q.x, q.z), b = q.y, al = abs(l); vec3 w0 = vn3(q*2.3+9.);
  // starlight: the bar and its burning heart, thin disc, arm tangents, star clouds, a wide breath of halo
  float mid = b+.018*sin(l*1.7+1.)+.034*w0.x*smoothstep(.1, .9, al), rb = length(vec2(l*.80, b*1.25)); vec3 cw = q*vec3(5.,8.,5.)+w0*.7; cw += .5*vn3(cw*1.4); float cl = ism(cw, 6, .30), cf = gn(q*31.+cl)*.6+gn(q*67.)*.4;
  float hb = mix(.050, .105, exp(-al*al*1.4)), disc = exp(-abs(mid)/hb)*(.04+.23*exp(-al)+.10*exp(-sq((l-1.15)/.22))+.17*exp(-sq((l+.92)/.24))+.10*exp(-sq((l+2.05)/.26))+.05*exp(-sq((l-2.2)/.3)));
  float S = (disc+.050*exp(-length(vec2(b*1.9, l*.55))/.30))*exp2(cl*2.7+cf*1.7) + (.80*exp(-pow(rb/.17, 1.2))+1.9*exp(-rb*rb/.0045))*exp2(cl*1.1+cf*.6); S = S*S/(S+.03);   // the toe keeps space black
  // dust, five shells deep: the near ones are great ragged clouds, the far ones a fine black thread
  float tau = 0., near = 0.; const float FR[5] = float[5](2.1, 4.6, 9.5, 19., 38.), HB[5] = float[5](.30, .150, .072, .034, .017), AM[5] = float[5](1.2, 2.4, 4.2, 5.5, 5.5), CU[5] = float[5](-.17, -.06, .03, .10, .13); const int OC[5] = int[5](8, 7, 7, 6, 5);
  for (int i=0;i<5;i++){ float fi = float(i), e = b + HB[i]*(.42*sin(l*(1.3+fi*.9)+fi*2.4)+.50*w0.y+.22*w0.z) - .006; float pr = exp(-sq(e/HB[i])); if (pr < .015) continue;
    vec3 p = q*FR[i]*vec3(1.,1.3,1.)+fi*13.1; vec3 w1 = vn3(p*.8); p += .70*w1; p += .34*vn3(p*2.3+5.); p += .15*vn3(p*5.1+9.); float n = ism(p, OC[i], .78); float t = AM[i]*pr*pow(saturate(.5+.62*n+CU[i]), 3.8)*(1.-.5*smoothstep(.8, 2.6, al)*step(2.5, fi)); tau += t; if (i < 3) near += t; }
  { vec3 p = vec3(l*7.+b*5., b*2.6-l*1.2, q.z*3.)+w0*1.3; p += .5*vn3(p*2.); tau += 2.2*pow(saturate(.42+.62*ism(p, 7, .95)), 4.)*exp(-sq((b-.17)/.13))*exp(-sq((l+.06)/.40)); }  // streamers rising out of the plane by the core
  { vec3 p = q*13.+w0*2.; p += .45*vn3(p*1.7); p += .2*vn3(p*4.3); tau += .55*pow(saturate(.46+.62*ism(p, 7, .97)), 4.)*exp(-sq(b/.20)); }   // a web of hair-thin filaments over everything
  // nurseries: hydrogen rose, starlight on dust in blue; small, bitten by dust, strung along the lanes
  float ha = 0., bl = 0.;
  for (int j=0;j<40;j++){ vec3 h = h3(ivec3(j, 41, 7)), g = h3(ivec3(j, 3, 19)); bool blue = g.x > .10; float lon = sign(h.x)*pow(abs(h.x), 1.35)*2.8, lat = h.y*abs(h.y)*(blue ? .20 : .075), R = mix(.004, .016, pow(g.y*.5+.5, 2.)); if (j < 11){ vec4 a = PLACED[j]; lon = a.x; lat = a.y; R = a.z; blue = a.w > .5; }
    vec3 c = lonlat(lon, lat), v = (q-c)/R; if (dot(v, v) > 7.) continue; vec3 s = v*1.5+h*20.; v += .55*vn3(v*.8+h*9.); float r2 = dot(v, v); s += .8*vn3(s*1.1); s += .35*vn3(s*3.1); float n = ism(s, 8, .80), m = ism(s*1.5+4., 7, .92), cut = exp(-2.2*exp2(4.2*(m-.06)));
    float k = j < 11 ? 1. : .4+.6*abs(h.z); if (blue) bl += k*(.05*exp(-r2*1.6+n*1.4)+.42*exp(-r2*3.+n*2.8)*cut); else { ha += k*(.07*exp(-r2*1.3+n*1.5)+1.05*exp(-r2*1.7+n*3.)*cut); bl += k*.45*exp(-r2*3.6+m*1.8)*cut; } tau = tau*(1.-.25*exp(-r2*1.4)) + 1.1*exp2(5.*(m-.34))*exp(-r2*.5); }
  return vec4(S, tau, ha*exp(-near*.12), bl*exp(-near*.12)); }`;
/** √-encoding ranges shared by the painter and the shader that reads it */
export const FIELD_MAX = 'vec4(4.,6.,2.,1.5)';
