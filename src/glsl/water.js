// Shader text of the water family: what every sheet shares, black glass, living water.
import { PRECISION, COMMON, SH_EVAL, FOG, BRDF } from './common.js';
import { G_DECL } from '../core/globals.js';
import { RIPPLE_GLSL, SOFT } from '../world/ripples.js';
import { SHADOW_GLSL } from '../passes/shadows.js';

/** the realm's sky, asked for in the light of the reborn world and at any footprint (rRes.zw = size of the "pixel" that looks at it) */
const SKY = glsl => /* glsl */`
uniform vec3 uSunDirM, uSunColorM; uniform float uMirrorLife; vec4 rRes;
#define uRes rRes
#define uSunDir uSunDirM
#define uSunColor uSunColorM
${glsl}
#undef uRes
#undef uSunDir
#undef uSunColor
`;

/** waves that need no simulation: the call, and the fronts of rebirth */
export const WAVES_GLSL = /* glsl */`
#define SOFT ${SOFT}
// a line w metres wide that never gets thinner than a pixel, only dimmer. aa = metres per pixel across it
float thin(float x, float w, float aa){ float k = max(w, aa*.8); return exp(-sq(x/k))*w/k; }
// slope of a ring that has travelled: sharp in front, finer and finer behind. x = metres ahead of the front; y = how strongly it curves, without the beat
vec2 ring(float x, float size, float foot){ float s = x/size; if (s > 1.4 || s < -9.) return vec2(0); float f = (3.-s*.42)/size; return vec2(cos(s*(3.-s*.21)), f)*(s > 0. ? exp(-s*s*5.) : exp(s*.5))*exp(-sq(foot*f*.42)); }
// a pixel is not round: near the horizon it reaches many times farther along the view than across it. wLook = direction of the view on the sheet, metres per pixel along it and across it (0: a round one of aa metres). e = which way a line is thin
vec4 wLook = vec4(0); float wide(vec2 e, float aa){ if (wLook.z <= 0.) return aa; float c = sq(dot(e, wLook.xy)); return sqrt(c*sq(wLook.z)+(1.-c)*sq(wLook.w)); }
uniform vec4 uTrail[10]; uniform int uTrailN;    // the Pilgrim's path over the water: x, z, seconds ago, strength (below zero he runs and does not surf: foam, but no wake)
float wEdge, wTrough, wChurn;                    // what rings() finds besides slope: light on an edge, the dark right behind it, foam
float shade(float x, float w, float aa){ w = max(w, aa*2.); return exp(-sq((x+w*1.4)/w)); }
uniform vec4 uShore[4]; uniform vec2 uShoreK[4]; // the nearest waterlines, as ellipses: centre, long axis / half its length · 1 / half the width, strength
// a V that opens behind the heel: two clean arms with one lit edge and a dark trough behind it, and between them slow cross waves that travel along with him, so what they mirror stands still
void wake(vec3 P, float foot, float aa, inout vec4 r){ if (distance(P.xz, uTrail[0].xy) > 70.) return; float best = 1e9, lag = 0., k = 0., arc = 0., sum = 0., inv = 0.; vec2 n = vec2(0), dir = vec2(0, 1);
  for (int i=1;i<uTrailN;i++){ vec4 A = uTrail[i-1], B = uTrail[i]; vec2 ab = B.xy-A.xy, ap = P.xz-A.xy; float L = length(ab); if (L < .02) continue; float u = saturate(dot(ap, ab)/(L*L)); vec2 q = ap-ab*u; float d = dot(q, q); if (d < best){ best = d; n = q; lag = mix(A.z, B.z, u); k = mix(A.w, B.w, u); arc = sum+L*u; dir = ab/L; inv = (B.z-A.z)/L; } sum += L; }
  float run = abs(k); k = max(k, 0.); if (run < .01) return; float d = sqrt(best); wChurn += run*exp(-sq(d/(.09+.42*lag))-lag*(k > 0. ? 9. : 5.)); if (k < .01) return; float x = d-.2-6.5*lag, live = k*k*exp(-lag*3.); vec2 e = normalize(n/max(d, 1e-3)-6.5*inv*dir), a = ring(x, .30, foot)*.13*k; r.xyw += vec3(e*a.x, a.y); aa = wide(e, aa)*1.7; wEdge += (thin(x, .020, aa)*1.7+thin(x+.46, .011, aa)*.6)*live; wTrough += (shade(x, .07, aa)+.5*shade(x+.46, .05, aa))*live;
  float w = smoothstep(.1, 1.1, -x)*k*exp(-lag*2.)*exp(-sq(foot*1.7)), c = TAU*arc/1.9+.8*sin(uTime*2.1-arc*.7); r.xyw += vec3(dir*cos(c)*.026*w, .086*w); }
// rings a hand wide that run out from whatever stands in the water, half a metre per second, a few at a time
void shores(vec3 P, float foot, inout vec4 r){ for (int i=0;i<4;i++){ vec4 S = uShore[i]; vec2 K = uShoreK[i]; if (K.y <= 0.) return; float il = length(S.zw); vec2 D = P.xz-S.xy, X = S.zw/il, Z = vec2(-X.y, X.x), p = vec2(dot(D, X)*il, dot(D, Z)*K.x); float ro = max(length(p), 1e-3); vec2 g = (X*p.x*il+Z*p.y*K.x)/ro; float gl = length(g), x = (ro-1.)/gl; if (x < -1. || x > 8.) continue;
  float f = x-.5*uTime, beat = .5+.5*sin(f*1.55+dot(P.xz, vec2(.21, .33))), A = .03*K.y*beat*beat*smoothstep(-1., .1, x)*exp(-max(x, 0.)*.4)*exp(-sq(foot*7.)); r.xyw += vec3(g/gl*cos(f*17.)*A, A*17.); } }
// xy = slope, z = light on the lines, w = curvature
vec4 rings(vec3 P, float foot, float aa0){ vec4 r = vec4(0); wEdge = wTrough = wChurn = 0.;
  if (uCall.w >= 0.){ // far out it is seen from the side: there it would be a brown line across the whole picture
    vec2 q = P.xz-uCall.xz; float L = max(length(q), .05), x = L-uCall.w*34., k = exp(-uCall.w*.75); vec2 a = ring(x, .42, foot)*.16*k; r.xyw += vec3(q/L*a.x, a.y); float aa = wide(q/L, aa0); r.z += (thin(x, .035, aa)*7. + thin(x+1.1, .018, aa)*3. + thin(x+2., .012, aa)*1.6 + exp(-abs(x)*1.7)*.05)*k*(wLook.z > 0. ? smoothstep(.045, .13, wLook.w/wLook.z) : 1.); wTrough += shade(x, .10, aa)*k; }
  if (uWaveGlow > .002){ float e = waveEdge(P); for (int i=0;i<8;i++){ vec4 w = uWaves[i]; if (w.w > 0.){ vec2 q = P.xz-w.xz; float L = max(length(q), .05), x = L+e-w.w, s = 1.+min(w.w, 500.)*.004; vec2 a = ring(x, 1.1*s, foot)*.26*uWaveGlow; r.xyw += vec3(q/L*a.x, a.y); float aa = wide(q/L, aa0); r.z += (thin(x, .07*s, aa)*9. + thin(x+2.3*s, .03, aa)*3. + thin(x+4.1*s, .02, aa)*1.4 + (x < 0. ? exp(x/(5.*s)) : exp(-x*1.4))*.14)*uWaveGlow; wTrough += .7*shade(x, .2*s, aa)*uWaveGlow; } } }
  if (uTrailN > 0) wake(P, foot, aa0, r); if (foot < .3 && uShoreK[0].y > 0.) shores(P, foot, r); return r; }
// A slow ring is a lens laid on the picture: a crest, and two fainter ones behind it. It pushes by pixels, not by slopes, and never by more than a small part of its own wave on the screen: a golden line bends through it and stays one line.
uniform vec4 uSoft[SOFT], uSoftK[SOFT]; uniform int uSoftN; // centre, radius now and a frame ago · from crest to crest (m), push (pixels of a screen 1600 wide), light on the crests, a number of its own
vec2 wStep, wOut; float wNear, wSeed; // how far the brightest crest here has travelled since the last frame (m), and which way it runs · the light of a crest two pixels away · a number of its own
// vd = the way we look on the sheet, mx, my = metres per pixel across it and along it. xy = push in pixels, right and up · z = light of crests one pixel wide · w = the dark between them
vec4 softRings(vec2 p, bool past, vec2 vd, float mx, float my){ vec4 r = vec4(0); float k = uRes.x/1600.; if (!past) wNear = 0.;
  for (int i=0;i<uSoftN;i++){ vec4 S = uSoft[i], K = uSoftK[i]; vec2 D = p-S.xy; float L = length(D)+1e-4, x = L-(past ? S.w : S.z); if (x > K.x || x < -K.x*4.) continue; vec2 e = D/L, n = vec2(dot(e, vec2(-vd.y, vd.x))*mx, dot(e, vd)*my); float m = length(n)+1e-6, q = TAU/K.x, A = K.y*k;
    float env = (x > 0. ? exp(-sq(x/(K.x*.36))) : exp(x/(K.x*1.1)))*smoothstep(0., K.x*.8, L)*smoothstep(5., 12., K.x/m); r.xy += n/m*sin(x*q)*env*A/(1.+1.7*A*m*q); if (past) continue;
    float u = (x-K.x*min(round(x/K.x), 0.))/m, c = exp(-sq(u/.8))*env*K.z; if (c > r.z){ wStep = e*(S.z-S.w); wOut = e; wSeed = K.w; r.z = c; } if (abs(u) < 2.2) wNear = max(wNear, env*K.z); r.w += (.5-.5*cos(x*q))*env*K.z; }
  return r; }
vec3 lensRing(vec4 r, float T){ return vec3(r.xy, r.w)/(1.+4.5*r.w*T); } // like lens()
vec2 bendRing(vec4 r, float T){ return lensRing(r, T).xy; }
`;

