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

const HEAD = extra => /* glsl */`${PRECISION}${G_DECL}${COMMON}${SH_EVAL}${FOG}${BRDF}${RIPPLE_GLSL}${WAVES_GLSL}
layout(location=0) out vec4 o; layout(location=1) out vec4 oVel; layout(location=2) out vec4 oLin;
uniform sampler2D tMirror, tMirrorV, tScene; uniform samplerCube tEnvM; uniform vec4 uAbsorb, uPad; uniform vec3 uDeep, uShallow; uniform float uGain, uOpen, uMem;
${extra || 'vec3 waterExtra(vec3 P, vec3 N, vec3 V, float dist, float F){ return vec3(0); }'}
// colour, how little the past can be trusted, screen motion, depth along the view
void put(vec3 c, float react, vec2 vel, float z){ float n = uProjInfo.z, f = uProjInfo.w; o = vec4(max(c, vec3(0)), react); oVel = vec4(vel, 0., 6.); oLin = vec4(z); gl_FragDepth = z > 9e4 ? 1. : min((f-n*f/z)/(f-n), .9999999); }
vec3 memory(vec3 d, float lod){ return textureLod(tEnvM, d, lod).rgb*uMem; }  // blurred light of the remembered sky
vec3 veilColor(vec3 rd){ return memory(normalize(vec3(rd.x, .10, rd.z)), 2.6)*uFogColor; }

// ---- solids in the mirror. The reflected ray is followed to the distance the mirror pass stored, so contact stays glued and far things swing fully
vec2 pad(vec2 uv){ return uv*uPad.xy+uPad.zw; } // the mirror pictures are a little wider than the screen
vec2 mirrorUV(vec3 Q){ vec4 c = uVPJ*vec4(Q.x, 2.*uWaterY-Q.y, Q.z, 1.); return pad(c.xy/max(c.w, 1e-3)*.5+.5); }
vec4 solidAt(vec2 q){ vec2 e = min(q, 1.-q); return textureLod(tMirror, q, 0.)*smoothstep(0., .008, min(e.x, e.y)); }
float nearD; // metres from the water to the nearest solid this pixel could show
vec2 locate(vec3 P, vec3 rd, Rip rp, vec4 rg, vec2 g, float t, float T, vec2 uv, out vec4 mv){
  vec2 q = pad(uv), sz = vec2(textureSize(tMirrorV, 0)); ivec2 mx = ivec2(sz)-1; float D = 1e4; for (int i=-1;i<2;i++){ float d = texelFetch(tMirrorV, clamp(ivec2((q+vec2(0., float(i)*.035))*sz), ivec2(0), mx), 0).z; if (d > 0.) D = min(D, max(d-t, .05)); }
  nearD = D; T *= D/(t+D); g += bend(rp, T)+bendRing(rg, T); vec3 R = reflect(rd, normalize(vec3(-g.x, 1., -g.y))); R.y = abs(R.y)+1e-5;
  q = mirrorUV(P+R*min(D, 5e3)); mv = texelFetch(tMirrorV, clamp(ivec2(q*sz), ivec2(0), mx), 0); if (D < 9e3 && mv.z > 0.){ q = mirrorUV(P+R*max(mv.z-t, .015)); mv = texelFetch(tMirrorV, clamp(ivec2(q*sz), ivec2(0), mx), 0); } return q; }
vec2 uvPrev(vec3 d){ vec4 c = uPrevVP*vec4(uPrevCam+d*1e4, 1.); return c.xy/c.w*.5+.5; } // where a direction stood on the last screen
`;

