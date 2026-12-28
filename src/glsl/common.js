// Shared GLSL. Everything here is prefixed to every shader made by surface.js / fsq.js / fx.js.
import { MAX_WAVES } from '../core/globals.js';

export const PRECISION = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
precision highp samplerCube; precision highp sampler2DArray;
`;

export const COMMON = /* glsl */`
#define PI 3.14159265359
#define TAU 6.28318530718
#define GOLDEN 1.61803398875
#define saturate(x) clamp(x, 0., 1.)
float sq(float x){ return x*x; }
float pow5(float x){ float y = x*x; return y*y*x; }
float max3(vec3 v){ return max(v.x, max(v.y, v.z)); }
float min3(vec3 v){ return min(v.x, min(v.y, v.z)); }
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
mat2 rot2(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float remap(float x, float a, float b, float c, float d){ return c + (d-c)*clamp((x-a)/(b-a), 0., 1.); }
float smin(float a, float b, float k){ float h = max(k-abs(a-b), 0.)/k; return min(a,b) - h*h*k*.25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }

// ---- hashing: integer PCG, identical on every GPU, no sin() artefacts
uvec2 pcg2(uvec2 v){ v = v*1664525u + 1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; return v; }
uvec3 pcg3(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
#define U2F (1./4294967295.)
float hash11(float p){ return float(pcg2(uvec2(uint(int(floor(p))), 7u)).x)*U2F; }
float hash12(vec2 p){ return float(pcg2(uvec2(ivec2(floor(p)))).x)*U2F; }
vec2  hash22(vec2 p){ return vec2(pcg2(uvec2(ivec2(floor(p)))))*U2F; }
vec3  hash32(vec2 p){ return vec3(pcg3(uvec3(ivec3(floor(p), 11))))*U2F; }
float hash13(vec3 p){ return float(pcg3(uvec3(ivec3(floor(p)))).x)*U2F; }
vec3  hash33(vec3 p){ return vec3(pcg3(uvec3(ivec3(floor(p)))))*U2F; }

// ---- noise
float vnoise(vec2 x){ vec2 i = floor(x), f = x-i; f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float vnoise(vec3 x){ vec3 i = floor(x), f = x-i; f = f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z); }
// gradient noise with analytic derivative: x = value (-1..1), yz = d/dx
vec3 gnoised(vec2 x){ vec2 i = floor(x), f = x-i; vec2 u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
  vec2 ga = hash22(i)*2.-1., gb = hash22(i+vec2(1,0))*2.-1., gc = hash22(i+vec2(0,1))*2.-1., gd = hash22(i+vec2(1,1))*2.-1.;
  float va = dot(ga,f), vb = dot(gb,f-vec2(1,0)), vc = dot(gc,f-vec2(0,1)), vd = dot(gd,f-vec2(1,1));
  return vec3(va + u.x*(vb-va) + u.y*(vc-va) + u.x*u.y*(va-vb-vc+vd),
    ga + u.x*(gb-ga) + u.y*(gc-ga) + u.x*u.y*(ga-gb-gc+gd) + du*(u.yx*(va-vb-vc+vd) + vec2(vb,vc) - va)); }
float gnoise(vec2 x){ return gnoised(x).x; }
// periodic versions: per = integer period in cells
vec3 gnoisedP(vec2 x, float per){ vec2 i = floor(x), f = x-i; vec2 u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
  vec2 i0 = mod(i, per), i1 = mod(i+1., per);
  vec2 ga = hash22(i0)*2.-1., gb = hash22(vec2(i1.x,i0.y))*2.-1., gc = hash22(vec2(i0.x,i1.y))*2.-1., gd = hash22(i1)*2.-1.;
  float va = dot(ga,f), vb = dot(gb,f-vec2(1,0)), vc = dot(gc,f-vec2(0,1)), vd = dot(gd,f-vec2(1,1));
  return vec3(va + u.x*(vb-va) + u.y*(vc-va) + u.x*u.y*(va-vb-vc+vd),
    ga + u.x*(gb-ga) + u.y*(gc-ga) + u.x*u.y*(ga-gb-gc+gd) + du*(u.yx*(va-vb-vc+vd) + vec2(vb,vc) - va)); }
float fbm(vec2 p, int oct){ float a = .5, s = 0.; for (int i = 0; i < oct; i++){ s += a*gnoise(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
float fbm(vec3 p, int oct){ float a = .5, s = 0.; for (int i = 0; i < oct; i++){ s += a*(vnoise(p)*2.-1.); p = p*2.03 + 17.1; a *= .5; } return s; }
// Worley: x = F1, y = F2, z = cell id hash
vec3 worley(vec2 x){ vec2 n = floor(x), f = x-n; float a = 8., b = 8., id = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(i,j); vec2 h = hash22(n+g); vec2 r = g + h - f; float d = dot(r,r);
    if (d < a){ b = a; a = d; id = hash12(n+g+37.); } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
// exact distance to Voronoi cell borders (kintsugi cracks). x = border distance, y = cell hash
vec2 voroEdge(vec2 x){ vec2 n = floor(x), f = x-n, mg = vec2(0), mr = vec2(0); float md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(i,j); vec2 r = g + hash22(n+g) - f; float d = dot(r,r); if (d < md){ md = d; mr = r; mg = g; } }
  md = 8.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){ vec2 g = mg + vec2(i,j); vec2 r = g + hash22(n+g) - f; if (dot(mr-r,mr-r) > 1e-5) md = min(md, dot(.5*(mr+r), normalize(r-mr))); }
  return vec2(md, hash12(n+mg+91.)); }

// ---- sampling
float ign(vec2 px){ return fract(52.9829189*fract(dot(px, vec2(.06711056, .00583715)))); }
vec4 blue(ivec2 px){ return texelFetch(tBlue, px & 63, 0); }
vec4 blueT(ivec2 px){ return fract(blue(px) + vec4(.75487766, .56984029, .61803399, .32471796)*mod(uFrame, 64.)); } // animated (R2)
vec2 vogel(int i, int n, float phi){ float r = sqrt((float(i)+.5)/float(n)); float t = float(i)*2.39996323 + phi; return r*vec2(cos(t), sin(t)); }
mat3 basis(vec3 n){ float s = n.z >= 0. ? 1. : -1.; float a = -1./(s+n.z), b = n.x*n.y*a; return mat3(vec3(1.+s*n.x*n.x*a, s*b, -s*n.x), vec3(b, s+n.y*n.y*a, -n.y), n); }
vec3 cosHemi(vec2 u, vec3 n){ float r = sqrt(u.x), t = TAU*u.y; return normalize(basis(n)*vec3(r*cos(t), r*sin(t), sqrt(max(0., 1.-u.x)))); }

// ---- octahedral normals
vec2 octE(vec3 n){ n /= (abs(n.x)+abs(n.y)+abs(n.z)); vec2 e = n.z >= 0. ? n.xy : (1.-abs(n.yx))*vec2(n.x>=0.?1.:-1., n.y>=0.?1.:-1.); return e; }
vec3 octD(vec2 e){ vec3 n = vec3(e, 1.-abs(e.x)-abs(e.y)); float t = max(-n.z, 0.); n.x += n.x>=0. ? -t : t; n.y += n.y>=0. ? -t : t; return normalize(n); }

// ---- positions
float linZ(vec2 uv){ return textureLod(tDepth, uv, 0.).x; }
// world position from uv (0..1, including the jitter of the current frame) and linear view depth
vec3 worldFrom(vec2 uv, float z){ vec2 ndc = (uv-uJitter)*2.-1.; return uCam + z*(uCamFwd + uCamRight*ndc.x*uProjInfo.x + uCamUp*ndc.y*uProjInfo.y); }
vec3 viewRay(vec2 uv){ vec2 ndc = (uv-uJitter)*2.-1.; return normalize(uCamFwd + uCamRight*ndc.x*uProjInfo.x + uCamUp*ndc.y*uProjInfo.y); }

// linear depth of the first thing hit, water sheet included
float linZW(vec2 uv){ float z = linZ(uv); if (uWaterY > -9e3){ vec3 rd = viewRay(uv); float t = (uWaterY-uCam.y)/(abs(rd.y) < 1e-5 ? 1e-5 : rd.y); if (t > 0.) z = min(z, t*dot(rd, uCamFwd)); } return z; }

// ---- colour
vec3 hsv(float h, float s, float v){ vec3 k = abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.)-1.; return v*mix(vec3(1), saturate(k), s); }
vec3 pal(float t, vec3 a, vec3 b, vec3 c, vec3 d){ return a + b*cos(TAU*(c*t+d)); }
// blackbody-ish: temperature in Kelvin → linear rgb, luminance-normalised
vec3 kelvin(float T){ T = clamp(T, 1000., 40000.)/100.; vec3 c;
  c.r = T <= 66. ? 1. : saturate(1.292936*pow(T-60., -.1332047592));
  c.g = T <= 66. ? saturate(.3900815788*log(T)-.6318414438) : saturate(1.1298908609*pow(T-60., -.0755148492));
  c.b = T >= 66. ? 1. : (T <= 19. ? 0. : saturate(.5432067891*log(T-10.)-1.1962540891));
  c = c*c*(c*.305306011+.682171111)+c*.012522878; return c/max(lum(c), 1e-3); }
// thin film interference: cosTheta, film thickness in nm → spectral tint (0..1-ish)
vec3 thinFilm(float ct, float nm){ float ior = 1.45; float st2 = (1.-ct*ct)/(ior*ior); float d = 2.*ior*nm*sqrt(max(0., 1.-st2)); return .5+.5*cos(TAU*d/vec3(650., 540., 450.)+PI); }

// ---- the wave of rebirth -------------------------------------------------------------------
float waveEdge(vec3 p){ return sin(p.x*.071+sin(p.z*.043)*2.1)*3. + sin(p.z*.093-p.x*.031)*2.6 + sin((p.x+p.z)*.31)*.7; }
// 0 = asleep, 1 = reborn, at world position p
float lifeAt(vec3 p){ float l = uLifeBase; float e = waveEdge(p);
  for (int i = 0; i < ${MAX_WAVES}; i++){ vec4 w = uWaves[i]; if (w.w > 0.){ float d = distance(p.xz, w.xz) + e; l = max(l, smoothstep(0., 1., (w.w-d)/(5.+min(w.w, 400.)*.07))); } }
  l = max(l, uLifeOverride); if (uDrain.w < 1. && uLifeOverride <= 0.) l *= mix(uDrain.w, 1., smoothstep(-1., 1., (uDrain.z-distance(p.xz, uDrain.xy)-e)/(10.+uDrain.z*.07))); return l; }
// what something has taken of that light again (1: nothing). lifeAt/drainAt is how awake a thing is, whether or not it is lit
float drainAt(vec3 p){ return uDrain.w < 1. && uLifeOverride <= 0. ? mix(uDrain.w, 1., smoothstep(-1., 1., (uDrain.z-distance(p.xz, uDrain.xy)-waveEdge(p))/(10.+uDrain.z*.07))) : 1.; }
// 1 exactly on a travelling front (multiply by uWaveGlow)
float frontAt(vec3 p){ float f = 0.; float e = waveEdge(p);
  for (int i = 0; i < ${MAX_WAVES}; i++){ vec4 w = uWaves[i]; if (w.w > 0.){ float d = w.w - (distance(p.xz, w.xz) + e); float k = 1.6+min(w.w, 400.)*.012; f = max(f, d > 0. ? exp(-d/(k*4.)) : exp(d/k)); } }
  return f; }
// ring of light sent out by the Pilgrim's call
float callAt(vec3 p){ if (uCall.w < 0.) return 0.; float r = uCall.w*34.; float d = distance(p, uCall.xyz) - r; return exp(-d*d*.9)*exp(-uCall.w*1.1); }

// ---- terrain helpers (world tiles endlessly: a torus)
vec3 landTap(vec2 uv){ vec4 t = textureLod(tHeight, uv, 0.); return vec3(t.x+t.w, t.yz); } // height, dh/dx, dh/dz
vec3 terrainS(vec2 xz){ return landTap(xz*uTerrain.y+.5); }
float terrainH(vec2 xz){ return terrainS(xz).x; }
// shadow of the land itself: 1 lit, 0 shadowed. works for any point at any altitude
float terrainSun(vec3 p){ if (uTerrain.z < .5) return 1.; vec2 s = textureLod(tTerrainSun, p.xz*uTerrain.y+.5, 0.).xy; return smoothstep(-s.y, s.y, p.y - s.x + s.y*.4); }
`;

export const SH_EVAL = /* glsl */`
// irradiance / PI from 9 SH coefficients stored in a 9x1 texture
vec3 shIrr(vec3 n){
  vec3 c0 = texelFetch(tSH, ivec2(0,0), 0).rgb, c1 = texelFetch(tSH, ivec2(1,0), 0).rgb, c2 = texelFetch(tSH, ivec2(2,0), 0).rgb,
       c3 = texelFetch(tSH, ivec2(3,0), 0).rgb, c4 = texelFetch(tSH, ivec2(4,0), 0).rgb, c5 = texelFetch(tSH, ivec2(5,0), 0).rgb,
       c6 = texelFetch(tSH, ivec2(6,0), 0).rgb, c7 = texelFetch(tSH, ivec2(7,0), 0).rgb, c8 = texelFetch(tSH, ivec2(8,0), 0).rgb;
  vec3 r = c0*.282095 + (2./3.)*(c1*.488603*n.y + c2*.488603*n.z + c3*.488603*n.x)
    + .25*(c4*1.092548*n.x*n.y + c5*1.092548*n.y*n.z + c6*.315392*(3.*n.z*n.z-1.) + c7*1.092548*n.x*n.z + c8*.546274*(n.x*n.x-n.y*n.y));
  return max(r, vec3(0)); }
`;

// Aerial perspective: height fog whose colour comes from the sky itself, so land dissolves into light.
export const FOG = /* glsl */`
float clearAir(vec3 a, vec3 d, float L){ if (uClearA.w <= 0.) return 0.; vec3 r = d/max(L, 1e-4); r += vec3(lessThan(abs(r), vec3(1e-5)))*2e-5; vec3 u = (uClearA.xyz-a)/r, v = (uClearB.xyz-a)/r, n = min(u, v), f = max(u, v); return max(min(min(f.x, f.y), min(f.z, L))-max(max(n.x, n.y), max(n.z, 0.)), 0.)*uClearA.w; }
float fogAmount(vec3 ro, vec3 p){
  vec3 d = p-ro; float L = length(d); L -= clearAir(ro, d, L); float b = max(uFog.y, 1e-5);
  float h0 = max(ro.y-uFog.z, -40.), h1 = max(p.y-uFog.z, -40.); float dh = h1-h0;
  float integ = abs(dh) > .01 ? (exp(-h0*b)-exp(-h1*b))/(b*dh) : exp(-h0*b);
  return uFog.w*(1.-exp(-uFog.x*L*max(integ, 0.))); }
float hg(float c, float g){ float k = 1.+g*g-2.*g*c; return (1.-g*g)/(4.*PI*k*sqrt(k)); }
vec3 fogRadiance(vec3 rd){ vec3 d = normalize(vec3(rd.x, max(rd.y, .015), rd.z));
  vec3 c = textureLod(tEnv, d, 3.5).rgb*uFogColor;
  return c + uSunColor*uFogSun.rgb*hg(dot(rd, uSunDir), uFogSun.w)*.35; }
vec3 applyFog(vec3 col, vec3 ro, vec3 p){ float a = fogAmount(ro, p); return mix(col, fogRadiance(normalize(p-ro)), a); }
`;

export const BRDF = /* glsl */`
float D_GGX(float nh, float a){ float a2 = a*a; float d = nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float V_Smith(float nv, float nl, float a){ float a2 = a*a; return .5/(nl*sqrt(nv*nv*(1.-a2)+a2) + nv*sqrt(nl*nl*(1.-a2)+a2) + 1e-5); }
vec3 F_Schlick(vec3 f0, float u){ return f0 + (max(vec3(1.), f0*0.+1.)-f0)*pow5(1.-u); }
float D_Charlie(float nh, float r){ float inv = 1./max(r, .07); float s2 = max(1.-nh*nh, .0078); return (2.+inv)*pow(s2, inv*.5)/TAU; }
// split-sum environment BRDF (Karis / Lazarov fit)
vec2 envBRDF(float nv, float r){ vec4 c0 = vec4(-1., -.0275, -.572, .022), c1 = vec4(1., .0425, 1.04, -.04); vec4 q = r*c0+c1; float a = min(q.x*q.x, exp2(-9.28*nv))*q.x+q.y; return vec2(-1.04, 1.04)*a+q.zw; }
`;

// Shading models (written to G-buffer D.w)
export const MODELS = { LIT: 0, FOLIAGE: 1, CLOTH: 2, SAND: 3, CLEARCOAT: 4, SSS: 5, UNLIT: 6 };
export const MODEL_DEFS = Object.entries(MODELS).map(([k, v]) => `#define M_${k} ${v}.`).join('\n') + '\n';