/** the bank as the land is meant, not as its triangles have it: the same height map, read smoothly, and the same detail. A waterline drawn from this is a clean curve down to the pixel */
export const BANK = detail => /* glsl */`
vec3 landS(vec2 xz){ float n = float(textureSize(tHeight, 0).x); vec2 p = (xz*uTerrain.y+.5)*n-.5, i = floor(p), f = p-i, w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = (4.-6.*f*f+3.*f*f*f)/6., w3 = f*f*f/6., w2 = 1.-w0-w1-w3, g0 = w0+w1, g1 = w2+w3, a = (i-.5+w1/g0)/n, b = (i+1.5+w3/g1)/n;
  return g0.y*(g0.x*landTap(a)+g1.x*landTap(vec2(b.x, a.y)))+g1.y*(g0.x*landTap(vec2(a.x, b.y))+g1.x*landTap(b)); }
${detail || 'float landDetail(vec2 p, vec3 n, float dist){ return 0.; }'}
// metres above the water. The finest bumps are averaged away: they would only fray the line
float bankAt(vec2 p){ vec3 t = landS(p), n = normalize(vec3(-t.y, 1., -t.z)); float d = distance(p, uCam.xz); return t.x+(landDetail(p+vec2(.15, .02), n, d)+landDetail(p+vec2(-.09, .12), n, d)+landDetail(p-vec2(.06, .14), n, d))/3.-uWaterY; }
// pixels from the waterline, where the ray rd meets the sheet: above zero over land. y = metres of height per pixel
vec2 bankLine(vec3 rd){ float h = bankAt(uCam.xz+rd.xz*min((uCam.y-uWaterY)/max(-rd.y, 2e-4), 4e3)), g = length(vec2(dFdx(h), dFdy(h)))+1e-6; return vec2(h/g, g); }
bool isBank(vec3 P){ float h = P.y-uWaterY; return abs(h) < .6 && abs(bankAt(P.xz)-h) < .14; } // is this point the ground itself, or something that stands on it?
`;

/** the sheet is a full-screen triangle that intersects the plane itself: no cracks, no far edge, and the eye may pass through it */
export const SHEET_VS = /* glsl */`${PRECISION}
in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }`;

const HEAD = extra => /* glsl */`${PRECISION}${G_DECL}${COMMON}${SH_EVAL}${FOG}${BRDF}${RIPPLE_GLSL}${WAVES_GLSL}
layout(location=0) out vec4 o; layout(location=1) out vec4 oVel; layout(location=2) out vec4 oLin;
uniform sampler2D tMirror, tMirrorV, tNear, tScene; uniform samplerCube tEnvM; uniform vec4 uAbsorb, uPad; uniform vec3 uDeep, uShallow; uniform float uGain, uOpen, uMem, uSettled;
${extra || 'vec3 waterExtra(vec3 P, vec3 N, vec3 V, float dist, float F){ return vec3(0); }'}
// colour, how little the past can be trusted, screen motion, depth along the view
void put(vec3 c, float react, vec2 vel, float z, float model){ float n = uProjInfo.z, f = uProjInfo.w; o = vec4(max(c, vec3(0)), react); oVel = vec4(vel, 0., model); oLin = vec4(z); gl_FragDepth = z > 9e4 ? 1. : min((f-n*f/z)/(f-n), .9999999); }
void put(vec3 c, float react, vec2 vel, float z){ put(c, react, vel, z, 6.); } // 6: the mirror sea
vec3 memory(vec3 d, float lod){ return textureLod(tEnvM, d, lod).rgb*uMem; }  // blurred light of the remembered sky
vec3 veilColor(vec3 rd){ return memory(normalize(vec3(rd.x, .10, rd.z)), 2.6)*uFogColor; }

// ---- solids in the mirror. The reflected ray is followed to the distance the mirror pass stored, so contact stays glued and far things swing fully
vec2 pad(vec2 uv){ return uv*uPad.xy+uPad.zw; } // the mirror pictures are a little wider than the screen
vec2 padM(vec2 uv){ return pad(uv-uJitter*uSettled); }           // the solids in them have settled: free of this frame's jitter, except on the low tier
vec2 mirrorUV(vec3 Q){ vec4 c = uVPJ*vec4(Q.x, 2.*uWaterY-Q.y, Q.z, 1.); return padM(c.xy/max(c.w, 1e-3)*.5+.5); }
vec2 inside(vec2 q){ vec2 e = .5/vec2(textureSize(tMirror, 0)); return clamp(q, e, 1.-e); } // nothing is looked for outside what was drawn
vec4 unfold(vec4 m){ m = clamp(m, 0., 1.); return vec4(m.rgb/max(1.-max3(m.rgb), .016), m.a); } // light is kept there as c/(1+max c)
vec4 softAt(vec2 q){ return unfold(textureLod(tMirror, inside(q), 0.)); }
#ifdef LOW
#define solidAt softAt
#define SEEN (lum(uSunColorM) > .6 ? .4 : 1.) /* by day the cheap sky, without its planets */
const int NEAREST_OF = 1;
#else
#define SEEN 1.
const int NEAREST_OF = 5;
// Catmull-Rom in five taps: a line stays as thin as it was drawn, wherever a wave carries it
vec4 solidAt(vec2 q){ vec2 n = vec2(textureSize(tMirror, 0)), p = inside(q)*n, b = floor(p-.5)+.5, f = p-b, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w = w1+w2, m = (b+w2/w)/n, a = (b-1.)/n, c = (b+2.)/n; vec4 k = vec4(w.x*w0.y, w0.x*w.y, w3.x*w.y, w.x*w3.y); float k0 = w.x*w.y;
  return unfold((textureLod(tMirror, m, 0.)*k0+textureLod(tMirror, vec2(m.x, a.y), 0.)*k.x+textureLod(tMirror, vec2(a.x, m.y), 0.)*k.y+textureLod(tMirror, vec2(c.x, m.y), 0.)*k.z+textureLod(tMirror, vec2(m.x, c.y), 0.)*k.w)/(k0+k.x+k.y+k.z+k.w)); }
#endif
// how the mirrored thing at q moved: the nearest of five, so an edge goes with what it belongs to. w = 0: nothing there
vec4 motionAt(vec2 q){ ivec2 n = textureSize(tMirrorV, 0), c = ivec2((q+uJitter*uSettled*uPad.xy)*vec2(n)); vec4 b = vec4(0); float near = 1e9; for (int i=0;i<NEAREST_OF;i++){ vec4 v = texelFetch(tMirrorV, clamp(c+(i == 0 ? ivec2(0) : i < 3 ? ivec2(i*2-3, 0) : ivec2(0, i*2-7)), ivec2(0), n-1), 0); if (v.w > .05 && v.z < near*v.w){ near = v.z/v.w; b = vec4(v.xy/v.w, near, 1.); } } return b; }
float reach; // how far the picture may swing at this pixel: 0 where a solid meets the water, 1 for the sky. Read from a smooth map: a distance that jumps from pixel to pixel tears every silhouette
vec2 locate(vec3 P, vec3 rd, Rip rp, vec4 rg, vec2 g, float t, float T, vec2 uv, out vec4 mv){ vec2 q0 = padM(uv), q = q0;
  for (int i=0;i<2;i++){ reach = saturate(1.-t*textureLod(tNear, q, 0.).x); vec2 a = g+lens(rp, T*reach).xy+lensRing(rg, T*reach).xy; vec3 R = reflect(rd, normalize(vec3(-a.x, 1., -a.y))); q = mirrorUV(P+vec3(R.x, abs(R.y)+1e-5, R.z)*min(t*reach/max(1.-reach, 1e-4), 5e3)); q = q0+(q-q0)/(1.+8.*length(q-q0)); }
  mv = motionAt(q); return inside(q); }
vec2 uvPrev(vec3 d){ vec4 c = uPrevVP*vec4(uPrevCam+d*1e4, 1.); return c.xy/c.w*.5+.5; } // where a direction stood on the last screen
`;