// ---------------------------------------------------------------------------------------------------------------- the pictures water looks at
/** the remembered sky as this camera meets it in the water, with everything that lives beneath the glass laid over it */
export const HEAVEN_FS = sky => /* glsl */`${SKY(sky)}
uniform sampler2D tBelow; uniform vec4 uPad;
void main(){ vec2 uv = (vUV-uPad.zw)/uPad.xy; vec3 rd = viewRay(uv); rRes = uRes; vec3 c = skyColor(vec3(rd.x, abs(rd.y)+1e-5, rd.z), uMirrorLife, 1.); vec2 e = min(uv, 1.-uv); vec4 b = min(e.x, e.y) > 0. ? textureLod(tBelow, uv, 0.) : vec4(0); o = vec4(max(c, vec3(0))*(1.-saturate(b.a))+b.rgb, 0.); }`;

/** halves two pictures in height only. rgb = average. Sky picture: a = the strongest point of light in the rows, which is what lets a star become a stroke without fading */
export const PYRAMID_FS = /* glsl */`
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform sampler2D tA, tB; uniform ivec4 uRow; // source: first row, rows · target: first row · 1 = source is the full picture
vec3 calm(vec3 c){ return c*min(1., 7./(lum(c)+1e-4)); }       // outliers are cut before anything is blurred: no white lumps
float point_(ivec2 p, ivec2 m){ return max(lum(calm(texelFetch(tA, p, 0).rgb)) - .65*(lum(texelFetch(tA, ivec2(max(p.x-3, 0), p.y), 0).rgb)+lum(texelFetch(tA, ivec2(min(p.x+3, m.x), p.y), 0).rgb)) - .003, 0.); } // brighter than its neighbours left and right: a star, or an upright line
void main(){ int x = int(gl_FragCoord.x), y = (int(gl_FragCoord.y)-uRow.z)*2; ivec2 m = textureSize(tA, 0)-1;
  #define R(k) ivec2(x, uRow.x+clamp(y+k, 0, uRow.y-1))
  if (uRow.w == 1){ ivec2 a = R(0), b = R(1); o0 = vec4(.5*(calm(texelFetch(tA, a, 0).rgb)+calm(texelFetch(tA, b, 0).rgb)), max(point_(a, m), point_(b, m))); o1 = .5*(texelFetch(tB, a, 0)+texelFetch(tB, b, 0)); return; }
  vec4 a = texelFetch(tA, R(-1), 0), b = texelFetch(tA, R(0), 0), c = texelFetch(tA, R(1), 0), d = texelFetch(tA, R(2), 0); o0 = vec4((a.rgb+d.rgb+3.*(b.rgb+c.rgb))/8., max(max(b.a, c.a), .5*max(a.a, d.a)));
  o1 = (texelFetch(tB, R(-1), 0)+texelFetch(tB, R(2), 0)+3.*(texelFetch(tB, R(0), 0)+texelFetch(tB, R(1), 0)))/8.; }`;

// calm water, honestly added up: waves of 6 to 20 m on a tile of 48 m, crests mostly across the first view. x, z = whole waves per tile
const TILE = 48, SWELL = [[1, 2], [0, 3], [-1, 3], [2, 3], [1, 4], [-2, 4], [3, 3], [0, 5], [-3, 4], [2, 5], [1, 6], [-2, 6], [4, 5], [-1, 7], [3, 6], [-4, 3]];
/** slope (rms 1) and height of the swell now. Slowed down to a third: this sea breathes */
export const SWELL_FS = /* glsl */`const vec4 W[${SWELL.length}] = vec4[${SWELL.length}](${SWELL.map(([i, j], n) => `vec4(${i}., ${j}., ${(.34 * Math.sqrt(9.81 * 2 * Math.PI * Math.hypot(i, j) / TILE)).toFixed(4)}, ${(n * 2.399 % 6.283).toFixed(3)})`).join(', ')});
void main(){ vec3 s = vec3(0); for (int i=0;i<${SWELL.length};i++){ vec4 w = W[i]; float L = length(w.xy), f = TAU*dot(w.xy, vUV)-w.z*uTime+w.w; s += vec3(w.xy/L*cos(f), sin(f)/L); } o = vec4(s*${Math.sqrt(2 / SWELL.length).toFixed(4)}, 0.); }`;

