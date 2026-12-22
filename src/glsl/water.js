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

export const SHEET_VS = /* glsl */`${PRECISION}${G_DECL}${COMMON}
in vec3 position; out vec3 vWP;
void main(){ float r = position.y; vec3 P = vec3(uCam.x+position.x*r, uWaterY, uCam.z+position.z*r); vWP = P; gl_Position = uVPJ*vec4(P,1.); if (r > 2.3e4) gl_Position.z = gl_Position.w*.99999; }`;

const HEAD = (sky, extra) => /* glsl */`${PRECISION}${G_DECL}${COMMON}${SH_EVAL}${FOG}${BRDF}${RIPPLE_GLSL}
in vec3 vWP; layout(location=0) out vec4 o; layout(location=1) out vec4 oVel; layout(location=2) out vec4 oLin;
uniform sampler2D tMirror, tMirrorV, tScene, tPortal; uniform samplerCube tEnvM; uniform vec4 uAbsorb, uOpen, uPortal; uniform vec3 uDeep, uShallow; uniform float uGuard, uGain;
${SKY(sky)}
${extra || 'vec3 waterExtra(vec3 P, vec3 N, vec3 V, float dist, float F){ return vec3(0); }'}
// a line w metres wide that never gets thinner than a pixel, only dimmer. aa = metres per pixel across it
float thin(float x, float w, float aa){ float k = max(w, aa*.8); return exp(-sq(x/k))*w/k; }
vec3 memory(vec3 d, float lod){ return textureLod(tEnvM, d, lod).rgb; }  // blurred light of the remembered sky
vec3 skyR(vec3 d, float k){ rRes = vec4(uRes.xy, uRes.zw*k); vec3 c = skyColor(d, uMirrorLife, 1.); return k > 26. ? mix(c, memory(d, 1.5), smoothstep(26., 70., k)) : c; }
// fog and horizon glow of the remembered world
vec3 veilColor(vec3 rd){ return memory(normalize(vec3(rd.x, .10, rd.z)), 2.6)*uFogColor; }

// slope of a ring that has travelled: sharp in front, finer and finer behind. x = metres ahead of the front
float ring(float x, float size, float foot){ float s = x/size; if (s > 1.4 || s < -13.) return 0.; float env = s > 0. ? exp(-s*s*5.) : exp(s*.36), f = (3.-s*.42)/size; return cos(s*(3.-s*.21))*env*exp(-sq(foot*f*.42)); }

// everything that moves the surface from outside the simulation: the call, and the fronts of rebirth. xy = slope, z = light of the lines
vec3 rings(vec3 P, float foot, float aa){ vec3 r = vec3(0);
  if (uCall.w >= 0.){ vec2 q = P.xz-uCall.xz; float L = max(length(q), .05), x = L-uCall.w*34., k = exp(-uCall.w*.75); r.xy += q/L*ring(x, .42, foot)*.2*k; r.z += (thin(x, .035, aa)*5. + thin(x+1.35, .02, aa)*1.6 + exp(-abs(x)*1.7)*.12)*k; }
  if (uWaveGlow > .002){ float e = waveEdge(P); for (int i=0;i<8;i++){ vec4 w = uWaves[i]; if (w.w > 0.){ vec2 q = P.xz-w.xz; float L = max(length(q), .05), x = L+e-w.w, s = 1.+min(w.w, 500.)*.004; r.xy += q/L*ring(x, 1.1*s, foot)*.3*uWaveGlow; r.z += (thin(x, .07*s, aa)*9. + thin(x+2.3*s, .03, aa)*3. + thin(x+4.1*s, .02, aa)*1.4 + (x < 0. ? exp(x/(5.*s)) : exp(-x*1.4))*.14)*uWaveGlow; } } }
  return r; }

// ---- solids in the mirror. The reflected ray is followed to the distance the mirror pass stored, so contact stays glued and far things swing fully
vec2 mirrorUV(vec3 Q){ vec4 c = uVPJ*vec4(Q.x, 2.*uWaterY-Q.y, Q.z, 1.); return c.xy/max(c.w, 1e-3)*uGuard*.5+.5; }
vec4 solids(vec3 P, vec3 R, float t, vec2 uv, float bent, out vec4 mv){
  vec2 q = (uv-.5)*uGuard+.5, sz = vec2(textureSize(tMirrorV, 0)); ivec2 mx = ivec2(sz)-1;
  if (bent > 1e-6) for (int i=0;i<3;i++){ float d = texelFetch(tMirrorV, clamp(ivec2(q*sz), ivec2(0), mx), 0).z; q = mirrorUV(P+R*(d > 0. ? max(d-t, .015) : 5e3)); }
  mv = texelFetch(tMirrorV, clamp(ivec2(q*sz), ivec2(0), mx), 0); vec2 e = min(q, 1.-q); return textureLod(tMirror, q, 0.)*smoothstep(0., .015, min(e.x, e.y)); }
// screen motion of something at infinity, and of a still point
vec2 motion(vec2 uv, vec4 clipPrev){ return uv-uJitter-(clipPrev.xy/clipPrev.w*.5+.5); }

// ---- the Eye: a round hole in the water. s = metres outside its rim (<0 inside)
float eyeRadius(){ float k = saturate(uOpen.w); return uOpen.z*k*k*(3.-2.*k); }
// liquid drawn up into a lip: outside it drags the reflection into arcs, and slow rings feed the hole
vec2 eyeSlope(vec2 q, float r, float s, float foot){ if (uOpen.w < .001) return vec2(0); float R = max(uOpen.z, .01), w = .085*R*sqrt(saturate(uOpen.w)), b = exp(-sq(s/w)); vec2 d = q/max(r, 1e-3); return d*(-1.5*s/w*b*saturate(uOpen.w*3.) + (s > 0. ? sin(s/R*34.+uTime*2.2)*exp(-s/R*3.4)*.05*saturate(uOpen.w*2.)*exp(-sq(foot*34./R*.4)) : 0.)); }
// looking through: a cut edge of glass engraved like a watch, then the galaxy itself, nearer than any reflection
vec3 eyeView(vec3 P, vec3 rd, vec2 uv, float R, float px, float t){
  vec2 q = P.xz-uOpen.xy; float A = max(dot(rd.xz, rd.xz), 1e-6), B = dot(q, rd.xz), u = (-B+sqrt(max(B*B-A*(dot(q,q)-R*R), 0.)))/A, dn = -rd.y*u, H = .42*uOpen.z; vec3 gold = mix(vec3(1.,.46,.10), vec3(1.,.80,.46), .35);
  vec2 lens = q/max(R, .01); float l2 = dot(lens, lens); vec3 d = normalize(vec3(rd.x, -rd.y, rd.z)+vec3(lens.x, 0., lens.y)*l2*l2*.35); vec3 c = skyR(d, 1.)*1.9 + memory(d, 2.5)*.35; // the living sky, seen directly
  if (uPortal.w > .5) c = textureLod(tPortal, clamp(uv+(uVP*vec4(lens.x, 0., lens.y, 0.)).xy*l2*l2*.02, .001, .999), 0.).rgb; else c += uPortal.rgb;
  if (dn < H){ float aa = (t+u)*px, h = dn/H; vec3 W = P+rd*u; float an = atan(W.z-uOpen.y, W.x-uOpen.x); // the wall
    float cut = thin(abs(fract(h*7.)-.5)*H/7., .012*R, aa)+.6*thin(abs(fract(an/TAU*72.)-.5)*TAU*R/72., .006*R, aa)*step(fract(h*3.5), .5); float sp = pow(1.-h, 3.); c = c*.12 + gold*(cut*(.5+3.*sp)+sp*1.1+.02)*(1.+.25*sin(an*3.+uTime*.7)); }
  return c; }
`;