// ---------------------------------------------------------------------------------------------------------------- the pictures water looks at
/** the remembered sky as this camera meets it in the water, with everything that lives beneath the glass laid over it. a = light of the sky alone: stars are looked for only there. Outliers are cut here, before anything is blurred: no white lumps */
export const HEAVEN_FS = sky => /* glsl */`${SKY(sky)}
uniform sampler2D tBelow; uniform vec4 uPad; uniform vec2 uDepths;
// lights that drift at real depths under the glass: parallax tells the eye that there is no floor. They are part of the mirrored picture, so the water bends them too
vec3 deepLights(vec3 rd){ const float DEPTH[4] = float[4](1.7, 14., .55, 5.); vec3 sum = vec3(0); float inv = 1./max(-rd.y, .02), px = 2.*uProjInfo.y*uRes.w; vec2 vd = normalize(rd.xz+1e-5);
  for (int i=0;i<4;i++){ float d = DEPTH[i], L = (uCam.y-uWaterY+d)*inv, cell = .55*d+.12, seed = float(i)*131.; vec2 q = (uCam.xz+rd.xz*L)/cell+vec2(.011,.007)*uTime/(1.+d*.1)*float(1+(i&1))+float(i)*17.3, id = floor(q); vec3 a = hash32(id+seed); if (a.z > .42) continue;
    vec2 f = q-id-.22-a.xy*.56; vec3 k = hash32(id+seed+57.); float r = .0035+.011*pow(k.x, 6.), w = max(L*px*.8/cell, r), al = dot(f, vd), n = dot(f, f)-al*al*(1.-rd.y*rd.y), fit = min(1., -1.1*rd.y), h = n/(fit*fit); // round for the eye, not for the plane they lie in
    sum += (exp(-n/(w*w))*sq(r/w)*smoothstep(.22, .11, w*inv)+.00016*k.x*k.x/(h+.0022)*smoothstep(.2, .05, sqrt(h)))*mix(vec3(1.,.62,.28), vec3(.55,.75,1.), smoothstep(.35, .65, k.y))*(.55+.45*sin(uTime*(.4+k.z*1.3)+k.y*TAU))*exp(-d*inv*.006); }
  return sum*4.2; }
void main(){ vec2 uv = (vUV-uPad.zw)/uPad.xy; vec3 rd = viewRay(uv); rRes = uRes; vec3 c = max(skyColor(vec3(rd.x, abs(rd.y)+1e-5, rd.z), uMirrorLife, 1.), vec3(0)); c *= min(1., 8./(lum(c)+1e-4)); if (uDepths.x > 0. && rd.y < -.004 && uCam.y > uWaterY) c += deepLights(rd)*uDepths.x; vec4 b = max(textureLod(tBelow, clamp(uv, .5*uRes.zw, 1.-.5*uRes.zw), 0.), vec4(0)); c *= 1.-saturate(b.a); b.rgb *= min(1., 8./(lum(b.rgb)+1e-4)); o = vec4(c+b.rgb, lum(c)); }`;

/** the sky without its stars, half as many rows: what is left of it where the water is too restless to show a single star. A star = what rises above five pixels to the left and right */
export const CALM_FS = /* glsl */`uniform sampler2D tA; uniform int uRows;
vec3 part(ivec2 p){ int m = textureSize(tA, 0).x-1; vec4 c = texelFetch(tA, p, 0); float e = max(c.a-.625*(texelFetch(tA, ivec2(max(p.x-5, 0), p.y), 0).a+texelFetch(tA, ivec2(min(p.x+5, m), p.y), 0).a)-.003, 0.); return c.rgb*(1.-min(e/(lum(c.rgb)+1e-4), 1.)); }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy)*ivec2(1, 2); o = vec4(.5*(part(ivec2(p.x, min(p.y, uRows)))+part(ivec2(p.x, min(p.y+1, uRows)))), 1.); }`;

/** cells of eight pixels: 1 / metres along the mirrored ray to the nearest solid (0 = only sky) · whether anything is there at all: strings and sparks store no distance, yet they are light. Gathered first, then spread to the neighbours */
export const NEAR_FS = /* glsl */`uniform sampler2D tA, tB; uniform vec3 uCell; uniform vec2 uGo; // a cell in texels · 1 = spread · where this frame's grid stands: distances are in it, the picture has settled out of it
void main(){ vec2 w = vec2(0); ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(tA, 0)-1;
  if (uCell.z < .5){ vec2 a = floor(gl_FragCoord.xy)*uCell.xy; for (int k=0;k<32;k++){ vec4 v = texelFetch(tA, clamp(ivec2(a+uGo+vec2(float(k%8)+.5, float(k/8)*2.+1.)*uCell.xy*.125), ivec2(0), m), 0); if (v.w > .03) w.x = max(w.x, v.w/max(v.z, 1e-3)); }
    for (int k=0;k<16;k++){ vec4 v = textureLod(tB, (a+(vec2(k%4, k/4)+.5)*uCell.xy*.25)/vec2(m+1), 0.); w.y = max(w.y, max(v.a, max3(v.rgb))); } }
  else for (int k=0;k<9;k++) w = max(w, texelFetch(tA, clamp(p+ivec2(k%3-1, k/3-1), ivec2(0), m), 0).xy); o = vec4(w, 0., 0.); }`;

// calm water, honestly added up: waves of 6 to 20 m on a tile of 48 m, crests mostly across the first view. x, z = whole waves per tile
const TILE = 48, SWELL = [[1, 2], [0, 3], [-1, 3], [2, 3], [1, 4], [-2, 4], [3, 3], [0, 5], [-3, 4], [2, 5], [1, 6], [-2, 6], [4, 5], [-1, 7], [3, 6], [-4, 3]];
/** slope (rms 1), height and curvature of the swell now. Slowed down to a third: this sea breathes */
export const SWELL_FS = /* glsl */`const vec4 W[${SWELL.length}] = vec4[${SWELL.length}](${SWELL.map(([i, j], n) => `vec4(${i}., ${j}., ${(.34 * Math.sqrt(9.81 * 2 * Math.PI * Math.hypot(i, j) / TILE)).toFixed(4)}, ${(n * 2.399 % 6.283).toFixed(3)})`).join(', ')});
void main(){ vec4 s = vec4(0); for (int i=0;i<${SWELL.length};i++){ vec4 w = W[i]; float L = length(w.xy), f = TAU*dot(w.xy, vUV)-w.z*uTime+w.w, h = sin(f); s += vec4(w.xy/L*cos(f), h/L, h*L); } o = s*${Math.sqrt(2 / SWELL.length).toFixed(4)}; }`;

const SURFACE = /* glsl */`
uniform sampler2D tSwell, tSwellP; uniform vec4 uSwell; // the swell now and a frame ago · rms slope of the waves 20 to 70 m long · 6 to 20 m · 2 to 6 m · all that is finer
const mat2 TURN = mat2(.90, .436, -.436, .90), BACK = mat2(.90, -.436, .436, .90);
// lanes: where a breath of air touches the water. Long from side to side, narrow on the way to the gate, in several sizes; a pixel that holds many sees their mean. 0 = not a hair moves, 1 = fine ripple
float lanes(vec2 p, float foot){ p += vec2(.5, .16)*uTime; float n = gnoise(p*vec2(.0055, .031))*1.15*exp(-sq(foot*.040));
#ifndef LOW
  n += gnoise(p*vec2(.017, .10)+7.3)*.75*exp(-sq(foot*.13)) + gnoise(p*vec2(.06, .34)+3.1)*.45*exp(-sq(foot*.44));
#endif
  return smoothstep(-.42, .70, n); }
// xy = slope, z = variance of the slope that is not in it, w = curvature. A wave bends the picture while a pixel (foot metres deep) can hold it, and only a little: all of them together may stretch or squeeze it by half,
// never fold it, or lines break into crumbs and the sky into bricks (T: see lens()). What a wave may not bend, it smears
// The longest and the finest waves share one look: where one of them shows, the other cannot. blur = metres the eye cannot resolve in time and space: waves that pass too fast are left out, so at speed the mirror grows calm
vec4 swell(sampler2D S, vec2 p, float foot, float blur, float T, float lane){ bool close = blur < .12; vec3 L = vec3(close ? 4.7 : 158., ${TILE}., 14.7), R = vec3(close ? uSwell.w*.25*(.3+1.6*lane)*smoothstep(.12, .05, blur) : uSwell.x*smoothstep(.12, .30, blur), uSwell.y, uSwell.z*(.6+.9*lane)), k = TAU*4.9/L, b = blur*k*.34, a = foot*k*.34, e = exp(-b*b), h = exp(-2.*a*a), f = 1./(1.+vec3(close ? 15. : 7., 9., 12.)*R*k*T), l = max(log2(blur*64./L), vec3(0)); a = R*e*f;
  vec4 s0 = textureLod(S, BACK*p/L.x+.13, l.x), s1 = textureLod(S, p/L.y, l.y), s2 = textureLod(S, TURN*p/L.z+.37, l.z);
  return vec4((s0.xy*BACK)*a.x+s1.xy*a.y+(s2.xy*TURN)*a.z, dot(R*R, 1.-h*(.92+.08*f*f)+.15*(h-e*e))+sq(uSwell.w*(.4+1.3*lane))*(1.-exp(-3.*foot)), dot(vec3(s0.w, s1.w, s2.w)*a, TAU/L)); }
// the finest ripple, only inside lanes: three trains of long crests, side by side with the horizon of the gate. It bends nothing, it catches light and smears. xy = slope, z = variance of what the pixel cannot hold
vec3 hair(vec2 p, float foot, float lane){ vec3 r = vec3(0);
#ifndef LOW
  float A = uSwell.w*.85*lane, k = 13.; if (A < 1e-4) return r; if (foot > .6) return vec3(0., 0., 1.5*A*A); float w = gnoise(p*vec2(.22, .55))*2.6;
  for (int i=0;i<3;i++){ float an = .13*float(i-1)+.04, a = A*exp(-sq(foot*k*.45)); vec2 d = vec2(sin(an), cos(an)); r.xy += d*cos(k*dot(d, p)+w*(1.+.5*float(i))+uTime*sqrt(9.81*k)*.45+float(i)*2.1)*a; r.z += .5*(A*A-a*a); k *= 1.62; }
#endif
  return r; }
`;

