// Shader text of the water family: what every sheet shares, black glass, living water.
import { PRECISION, COMMON, SH_EVAL, FOG, BRDF } from './common.js';
import { G_DECL } from '../core/globals.js';
import { RIPPLE_GLSL } from '../world/ripples.js';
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
// a line w metres wide that never gets thinner than a pixel, only dimmer. aa = metres per pixel across it
float thin(float x, float w, float aa){ float k = max(w, aa*.8); return exp(-sq(x/k))*w/k; }
// slope of a ring that has travelled: sharp in front, finer and finer behind. x = metres ahead of the front; y = how strongly it curves, without the beat
vec2 ring(float x, float size, float foot){ float s = x/size; if (s > 1.4 || s < -9.) return vec2(0); float f = (3.-s*.42)/size; return vec2(cos(s*(3.-s*.21)), f)*(s > 0. ? exp(-s*s*5.) : exp(s*.5))*exp(-sq(foot*f*.42)); }
// xy = slope, z = light on the lines, w = curvature
vec4 rings(vec3 P, float foot, float aa){ vec4 r = vec4(0);
  if (uCall.w >= 0.){ vec2 q = P.xz-uCall.xz; float L = max(length(q), .05), x = L-uCall.w*34., k = exp(-uCall.w*.75); vec2 a = ring(x, .42, foot)*.16*k; r.xyw += vec3(q/L*a.x, a.y); r.z += (thin(x, .035, aa)*7. + thin(x+1.1, .018, aa)*3. + thin(x+2., .012, aa)*1.6 + exp(-abs(x)*1.7)*.05)*k; }
  if (uWaveGlow > .002){ float e = waveEdge(P); for (int i=0;i<8;i++){ vec4 w = uWaves[i]; if (w.w > 0.){ vec2 q = P.xz-w.xz; float L = max(length(q), .05), x = L+e-w.w, s = 1.+min(w.w, 500.)*.004; vec2 a = ring(x, 1.1*s, foot)*.26*uWaveGlow; r.xyw += vec3(q/L*a.x, a.y); r.z += (thin(x, .07*s, aa)*9. + thin(x+2.3*s, .03, aa)*3. + thin(x+4.1*s, .02, aa)*1.4 + (x < 0. ? exp(x/(5.*s)) : exp(-x*1.4))*.14)*uWaveGlow; } } }
  return r; }
vec2 bendRing(vec4 r, float T){ return r.xy/(1.+7.*r.w*T); } // like bend()
`;

/** the sheet is a full-screen triangle that intersects the plane itself: no cracks, no far edge, and the eye may pass through it */
export const SHEET_VS = /* glsl */`${PRECISION}
in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }`;

const HEAD = (sky, extra) => /* glsl */`${PRECISION}${G_DECL}${COMMON}${SH_EVAL}${FOG}${BRDF}${RIPPLE_GLSL}${WAVES_GLSL}
layout(location=0) out vec4 o; layout(location=1) out vec4 oVel; layout(location=2) out vec4 oLin;
uniform sampler2D tMirror, tMirrorV, tScene, tBelow, tPortal; uniform samplerCube tEnvM; uniform vec4 uAbsorb, uEye, uPortal; uniform vec3 uDeep, uShallow; uniform float uGuard, uGain, uOpen;
${SKY(sky)}
${extra || 'vec3 waterExtra(vec3 P, vec3 N, vec3 V, float dist, float F){ return vec3(0); }'}
// colour, how little the past can be trusted, screen motion, depth along the view
void put(vec3 c, float react, vec2 vel, float z){ float n = uProjInfo.z, f = uProjInfo.w; o = vec4(max(c, vec3(0)), react); oVel = vec4(vel, 0., 6.); oLin = vec4(z); gl_FragDepth = z > 9e4 ? 1. : min((f-n*f/z)/(f-n), .9999999); }
uniform float uMem; vec3 memory(vec3 d, float lod){ return textureLod(tEnvM, d, lod).rgb*uMem; }  // blurred light of the remembered sky
vec3 skyR(vec3 d, float k){ rRes = vec4(uRes.xy, uRes.zw*k); vec3 c = skyColor(d, uMirrorLife, 1.); return k > 26. ? mix(c, memory(d, 1.5), smoothstep(26., 70., k)) : c; }
vec3 veilColor(vec3 rd){ return memory(normalize(vec3(rd.x, .10, rd.z)), 2.6)*uFogColor; }