export const GLASS_FS = (sky, extra) => /* glsl */`${HEAD(sky, extra)}
uniform vec4 uGlass, uGlass2;   // breath, inner world, dust, gold · ghost, stretch, light through, unused
uniform float uFrontView;

// long slow swells that bend the picture like oil. A swell a pixel can no longer hold is dropped and returned as spread (z)
vec3 breath(vec2 p, float foot){ vec3 r = vec3(0); float L = 61., a = .0062, t = uTime; mat2 m = rot2(1.13);
  for (int i=0;i<4;i++){ vec3 n = gnoised(p/L+vec2(.013,-.009)*t*(1.+float(i)*.8)+float(i)*7.3); float w = exp(-sq(foot/L*1.5)); r.xy += n.yz*a*w; r.z += a*a*(1.-w*w); p = m*p; L *= .43; a *= .74; } return r*vec3(uGlass.xx, uGlass.x*uGlass.x); }

// light that drifts at real depths under the glass: parallax tells the eye there is no floor
vec3 innerWorld(vec3 P, vec3 rd, float t, float px){ const float D[6] = float[6](.55, 1.7, 5., 14., 38., 95.); vec3 c = vec3(0); float inv = 1./max(-rd.y, .02);
  for (int i=0;i<6;i++){ float d = D[i], L = (t+d*inv), cell = .55*d+.12; vec2 q = (P.xz+rd.xz*inv*d)/cell + vec2(.011,.007)*uTime/(1.+d*.1)*float(1+(i&1)) + float(i)*17.3; vec2 id = floor(q); vec3 h = hash32(id+float(i)*131.); if (h.z > .42) continue; vec2 f = q-id-.22-h.xy*.56; vec3 k = hash32(id+float(i)*131.+57.);
    float r = .0035+.011*pow(k.x, 6.), aa = max(L*px*.8/cell, r), e = exp(-dot(f,f)/(aa*aa))*sq(r/aa) + .00016*k.x*k.x/(dot(f,f)+.0022)*smoothstep(.2, .05, length(f)); c += e*mix(vec3(1.,.62,.28), vec3(.55,.75,1.), smoothstep(.35,.65,k.y))*(.55+.45*sin(uTime*(.4+k.z*1.3)+k.y*TAU))*exp(-d*inv*.006); }
  vec3 far = memory(normalize(vec3(rd.x, .6-rd.y, rd.z)), 2.2); float v = 0.; // veils: thin smoke of the same light
  for (int i=0;i<3;i++){ float d = 3.+float(i)*float(i)*11.; vec3 q = vec3(P.xz+rd.xz*inv*d, d*2.7).xzy*(.085/(1.+float(i)*1.1)); vec4 n = textureLod(tNoise3, q+vec3(.0021,.0008,-.0013)*uTime, 0.); v += pow(saturate(1.-abs(n.w-.5)*5.5), 5.)*(.35+n.x)*exp(-d*inv*.012); }
  return c*4.2 + far*v*.42; }

// dust and the ghost of a hand: only visible where some light rakes over it
float dust(vec2 p, float aa){ float s = 0.; vec2 q = p*rot2(.6); for (int i=0;i<2;i++){ float cell = i == 0 ? .06 : .17; vec2 id = floor(q/cell); vec3 h = hash32(id+float(i)*51.); if (h.z < .5){ float r = mix(.0007, .0021, pow(h.z*2., 5.))*(1.+float(i)), a = max(aa*.7, r); vec2 f = q-(id+.2+h.xy*.6)*cell; s += exp(-dot(f,f)/(a*a))*sq(r/a); } q = q*rot2(1.1)+3.7; } return s; }

// kintsugi: hairline seams that light where gold was poured, and close again from the outside in
float seams(vec2 p, float e, float aa){ vec2 w = gnoised(p*1.7).yz*.11; float sc = 3.1; vec2 v = voroEdge((p+w)*sc), v2 = voroEdge((p-w*.7)*sc*2.6+9.); float d = v.x/sc, d2 = v2.x/(sc*2.6); float a = smoothstep(.10+.42*v.y, .28+.55*v.y, e), b = smoothstep(.5+.3*v2.y, .8+.2*v2.y, e); return thin(d, .0055*(.4+e), aa)*a + thin(d2, .003, aa)*b*.5; }

void main(){
  vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 rd = viewRay(uv), V = -rd; float ry = -max(-rd.y, 2e-6), t = min((uWaterY-uCam.y)/ry, 2e5); vec3 P = uCam+rd*t; float fz = max(t*dot(rd, uCamFwd), .01);
  float px = 2.*uProjInfo.y*uRes.w, foot = t*px/max(-rd.y, 2e-4), aa = min(foot, t*px*3.);   // metres per pixel along the view, and across a line on average

  vec2 eq = P.xz-uOpen.xy; float er = length(eq), eR = eyeRadius(), es = uOpen.w > .001 ? er-eR : 1e3;
  vec3 sw = breath(P.xz, foot); Rip rp = ripples(P.xz); vec3 rg = rings(P, foot, aa); vec2 g = rp.g + rg.xy + eyeSlope(eq, er, es, foot); float bent = dot(g, g); g += sw.xy;
  vec3 N = normalize(vec3(-g.x, 1., -g.y)); float nv = max(dot(N, V), .001);

  // the reflection. k = how many pixels' worth of sky this pixel gathers (curved water gathers more, so stars dim into it instead of sparkling)
  vec3 R = reflect(rd, N); R = normalize(vec3(R.x, abs(R.y)+1e-5, R.z)); vec3 dx = dFdx(R), dy = dFdy(R); float k = clamp(sqrt(max(dot(dx,dx), dot(dy,dy)))/px, 1., 90.);
  float spread = (.55*sqrt(sw.z)+.0016*(1.-exp(-t*.003)))*uGlass2.y/px; int n = spread > .4 ? 3 : 1; float jt = blueT(ivec2(gl_FragCoord.xy)).x-.5; vec4 mv, mv0 = vec4(0); vec3 refl = vec3(0); float W = 0., cov = 0.; vec2 az = normalize(rd.xz+1e-6);
  for (int i=0;i<3;i++){ if (i >= n) break; float f = n > 1 ? (float(i)-1.+jt)*1.1 : 0., w = exp(-f*f*.6); vec2 gi = g + az*f*spread*px*.5; vec3 Ni = normalize(vec3(-gi.x, 1., -gi.y)), Ri = n > 1 ? reflect(rd, Ni) : R; Ri.y = abs(Ri.y)+1e-5;
    vec4 m = solids(P, Ri, t, uv, bent+dot(sw.xy, sw.xy)*step(1e-9, dot(g,g))+f*f, mv); vec3 c = m.a > .995 ? m.rgb : skyR(normalize(Ri), n > 1 ? max(k, sqrt(1.+sq(spread*.42))) : k)*(1.-m.a)+m.rgb; refl += c*w; W += w; cov += m.a*w; if (n == 1 || i == 1) mv0 = mv; }
  refl /= W; cov /= W; float fr = .02+.98*pow5(1.-nv), F = mix(fr, 1., uGain);
  if (uGlass2.x > 0. && t < 120.){ vec4 u4; vec4 gh = solids(P-vec3(0,.16,0), R, t, uv, 1., u4); refl = refl*(1.-uGlass2.x*.3) + gh.rgb*uGlass2.x*exp(-t*.02); } // second face of the slab

  // below: only light passes through black glass
  float z = linZ(uv), dep = max(z-fz, 0.)/fz*t*max(-rd.y, 0.); vec4 sc = textureLod(tScene, clamp(uv-N.xz*.04/(1.+fz*.05), .001, .999), 0.); float look = (1.-fr); vec3 below = uDeep + innerWorld(P, rd, t, px)*uGlass.y*look*look;
  if (z < 9e4 && sc.a > .5){ vec3 b = sc.rgb*exp(-dep*uAbsorb.rgb*uAbsorb.w*.05); below += b*uGlass2.z*look; refl *= 1.-.55*saturate(lum(b)*2.)*look; }
  vec3 c = refl*F + below;

  // the ember we carry, caught on every slope near us
  vec3 Le = uPlayer+vec3(0,1.25,0)-P; float d2 = dot(Le,Le); vec3 ember = uEmber.rgb*uEmber.w/(1.+d2*.35); float a = .0009+.02*saturate(k*.02); vec3 H = normalize(Le*inversesqrt(d2)+V); float act = saturate(bent*900.);
  if (act > .01) c += ember*min(D_GGX(saturate(dot(N,H)), sqrt(a)), 60.)*(fr+.06)*.5*act;
  // crests gather light into lines
  float cr = saturate((rp.curv-.35)*.55)*exp(-foot*3.); c += cr*(ember*1.5 + memory(vec3(0,1,0), 5.)*.7);
  // gold
  float E = rp.gold; vec3 gold = mix(vec3(1.,.40,.07), vec3(1.,.74,.36), saturate(E)); if (E > .012 && uGlass.w > 0.){ float ln = thin(rp.line, .004+.016*E, aa)*smoothstep(.0, .25, E); c += gold*uGlass.w*(ln*(1.5+9.*E*E) + seams(P.xz, E, aa)*(.6+5.*E) + E*E*E*.10*exp(-abs(rp.line < 8. ? rp.line : 0.)*5.)); }
  c += uEmber.rgb*rg.z*(.3+.7*uGlass.w);
  // skin of the glass
  if (uGlass.z > 0. && t < 26.){ float near = exp(-t*.13)*uGlass.z; vec3 rake = ember*.8+memory(vec3(0,1,0), 5.)*.9+memory(R, 3.)*.5; float sm = textureLod(tNoise2, P.xz*.31, 0.).x*textureLod(tNoise2, P.zx*.83+.37, 0.).z; c += rake*near*(dust(P.xz, t*px)*.8 + smoothstep(.22,.55,sm)*.010); }
  // the line where water climbs what stands in it
  if (z < 9e4 && sc.a < .5){ float w = max(.02, foot*.55); c += (memory(R, 2.)*1.2+ember*.35)*exp(-dep/w)*min(1., .05/w+.25); }

  c += waterExtra(P, N, V, t, F);
  float fa = fogAmount(uCam, P); c = mix(c, veilColor(rd), fa);
  vec2 inf = motion(uv, uPrevVP*vec4(uPrevCam+rd*1e4, 1.)), vel = cov > .5 && mv0.w > 0. ? mv0.xy : inf; float react = saturate(bent*160.)*.35+saturate(E*2.)*.2+saturate(rg.z)*.3;
  if (es < 1e2){ float w = max(aa, .004*uOpen.z), in_ = smoothstep(w, -w, es); vec3 gl = mix(vec3(1.,.42,.08), vec3(1.,.78,.42), .4)*saturate(uOpen.w*4.); if (in_ > 0.){ c = mix(c, eyeView(P, rd, uv, eR, px, t), in_); react = mix(react, .12, in_); vel = mix(vel, inf, in_); }
    c += gl*(thin(es, .012*uOpen.z, aa)*14. + thin(es-.05*uOpen.z, .003*uOpen.z, aa)*3. + exp(-abs(es)/(.05*uOpen.z))*.9 + (es > 0. ? exp(-es/(.32*uOpen.z))*.16 : 0.)); }
  o = vec4(max(c, vec3(0)), react); oVel = vec4(vel, 0., 6.); oLin = vec4(min(fz, 8e4)*.9999); }
`;