export const GLASS_FS = (extra, bank) => /* glsl */`${HEAD(extra)}${SURFACE}${bank ? '#define BANK' + bank : ''}
uniform sampler2D tHeaven, tCalm; uniform vec4 uGlass; // gold, light on crests, light through, how soon the finest waves swallow the stars
uniform vec2 uDepths; // how bright the lights in the deep are, how much of the mirrored sky was drawn
// ---- looks into the pictures. Whatever is mirrored stays as sharp as it is above: nothing is ever drawn out into threads
vec3 raw(vec2 uv){ return textureLod(tHeaven, pad(uv), 0.).rgb; }
// Catmull-Rom in five taps: stars stay points
vec3 crisp(vec2 uv){ vec2 n = vec2(textureSize(tHeaven, 0)), p = pad(uv)*n, b = floor(p-.5)+.5, f = p-b, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w = w1+w2, m = (b+w2/w)/n, a = (b-1.)/n, c = (b+2.)/n; vec4 k = vec4(w.x*w0.y, w0.x*w.y, w3.x*w.y, w.x*w3.y); float k0 = w.x*w.y;
  return max((textureLod(tHeaven, m, 0.).rgb*k0+textureLod(tHeaven, vec2(m.x, a.y), 0.).rgb*k.x+textureLod(tHeaven, vec2(a.x, m.y), 0.).rgb*k.y+textureLod(tHeaven, vec2(c.x, m.y), 0.).rgb*k.z+textureLod(tHeaven, vec2(m.x, c.y), 0.).rgb*k.w)/(k0+k.x+k.y+k.z+k.w), vec3(0)); }
// ripples too fine to see take their share from the finest light: the farther out, the fewer stars are left and the fainter (lost: 0..1)
vec3 heaven(vec2 uv, float lost){ vec3 c = crisp(uv); if (lost < .02) return c; float l = lum(c)+1e-5, k = max(l-lum(textureLod(tCalm, pad(uv), 0.).rgb), 0.); return c*(1.-k/l*(1.-(1.-.7*lost)*k/(k+.12*lost))); }
vec2 scr(vec3 d){ vec4 c = uVPJ*vec4(d, 0.); return c.xy/max(c.w, 1e-4)*.5+.5; }

// gold in a footprint: hairline seams that light where a foot has been, and close again from the outside in
float seams(vec2 p, float e, float aa){ vec2 w = gnoised(p*1.7).yz*.11; float sc = 5.6; vec2 v = voroEdge((p+w)*sc), v2 = voroEdge((p-w*.7)*sc*2.6+9.); float d = v.x/sc, d2 = v2.x/(sc*2.6); float a = smoothstep(.10+.42*v.y, .28+.55*v.y, e), b = smoothstep(.5+.3*v2.y, .8+.2*v2.y, e); return thin(d, .0026*(.4+e), aa)*a + thin(d2, .0014, aa)*b*.3; }

// ---- under the glass the reflection is a place: below us the living sky, above us a round window with the old world in it, and mirror all around the window
void beneath(vec2 uv, vec3 rd, float z, float fwd, float px){
  float t = rd.y > 1e-5 ? (uWaterY-uCam.y)/rd.y : 1e9, zz = z; vec3 c;
  if (t*fwd < z){ vec3 P = uCam+rd*t; float foot = t*px/max(rd.y, 2e-4); vec2 g = swell(tSwell, P.xz, foot, foot, foot/px, .35).xy + bend(ripples(P.xz, .1), foot/px); vec3 N = normalize(vec3(g.x, -1., g.y)), T = refract(rd, N, 1.333), R = reflect(rd, N); float nv = saturate(dot(-rd, N)), fr = dot(T, T) < .5 ? 1. : .02+.98*pow5(1.-saturate(-dot(T, N)));
    c = mix(textureLod(tScene, clamp(uv+g*.25, .002, .998), 0.).rgb, raw(scr(vec3(R.x, abs(R.y), R.z)))*.85, fr) + uEmber.rgb*exp(-sq((nv-.661)*30.))*.35; zz = t*fwd; }
  else if (z < 60.) c = textureLod(tScene, uv, 0.).rgb; else { vec4 m = solidAt(padM(uv)); c = raw(uv)*(1.-m.a)+m.rgb; }
  put(mix(c, veilColor(rd), exp(-abs(rd.y)*38.)), .1, uv-uJitter-uvPrev(rd), zz); }

// the waterline is a matter of degree: the height of whatever stands here, smoothed over its neighbours, against what one pixel climbs. 1 = under the sheet
float cover(vec2 uv, float z){ float h = worldFrom(uv, z).y-uWaterY; if (abs(h) > .5+.02*z) return h > 0. ? 0. : 1.; vec2 e = uRes.zw; vec4 k;
  for (int i=0;i<4;i++){ vec2 u = uv+(i < 2 ? vec2(float(i*2-1), 0.) : vec2(0., float(i*2-5)))*e; float q = linZ(u); k[i] = q > 9e4 ? 1e3 : worldFrom(u, q).y-uWaterY; }
  vec4 a = abs(k-h); float g = length(vec2(min(a.x, a.y), min(a.z, a.w)))+1e-5; vec4 w = step(a, vec4(4.*g)); return smoothstep(.75, -.75, (2.*h+dot(w, k))/(2.+dot(w, vec4(1)))/g); }

void main(){
  vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 rd = viewRay(uv); float z = linZ(uv), fwd = max(dot(rd, uCamFwd), 1e-3), h = uCam.y-uWaterY, px = 2.*uProjInfo.y*uRes.w; if (h < 0.){ beneath(uv, rd, z, fwd, px); return; }
  bool bank = false; vec2 rim = vec2(-1e3, 1.);
#ifdef BANK
  rim = bankLine(rd); bank = z < 9e4 && isBank(worldFrom(uv, z));
#endif
  float cov = rd.y > -1e-6 ? 0. : bank ? smoothstep(.6, -.6, rim.x) : z < 9e4 ? cover(uv, z) : 1.; if (cov <= 0.) discard; float gz = max(-rd.y, 2e-4), t = min(h/gz, 1e6), fz = t*fwd, T = t/gz; vec3 P = uCam+rd*t; vec2 vd = normalize(rd.xz+1e-5);
  float foot = t*px/gz, aa = min(foot, t*px*3.);   // metres per pixel along the view, and across a line on average

  // the whole sheet can open like an iris from the Pilgrim to the horizon (uOpen)
  float k0 = saturate(uOpen), iR = 2.2*(exp(k0*15.)-1.), iw = .3+.05*iR, ir = length(P.xz-uPlayer.xz), is = k0 > 0. ? ir-iR : 1e4, op = k0 > 0. ? smoothstep(iw*.5, -iw*.5, is)*mix(.45, 1., smoothstep(.1, 1., k0))*smoothstep(0., .09, gz) : 0., iG = exp(-iR/160.)*saturate(k0*40.);

  // one surface: swell, ripples and rings add up to one slope, and that slope bends everything that is mirrored
  vec3 Pp = uPrevCam+rd*max(uPrevCam.y-uWaterY, 0.)/gz; float ran = length(Pp.xz-P.xz), blur = length(vec2(foot, min(3.5*ran, 4.))), lane = lanes(P.xz, foot); wLook = vec4(vd, foot, t*px); // ran: metres of water that pass under this pixel in a frame
  vec4 sw = swell(tSwell, P.xz, foot, blur, T, lane); sw.xyw *= 1.-.7*op; vec3 hr = hair(P.xz, foot, lane)*(1.-.7*op); Rip rp = ripples(P.xz, aa); vec4 rg = rings(P, foot, aa); vec2 g0 = sw.xy; if (abs(is) < iw*4.) g0 += (P.xz-uPlayer.xz)/max(ir, 1e-3)*(-1.5*is/(iw*1.6)*exp(-sq(is/(iw*1.6))))*iG*.28/(1.+t*.05);
  vec3 la = lens(rp, T), lb = lensRing(rg, T); vec2 gs = slope(rp)+rg.xy, gb = la.xy+lb.xy, g = g0+gb; vec3 N = normalize(vec3(-g.x, 1., -g.y)), R = reflect(rd, N); R = normalize(vec3(R.x, abs(R.y)+1e-5, R.z));
  vec2 at = scr(vec3(R.x, -R.y, R.z)), up = normalize(vec2(uCamRight.y, uCamUp.y+1e-3)), push = vec2(0), drift = push;
  // slopes finer than the pixel lean every way at once. They would draw every light out into a thread; here they only cost it strength, more in a lane of ripple than in the calm beside it
  float s = 2.*sqrt(sw.z+hr.z)*uGlass.w/px*(1.-.7*op)*mix(.35, 1.5, lane), lost = s/(s+4.); vec4 so = vec4(0); vec2 wLeap = vec2(0); vec3 wLit = vec3(0); if (uSoftN > 0){ so = softRings(P.xz, false, vd, t*px, foot); so.xyz *= 1.-op; wLeap = wStep; if (so.z > .01 || wNear > .1) wLit = (memory(normalize(vec3(vd.x+wOut.x*.8, .22, vd.y+wOut.y*.8)), 1.6)*2.+memory(normalize(vec3(vd.x, .5, vd.y)), 3.)*.8)*(.12+.88*smoothstep(-.25, .45, gnoise(wOut*.9+vec2(uTime*.11, wSeed)))); vec2 off = (so.x*vec2(up.y, -up.x)+so.y*up)*uRes.zw; at += off; push = off; if (uSettled > .5){ vec2 b = softRings(Pp.xz, true, vd, t*px, foot).xy*(1.-op); drift = off-(b.x*vec2(up.y, -up.x)+b.y*up)*uRes.zw; } }
  vec3 sky = heaven(at, lost); if (op > .01){ vec2 w = abs(fract(uv*.71+vec2(P.x, -P.z)*.011)*2.-1.); w.y *= uDepths.y; sky += op*(max(raw(w)-textureLod(tCalm, pad(w), 0.).rgb*1.1, vec3(0))*.6+memory(R, 1.)*.35); } // opened: a nearer field of stars slides against the far one
  vec4 mv = vec4(0), m = mv; vec2 q = padM(uv), nr = textureLod(tNear, q, 0.).xy; if (nr.x+nr.y > 1e-5){ q = locate(P, rd, rp, rg, g0, t, T, uv, mv); m = solidAt(inside(q+push*reach*uPad.xy)); }
  // the far side of a wave leans down to the light over the horizon, its near side to the dark overhead: a breath of more and less, never a stripe
  float lean = -dot(g0+hr.xy, vd)*(1.-gz), amp = mix(.08, .18, smoothstep(.04, .3, gz)), le = lean*34.; le /= 1.+abs(le)/amp; float near_ = length(P.xz-uPlayer.xz), gap = abs(uPlayer.y-uWaterY) < .6 ? mix(.12, .64, smoothstep(.12, .85, near_))+.36*smoothstep(1., 5., near_) : 1.; // where they stand their picture begins with a breath of dark, or they would stand on a pole
  vec3 refl = (m.rgb*gap+sky*(1.-m.a))*(1.+le*uGlass.y);

  // where this same point of light stood a frame ago: its ray is followed back through the water as it was. What stands close to the water hardly feels a wave, so its picture hardly swings
  vec2 gp = g+swell(tSwellP, Pp.xz, foot, blur, T, lane).xy*(1.-.7*op)-sw.xy; if (ran > 3e-4 && dot(gb, gb) > 1e-10) gp += bend(ripples(Pp.xz, aa), T)-la.xy;
  vec2 inf = uvPrev(reflect(R, normalize(vec3(-gp.x, 1., -gp.y))))+drift, here = uv-uJitter, vel = m.a > .5 && mv.w > 0. ? mv.xy+(uvPrev(rd)-inf)*reach : here-inf;

  // light. A crest catches one bright edge, the trough behind it looks at nothing and goes black
  float nv = max(dot(N, -rd), .001), fr = .02+.98*pow5(1.-nv), F = mix(mix(fr, 1., uGain), 1.7, op), look = 1.-fr, away = -dot(gs, vd), dark = saturate(saturate(-rp.cv.x*.8)*.6+saturate(-rp.cv.y*6.)*.5+wTrough*.55);
  vec3 glow = memory(normalize(vec3(R.x, .20, R.z)), 2.4); vec3 c = refl*F*(1.-dark*(1.-op)) + uDeep; float dep = max(z-fz, 0.)/fz*t*gz; vec4 sc = textureLod(tScene, clamp(uv-N.xz*.04/(1.+fz*.05), .001, .999), 0.);
  if (z < 9e4 && sc.a > .5){ vec3 b = sc.rgb*exp(-dep*uAbsorb.rgb*uAbsorb.w*.05); c = c*(1.-.55*saturate(lum(b)*2.)*look)+b*uGlass.z*look; }
  float line = crests(rp, aa), lift = saturate(away*9.)*saturate(dot(gs, gs)*4e3); c *= 1.-.30*min(so.w, 1.); c += wLit*so.z*1.5*uGlass.y; c += glow*(line*(2.6+2.*saturate(away*40.))+lift*.55+wEdge*3.4+saturate(lean*60.)*.10*smoothstep(.02, .14, gz))*uGlass.y;
  vec3 Le = uPlayer+vec3(0,1.25,0)-P; float d2 = dot(Le, Le), act = saturate(dot(gs, gs)*400.); vec3 ember = uEmber.rgb*uEmber.w/(1.+d2*.35); if (act > .01) c += ember*min(D_GGX(saturate(dot(normalize(vec3(-gs.x, 1., -gs.y)), normalize(Le*inversesqrt(d2)-rd))), sqrt(.0004+.02*saturate(aa*4.))), 60.)*(fr+.06)*.08*act;
  c += ember*(line*.32+wEdge*.4)*uGlass.y; if (wNear > .1 && lum(wLit)*wNear*1.5 > .3*lum(refl)){ vec4 ps = uPrevVP*vec4(P.x-wLeap.x, P.y, P.z-wLeap.y, 1.); vel = here-(ps.xy/ps.w*.5+.5); } // a crest runs outwards: it is followed, not smeared
  // the light he carries touches only crests: spread over whole slopes it was a brown plate under his feet
  c += uEmber.rgb*rg.z*(.3+.7*uGlass.x)*.6; float E = rp.gold; if (E > .012){ vec3 ink = mix(vec3(1.,.36,.05), vec3(1.,.72,.34), E)*seams(P.xz, E, aa)*(1.+4.*E*E)*uGlass.x*smoothstep(0., .2, E)*exp(-sq(aa*70.)); c += ink; if (lum(ink) > .3*lum(c)){ vec4 ps = uPrevVP*vec4(P, 1.); vel = here-(ps.xy/ps.w*.5+.5); } } // hairlines lie on the water and move with it, not with the sky; from afar they are nothing, never a brown stain
  if (wChurn > .01){ vec2 u = P.xz+.10*vec2(gnoise(P.xz*4.1), gnoise(P.zx*4.7+9.)); float pa = .5+.62*gnoise(u*2.3)+.34*gnoise(u*6.7+4.), left = smoothstep(0., .4, pa-(1.-wChurn)*1.02), la = .30+.70*smoothstep(.42, .05, textureLod(tNoise2, u*2.9, log2(max(aa*740., 1.))).a);
    c = mix(c, vec3(.92,.97,1.05)*(lum(glow)*2.4+lum(ember)*.10+.012), left*la*.6); } // where he runs the water turns pale for a moment; what is left of it tears into patches, then into specks, and is gone within half a second
  // where a thing and its picture touch: a line two pixels thin, bright on black glass, dark along a bank. Its height is read from the mirror, so soles that only rest on the water have it too
  if (mv.w > 0.){ float w = 1.3*t*px, k = exp(-sq((mv.z-t)*gz/w))*m.a*(1.-op); c = uTerrain.z > .5 ? c*(1.-.6*k) : c+(glow*3.+ember*.12)*k; }
  if (bank) c *= 1.-.7*exp(-sq(rim.x/1.3))*(1.-op); else if (z < 9e4 && sc.a < .5){ float w = max(.02, foot*.55); c += (glow*1.2+ember*.2)*exp(-dep/w)*min(1., .05/w+.25)*(1.-op)*(uTerrain.z > .5 ? .12 : 1.); } // it climbs a little on whatever stands in it

  c += waterExtra(P, N, -rd, t, F); c = mix(c, veilColor(rd), fogAmount(uCam, P)*(1.-.7*op)); float react = saturate(dot(gb, gb)*4e3)*.1+saturate(E*2.)*.2+wChurn*.3+saturate(wEdge)*.35+saturate(rg.z+rg.w*2.)*(uTrailN > 0 ? .06 : .3); if (mv.w > 0.) react = max(react, .9*smoothstep(1.5, 6., length((mv.xy-here+uvPrev(rd))*uRes.xy))); // whatever runs over there leaves the still sky behind it bare: nothing of it may stay
  
  if (abs(is) < iw*12.){ c += vec3(1.,.56,.21)*iG*(thin(is, .012+.006*iR, aa)*6. + thin(is-iw*.8, .004+.002*iR, aa)*1.5 + exp(-abs(is)/iw*2.)*.22); react = max(react, .4*exp(-sq(is/iw))); }
  // where the land goes under by millimetres the ground still shows: a street drowns slowly, no mirror begins with a cut
  float hold = cov*(uTerrain.z > .5 && !bank ? mix(smoothstep(0., .014, dep), 1., op) : 1.);
  if (hold < .999){ c = mix(textureLod(tScene, uv, 0.).rgb, c, hold); if (hold < .5){ vec4 ps = uPrevVP*vec4(worldFrom(uv, z), 1.); put(c, react, here-(ps.xy/ps.w*.5+.5), z, 0.); return; } } // more land than water: it moves as land does
  if (bank && rim.x > -2.5){ vec4 ps = uPrevVP*vec4(P, 1.); vel = here-(ps.xy/ps.w*.5+.5); } // the line itself lies still on the shore
  put(c, react, vel, min(fz, 8e4)-min(.02, fz*1e-4)); }  // a hair nearer than the plane: the temporal filter then trusts our motion, not its own guess
`;

