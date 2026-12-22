// Shader text of the water family: what every sheet shares, then black glass.
import { PRECISION, COMMON, SH_EVAL, FOG, BRDF } from './common.js';
import { G_DECL } from '../core/globals.js';
import { RIPPLE_GLSL } from '../world/ripples.js';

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
// slope of a ring that has travelled: sharp in front, finer and finer behind. x = metres ahead of the front
float ring(float x, float size, float foot){ float s = x/size; if (s > 1.4 || s < -13.) return 0.; float env = s > 0. ? exp(-s*s*5.) : exp(s*.36), f = (3.-s*.42)/size; return cos(s*(3.-s*.21))*env*exp(-sq(foot*f*.42)); }
// xy = slope, z = light on the lines
vec3 rings(vec3 P, float foot, float aa){ vec3 r = vec3(0);
  if (uCall.w >= 0.){ vec2 q = P.xz-uCall.xz; float L = max(length(q), .05), x = L-uCall.w*34., k = exp(-uCall.w*.75); r.xy += q/L*ring(x, .42, foot)*.16*k; r.z += (thin(x, .035, aa)*7. + thin(x+1.1, .018, aa)*3. + thin(x+2., .012, aa)*1.6 + exp(-abs(x)*1.7)*.07)*k; }
  if (uWaveGlow > .002){ float e = waveEdge(P); for (int i=0;i<8;i++){ vec4 w = uWaves[i]; if (w.w > 0.){ vec2 q = P.xz-w.xz; float L = max(length(q), .05), x = L+e-w.w, s = 1.+min(w.w, 500.)*.004; r.xy += q/L*ring(x, 1.1*s, foot)*.26*uWaveGlow; r.z += (thin(x, .07*s, aa)*9. + thin(x+2.3*s, .03, aa)*3. + thin(x+4.1*s, .02, aa)*1.4 + (x < 0. ? exp(x/(5.*s)) : exp(-x*1.4))*.14)*uWaveGlow; } } }
  return r; }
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
vec3 memory(vec3 d, float lod){ return textureLod(tEnvM, d, lod).rgb; }  // blurred light of the remembered sky
vec3 skyR(vec3 d, float k){ rRes = vec4(uRes.xy, uRes.zw*k); vec3 c = skyColor(d, uMirrorLife, 1.); return k > 26. ? mix(c, memory(d, 1.5), smoothstep(26., 70., k)) : c; }
vec3 veilColor(vec3 rd){ return memory(normalize(vec3(rd.x, .10, rd.z)), 2.6)*uFogColor; }