const SURFACE = /* glsl */`
uniform sampler2D tSwell; uniform vec3 uSwell; // rms slope of the long swell · of the smaller waves riding on it · of all that is too fine to be seen as a wave
const mat2 TURN = mat2(.90, .436, -.436, .90);
// xy = slope a pixel foot metres deep can still hold, z = variance of the slope it cannot
vec3 swell(vec2 p, float foot){ float a = exp(-sq(foot*.20)), b = exp(-sq(foot*.66)), l = max(log2(foot*1.4), 0.); return vec3(textureLod(tSwell, p/${TILE}., l).xy*uSwell.x*a + (textureLod(tSwell, TURN*p/14.7+.37, l+1.7).xy*TURN)*uSwell.y*b, sq(uSwell.x)*(1.-a*a) + sq(uSwell.y)*(1.-b*b) + sq(uSwell.z)*(1.-exp(-7.*foot*foot))); }
`;

export const GLASS_FS = extra => /* glsl */`${HEAD(extra)}${SURFACE}
uniform sampler2D tHeaven, tHeavenA, tHeavenB, tSolidA, tSolidB; uniform vec4 uLv[5], uGlass; // gold, light on crests, light through, smear
#ifdef LOW
const int TAPS = 3;
#else
const int TAPS = 4;
#endif
// ---- looks into the pictures. Calm water smears upright, never sideways: s = standard deviation in pixels along up
vec4 row(sampler2D A, sampler2D B, vec2 q, int L){ vec4 k = uLv[L]; q.y = k.x+clamp(q.y, k.z, k.w)*k.y; return (L & 1) == 1 ? textureLod(A, q, 0.) : textureLod(B, q, 0.); }
vec3 raw(vec2 uv){ vec3 c = textureLod(tHeaven, pad(uv), 0.).rgb; return c*min(1., 7./(lum(c)+1e-4)); }
// broad light is averaged; a star keeps its strength and grows into a stroke, the brighter the longer
vec3 heaven(vec2 uv, float s, vec2 up){ vec3 c = raw(uv); float w = smoothstep(.5, 1.5, s), d = max(s*2.3/float(TAPS), .9), n = 0., st = 0.; if (w <= 0.) return c; int L = clamp(int(log2(d)+.5), 1, 4); vec2 q = pad(uv), e = up*uRes.zw*uPad.xy; vec3 a = vec3(0);
  for (int i=-TAPS;i<=TAPS;i++){ float y = float(i)*d, g = exp(-.5*sq(y/s)); vec4 v = row(tHeavenA, tHeavenB, q+e*y, L); a += v.rgb*g; n += g; st = max(st, v.a/(1.+sq(y/(s*1.15)))); } a /= n; return mix(c, a+mix(vec3(1), a/(lum(a)+1e-4), .6)*st*.9, w); }
vec4 strip(vec2 q, float s, vec2 up){ vec4 c = solidAt(q); float w = smoothstep(.5, 1.5, s), d = max(s*.7, .9), n = 0.; if (w <= 0.) return c; int L = clamp(int(log2(d)+.5), 1, 4); vec2 e = up*uRes.zw*uPad.xy; vec4 a = vec4(0); for (int i=-3;i<=3;i++){ float y = float(i)*d, g = exp(-.5*sq(y/s)); a += row(tSolidA, tSolidB, q+e*y, L)*g; n += g; } return mix(c, a/n, w); }
vec2 scr(vec3 d){ vec4 c = uVPJ*vec4(d, 0.); return c.xy/max(c.w, 1e-4)*.5+.5; }

// gold in a footprint: hairline seams that light where a foot has been, and close again from the outside in
float seams(vec2 p, float e, float aa){ vec2 w = gnoised(p*1.7).yz*.11; float sc = 5.6; vec2 v = voroEdge((p+w)*sc), v2 = voroEdge((p-w*.7)*sc*2.6+9.); float d = v.x/sc, d2 = v2.x/(sc*2.6); float a = smoothstep(.10+.42*v.y, .28+.55*v.y, e), b = smoothstep(.5+.3*v2.y, .8+.2*v2.y, e); return thin(d, .0055*(.4+e), aa)*a + thin(d2, .0035, aa)*b*.5; }

// ---- under the glass the reflection is a place: below us the living sky, above us a round window with the old world in it, and mirror all around the window
void beneath(vec2 uv, vec3 rd, float z, float fwd, float px){
  float t = rd.y > 1e-5 ? (uWaterY-uCam.y)/rd.y : 1e9, zz = z; vec3 c;
  if (t*fwd < z){ vec3 P = uCam+rd*t; float foot = t*px/max(rd.y, 2e-4); vec2 g = swell(P.xz, foot).xy + bend(ripples(P.xz, .1), t*t/(uWaterY-uCam.y)); vec3 N = normalize(vec3(g.x, -1., g.y)), T = refract(rd, N, 1.333), R = reflect(rd, N); float nv = saturate(dot(-rd, N)), fr = dot(T, T) < .5 ? 1. : .02+.98*pow5(1.-saturate(-dot(T, N)));
    c = mix(textureLod(tScene, clamp(uv+g*.25, .002, .998), 0.).rgb, raw(scr(vec3(R.x, abs(R.y), R.z)))*.85, fr) + uEmber.rgb*exp(-sq((nv-.661)*30.))*.35; zz = t*fwd; }
  else if (z < 60.) c = textureLod(tScene, uv, 0.).rgb; else { vec4 m = solidAt(pad(uv)); c = raw(uv)*(1.-m.a)+m.rgb; }
  put(mix(c, veilColor(rd), exp(-abs(rd.y)*38.)), .1, uv-uJitter-uvPrev(rd), zz); }

void main(){
  vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 rd = viewRay(uv); float z = linZ(uv), fwd = max(dot(rd, uCamFwd), 1e-3), h = uCam.y-uWaterY, px = 2.*uProjInfo.y*uRes.w; if (h < 0.){ beneath(uv, rd, z, fwd, px); return; }
  if (rd.y > .01) discard; float gz = max(-rd.y, 2e-4), t = min(h/gz, 1e6), fz = t*fwd, T = t/gz; vec3 P = uCam+rd*t; // hidden and missed pixels go on for a while: derivatives need whole quads
  float foot = t*px/gz, aa = min(foot, t*px*3.);   // metres per pixel along the view, and across a line on average

  // the whole sheet can open like an iris from the Pilgrim to the horizon (uOpen)
  float k0 = saturate(uOpen), iR = 2.2*(exp(k0*15.)-1.), iw = .3+.05*iR, ir = length(P.xz-uPlayer.xz), is = k0 > 0. ? ir-iR : 1e4, op = k0 > 0. ? smoothstep(iw*.5, -iw*.5, is)*mix(.45, 1., smoothstep(.1, 1., k0))*smoothstep(0., .09, gz) : 0., iG = exp(-iR/160.)*saturate(k0*40.);

  // one surface: swell, ripples and rings add up to one slope, and that slope bends everything that is mirrored
  vec3 sw = swell(P.xz, foot)*vec3(1.-.7*op, 1.-.7*op, 1.); Rip rp = ripples(P.xz, aa); vec4 rg = rings(P, foot, aa); vec2 g0 = sw.xy; if (abs(is) < iw*4.) g0 += (P.xz-uPlayer.xz)/max(ir, 1e-3)*(-1.5*is/(iw*1.6)*exp(-sq(is/(iw*1.6))))*iG*.28/(1.+t*.05);
  vec2 gs = slope(rp)+rg.xy, gb = bend(rp, T)+bendRing(rg, T), g = g0+gb; vec3 N = normalize(vec3(-g.x, 1., -g.y)), R = reflect(rd, N); R = normalize(vec3(R.x, abs(R.y)+1e-5, R.z));
  vec2 at = scr(vec3(R.x, -R.y, R.z)), up = normalize(vec2(uCamRight.y, uCamUp.y+1e-3)); float fold = length(dFdy(at)*uRes.xy);
  if (rd.y > -1e-6 || (z < 9e4 && fz > z)) discard;
  // waves finer than the pixel lean every way at once: from here they are an upright smear that grows with distance. A folded picture is filtered by the same smear
  float s = min(sqrt(4.*sw.z*sq(uGlass.w)/(px*px) + sq(max(fold-1., 0.)*.34)), .028*uRes.y)*(1.-.7*op);
  vec3 sky = heaven(at, s, up); if (op > .01){ vec2 w = abs(fract(uv*.71+vec2(P.x, -P.z)*.011)*2.-1.); sky += op*(raw(w)*.35+memory(R, 1.)*.35); } // opened: a nearer field of stars slides against the far one
  vec4 mv; vec2 q = locate(P, rd, rp, rg, g0, t, T, uv, mv); vec4 m = strip(q, s*min(nearD, 5e3)/(t+min(nearD, 5e3)), up); vec3 refl = m.rgb+sky*(1.-m.a);

  // where this same point of light stood a frame ago: its ray is followed back through the water as it was
  vec3 Pp = uPrevCam+rd*max(uPrevCam.y-uWaterY, 0.)/gz; vec2 gp = g; if (dot(Pp-P, Pp-P) > 1e-7) gp += swell(Pp.xz, foot).xy*(1.-.7*op)-sw.xy + (dot(gb, gb) > 1e-10 ? bend(ripples(Pp.xz, aa), T)-bend(rp, T) : vec2(0));
  vec2 inf = uvPrev(reflect(R, normalize(vec3(-gp.x, 1., -gp.y)))), here = uv-uJitter, vel = m.a > .5 && mv.w > 0. ? mv.xy+uvPrev(rd)-inf : here-inf;

  // light. A wave's far side leans down to the glow over the horizon, so its upper edge catches gold; its trough looks at nothing and goes black
  float nv = max(dot(N, -rd), .001), fr = .02+.98*pow5(1.-nv), F = mix(mix(fr, 1., uGain), 1.7, op), look = 1.-fr, away = -dot(gs, normalize(rd.xz+1e-5)), dark = saturate(saturate(-rp.cv.x*.8)*.6+saturate(-rp.cv.y*6.)*.5+saturate(-dot(rg.xy, rg.xy)*0.));
  vec3 glow = memory(normalize(vec3(R.x, .20, R.z)), 2.4); vec3 c = refl*F*(1.-dark*(1.-op)) + uDeep; float dep = max(z-fz, 0.)/fz*t*gz; vec4 sc = textureLod(tScene, clamp(uv-N.xz*.04/(1.+fz*.05), .001, .999), 0.);
  if (z < 9e4 && sc.a > .5){ vec3 b = sc.rgb*exp(-dep*uAbsorb.rgb*uAbsorb.w*.05); c = c*(1.-.55*saturate(lum(b)*2.)*look)+b*uGlass.z*look; }
  float line = crests(rp, aa), lift = saturate(away*9.)*saturate(dot(gs, gs)*4e3); c += glow*(line*(2.6+2.*saturate(away*40.))+lift*.55)*uGlass.y;
  vec3 Le = uPlayer+vec3(0,1.25,0)-P; float d2 = dot(Le, Le), act = saturate(dot(gs, gs)*400.); vec3 ember = uEmber.rgb*uEmber.w/(1.+d2*.35); if (act > .01) c += ember*min(D_GGX(saturate(dot(normalize(vec3(-gs.x, 1., -gs.y)), normalize(Le*inversesqrt(d2)-rd))), sqrt(.0004+.02*saturate(aa*4.))), 60.)*(fr+.06)*.08*act;
  c += uEmber.rgb*rg.z*(.3+.7*uGlass.x)*.6; float E = rp.gold; if (E > .012){ vec3 ink = mix(vec3(1.,.36,.05), vec3(1.,.72,.34), E)*(seams(P.xz, E, aa)*(1.+7.*E*E)+E*E*E*.06)*uGlass.x*smoothstep(0., .2, E); c += ink; if (lum(ink) > .3*lum(c)){ vec4 ps = uPrevVP*vec4(P, 1.); vel = here-(ps.xy/ps.w*.5+.5); } } // lines lie on the water and move with it, not with the sky
  if (z < 9e4 && sc.a < .5){ float w = max(.02, foot*.55); c += (glow*1.2+ember*.2)*exp(-dep/w)*min(1., .05/w+.25)*(1.-op); } // it climbs a little on whatever stands in it

  c += waterExtra(P, N, -rd, t, F); c = mix(c, veilColor(rd), fogAmount(uCam, P)*(1.-.7*op)); float react = saturate(dot(gb, gb)*4e3)*.25+saturate(E*2.)*.2+saturate(rg.z+rg.w*2.)*.3;
  if (abs(is) < iw*12.){ c += vec3(1.,.56,.21)*iG*(thin(is, .012+.006*iR, aa)*6. + thin(is-iw*.8, .004+.002*iR, aa)*1.5 + exp(-abs(is)/iw*2.)*.22); react = max(react, .4*exp(-sq(is/iw))); }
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
  vec2 g = ch.xy+ra.xy+slope(rp)*.8+rg.xy; vec3 N = normalize(vec3(-g.x, 1., -g.y)); if (dot(N, -rd) < .04) N = normalize(N+rd*(dot(N, rd)+.04)); float nv = max(dot(N, -rd), .04), F = .02+.98*pow5(1.-nv)/(1.+sqrt(var)*9.);
  // through it: the bed, bent, drowned in its own colour
  vec3 rt = refract(rd, N, .75), r0 = refract(rd, vec3(0,1,0), .75); vec4 ca = uVPJ*vec4(P+rt*(dv0/max(-rt.y, .3)), 1.), cb = uVPJ*vec4(P+r0*(dv0/max(-r0.y, .3)), 1.); vec2 uq = clamp(uv+(ca.xy/max(ca.w, 1e-3)-cb.xy/max(cb.w, 1e-3))*.5, .001, .999); float zq = linZ(uq); if (zq < fz+.01){ uq = uv; zq = z; }
  bool open = zq > 9e4; vec3 Pq = worldFrom(uq, min(zq, 4e3)), fall = waterLight(P); float dv = open ? 40. : max(uWaterY-Pq.y, 0.), Lw = dv/max(-rt.y, .6); vec3 bed = open ? vec3(0) : textureLod(tScene, uq, 0.).rgb;
  vec3 c = bed*exp(-uAbsorb.rgb*(Lw+dv*.7)) + mix(uShallow, uDeep, 1.-exp(-dv*.6))*fall*(1.-exp(-(Lw+dv*.5)*uAbsorb.w));
  // on it: solids from the mirror world, then its sky
  vec3 R = reflect(rd, N); R = normalize(vec3(R.x, abs(R.y)+1e-4, R.z)); vec3 dx = dFdx(R), dy = dFdy(R); float k = clamp(sqrt(max(max(dot(dx,dx), dot(dy,dy))/(px*px), 1.)+var*2./(px*px)), 1., 90.); vec4 mv; vec2 q = locate(P, rd, rp, rg, (ch.xy+ra.xy)*.6, t, T, uv, mv); vec4 m = solidAt(q); float sp = min(sqrt(var)*.5, .03); if (sp > .002){ vec2 d = vec2(0., sp); m = (m*2.+solidAt(q+d)+solidAt(q-d)+solidAt(q+d*2.)*.6+solidAt(q-d*2.)*.6)/5.2; }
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