/** what the water does to the things that stand in or over it: the lower half of their world is the remembered sky, and every ripple is a lens */
export const LIGHT_FS = /* glsl */`${SH_EVAL}${FOG}${RIPPLE_GLSL}${WAVES_GLSL}
uniform sampler2D gA, gB, tShed, tAO; uniform samplerCube tEnvM; uniform vec3 uBounce; uniform float uLevel; uniform vec4 uShed, uGIvol, uGIorg[3], uGIctr[3]; // bounce: sky from below, caustics, rings · shed: strength of the near light, how much of the sky and the ripples this water sends up, texels of its picture · level: ground no higher than this above the water is itself the mirror (a wet street) · the boxes of the probes
// Four looks at the water in front of this point, each farther out and softer: what lies there shines up at it. The weights are those of rings on an endless sheet, for a wall and for a ceiling; the ground beside the water lies in its plane and would get nothing, but moss, sand and stone are rough and stand up into the light
vec3 near(vec3 P, vec3 N, float h, float z){ const vec4 S = vec4(.55, 1.4, 3.2, 7.5), WALL = vec4(.079, .173, .157, .082), ROOF = vec4(.477, .411, .163, .036), RUG = vec4(.34, .30, .22, .14);
  float side = length(N.xz), rug = (.3+.7*max(N.y, 0.))*exp(-h*.9)*smoothstep(uLevel*.5-.001, uLevel+.001, max(h, 1.-N.y)); vec4 w = max(WALL*side-ROOF*N.y, vec4(0))*exp(-h/(1.5+.09*z))+RUG*rug*.6; vec3 c = vec3(0); float k = uShed.w*.5/uProjInfo.y;
  for (int i=0;i<4;i++){ float d = S[i]*(h+.3)*(1.+2.*rug); vec4 q = uPrevVP*vec4(P.x+N.x*d, uWaterY, P.z+N.z*d, 1.); if (q.w < .1) continue; vec2 u = q.xy/q.w*.5+.5, off = max(abs(u-.5)-.5, vec2(0)); float flat_ = clamp((uPrevCam.y-uWaterY)/q.w, .03, 1.), r = (.5*d+.1)*k/q.w*sqrt(flat_);
    c += sqrt(textureLod(tShed, clamp(u, .004, .996), clamp(log2(max(r*2., 1.)), 0., 6.)).rgb)*(w[i]*smoothstep(.22, 0., max(off.x, off.y))); }
  return max(mix(vec3(lum(c)), c, 1.6), vec3(0)); } // many colours blurred into one turn grey: give them back what they lost
void main(){ bool shines = uShed.x > 0. && max3(textureLod(tShed, vec2(.5), 12.).rgb) > 1e-7; if (!shines && uShed.y <= 0.) discard; float z = linZ(vUV); if (z > 1500.) discard; vec3 P = worldFrom(vUV, z); float h = P.y-uWaterY; if (h < -.03 || uCam.y < uWaterY) discard; ivec2 ip = ivec2(gl_FragCoord.xy); vec4 ga = texelFetch(gA, ip, 0); vec3 a = ga.rgb*ga.rgb, N = octD(texelFetch(gB, ip, 0).xy); h = max(h, 0.);
  float known = 0.; int l = int(uGIvol.w+.5)-1; if (l >= 0){ vec3 n = uGIvol.xyz, e = smoothstep(n*.5-2.75, n*.5-1.5, abs(P-uGIctr[l].xyz)/uGIorg[l].w); known = (1.-e.x)*(1.-e.y)*(1.-e.z); } // there the rays of the probes have already asked the mirror; a breath of its whole sky stays, or a sleeping wood would be ash
  vec3 L = shIrr(vec3(N.x, -N.y, N.z))*(.5-.5*N.y)*uBounce.x*uShed.y*(1.-.7*known); vec3 K = shines ? near(P, N, h, z)*uShed.x : vec3(0);
  if (h < 8. && z < 140. && uShed.z > 0.){ vec2 q = P.xz+N.xz*h*.8; Rip r = ripples(q, .08+h*.12); float fo = 1./max(abs(1.+1.8*h/(1.+h*.9)*dot(r.cv, vec2(1))), .25)-1., fade = exp(-h*.7); vec4 rg = rings(vec3(q.x, uWaterY, q.y), .02, .05+h*.1);
    L += textureLod(tEnvM, normalize(vec3(N.x, 1., N.z)), 4.).rgb*max(fo, -.6)*fade*uBounce.y*2.2 + uEmber.rgb*rg.z*fade*uBounce.z; }
  o = vec4(max((a+.035)*L+(.055+.945*sqrt(mix(a, vec3(max3(a)), .25)))*K, vec3(0))*mix(1., min(ga.a, textureLod(tAO, vUV, 0.).a), .8)*(1.-fogAmount(uCam, P)), 0.); }`;