// ---- solids in the mirror. The reflected ray is followed to the distance the mirror pass stored, so contact stays glued and far things swing fully
vec2 mirrorUV(vec3 Q){ vec4 c = uVPJ*vec4(Q.x, 2.*uWaterY-Q.y, Q.z, 1.); return c.xy/max(c.w, 1e-3)*uGuard*.5+.5; }
vec4 solidAt(vec2 q){ vec2 e = min(q, 1.-q); return textureLod(tMirror, q, 0.)*smoothstep(0., .015, min(e.x, e.y)); }
float nearD; // metres from the glass to the nearest solid this pixel could show
vec4 solids(vec3 P, vec3 rd, Rip rp, vec4 rg, vec2 g, float t, float T, vec2 uv, out vec4 mv, out vec2 q){
  q = (uv-.5)*uGuard+.5; vec2 sz = vec2(textureSize(tMirrorV, 0)); ivec2 mx = ivec2(sz)-1; float D = 1e4; for (int i=-1;i<2;i++){ float d = texelFetch(tMirrorV, clamp(ivec2((q+vec2(0., float(i)*.035))*sz), ivec2(0), mx), 0).z; if (d > 0.) D = min(D, max(d-t, .05)); }
  nearD = D; T *= D/(t+D); g += bend(rp, T)+bendRing(rg, T); if (D > 9e3 && dot(g, g) < 1e-7){ mv = vec4(0); return vec4(0); } vec3 R = reflect(rd, normalize(vec3(-g.x, 1., -g.y))); R.y = abs(R.y)+1e-5;
  if (dot(g, g) > 1e-9) for (int i=0;i<3;i++){ float d = texelFetch(tMirrorV, clamp(ivec2(q*sz), ivec2(0), mx), 0).z; q = mirrorUV(P+R*(d > 0. ? max(d-t, .015) : 5e3)); }
  mv = texelFetch(tMirrorV, clamp(ivec2(q*sz), ivec2(0), mx), 0); return solidAt(q); }
vec2 uvPrev(vec3 d){ vec4 c = uPrevVP*vec4(uPrevCam+d*1e4, 1.); return c.xy/c.w*.5+.5; } // where a direction stood on the last screen
`;

export const GLASS_FS = (sky, extra) => /* glsl */`${HEAD(sky, extra)}
uniform vec4 uGlass, uGlass2;   // breath, inner world, dust, gold · ghost, softness of the far glass, light through, light on crests

// long slow swell, xy = slope, seen from height h at distance t (held short of tearing, like bend). What a pixel can no longer hold is returned as spread (z)
vec3 breath(vec2 p, float time, float h, float t, float foot, float amp){ vec3 r = vec3(0); float L = 122., a = .0062*amp; mat2 m = rot2(1.13);
  for (int i=0;i<3;i++){ vec3 n = gnoised(p/L+vec2(.013,-.009)*time*(1.+float(i)*.8)+float(i)*7.3); float w = exp(-sq(foot/L*1.5)), b = min(a, .034*h*L/(t*t)); r.xy += n.yz*b*w; r.z += b*b*(1.-w*w); p = m*p; L *= .41; a *= .7; } return r; }

// light that drifts at real depths under the glass: parallax tells the eye there is no floor
#ifndef DEEP
#define DEEP 4
#endif
vec3 innerWorld(vec3 P, vec3 rd, float t, float px, float calm, float gap){ const float D[6] = float[6](1.7, 14., .55, 5., 38., 95.); vec3 c = vec3(0); float inv = 1./max(-rd.y, .02);
  for (int i=0;i<DEEP;i++){ float d = D[i], near = d < 6. ? calm : 1.; if (near < .03) continue; float L = (t+d*inv), cell = .55*d+.12; vec2 q = (P.xz+rd.xz*inv*d)/cell + vec2(.011,.007)*uTime/(1.+d*.1)*float(1+(i&1)) + float(i)*17.3; vec2 id = floor(q); vec3 h = hash32(id+float(i)*131.); if (h.z > .42) continue; vec2 f = q-id-.22-h.xy*.56; vec3 k = hash32(id+float(i)*131.+57.);
    float r = .0035+.011*pow(k.x, 6.), aa = max(L*px*.8/cell, r), e = exp(-dot(f,f)/(aa*aa))*sq(r/aa) + .00016*k.x*k.x/(dot(f,f)+.0022)*smoothstep(.2, .05, length(f)); c += e*mix(vec3(1.,.62,.28), vec3(.55,.75,1.), smoothstep(.35,.65,k.y))*(.55+.45*sin(uTime*(.4+k.z*1.3)+k.y*TAU))*exp(-d*inv*.006)*near; }
  if (gap < .01) return c*4.2; vec3 far = memory(normalize(vec3(rd.x, .6+abs(rd.y), rd.z)), 2.2); float v = 0.; // closed glass is black; only where it opens does thin smoke of the same light drift
  for (int i=0;i<DEEP/2;i++){ float d = 3.+float(i)*float(i)*11.; vec3 q = vec3(P.xz+rd.xz*inv*d, d*2.7).xzy*(.085/(1.+float(i)*1.1)); vec4 n = textureLod(tNoise3, q+vec3(.0021,.0008,-.0013)*uTime, 0.); v += pow(saturate(1.-abs(n.w-.5)*5.5), 5.)*(.35+n.x)*exp(-d*inv*.012); }
  return c*4.2 + far*v*.10*gap; }