// ---- solids in the mirror. The reflected ray is followed to the distance the mirror pass stored, so contact stays glued and far things swing fully
vec2 mirrorUV(vec3 Q){ vec4 c = uVPJ*vec4(Q.x, 2.*uWaterY-Q.y, Q.z, 1.); return c.xy/max(c.w, 1e-3)*uGuard*.5+.5; }
vec4 solidAt(vec2 q){ vec2 e = min(q, 1.-q); return textureLod(tMirror, q, 0.)*smoothstep(0., .015, min(e.x, e.y)); }
vec4 solids(vec3 P, vec3 rd, Rip rp, vec2 rg, vec2 g, float t, float T, vec2 uv, out vec4 mv, out vec2 q){
  q = (uv-.5)*uGuard+.5; vec2 sz = vec2(textureSize(tMirrorV, 0)); ivec2 mx = ivec2(sz)-1; float D = 1e4; for (int i=-1;i<2;i++){ float d = texelFetch(tMirrorV, clamp(ivec2((q+vec2(0., float(i)*.035))*sz), ivec2(0), mx), 0).z; if (d > 0.) D = min(D, max(d-t, .05)); }
  T *= D/(t+D); g += bend(rp, T)+rg/(1.+45.*length(rg)*T); vec3 R = reflect(rd, normalize(vec3(-g.x, 1., -g.y))); R.y = abs(R.y)+1e-5;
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
vec3 innerWorld(vec3 P, vec3 rd, float t, float px){ const float D[6] = float[6](.55, 1.7, 5., 14., 38., 95.); vec3 c = vec3(0); float inv = 1./max(-rd.y, .02);
  for (int i=0;i<6;i++){ float d = D[i], L = (t+d*inv), cell = .55*d+.12; vec2 q = (P.xz+rd.xz*inv*d)/cell + vec2(.011,.007)*uTime/(1.+d*.1)*float(1+(i&1)) + float(i)*17.3; vec2 id = floor(q); vec3 h = hash32(id+float(i)*131.); if (h.z > .42) continue; vec2 f = q-id-.22-h.xy*.56; vec3 k = hash32(id+float(i)*131.+57.);
    float r = .0035+.011*pow(k.x, 6.), aa = max(L*px*.8/cell, r), e = exp(-dot(f,f)/(aa*aa))*sq(r/aa) + .00016*k.x*k.x/(dot(f,f)+.0022)*smoothstep(.2, .05, length(f)); c += e*mix(vec3(1.,.62,.28), vec3(.55,.75,1.), smoothstep(.35,.65,k.y))*(.55+.45*sin(uTime*(.4+k.z*1.3)+k.y*TAU))*exp(-d*inv*.006); }
  vec3 far = memory(normalize(vec3(rd.x, .6+abs(rd.y), rd.z)), 2.2); float v = 0.; // veils: thin smoke of the same light
  for (int i=0;i<3;i++){ float d = 3.+float(i)*float(i)*11.; vec3 q = vec3(P.xz+rd.xz*inv*d, d*2.7).xzy*(.085/(1.+float(i)*1.1)); vec4 n = textureLod(tNoise3, q+vec3(.0021,.0008,-.0013)*uTime, 0.); v += pow(saturate(1.-abs(n.w-.5)*5.5), 5.)*(.35+n.x)*exp(-d*inv*.012); }
  return c*4.2 + far*v*.42; }

// dust: only visible where some light rakes over it
float dust(vec2 p, float aa){ float s = 0.; vec2 q = p*rot2(.6); for (int i=0;i<2;i++){ float cell = i == 0 ? .06 : .17; vec2 id = floor(q/cell); vec3 h = hash32(id+float(i)*51.); if (h.z < .5){ float r = mix(.0007, .0021, pow(h.z*2., 5.))*(1.+float(i)), a = max(aa*.7, r); vec2 f = q-(id+.2+h.xy*.6)*cell; s += exp(-dot(f,f)/(a*a))*sq(r/a); } q = q*rot2(1.1)+3.7; } return s; }

// kintsugi: hairline seams that light where gold was poured, and close again from the outside in
float seams(vec2 p, float e, float aa){ vec2 w = gnoised(p*1.7).yz*.11; float sc = 3.4; vec2 v = voroEdge((p+w)*sc), v2 = voroEdge((p-w*.7)*sc*2.6+9.); float d = v.x/sc, d2 = v2.x/(sc*2.6); float a = smoothstep(.10+.42*v.y, .28+.55*v.y, e), b = smoothstep(.5+.3*v2.y, .8+.2*v2.y, e); return thin(d, .0075*(.4+e), aa)*a + thin(d2, .0035, aa)*b*.5; }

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
  if (t*fwd < z){ vec3 P = uCam+rd*t; float foot = t*px/max(rd.y, 2e-4); vec2 g = breath(P.xz, uTime, uWaterY-uCam.y, t, foot, uGlass.x).xy + bend(ripples(P.xz), t*t/(uWaterY-uCam.y)); vec3 N = normalize(vec3(g.x, -1., g.y)), T = refract(rd, N, 1.333), R = reflect(rd, N); float nv = saturate(dot(-rd, N)), fr = dot(T, T) < .5 ? 1. : .02+.98*pow5(1.-saturate(-dot(T, N)));
    c = mix(textureLod(tScene, clamp(uv+g*.25, .002, .998), 0.).rgb, skyR(normalize(vec3(R.x, abs(R.y)+1e-4, R.z)), 1.5)*.85, fr) + uEmber.rgb*exp(-sq((nv-.661)*30.))*.35; zz = t*fwd; }
  else if (z < 60.) c = textureLod(tScene, uv, 0.).rgb;
  else { vec4 m = solidAt((uv-.5)*uGuard+.5); c = skyR(vec3(rd.x, abs(rd.y), rd.z), 1.)*(1.-m.a)+m.rgb + innerWorld(uCam, vec3(rd.x, -abs(rd.y), rd.z), 0., px)*uGlass.y*2.; }
  put(mix(c, veilColor(rd), exp(-abs(rd.y)*38.)), .1, uv-uJitter-uvPrev(rd), zz); }