/** a small, soft picture of whatever shines at the level of the water: the sheet itself, or a street the rain has turned into one. A frame later the water lights its surroundings with it.
 *  It keeps squares: a few bright stars in black glass are what the eye sees there, a plain mean would drown them */
export const SHED_FS = /* glsl */`uniform sampler2D tS, tBefore; uniform float uLevel;
void main(){ vec3 s = vec3(0); vec2 c = floor(gl_FragCoord.xy)*8.; ivec2 hi = ivec2(uRes.xy)-1;
  for (int i=0;i<16;i++){ ivec2 q = min(ivec2(c+(vec2(i & 3, i >> 2)+.5)*2.), hi); float z = texelFetch(tDepth, q, 0).x; if (z > 3e3 || (uLevel > 0. ? abs(worldFrom((vec2(q)+.5)*uRes.zw, z).y-uWaterY) > uLevel : texelFetch(tBefore, q, 0).x < z*1.0005+.002)) continue; vec3 l = max(texelFetch(tS, q, 0).rgb, vec3(0)); l /= 1.+.25*max3(l); s += l*l; }
  o = vec4(s/16., 1.); }`;

/** light that rises from the glass and hides the seam between the two skies. Drawn over everything, both sides of the horizon */
export const VEIL_FS = /* glsl */`${FOG}
uniform samplerCube tEnvM; uniform vec4 uVeil; uniform float uOpen; // angular density at the horizon, unused, density and height of the wide glow
float layer(float h, float dy, float L, float H){ float e0 = exp(-h/H), d = dy*L/H; return e0*L*(abs(d) > 1e-3 ? (1.-exp(-d))/d : 1.); }
void main(){ float h = uCam.y-uWaterY; if (h < 0.) discard; float z = linZW(vUV); vec3 rd = viewRay(vUV); float L = z > 7e4 ? 9e4 : z/max(dot(rd, uCamFwd), .05), dy = rd.y; if (dy < 0.) L = min(L, h/-dy); float drift = 1.+.5*gnoise(normalize(rd.xz)*3.1+vec2(uTime*.013, -uTime*.009));
  float ds = sqrt(dy*dy+1.2e-5)*(dy < 0. ? -1. : 1.), az = acos(clamp(dot(normalize(rd.xz+1e-6), vec2(0., -1.)), -1., 1.)), side = .04+.96*exp(-sq(az/.42)); // a thin soft bar, brightest on the way to the gate, black to the sides
  float H = max(h*1.443, 1.), a = 1.-exp(-2.*uVeil.x/H*drift*(1.-.25*uOpen)*layer(h, ds, dy < 0. ? min(L, h/-ds) : L, H)), b = 1.-exp(-uVeil.z*layer(h, dy, L, uVeil.w)); // half the light lies above the eye and half below, so both sides of the line are equally bright
  a *= sqrt(a)*side; b *= b*mix(.25, 1., side); // hugs the line: a few degrees away black is black again
  vec3 n = textureLod(tEnvM, normalize(vec3(rd.x, .10, rd.z)), 2.6).rgb*uFogColor, w = textureLod(tEnvM, normalize(vec3(rd.x, .22, rd.z)), 3.2).rgb*uFogColor; o = vec4(mix(w*b, n*.9, a), a+b*.5*(1.-a)); }`;