// dust: only visible where some light rakes over it
float dust(vec2 p, float aa){ float s = 0.; vec2 q = p*rot2(.6); for (int i=0;i<2;i++){ float cell = i == 0 ? .06 : .17; vec2 id = floor(q/cell); vec3 h = hash32(id+float(i)*51.); if (h.z < .5){ float r = mix(.0007, .0021, pow(h.z*2., 5.))*(1.+float(i)), a = max(aa*.7, r); vec2 f = q-(id+.2+h.xy*.6)*cell; s += exp(-dot(f,f)/(a*a))*sq(r/a); } q = q*rot2(1.1)+3.7; } return s; }

// kintsugi: hairline seams that light where gold was poured, and close again from the outside in
float seams(vec2 p, float e, float aa){ vec2 w = gnoised(p*1.7).yz*.11; float sc = 5.6; vec2 v = voroEdge((p+w)*sc), v2 = voroEdge((p-w*.7)*sc*2.6+9.); float d = v.x/sc, d2 = v2.x/(sc*2.6); float a = smoothstep(.10+.42*v.y, .28+.55*v.y, e), b = smoothstep(.5+.3*v2.y, .8+.2*v2.y, e); return thin(d, .0055*(.4+e), aa)*a + thin(d2, .0035, aa)*b*.5; }

// a lip of liquid at distance s from an edge, w wide: it drags the picture into arcs
vec2 lip(vec2 q, float r, float s, float w){ return q/max(r, 1e-3)*(-1.5*s/w*exp(-sq(s/w))); }

// ---- the Eye: a round hole in the water, uEye = x, z, radius, openness
float eyeRadius(){ float k = saturate(uEye.w); return uEye.z*k*k*(3.-2.*k); }
vec2 eyeSlope(vec2 q, float r, float s, float foot){ float R = max(uEye.z, .01); return lip(q, r, s, .085*R*sqrt(saturate(uEye.w)))*saturate(uEye.w*3.) + (s > 0. ? q/max(r, 1e-3)*sin(s/R*34.+uTime*2.2)*exp(-s/R*3.4)*.05*saturate(uEye.w*2.)*exp(-sq(foot*34./R*.4)) : vec2(0)); }
// looking through: a cut edge of glass engraved like a watch, then the galaxy itself, nearer than any reflection
vec3 eyeView(vec3 P, vec3 rd, vec2 uv, float R, float px, float t){
  vec2 q = P.xz-uEye.xy; float A = max(dot(rd.xz, rd.xz), 1e-6), B = dot(q, rd.xz), u = (-B+sqrt(max(B*B-A*(dot(q,q)-R*R), 0.)))/A, dn = -rd.y*u, H = .17*uEye.z; vec3 gold = vec3(1.,.58,.23);
  vec2 lens = q/max(R, .01); float l2 = dot(lens, lens); vec3 d = normalize(vec3(rd.x, -rd.y, rd.z)+vec3(lens.x, 0., lens.y)*l2*l2*.35); vec3 c = skyR(d, 1.)*1.9 + memory(d, 2.5)*.35;
  if (uPortal.w > .5) c = textureLod(tPortal, clamp(uv+(uVP*vec4(lens.x, 0., lens.y, 0.)).xy*l2*l2*.02, .001, .999), 0.).rgb; else c += uPortal.rgb;
  if (dn < H){ float aa = (t+u)*px, h = dn/H; vec3 W = P+rd*u; float an = atan(W.z-uEye.y, W.x-uEye.x);
    float cut = thin(abs(fract(h*4.)-.5)*H/4., .004*R, aa)+.6*thin(abs(fract(an/TAU*72.)-.5)*TAU*R/72., .004*R, aa)*step(fract(h*3.5), .5), sp = pow(1.-h, 3.); c = c*.12 + gold*(cut*(.35+2.*sp)+sp*.7+.02)*(1.+.25*sin(an*3.+uTime*.7)); }
  return c; }