void main(){
  vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 rd = viewRay(uv); float z = linZ(uv), fwd = max(dot(rd, uCamFwd), 1e-3), h = uCam.y-uWaterY, px = 2.*uProjInfo.y*uRes.w; if (h < 0.){ beneath(uv, rd, z, fwd, px); return; }
  if (rd.y > -1e-6) discard; float t = min(h/-rd.y, 1e6), fz = t*fwd; if (z < 9e4 && fz > z) discard; vec3 P = uCam+rd*t; vec2 gl0 = vec2(0);
  float foot = t*px/max(-rd.y, 2e-4), aa = min(foot, t*px*3.);   // metres per pixel along the view, and across a line on average

  // openings. The whole sheet opens like an iris from the Pilgrim to the horizon (uOpen); the Eye is a hole of its own
  float k0 = saturate(uOpen), iR = 2.2*(exp(k0*15.)-1.), iw = .3+.05*iR, ir = length(P.xz-uPlayer.xz), is = k0 > 0. ? ir-iR : 1e4, op = k0 > 0. ? smoothstep(iw*.5, -iw*.5, is)*mix(.45, 1., smoothstep(.1, 1., k0)) : 0., iG = exp(-iR/160.)*saturate(k0*40.);
  vec2 eq = P.xz-uEye.xy; float er = length(eq), eR = eyeRadius(), es = uEye.w > .001 ? er-eR : 1e4;

  // the surface: perfectly still where we stand, a long shallow swell far out, and whatever touched it
  float amp = uGlass.x*(.10+.90*smoothstep(6., 70., t))*(1.-.6*op); vec3 sw = breath(P.xz, uTime, h, t, foot, amp); Rip rp = ripples(P.xz); vec3 rg = rings(P, foot, aa);
  float T = t/max(-rd.y, 1e-4); vec2 g0 = vec2(0); if (es < 1e3) g0 += eyeSlope(eq, er, es, foot); if (abs(is) < iw*4.) g0 += lip(P.xz-uPlayer.xz, ir, is, iw*1.6)*iG*.28/(1.+t*.05); vec2 gs = slope(rp)+rg.xy, g = g0+bend(rp, T)+rg.xy/(1.+45.*length(rg.xy)*T); float bent = dot(g, g); vec2 gt = g+sw.xy;
  vec3 N = normalize(vec3(-gt.x, 1., -gt.y)); float nv = max(dot(N, -rd), .001), fr = .02+.98*pow5(1.-nv), F = mix(mix(fr, 1., uGain), 1.7, op);

  // the reflection. k = how many pixels' worth of sky this pixel gathers: curved or distant water gathers more, so its stars dim and melt instead of sparkling
  vec3 R = reflect(rd, N); R = normalize(vec3(R.x, abs(R.y)+1e-5, R.z)); vec3 dx = dFdx(R), dy = dFdy(R); float kf = (sq(t*2.7e-5*uGlass2.y)+4.*sw.z)/(px*px), k = clamp(sqrt(max(max(dot(dx,dx), dot(dy,dy))/(px*px), fwd*fwd*fwd)+kf), .3, 90.); kf = sqrt(1.+kf);
  float seen = sq(smoothstep(0., .062, -rd.y))*exp(-sq(t/520.)); vec3 sky = mix(memory(R, 1.4), skyR(R, k), mix(1., seen, uGlass2.y)); // towards the horizon points melt into light
  if (op > .01) sky += op*(skyR(normalize(R*700.+vec3(P.x, 0., P.z)).zxy, max(k, 1.15))*.4 + memory(R, 1.)*.35); // opened: a nearer field of stars that slides against the far one
  vec4 cb = uVPJ*vec4(uCam+vec3(R.x, -R.y, R.z)*1e4, 1.); vec4 bl = cb.w > 0. ? textureLod(tBelow, clamp(cb.xy/cb.w*.5+.5, .001, .999), 0.) : vec4(0); sky = sky*(1.-saturate(bl.a))+bl.rgb;
  vec4 mv, mu; vec2 q; vec4 m = solids(P, rd, rp, rg.xy, g0+sw.xy, t, T, uv, mv, q); if (kf > 1.5 && m.a > .003){ vec2 dv = vec2(0., uRes.w*uGuard*min(kf, 12.)*.55); m = (m*2.+solidAt(q+dv)+solidAt(q-dv))*.25; } vec3 refl = m.rgb+sky*(1.-m.a);
  if (uGlass2.x > 0. && t < 60.){ vec2 q2; vec4 gh = solids(P-vec3(0,.16,0), rd, rp, rg.xy, g0+sw.xy, t, T, uv, mu, q2); refl = refl*(1.-uGlass2.x*.3) + gh.rgb*uGlass2.x*exp(-t*.04)*(1.-op); } // second face of the slab
  // where this same point of light stood a frame ago: its ray is followed back through the glass as it was
  vec3 Pp = uPrevCam+rd*max(uPrevCam.y-uWaterY, 0.)/-rd.y; vec2 gp = breath(Pp.xz, uTime-uDt, h, t, foot, amp).xy + g + (bent > 1e-9 ? bend(ripples(Pp.xz), T)-bend(rp, T) : vec2(0)); vec2 flat_ = uvPrev(rd), inf = uvPrev(reflect(R, normalize(vec3(-gp.x, 1., -gp.y)))), here = uv-uJitter, vel = m.a > .5 && mv.w > 0. ? mv.xy+flat_-inf : here-inf;

  // below: only light passes through black glass
  float dep = max(z-fz, 0.)/fz*t*-rd.y, look = 1.-fr; vec4 sc = textureLod(tScene, clamp(uv-N.xz*.04/(1.+fz*.05), .001, .999), 0.); vec3 c = refl*F + uDeep + innerWorld(P, rd, t, px)*uGlass.y*look*look*(1.+1.6*op);
  if (z < 9e4 && sc.a > .5){ vec3 b = sc.rgb*exp(-dep*uAbsorb.rgb*uAbsorb.w*.05); c = c*(1.-.55*saturate(lum(b)*2.)*look)+b*uGlass2.z*look; }

  // light on the liquid: the ember we carry on every slope near us, and thin lines exactly on the crests (distance to a crest = slope / curvature)
  vec3 Le = uPlayer+vec3(0,1.25,0)-P; float d2 = dot(Le,Le); vec3 ember = uEmber.rgb*uEmber.w/(1.+d2*.35), heaven = memory(vec3(0,1,0), 5.); float act = saturate(dot(gs, gs)*400.); vec3 H = normalize(Le*inversesqrt(d2)-rd), Ns = normalize(vec3(-gs.x, 1., -gs.y));
  if (act > .01) c += ember*min(D_GGX(saturate(dot(Ns,H)), sqrt(.0012+.03*saturate(aa*4.))), 50.)*(fr+.06)*.3*act;
  c += crests(rp, aa)*(heaven*7.+ember*2.+uEmber.rgb*.22)*uGlass2.w;
  c += uEmber.rgb*rg.z*(.3+.7*uGlass.w);
  // gold: a drawn stroke that comes apart into threads as it cools; footprints that crack into seams and heal
  float E = rp.gold; if (E > .012){ float a = 1.-E, ln; if (rp.line < 8.){ vec2 w = vec2(gnoise(P.xz*.85), gnoise(P.zx*.6+5.))*a; ln = thin(rp.line-w.x*.13, .0015+.006*E*E, aa)*(1.+4.5*E*E) + (thin(rp.line-w.y*.26, .0018, aa)+thin(rp.line+w.x*.33+w.y*.12, .0014, aa)*.8)*a*E*4. + exp(-abs(rp.line)*11.)*E*E*.10; } else ln = seams(P.xz, E, aa)*(.5+6.*E*E)+E*E*E*.10;
    c += mix(vec3(1.,.36,.05), vec3(1.,.72,.34), E)*ln*uGlass.w*smoothstep(0., .2, E); }
  // skin of the glass: dust, the ghost of a hand, and the line where it climbs what stands in it
  if (uGlass.z > 0. && t < 26.){ vec3 rake = ember*.8+heaven*.9+memory(R, 3.)*.5; float sm = textureLod(tNoise2, P.xz*.31, 0.).x*textureLod(tNoise2, P.zx*.83+.37, 0.).z; c += rake*exp(-t*.13)*uGlass.z*(1.-op)*(dust(P.xz, t*px)*.8 + smoothstep(.22,.55,sm)*.010); }
  if (z < 9e4 && sc.a < .5){ float w = max(.02, foot*.55); c += (memory(R, 2.)*1.2+ember*.35)*exp(-dep/w)*min(1., .05/w+.25)*(1.-op); }

  c += waterExtra(P, N, -rd, t, F); c = mix(c, veilColor(rd), fogAmount(uCam, P)*(1.-.7*op)); float react = saturate(bent*160.)*.3+saturate(E*2.)*.2+saturate(rg.z)*.3; vec3 rim = vec3(1.,.56,.21);
  if (abs(is) < iw*12.){ c += rim*iG*(thin(is, .012+.006*iR, aa)*6. + thin(is-iw*.8, .004+.002*iR, aa)*1.5 + exp(-abs(is)/iw*2.)*.22); react = max(react, .4*exp(-sq(is/iw))); }
  if (es < 1e3){ float w = max(aa, .004*uEye.z), in_ = smoothstep(w, -w, es), b = saturate(uEye.w*4.); if (in_ > 0.){ c = mix(c, eyeView(P, rd, uv, eR, px, t), in_); react = mix(react, .12, in_); vel = mix(vel, here-flat_, in_); }
    c += rim*b*(thin(es, .009*uEye.z, aa)*9. + thin(es-.05*uEye.z, .0025*uEye.z, aa)*2.4 + exp(-abs(es)/(.045*uEye.z))*.5 + (es > 0. ? exp(-es/(.32*uEye.z))*.10 : 0.)); }
  put(c, react, vel, min(fz, 8e4)-min(.02, fz*1e-4)); }  // a hair nearer than the plane: the temporal filter then trusts our motion, not its own guess
