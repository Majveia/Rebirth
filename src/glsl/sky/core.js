// Sky foundations: shared textures, pixel footprints on the sphere, and stars.
import { G } from '../../core/globals.js';
import * as THREE from 'three';

// Shared by reference like every other global. Registered here because only sky shaders declare them.
G.tSkyMap ||= { value: null };                    // painted deep sky, sharp: cube of fields in the galactic frame (see paint.js)
G.tSkyLow ||= { value: null };                    // the same, tiny, with mips: light probes and very rough water
G.tStars ||= { value: null };                     // star catalogue, one texel per cell
G.tGiant ||= { value: null };                    // a ringed giant (see giant.js)
G.tCirrus ||= { value: null };                   // high ice clouds, one square that repeats (see cirrus.js)
G.tLuna ||= { value: null };                      // the near side of the moon (see luna.js)
G.tAir ||= { value: null };                       // sky-view table of the atmosphere (see air.js)
G.uAir ||= { value: new THREE.Vector4(0, 1, 1, 0) };

/** cells per cube-face side of the three star layers: the few that hurt, the hundreds, the thousands */
export const STAR_GRID = { A: 14, B: 56, C: 180 };

export const SKY_CORE = /* glsl */`
#define SK_A ${STAR_GRID.A}.
#define SK_B ${STAR_GRID.B}.
#define SK_C ${STAR_GRID.C}.
#define SK_REF 3.05e-6
uniform samplerCube tSkyMap, tSkyLow; uniform sampler2D tStars, tAir, tGiant, tCirrus, tLuna; uniform vec4 uAir;
float skReact = 0.;      // how fast this sky pixel moves by itself (meteors): tells TAA to trust history less
float skHG(float c, float g){ float k = 1.+g*g-2.*g*c; return (1.-g*g)/(4.*PI*k*sqrt(k)); }

// direction ↔ cube face with nearly equal-angle coordinates (cells keep one size over the whole sphere)
vec3 skFace(vec3 d){ vec3 a = abs(d); vec2 p; float f;
  if (a.x >= a.y && a.x >= a.z){ p = d.yz/a.x; f = d.x > 0. ? 0. : 1.; } else if (a.y >= a.z){ p = d.xz/a.y; f = d.y > 0. ? 2. : 3.; } else { p = d.xy/a.z; f = d.z > 0. ? 4. : 5.; }
  return vec3(p*(1.2732-.2732*abs(p))*.5+.5, f); }
vec3 skDir(vec2 e, float f){ vec2 s = e*2.-1., p = sign(s)*(1.2732-sqrt(max(1.62104-1.0928*abs(s), 0.)))*1.83016; float g = mod(f, 2.) < .5 ? 1. : -1.;
  return normalize(f < 1.5 ? vec3(g, p) : f < 3.5 ? vec3(p.x, g, p.y) : vec3(p, g)); }

// How the ray turns from pixel to pixel. Works for any ray field: camera, rippled mirror, bent space.
struct SkPix { vec3 jx, jy, m; float sr, px; };   // Jacobian, its inverse metric, solid angle of the pixel, its size in radians
#ifdef SKY_DIRECT
#define SK_CAP 1e4
#else
#define SK_CAP 1.6
#endif
SkPix skPix(vec3 rd){ SkPix k; k.jx = dFdx(rd); k.jy = dFdy(rd); float a = dot(k.jx,k.jx), b = dot(k.jx,k.jy), c = dot(k.jy,k.jy), n = sq(2.*uProjInfo.y*uRes.w);
#ifdef SKY_DIRECT
  float d = max(a*c-b*b, n*n*.04); k.m = vec3(c, -b, a)/d; k.sr = sqrt(d); k.px = sqrt(k.sr);
#else
  // Mirrored in rippled water the ray field is chaotic and derivatives are blocky. A round, constant point sampled by the true ray bends into
  // the same wavering shapes as the real thing and keeps its energy on average; where the mirror shatters it fades instead of sparkling.
  float g = sqrt(max((a+c)*.5/n, 1.)), r = sqrt(n)*1.25; k.jx = normalize(cross(vec3(.31,.93,.17), rd)); k.jy = cross(rd, k.jx); k.m = vec3(1., 0., 1.)/r; k.sr = r*r*(1.+sq(g*.06)); k.px = sqrt(n)*pow(min(g, 40.), .6);
#endif
  return k; }
vec2 skPx(SkPix k, vec3 d){ vec2 q = vec2(dot(k.jx,d), dot(k.jy,d)); return vec2(k.m.x*q.x+k.m.y*q.y, k.m.y*q.x+k.m.z*q.y); } // small offset on the sphere → pixels

// star colour, 2500 K … 30000 K, equal luminance
vec3 skTint(float t){ return t < .25 ? mix(vec3(2.05,.76,.16), vec3(1.42,.93,.50), t*4.) : t < .5 ? mix(vec3(1.42,.93,.50), vec3(1.03,1.,.95), t*4.-1.) : mix(vec3(1.03,1.,.95), vec3(.58,.91,1.80), t*2.-1.); }

// Stars of the catalogue. A star is a fixed amount of light: the finer the pixels, the smaller and fiercer the point.
// The film would print everything above the third magnitude the same white, so light enters it through a softer law: each class keeps its own grey, and only the rare first may blind or grow.
// gain multiplies their light (crowded regions), sc = scintillation
#define SK_POINT 2.3
#define SK_LAW(m) (exp2((m)*.66)*.165)
vec3 skStars(vec3 d, SkPix k, float gain, float sc){
  vec3 F = skFace(d), c = vec3(0); float e = gain*SK_REF/k.sr;
  vec2 g = floor(F.xy*SK_C-.5), q;   // the many: 2×2 cells, no star is ever cut
  for (int i=0;i<4;i++){ q = g+vec2(i&1,i>>1); if (any(lessThan(q, vec2(0)))||any(greaterThanEqual(q, vec2(SK_C)))) continue;
    vec4 s = texelFetch(tStars, ivec2(q.x+F.z*SK_C, SK_A+SK_B+q.y), 0); if (s.z <= 0.) continue; vec2 p = skPx(k, skDir((q+s.xy)/SK_C, F.z)-d); float r2 = dot(p,p); if (r2 > 5.) continue;
    c += mix(vec3(1), skTint(s.w), .12+.46*smoothstep(.18, .62, s.z))*min(SK_LAW(s.z*18.-8.)*e, SK_CAP)*exp(-r2*SK_POINT); }
  // the others stand in the middle of wide cells: one look is enough
  q = floor(F.xy*SK_B); vec4 s = texelFetch(tStars, ivec2(q.x+F.z*SK_B, SK_A+q.y), 0); if (s.z > 0.){ vec2 p = skPx(k, skDir((q+s.xy)/SK_B, F.z)-d); c += mix(vec3(1), skTint(s.w), .12+.46*smoothstep(.18, .62, s.z))*min(SK_LAW(s.z*18.-8.)*e, SK_CAP)*(1.+sc*sin(uTime*(4.+s.x*9.)+s.y*40.))*exp(-dot(p,p)*SK_POINT); }
  q = floor(F.xy*SK_A); vec2 f = F.xy*SK_A-q; s = texelFetch(tStars, ivec2(q.x+F.z*SK_A, q.y), 0);
  if (s.z > 0.){ vec2 p = skPx(k, skDir((q+s.xy)/SK_A, F.z)-d); float flux = exp2(s.z*18.-8.), r2 = dot(p,p), r = sqrt(r2), u = .0022*sqrt(flux/70.)/k.px, shine = 1.+sc*sin(uTime*(5.+s.x*7.)+s.y*40.), b = min(flux*e, SK_CAP)*shine*smoothstep(25., 90., flux); vec2 m = min(f, 1.-f); float win = smoothstep(0., .22, min(m.x, m.y))*min(1., SK_CAP*.2);
    vec3 col = mix(vec3(1), skTint(s.w), .72); c += mix(col, vec3(1), .35)*min(SK_LAW(s.z*18.-8.)*e, SK_CAP)*shine*exp(-r2*SK_POINT); if (b > 0.) c += col*b*win*.0075/(1.+pow(r/(.55+.35*u), 2.7));
    // only the few brightest pull a cross through the lens: hair-thin, a little askew, one arm longer, redder towards the tips
    float big = smoothstep(36., 110., flux); if (big > 0.){ vec2 a = vec2(p.x*.978+p.y*.208, p.y*.978-p.x*.208); vec3 v = vec3(1.12,1.,.88)*u; c += col*b*win*big*.0085*(exp(-a.x*a.x*2.8)/(1.+a.y*a.y/(1.1*v*v))*smoothstep(9.*u, 2.*u, abs(a.y)) + .8*exp(-a.y*a.y*2.8)/(1.+a.x*a.x/(.56*v*v))*smoothstep(6.5*u, 1.5*u, abs(a.x))); } }
  return c; }
float skTwinkle(float y){ return .03+.24*exp(-abs(y)*9.); }
// what the light of the sky itself leaves of the stars in it
float skDrown(vec3 c){ return exp(-lum(c)*18.); }
/** crisp stars, clustered by nature. dens 1 = clear night */
vec3 stars(vec3 rd, float dens){ vec3 q = rd*mat3(.36,.48,-.8, -.8,.6,0., .48,.64,.6); return skStars(q, skPix(q), dens, skTwinkle(rd.y)); }
// what the air leaves of starlight at height y, against straight up: the last ten degrees sink into red
vec3 skAirmass(float y){ return exp(-vec3(.08,.14,.28)*(1./(max(y, 0.)+.03)-.971)); }
// the night air is never quite black: a breath of its own light, thicker towards the horizon, in slow bands
vec3 skAirglow(vec3 rd){ float y = abs(rd.y); vec2 p = rd.xz/(y+.22); float n = .5+.28*sin(p.y*3.1+1.6*sin(p.x*.9+uTime*.002))+.22*sin(p.y*5.3-p.x*1.3+uTime*.003); return vec3(.00150,.00215,.00260)*(.60+.125/(y+.11))*(.72+.56*n); }
float sunDisc(vec3 rd, vec3 d, float cosR){ return smoothstep(cosR, cosR+(1.-cosR)*.18, dot(rd,d)); }

// Light that arrives as countless stars too faint to name: points whose mean is 1, at any resolution or zoom.
vec3 skGrain(vec3 q, SkPix k){ float px = 2.*uProjInfo.y*uRes.w, lv = log2(PI*.5/(2.2*px)), L = floor(lv), fr = lv-L; vec3 F = skFace(q), s = vec3(0);
  for (int o_=0;o_<2;o_++){ float N = exp2(L-float(o_)), w = o_==0 ? fr : 1.-fr; vec2 u = F.xy*N, g = floor(u-.5); float gain = w*sq(PI*.5/N)/k.sr*.70;
    for (int i=0;i<4;i++){ vec2 c = g+vec2(i&1,i>>1); vec3 h = vec3(pcg3(uvec3(ivec3(c, int(F.z)*31+int(N)))))*U2F; if (any(lessThan(c, vec2(0)))||any(greaterThanEqual(c, vec2(N)))) continue;
      vec2 p = skPx(k, skDir((c+h.xy)/N, F.z)-q); s += gain*.1496*pow(h.z+.006, -1.1)*exp(-dot(p,p)*2.2)*mix(vec3(1.22,.97,.70), vec3(.80,1.,1.22), fract(h.z*57.)); } }
  return s; }
`;