// ---- under the glass the reflection is a place: below us the living sky, above us a round window with the old world in it, and mirror all around the window
void beneath(vec2 uv, vec3 rd, float z, float fwd, float px){
  float t = rd.y > 1e-5 ? (uWaterY-uCam.y)/rd.y : 1e9, zz = z; vec3 c;
  if (t*fwd < z){ vec3 P = uCam+rd*t; float foot = t*px/max(rd.y, 2e-4); vec2 g = breath(P.xz, uTime, uWaterY-uCam.y, t, foot, uGlass.x).xy + bend(ripples(P.xz, .1), t*t/(uWaterY-uCam.y)); vec3 N = normalize(vec3(g.x, -1., g.y)), T = refract(rd, N, 1.333), R = reflect(rd, N); float nv = saturate(dot(-rd, N)), fr = dot(T, T) < .5 ? 1. : .02+.98*pow5(1.-saturate(-dot(T, N)));
    c = mix(textureLod(tScene, clamp(uv+g*.25, .002, .998), 0.).rgb, skyR(normalize(vec3(R.x, abs(R.y)+1e-4, R.z)), 1.5)*.85, fr) + uEmber.rgb*exp(-sq((nv-.661)*30.))*.35; zz = t*fwd; }
  else if (z < 60.) c = textureLod(tScene, uv, 0.).rgb;
  else { vec4 m = solidAt((uv-.5)*uGuard+.5); c = skyR(vec3(rd.x, abs(rd.y), rd.z), 1.)*(1.-m.a)+m.rgb + innerWorld(uCam, vec3(rd.x, -abs(rd.y), rd.z), 0., px, 1., 1.)*uGlass.y*2.; }
  put(mix(c, veilColor(rd), exp(-abs(rd.y)*38.)), .1, uv-uJitter-uvPrev(rd), zz); }