/** light that rises from the glass and hides the seam between the two skies. Drawn over everything, both sides of the horizon */
export const VEIL_FS = /* glsl */`${FOG}
uniform samplerCube tEnvM; uniform vec4 uVeil; // density, height, wide density, wide height
float layer(float h, float dy, float L, float H){ float e0 = exp(-h/H), d = dy*L/H; return e0*L*(abs(d) > 1e-3 ? (1.-exp(-d))/d : 1.); }
void main(){ float z = linZW(vUV); vec3 rd = viewRay(vUV); float L = z > 7e4 ? 9e4 : z/max(dot(rd, uCamFwd), .05), h = max(uCam.y-uWaterY, 0.), dy = rd.y; if (dy < 0.) L = min(L, h/-dy);
  float a = 1.-exp(-uVeil.x*layer(h, dy, L, uVeil.y)), b = 1.-exp(-uVeil.z*layer(h, dy, L, uVeil.w)); vec3 n = textureLod(tEnvM, normalize(vec3(rd.x, .10, rd.z)), 2.6).rgb*uFogColor, w = textureLod(tEnvM, normalize(vec3(rd.x, .35, rd.z)), 4.).rgb*uFogColor;
  o = vec4(mix(w*b, n*1.15, a), a+b*.5*(1.-a)); }`;