// ---------------------------------------------------------------------------------------------------------------- living water
const POOL = /* glsl */`
uniform vec4 uPool, uPool2; uniform float uSheen; // wave steepness, wave size (m), rain, foam · flow xz (m/s), caustics, height of the wet band (m) · how much of the sky it gives back where you look straight down
// small wind waves carried by the flow; a nearly calm pool is held short of tearing its picture (T: see bend). xy = slope, z = slope variance the pixel cannot hold
vec3 chop(vec2 p, float foot, float T){ vec3 r = vec3(0); float L = uPool.y*2.6, a = .058*uPool.x, keep = mix(.03, 9., smoothstep(.06, .35, uPool.x))/T; for (int i=0;i<7;i++){ float an = float(i)*2.4, w = exp(-sq(foot/L*1.5)), a0 = a; a = min(a, keep*L); vec3 n = gnoised((p-uPool2.xy*uTime+vec2(cos(an), sin(an))*uTime*.42*sqrt(L))/L+float(i)*11.7); r.xy += n.yz*a*w; r.z += a*a*(1.-w*w); L *= .53; a = a0*1.06; } return r; }
// every drop opens one ring. xy = slope, z = the bead that jumps up
vec3 rainRings(vec2 p, float k, float foot){ vec3 r = vec3(0); if (k <= .001 || foot > .22) return r; for (int i=0;i<3;i++){ float c = .52+.2*float(i); vec2 q = p/c+float(i)*7.7, id = floor(q); float ph = hash12(id+float(i)*31.), T = uTime*(.9+.3*ph)+ph*9., f = fract(T); vec3 h = hash32(id+floor(T)*17.3+float(i)*3.1); if (h.z > k) continue;
    vec2 d = (q-id-.3-h.xy*.4)*c; float L = length(d), x = L-f*c*.5; r.xy += d/max(L, 1e-3)*sin(x*92.)*exp(-sq(x/.044))*(1.-f)*(1.-f)*smoothstep(c*.5, c*.3, L)*.55; r.z += exp(-dot(d,d)/.0002)*smoothstep(.12, .0, f); } return r*exp(-sq(foot*13.)); }
// light gathered by moving water into threads
float web(vec2 p, float lod){ float t = uTime; vec2 w = (textureLod(tNoise2, p*.045+t*.006, lod*.5).xz-.5)*.16; float a = 1.-textureLod(tNoise2, p*.115+w+vec2(t*.013, t*.005), lod).a, b = 1.-textureLod(tNoise2, p*.083-w.yx*1.2-vec2(t*.007, t*.012)+.37, lod).a; a *= a; b *= b; return a*a*a*a*.9+b*b*b*b*.7+a*b*.55; }
vec3 waterLight(vec3 P){ return shIrr(vec3(0,1,0))*uAmbient + uSunColor*max(uSunDir.y, 0.)*terrainSun(P)*sunShadowFast(P); } // what falls on the sheet
`;

export const POOL_FS = (sky, extra) => /* glsl */`${HEAD(extra)}${SKY(sky)}${SHADOW_GLSL}${POOL}
// the eye under water: its own colour closes in, light comes down in shafts through a trembling window
void beneath(vec2 uv, vec3 rd, float z, float fwd, float px){
  float t = rd.y > 1e-5 ? (uWaterY-uCam.y)/rd.y : 1e9, zz = z, L = min(z/fwd, t); vec3 fall = waterLight(vec3(uCam.x, uWaterY, uCam.z)), deep = mix(uShallow, uDeep, .5)*fall, c = z < 9e4 ? textureLod(tScene, uv, 0.).rgb : deep;
  if (t*fwd < z){ vec3 P = uCam+rd*t; float foot = t*px/max(rd.y, 2e-4); vec2 g = chop(P.xz, foot, t).xy + rainRings(P.xz, uPool.z, foot).xy + slope(ripples(P.xz, .1)); vec3 N = normalize(vec3(g.x, -1., g.y)), T = refract(rd, N, 1.333); float fr = dot(T,T) < .5 ? 1. : .02+.98*pow5(1.-saturate(-dot(T, N))); c = mix(textureLod(tScene, clamp(uv+g*.35, .002, .998), 0.).rgb, deep, fr); zz = t*fwd; }
  float sh = 0., j = blue(ivec2(gl_FragCoord.xy)).x; vec3 rl = refract(-uSunDir, vec3(0,1,0), .75); for (int i=0;i<8;i++){ float s = min(L, 24.)*(float(i)+j)/8.; vec3 q = uCam+rd*s; float d = max(uWaterY-q.y, 0.); sh += web(q.xz+rl.xz/max(-rl.y, .2)*d, 1.5)*exp(-(s+d)*uAbsorb.y*1.4); }
  put(c*exp(-uAbsorb.rgb*L) + deep*(1.-exp(-L*uAbsorb.w))*(.55+sh*.16), .25, uv-uJitter-uvPrev(rd), zz); }

void main(){
  vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 rd = viewRay(uv); float z = linZ(uv), fwd = max(dot(rd, uCamFwd), 1e-3), h = uCam.y-uWaterY, px = 2.*uProjInfo.y*uRes.w; if (h < 0.){ beneath(uv, rd, z, fwd, px); return; }
  if (rd.y > -1e-6) discard; float t = min(h/-rd.y, 1e6), fz = t*fwd; if (z < 9e4 && fz > z) discard; vec3 P = uCam+rd*t; float foot = t*px/max(-rd.y, 2e-4), aa = min(foot, t*px*3.), T = t/max(-rd.y, 1e-4), dv0 = z < 9e4 ? (z-fz)/fwd*-rd.y : 60.;
  // the surface. Waves die where there is no water to carry them
  float carry = smoothstep(.0, .30, dv0); vec3 ch = chop(P.xz, foot, T)*carry, ra = rainRings(P.xz, uPool.z, foot); Rip rp = ripples(P.xz, aa); vec4 rg = rings(P, foot, aa); float var = ch.z+uPool.z*.0012*smoothstep(.01, .1, foot)+.00003*uPool.x;
  vec2 g = ch.xy+ra.xy+slope(rp)*.8+rg.xy; vec3 N = normalize(vec3(-g.x, 1., -g.y)); if (dot(N, -rd) < .04) N = normalize(N+rd*(dot(N, rd)+.04)); float nv = max(dot(N, -rd), .04), F = uSheen+(1.-uSheen)*pow5(1.-nv)/(1.+sqrt(var)*9.);
  // through it: the bed, bent, drowned in its own colour
  vec3 rt = refract(rd, N, .75), r0 = refract(rd, vec3(0,1,0), .75); vec4 ca = uVPJ*vec4(P+rt*(dv0/max(-rt.y, .3)), 1.), cb = uVPJ*vec4(P+r0*(dv0/max(-r0.y, .3)), 1.); vec2 uq = clamp(uv+(ca.xy/max(ca.w, 1e-3)-cb.xy/max(cb.w, 1e-3))*.5, .001, .999); float zq = linZ(uq); if (zq < fz+.01){ uq = uv; zq = z; }
  bool open = zq > 9e4; vec3 Pq = worldFrom(uq, min(zq, 4e3)), fall = waterLight(P); float dv = open ? 40. : max(uWaterY-Pq.y, 0.), Lw = dv/max(-rt.y, .6); vec3 bed = open ? vec3(0) : textureLod(tScene, uq, 0.).rgb;
  vec3 c = bed*exp(-uAbsorb.rgb*(Lw+dv*.7)) + mix(uShallow, uDeep, 1.-exp(-dv*.6))*fall*(1.-exp(-(Lw+dv*.5)*uAbsorb.w));
  // on it: solids from the mirror world, then its sky
  vec3 R = reflect(rd, N); R = normalize(vec3(R.x, abs(R.y)+1e-4, R.z)); vec3 dx = dFdx(R), dy = dFdy(R); float k = clamp(sqrt(max(max(dot(dx,dx), dot(dy,dy))/(px*px), 1.)+var*2./(px*px)), 1., 90.); vec4 mv; vec2 q = locate(P, rd, rp, rg, (ch.xy+ra.xy)*.6, t, T, uv, mv);
  // a pixel of moving water sees a strip of the mirror, not a point: as long as its neighbour's is away, or longer where waves are too small to see. No ray that leaves the water ever gets behind the far bank
  float rim = mirrorUV(P+vec3(rd.x, 0., rd.z)*min(t*reach/max(1.-reach, 1e-4), 5e3)).y-1.5/float(textureSize(tMirror, 0).y); vec2 qx = dFdx(q), qy = dFdy(q), d = dot(qx, qx) > dot(qy, qy) ? qx : qy; d *= .5*min(1., .03/max(length(d), 1e-6)); d.y = (d.y < 0. ? -1. : 1.)*(abs(d.y)+min(sqrt(var)*.5, .03)*reach);
  q.y = min(q.y, rim); vec4 m = solidAt(q); if (dot(d, d) > 1e-6) m = (m*2.+softAt(vec2(q.x+d.x, min(q.y+d.y, rim)))+softAt(vec2(q.x-d.x, min(q.y-d.y, rim)))+softAt(vec2(q.x+d.x*2., min(q.y+d.y*2., rim)))*.6+softAt(vec2(q.x-d.x*2., min(q.y-d.y*2., rim)))*.6)/5.2;
  rRes = vec4(uRes.xy, uRes.zw*min(k*1.8, 14.)); vec3 sky = skyColor(R, uMirrorLife, SEEN); sky *= min(1., 2.5/max(max3(sky), 1e-3)); if (k > 14.) sky = mix(sky, memory(R, 1.+sqrt(var)*6.), smoothstep(14., 40., k)); // by day the sun is added below, filtered
  vec3 rf = m.rgb+sky*(1.-m.a); bool shown = lum(rf)*F > lum(c)*(1.-F); c = mix(c, rf, F);
  vec3 H = normalize(uSunDir-rd); float sun = terrainSun(P)*sunShadowFast(P); c += uSunColor*sun*min(D_GGX(saturate(dot(N,H)), sqrt(.0001+var)), 400.)*.5*(.02+.98*pow5(1.-saturate(dot(H,-rd))))*.25/max(nv, .15);
  // foam: lace that breathes along the shore, and what was churned
  float lod = log2(max(aa*240., 1.)), la = smoothstep(.42, .06, textureLod(tNoise2, P.xz*.19-uPool2.xy*uTime*.19+N.xz*.05, lod).a)*.8+smoothstep(.36, .04, textureLod(tNoise2, P.zx*.47+.3, lod).a)*.5, sw = .5+.5*sin(dv0*24.-uTime*.8+gnoise(P.xz*.5)*5.);
  float foam = saturate(la*(exp(-dv0/.045)*.9+sw*sw*sw*exp(-dv0/.16)*.9+saturate(length(slope(rp))*3.-.5)+wChurn*1.2))*uPool.w*smoothstep(6., 1.5, foot); c = mix(c*(1.-.45*saturate(wTrough)), fall*.75, foam*.9);
  // the Pilgrim's gold floats here too
  vec3 Le = uPlayer+vec3(0,1.25,0)-P; vec3 ember = uEmber.rgb*uEmber.w/(1.+dot(Le,Le)*.35); c += crests(rp, aa)*(memory(vec3(0,1,0), 5.)*1.5+ember*.5) + uEmber.rgb*rg.z*.5 + (memory(vec3(0,1,0), 5.)*1.6+ember*.4)*wEdge + ra.z*(memory(vec3(0,1,0), 4.)*2.); float E = rp.gold; c += mix(vec3(1.,.36,.05), vec3(1.,.72,.34), E)*E*E*((rp.line < 8. ? thin(rp.line, .006, aa)*2.4+exp(-abs(rp.line)*7.)*.12 : .10+.5*la*E))*step(.012, E);
  c += waterExtra(P, N, -rd, t, F); c = applyFog(c, uCam, P); c = mix(textureLod(tScene, uv, 0.).rgb, c, smoothstep(0., .035, dv0)); // no edge: it thins out into wet ground
  vec4 ps = uPrevVP*vec4(P, 1.); vec2 here = uv-uJitter; put(c, .10+.3*saturate(length(g)*5.), shown ? (m.a > .5 && mv.w > 0. ? mv.xy : here-uvPrev(rd)) : here-(ps.xy/ps.w*.5+.5), min(fz, 8e4)-min(.02, fz*1e-4)); }
`;