void main(){
  vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 rd = viewRay(uv); float z = linZ(uv), fwd = max(dot(rd, uCamFwd), 1e-3), h = uCam.y-uWaterY, px = 2.*uProjInfo.y*uRes.w; if (h < 0.){ beneath(uv, rd, z, fwd, px); return; }
  if (rd.y > -1e-6) discard; float t = min(h/-rd.y, 1e6), fz = t*fwd; if (z < 9e4 && fz > z) discard; vec3 P = uCam+rd*t;
  float foot = t*px/max(-rd.y, 2e-4), aa = min(foot, t*px*3.);   // metres per pixel along the view, and across a line on average

  // openings. The whole sheet opens like an iris from the Pilgrim to the horizon (uOpen); the Eye is a hole of its own
  float k0 = saturate(uOpen), iR = 2.2*(exp(k0*15.)-1.), iw = .3+.05*iR, ir = length(P.xz-uPlayer.xz), is = k0 > 0. ? ir-iR : 1e4, op = k0 > 0. ? smoothstep(iw*.5, -iw*.5, is)*mix(.45, 1., smoothstep(.1, 1., k0))*smoothstep(0., .09, -rd.y) : 0., iG = exp(-iR/160.)*saturate(k0*40.);
  vec2 eq = P.xz-uEye.xy; float er = length(eq), eR = eyeRadius(), es = uEye.w > .001 ? er-eR : 1e4;

  // the surface: perfectly still where we stand, a long shallow swell far out, and whatever touched it
  float amp = uGlass.x*(.10+.90*smoothstep(6., 70., t))*(1.-.6*op); vec3 sw = breath(P.xz, uTime, h, t, foot, amp); Rip rp = ripples(P.xz, aa); vec4 rg = rings(P, foot, aa);
  float T = t/max(-rd.y, 1e-4); vec2 g0 = vec2(0); if (es < 1e3) g0 += eyeSlope(eq, er, es, foot); if (abs(is) < iw*4.) g0 += lip(P.xz-uPlayer.xz, ir, is, iw*1.6)*iG*.28/(1.+t*.05); vec2 gs = slope(rp)+rg.xy, g = g0+bend(rp, T)+bendRing(rg, T); float bent = dot(g, g); vec2 gt = g+sw.xy;
  vec3 N = normalize(vec3(-gt.x, 1., -gt.y)); float nv = max(dot(N, -rd), .001), fr = .02+.98*pow5(1.-nv), F = mix(mix(fr, 1., uGain), 1.7, op);

  // the reflection. k = how many pixels' worth of sky this pixel gathers: curved or distant water gathers more, so its stars dim and melt instead of sparkling
  vec3 R = reflect(rd, N); R = normalize(vec3(R.x, abs(R.y)+1e-5, R.z)); vec3 dx = dFdx(R), dy = dFdy(R); float kf = (sq(t*2.7e-5*uGlass2.y)+4.*sw.z)/(px*px), k = clamp(sqrt(max(max(dot(dx,dx), dot(dy,dy))/(px*px), fwd*fwd*fwd)+kf), .3, 90.); kf = sqrt(1.+kf);
  float seen = sq(smoothstep(0., .062, -rd.y))*exp(-sq(t/520.)); vec3 sky = mix(memory(R, 1.4), skyR(R, k), mix(1., seen, uGlass2.y)); // towards the horizon points melt into light
  if (op > .01) sky += op*(skyR(normalize(R*700.+vec3(P.x, 0., P.z)).zxy, max(k, 1.15))*.4 + memory(R, 1.)*.35); // opened: a nearer field of stars that slides against the far one
  vec4 cb = uVPJ*vec4(uCam+vec3(R.x, -R.y, R.z)*1e4, 1.); vec4 bl = cb.w > 0. ? textureLod(tBelow, clamp(cb.xy/cb.w*.5+.5, .001, .999), 0.) : vec4(0); sky = sky*(1.-saturate(bl.a))+bl.rgb;
  vec4 mv; vec2 q; vec4 m = solids(P, rd, rp, rg, g0+sw.xy, t, T, uv, mv, q); if (kf > 1.5 && m.a > .003){ vec2 dv = vec2(0., uRes.w*uGuard*min(kf, 12.)*.55); m = (m*2.+solidAt(q+dv)+solidAt(q-dv))*.25; } vec3 refl = m.rgb+sky*(1.-m.a);
  
#ifndef LOW
  if (nearD < 60.) refl += solidAt(q+vec2(0., .16*uGuard/(uProjInfo.y*(t+nearD)))).rgb*uGlass2.x*exp(-t*.04)*(1.-op); // second face of the slab
#endif
  // where this same point of light stood a frame ago: its ray is followed back through the glass as it was (the swell is too wide to change in one frame)
  vec3 Pp = uPrevCam+rd*max(uPrevCam.y-uWaterY, 0.)/-rd.y; vec2 gp = sw.xy + g + (bent > 1e-9 ? bend(ripples(Pp.xz, aa), T)-bend(rp, T) : vec2(0)); vec2 flat_ = uvPrev(rd), inf = uvPrev(reflect(R, normalize(vec3(-gp.x, 1., -gp.y)))), here = uv-uJitter, vel = m.a > .5 && mv.w > 0. ? mv.xy+flat_-inf : here-inf;

  // below: only light passes through black glass
  float dep = max(z-fz, 0.)/fz*t*-rd.y, look = 1.-fr; vec4 sc = textureLod(tScene, clamp(uv-N.xz*.04/(1.+fz*.05), .001, .999), 0.); vec3 dc = uCam-uPrevCam; float calm = exp(-dot(dc, dc)/max(uDt*uDt, 1e-6)*.012); // near specks would streak past a surfer: only stars may shine then
  vec3 c = refl*F + uDeep; if (look > .15) c += innerWorld(P, rd, t, px, calm, op)*uGlass.y*look*look*(1.+1.6*op);
  if (z < 9e4 && sc.a > .5){ vec3 b = sc.rgb*exp(-dep*uAbsorb.rgb*uAbsorb.w*.05); c = c*(1.-.55*saturate(lum(b)*2.)*look)+b*uGlass2.z*look; }

  // light on the liquid: the ember we carry on every slope near us, and thin lines exactly on the crests (distance to a crest = slope / curvature)
  vec3 Le = uPlayer+vec3(0,1.25,0)-P; float d2 = dot(Le,Le); vec3 ember = uEmber.rgb*uEmber.w/(1.+d2*.35), heaven = memory(vec3(0,1,0), 5.); float act = saturate(dot(gs, gs)*400.); vec3 H = normalize(Le*inversesqrt(d2)-rd), Ns = normalize(vec3(-gs.x, 1., -gs.y));
  if (act > .01) c += ember*min(D_GGX(saturate(dot(Ns,H)), sqrt(.0004+.02*saturate(aa*4.))), 90.)*(fr+.06)*.14*act;
  float cr = crests(rp, aa); vec3 ink = vec3(0); if (cr > .002) ink = cr*(.55+.9*saturate(gnoise(P.xz*.9+uTime*.05)+.4))*(heaven*7.+ember*.9+uEmber.rgb*.25)*uGlass2.w; // thick and thin, like a brush
  c += uEmber.rgb*rg.z*(.3+.7*uGlass.w);
  // gold: a drawn stroke that comes apart into threads as it cools; footprints that crack into seams and heal
  float E = rp.gold; if (E > .012){ float ln; if (rp.line < 8.){ float a = saturate((.88-E)*4.); vec2 w = vec2(gnoise(P.xz*.62), gnoise(P.zx*.47+5.))*a; // one line under the foot, then three threads that weave
      ln = thin(rp.line-w.x*.20, .0015+.005*E*E, aa)*(.8+3.6*E*E) + (thin(rp.line-w.y*.42, .0022, aa)+thin(rp.line+w.x*.5+w.y*.16, .0018, aa))*a*E*4. + exp(-abs(rp.line)*26.)*E*E*.07; } else ln = seams(P.xz, E, aa)*(1.+10.*E*E)+E*E*E*.13;
    ink += mix(vec3(1.,.36,.05), vec3(1.,.72,.34), E)*ln*uGlass.w*smoothstep(0., .2, E); }
  c += ink; if (lum(ink) > .3*lum(c)){ vec4 ps = uPrevVP*vec4(P, 1.); vel = here-(ps.xy/ps.w*.5+.5); } // lines lie on the glass and move with it, not with the sky
  // skin of the glass: dust, the ghost of a hand, and the line where it climbs what stands in it
  if (uGlass.z*calm > .03 && t < 26.){ vec3 rake = ember*.8+heaven*.9+memory(R, 3.)*.5; float sm = textureLod(tNoise2, P.xz*.31, 0.).x*textureLod(tNoise2, P.zx*.83+.37, 0.).z; c += rake*exp(-t*.13)*uGlass.z*calm*(1.-op)*(dust(P.xz, t*px)*1.4 + smoothstep(.22,.55,sm)*.014); }
  if (z < 9e4 && sc.a < .5){ float w = max(.02, foot*.55); c += (memory(R, 2.)*1.2+ember*.35)*exp(-dep/w)*min(1., .05/w+.25)*(1.-op); }

  c += waterExtra(P, N, -rd, t, F); c = mix(c, veilColor(rd), fogAmount(uCam, P)*(1.-.7*op)); float react = saturate(bent*160.)*.3+saturate(E*2.)*.2+saturate(rg.z+rg.w*2.)*.3; vec3 rim = vec3(1.,.56,.21);
  if (abs(is) < iw*12.){ c += rim*iG*(thin(is, .012+.006*iR, aa)*6. + thin(is-iw*.8, .004+.002*iR, aa)*1.5 + exp(-abs(is)/iw*2.)*.22); react = max(react, .4*exp(-sq(is/iw))); }
  if (es < 1e3){ float w = max(aa, .004*uEye.z), in_ = smoothstep(w, -w, es), b = saturate(uEye.w*4.); if (in_ > 0.){ c = mix(c, eyeView(P, rd, uv, eR, px, t), in_); react = mix(react, .12, in_); vel = mix(vel, here-flat_, in_); }
    c += rim*b*(thin(es, .009*uEye.z, aa)*9. + thin(es-.05*uEye.z, .0025*uEye.z, aa)*2.4 + exp(-abs(es)/(.045*uEye.z))*.5 + (es > 0. ? exp(-es/(.32*uEye.z))*.10 : 0.)); }
  put(c, react, vel, min(fz, 8e4)-min(.02, fz*1e-4)); }  // a hair nearer than the plane: the temporal filter then trusts our motion, not its own guess