`;

/** what the water does to the things that stand in or over it: the lower half of their world is the remembered sky, and every ripple is a lens */
export const LIGHT_FS = /* glsl */`${SH_EVAL}${RIPPLE_GLSL}${WAVES_GLSL}
uniform sampler2D gA, gB; uniform samplerCube tEnvM; uniform vec3 uBounce; // sky from below, caustics, rings
void main(){ float z = linZ(vUV); if (z > 1500.) discard; vec3 P = worldFrom(vUV, z); float h = P.y-uWaterY; if (h < -.03 || uCam.y < uWaterY) discard; ivec2 ip = ivec2(gl_FragCoord.xy); vec3 a = texelFetch(gA, ip, 0).rgb, N = octD(texelFetch(gB, ip, 0).xy); a = a*a+.02;
  vec3 L = shIrr(vec3(N.x, -N.y, N.z))*(.5-.5*N.y)*uBounce.x;
  if (h < 8. && z < 140.){ vec2 q = P.xz+N.xz*h*.8; Rip r = ripples(q); float fo = 1./max(abs(1.+1.8*h*dot(r.cv, vec2(1))), .15)-1., fade = exp(-h*.45); vec3 rg = rings(vec3(q.x, uWaterY, q.y), .02, .05+h*.1);
    L += textureLod(tEnvM, normalize(vec3(N.x, 1., N.z)), 4.).rgb*max(fo, -.6)*fade*uBounce.y + uEmber.rgb*rg.z*fade*uBounce.z; }
  o = vec4(max(a*L, vec3(0)), 0.); }`;

/** light that rises from the glass and hides the seam between the two skies. Drawn over everything, both sides of the horizon */
export const VEIL_FS = /* glsl */`${FOG}
uniform samplerCube tEnvM; uniform vec4 uVeil; uniform float uOpen; // density, height, wide density, wide height
float layer(float h, float dy, float L, float H){ float e0 = exp(-h/H), d = dy*L/H; return e0*L*(abs(d) > 1e-3 ? (1.-exp(-d))/d : 1.); }
void main(){ float h = uCam.y-uWaterY; if (h < 0.) discard; float z = linZW(vUV); vec3 rd = viewRay(vUV); float L = z > 7e4 ? 9e4 : z/max(dot(rd, uCamFwd), .05), dy = rd.y; if (dy < 0.) L = min(L, h/-dy); float drift = 1.+.55*gnoise(normalize(rd.xz)*3.1+vec2(uTime*.013, -uTime*.009));
  float a = 1.-exp(-uVeil.x*drift*(1.-.6*uOpen)*layer(h, dy, L, uVeil.y)), b = 1.-exp(-uVeil.z*layer(h, dy, L, uVeil.w)); vec3 n = textureLod(tEnvM, normalize(vec3(rd.x, .10, rd.z)), 2.6).rgb*uFogColor, w = textureLod(tEnvM, normalize(vec3(rd.x, .35, rd.z)), 4.).rgb*uFogColor;
  o = vec4(mix(w*b, n*1.15, a), a+b*.5*(1.-a)); }`;