/** what living water does to the land: wet and dark at the line, threads of light on the bed and on walls above. rgb is added, a multiplies what is there */
export const SHORE_FS = /* glsl */`${SH_EVAL}${SHADOW_GLSL}${POOL}
uniform sampler2D gA, gB; uniform samplerCube tEnvM;
void main(){ float z = linZ(vUV); if (z > 900.) discard; vec3 P = worldFrom(vUV, z); float h = P.y-uWaterY; if (h > 7.) discard; ivec2 ip = ivec2(gl_FragCoord.xy); vec3 a = texelFetch(gA, ip, 0).rgb, N = octD(texelFetch(gB, ip, 0).xy), add = vec3(0); a *= a; float mul = 1., lod = log2(max(z*2.*uProjInfo.y*uRes.w*110., 1.)), lit = terrainSun(P)*sunShadowFast(P);
  if (h < 0.){ vec3 rl = refract(-uSunDir, vec3(0,1,0), .75); float d = -h, f = smoothstep(0., .5, d)*exp(-d*.16)*uPool2.z*lit*saturate(dot(N, uSunDir)*2.); mul = 1.+f*(web(P.xz+rl.xz/max(-rl.y, .2)*d, lod+d*.25)*2.1-.42); mul *= .62; }
  else { float n = textureLod(tNoise2, P.xz*.21, lod*.5).x-.5, w = smoothstep(uPool2.w*(1.+n*1.4), 0., h); mul = 1.-.68*w; vec3 V = normalize(uCam-P), R = reflect(-V, N); add = textureLod(tEnvM, R, 1.5).rgb*w*w*(.02+.12*pow5(1.-saturate(dot(N, V))));
    vec2 q = P.xz+N.xz*(h+.2); float near = uTerrain.z > .5 ? smoothstep(.02, .4, uWaterY-terrainH(q)) : 1.; add += a*uSunColor*uSunDir.y*web(q*1.1+N.zx*h*.4, lod+.5+h*.3)*exp(-h*.55)*saturate(1.-N.y)*near*uPool2.z*.30; }
  o = vec4(max(add, vec3(0)), mul); }`;

/** black glass has a shore too: a dark wet margin about 17 pixels wide (of a screen 1600 wide) and never higher than a hand, darkest at the line itself. Whatever else stands in the water is wet for five pixels. rgb is added, a multiplies what is there */
export const WET_FS = bank => /* glsl */`uniform sampler2D gB, tMirror; uniform samplerCube tEnvM; uniform float uMem, uSettled; uniform vec4 uPad;${bank}
float up(vec2 d, float y){ vec2 u = vUV+d*uRes.zw; float z = linZ(u); return z > 9e4 ? 1e3 : abs(worldFrom(u, z).y-y); }
// wet earth mirrors too, only weaker and less sharp
vec3 shine(vec3 R){ vec2 q = (vUV-uJitter*uSettled)*uPad.xy+uPad.zw; vec4 s = vec4(0); for (int i=0;i<3;i++){ vec4 m = clamp(textureLod(tMirror, clamp(q+vec2(0., float(i-1)*4.*uRes.w), .001, .999), 0.), 0., 1.); s += vec4(m.rgb/max(1.-max3(m.rgb), .1), m.a); } s /= 3.; return s.rgb+textureLod(tEnvM, R, 2.).rgb*uMem*(1.-s.a); }
void main(){ vec3 rd = viewRay(vUV); vec2 line = bankLine(rd); float z = linZ(vUV), k = uRes.x/1600., w, dark; if (z > 500. || uCam.y < uWaterY) discard; vec3 P = worldFrom(vUV, z); float h = P.y-uWaterY; if (h < -.6 || h > .6) discard;
  if (isBank(P)){ if (rd.y > -1e-5) discard; float x = max(line.x, 0.); w = smoothstep(1., .6, x/min(18.*k, .14/line.y)); dark = .68*w+.22*exp(-sq(x/(1.4*k))); }
  else { if (h < -.08 || h > .4) discard; float g = length(vec2(min(up(vec2(1,0), P.y), up(vec2(-1,0), P.y)), min(up(vec2(0,1), P.y), up(vec2(0,-1), P.y)))), H = clamp(5.*g, .0015, .24); w = smoothstep(H, H*.25, h); dark = .6*w; }
  if (w < .004) discard; vec3 V = -rd, N = normalize(mix(octD(texelFetch(gB, ivec2(gl_FragCoord.xy), 0).xy), vec3(0,1,0), .75)), R = reflect(-V, N); o = vec4(shine(normalize(vec3(R.x, abs(R.y)+.02, R.z)))*w*w*(1.-.8*dark*dark)*.22*(.02+.98*pow5(1.-saturate(dot(N, V)))), 1.-dark); }`;