`;

/** what the water does to the things that stand in or over it: the lower half of their world is the remembered sky, and every ripple is a lens */
export const LIGHT_FS = /* glsl */`${SH_EVAL}${RIPPLE_GLSL}${WAVES_GLSL}
uniform sampler2D gA, gB; uniform samplerCube tEnvM; uniform vec3 uBounce; // sky from below, caustics, rings
void main(){ float z = linZ(vUV); if (z > 1500.) discard; vec3 P = worldFrom(vUV, z); float h = P.y-uWaterY; if (h < -.03 || uCam.y < uWaterY) discard; ivec2 ip = ivec2(gl_FragCoord.xy); vec3 a = texelFetch(gA, ip, 0).rgb, N = octD(texelFetch(gB, ip, 0).xy); a = a*a+.035;
  vec3 L = shIrr(vec3(N.x, -N.y, N.z))*(.5-.5*N.y)*uBounce.x;
  if (h < 8. && z < 140.){ vec2 q = P.xz+N.xz*h*.8; Rip r = ripples(q, .08+h*.12); float fo = 1./max(abs(1.+1.8*h/(1.+h*.9)*dot(r.cv, vec2(1))), .25)-1., fade = exp(-h*.7); vec4 rg = rings(vec3(q.x, uWaterY, q.y), .02, .05+h*.1);
    L += textureLod(tEnvM, normalize(vec3(N.x, 1., N.z)), 4.).rgb*max(fo, -.6)*fade*uBounce.y*2.2 + uEmber.rgb*rg.z*fade*uBounce.z; }
  o = vec4(max(a*L, vec3(0)), 0.); }`;

/** light that rises from the glass and hides the seam between the two skies. Drawn over everything, both sides of the horizon */
export const VEIL_FS = /* glsl */`${FOG}
uniform samplerCube tEnvM; uniform vec4 uVeil; uniform float uOpen; // angular density at the horizon, unused, density and height of the wide glow
float layer(float h, float dy, float L, float H){ float e0 = exp(-h/H), d = dy*L/H; return e0*L*(abs(d) > 1e-3 ? (1.-exp(-d))/d : 1.); }
void main(){ float h = uCam.y-uWaterY; if (h < 0.) discard; float z = linZW(vUV); vec3 rd = viewRay(vUV); float L = z > 7e4 ? 9e4 : z/max(dot(rd, uCamFwd), .05), dy = rd.y; if (dy < 0.) L = min(L, h/-dy); float drift = 1.+.5*gnoise(normalize(rd.xz)*3.1+vec2(uTime*.013, -uTime*.009));
  float H = max(h*1.443, 1.), a = 1.-exp(-2.*uVeil.x/H*drift*(1.-.25*uOpen)*layer(h, dy, L, H)), b = 1.-exp(-uVeil.z*layer(h, dy, L, uVeil.w)); // half the light lies above the eye and half below, so both sides of the line are equally bright
  a *= sqrt(a); b *= b; // hugs the line: a few degrees away black is black again
  vec3 n = textureLod(tEnvM, normalize(vec3(rd.x, .10, rd.z)), 2.6).rgb*uFogColor, w = textureLod(tEnvM, normalize(vec3(rd.x, .22, rd.z)), 3.2).rgb*uFogColor; o = vec4(mix(w*b, n*.9, a), a+b*.5*(1.-a)); }`;

// ---------------------------------------------------------------------------------------------------------------- living water
const POOL = /* glsl */`
uniform vec4 uPool, uPool2; // wave steepness, wave size (m), rain, foam · flow xz (m/s), caustics, height of the wet band (m)
// small wind waves carried by the flow; a nearly calm pool is held short of tearing its picture (T: see bend). xy = slope, z = slope variance the pixel cannot hold
vec3 chop(vec2 p, float foot, float T){ vec3 r = vec3(0); float L = uPool.y*2.6, a = .058*uPool.x, keep = mix(.03, 9., smoothstep(.06, .35, uPool.x))/T; for (int i=0;i<7;i++){ float an = float(i)*2.4, w = exp(-sq(foot/L*1.5)), a0 = a; a = min(a, keep*L); vec3 n = gnoised((p-uPool2.xy*uTime+vec2(cos(an), sin(an))*uTime*.42*sqrt(L))/L+float(i)*11.7); r.xy += n.yz*a*w; r.z += a*a*(1.-w*w); L *= .53; a = a0*1.06; } return r; }
// every drop opens one ring. xy = slope, z = the bead that jumps up
vec3 rainRings(vec2 p, float k, float foot){ vec3 r = vec3(0); if (k <= .001 || foot > .22) return r; for (int i=0;i<3;i++){ float c = .52+.2*float(i); vec2 q = p/c+float(i)*7.7, id = floor(q); float ph = hash12(id+float(i)*31.), T = uTime*(.9+.3*ph)+ph*9., f = fract(T); vec3 h = hash32(id+floor(T)*17.3+float(i)*3.1); if (h.z > k) continue;
    vec2 d = (q-id-.3-h.xy*.4)*c; float L = length(d), x = L-f*c*.5; r.xy += d/max(L, 1e-3)*sin(x*92.)*exp(-sq(x/.044))*(1.-f)*(1.-f)*smoothstep(c*.5, c*.3, L)*.55; r.z += exp(-dot(d,d)/.0002)*smoothstep(.12, .0, f); } return r*exp(-sq(foot*13.)); }
// light gathered by moving water into threads
float web(vec2 p, float lod){ float t = uTime; vec2 w = (textureLod(tNoise2, p*.045+t*.006, lod*.5).xz-.5)*.16; float a = 1.-textureLod(tNoise2, p*.115+w+vec2(t*.013, t*.005), lod).a, b = 1.-textureLod(tNoise2, p*.083-w.yx*1.2-vec2(t*.007, t*.012)+.37, lod).a; a *= a; b *= b; return a*a*a*a*.9+b*b*b*b*.7+a*b*.55; }
vec3 waterLight(vec3 P){ return shIrr(vec3(0,1,0))*uAmbient + uSunColor*max(uSunDir.y, 0.)*terrainSun(P)*sunShadowFast(P); } // what falls on the sheet
`;

export const POOL_FS = (sky, extra) => /* glsl */`${HEAD(sky, extra)}${SHADOW_GLSL}${POOL}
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
  vec2 g = ch.xy+ra.xy+slope(rp)*.8+rg.xy; vec3 N = normalize(vec3(-g.x, 1., -g.y)); if (dot(N, -rd) < .04) N = normalize(N+rd*(dot(N, rd)+.04)); float nv = max(dot(N, -rd), .04), F = .02+.98*pow5(1.-nv)/(1.+sqrt(var)*9.);
  // through it: the bed, bent, drowned in its own colour
  vec3 rt = refract(rd, N, .75), r0 = refract(rd, vec3(0,1,0), .75); vec4 ca = uVPJ*vec4(P+rt*(dv0/max(-rt.y, .3)), 1.), cb = uVPJ*vec4(P+r0*(dv0/max(-r0.y, .3)), 1.); vec2 uq = clamp(uv+(ca.xy/max(ca.w, 1e-3)-cb.xy/max(cb.w, 1e-3))*.5, .001, .999); float zq = linZ(uq); if (zq < fz+.01){ uq = uv; zq = z; }
  bool open = zq > 9e4; vec3 Pq = worldFrom(uq, min(zq, 4e3)), fall = waterLight(P); float dv = open ? 40. : max(uWaterY-Pq.y, 0.), Lw = dv/max(-rt.y, .6); vec3 bed = open ? vec3(0) : textureLod(tScene, uq, 0.).rgb;
  vec3 c = bed*exp(-uAbsorb.rgb*(Lw+dv*.7)) + mix(uShallow, uDeep, 1.-exp(-dv*.6))*fall*(1.-exp(-(Lw+dv*.5)*uAbsorb.w));
  // on it: solids from the mirror world, then its sky
  vec3 R = reflect(rd, N); R = normalize(vec3(R.x, abs(R.y)+1e-4, R.z)); vec3 dx = dFdx(R), dy = dFdy(R); float k = clamp(sqrt(max(max(dot(dx,dx), dot(dy,dy))/(px*px), 1.)+var*2./(px*px)), 1., 90.); vec4 mv; vec2 q; vec4 m = solids(P, rd, rp, rg, (ch.xy+ra.xy)*.6, t, T, uv, mv, q); float sp = min(sqrt(var)*.5, .03); if (sp > .002){ vec2 d = vec2(0., sp); m = (m*2.+solidAt(q+d)+solidAt(q-d)+solidAt(q+d*2.)*.6+solidAt(q-d*2.)*.6)/5.2; }
  rRes = vec4(uRes.xy, uRes.zw*min(k, 14.)); vec3 sky = skyColor(R, uMirrorLife, lum(uSunColorM) > .6 ? .4 : 1.); if (k > 14.) sky = mix(sky, memory(R, 1.+sqrt(var)*6.), smoothstep(14., 40., k)); // by day the sun is added below, filtered
  vec3 rf = m.rgb+sky*(1.-m.a); bool shown = lum(rf)*F > lum(c)*(1.-F); c = mix(c, rf, F);
  vec3 H = normalize(uSunDir-rd); float sun = terrainSun(P)*sunShadowFast(P); c += uSunColor*sun*min(D_GGX(saturate(dot(N,H)), sqrt(.0001+var)), 400.)*.5*(.02+.98*pow5(1.-saturate(dot(H,-rd))))*.25/max(nv, .15);
  // foam: lace that breathes along the shore, and what was churned
  float lod = log2(max(aa*240., 1.)), la = smoothstep(.42, .06, textureLod(tNoise2, P.xz*.19-uPool2.xy*uTime*.19+N.xz*.05, lod).a)*.8+smoothstep(.36, .04, textureLod(tNoise2, P.zx*.47+.3, lod).a)*.5, sw = .5+.5*sin(dv0*24.-uTime*.8+gnoise(P.xz*.5)*5.);
  float foam = saturate(la*(exp(-dv0/.045)*.9+sw*sw*sw*exp(-dv0/.16)*.9+saturate(length(slope(rp))*3.-.5)))*uPool.w; c = mix(c, fall*.75, foam*.9);
  // the Pilgrim's gold floats here too
  vec3 Le = uPlayer+vec3(0,1.25,0)-P; vec3 ember = uEmber.rgb*uEmber.w/(1.+dot(Le,Le)*.35); c += crests(rp, aa)*(memory(vec3(0,1,0), 5.)*1.5+ember*.5) + uEmber.rgb*rg.z*.5 + ra.z*(memory(vec3(0,1,0), 4.)*2.); float E = rp.gold; c += mix(vec3(1.,.36,.05), vec3(1.,.72,.34), E)*E*E*((rp.line < 8. ? thin(rp.line, .006, aa)*2.4+exp(-abs(rp.line)*7.)*.12 : .10+.5*la*E))*step(.012, E);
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
