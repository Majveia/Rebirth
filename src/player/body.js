// The figure: loads the sculpture (tools/sculpt/pilgrim.mjs), bends it with dual quaternions, breaks it into shards for the prologue, and gives every part its own matter:
// pale skin with a mended crack, black cloth full of drawn lines, mail, lacquer, silk, leather. Eyes look, blink and burn a little.
import { bytes } from '../core/bytes.js';
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { NEAREST } from '../core/fsq.js';
import { lidGLSL, glf, glv } from '../kit/lids.js';
import { B, NB, HEART, unit, MAT, FACE, EYE } from './skeleton.js';
import { clamp, mix, ss, qaxis } from './anim.js';
import { INK, CLOTH } from './ink.js';

/** uniforms shared by everything the Pilgrim is made of. uHalo: position + strength of the light behind the head. uGlow: gold · seam · how far the gold has run · energy. uLive: call · mending · gaze (yaw, pitch). uHair: how closely the hair lies round the face. uStain: the sun comes through stained glass here */
export const hero = { uOrg: { value: new THREE.Vector3() }, uOrgPrev: { value: new THREE.Vector3() }, uHalo: { value: new THREE.Vector4() }, uGlow: { value: new THREE.Vector4(1, 1, 1, 1) }, uLive: { value: new THREE.Vector4() }, uLid: { value: new THREE.Vector2(1, 1) }, uHair: { value: 1 }, uStain: { value: 0 }, uShade: { value: 1 } };
export const dataTex = (w, h) => { const t = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType); Object.assign(t, NEAREST, { generateMipmaps: false }); t.needsUpdate = true; return t; };
export const VPARS = /* glsl */`uniform vec3 uOrg, uOrgPrev;
vec3 qr(vec4 q, vec3 v){ vec3 t = 2.*cross(q.xyz, v); return v + q.w*t + cross(q.xyz, t); }
`;
export const HERO = /* glsl */`
uniform vec4 uHalo, uGlow, uLive;
const vec3 GOLD = vec3(1., .70, .31), FIRE = vec3(1., .53, .16), LIGHT = vec3(1., .80, .50);
float pxAt(vec3 p){ return max(distance(uCam, p), .05)*uProjInfo.y*2.*uRes.w; } // one pixel in metres
// gold laid over a surface by coverage g. no dithering: thin lines fade instead of breaking up
void gild(inout Surface s, float g, vec3 N, float rough){ if (g < .004) return; if (g > .5){ s.model = M_LIT; s.N = N; } s.albedo = mix(s.albedo, GOLD, g); s.metal = g; s.rough = mix(s.rough, rough, g); }
float hairline(float d, float hw, float a){ float w = max(hw, a*.55); return (1.-smoothstep(w-a*.45, w+a*.55, d))*min(1., hw/(a*.32)); }
vec3 rimLight(vec3 P, vec3 N, vec3 V, float gl, float halo, float star){ vec3 L = uHalo.xyz-P; float d2 = dot(L, L); L *= inversesqrt(d2+1e-6); float nl = dot(N, L), e = 1.-saturate(dot(N, V)), f = pow5(e);
  return halo*vec3(1., .64, .30)*uHalo.w*(saturate(nl*.85+.12)*(.010+f*.42) + pow(saturate(dot(N, normalize(L+V))), gl)*saturate(nl*3.)*.30)/(.22+d2*4.5) + star*vec3(.80, .86, .95)*pow(e, mix(5., 2.3, saturate(pxAt(P)/.008)))*saturate(.55+.45*N.y)*(1.-.94*smoothstep(.50, .92, N.y))*.36/(1.+26.*lum(textureLod(tEnv, vec3(0., .35, -1.), 6.).rgb*uAmbient)); } // the second term: starlight, only where the world is dark, a pixel wide at any distance
`;
const FU = glf(FACE.u), TO_FACE = `vec3 toFace(vec3 p){ return vec3(p.x, p.y-${glf(FACE.y)}, -p.z-${glf(FACE.z)})/${FU}; }`;
const SKIN = /* glsl */`${VPARS}${lidGLSL(EYE)}
uniform highp sampler2D tBones, tShards; uniform float uApart, uMain; ${TO_FACE}
void skin(int row, vec3 b, out vec3 p, out vec4 r){ vec4 d = vec4(0), r0 = texelFetch(tBones, ivec2(int(aBI.x+.5)*2, row), 0); r = vec4(0);
  for (int k = 0; k < 4; k++){ float w = aBW[k]; if (w < .002) continue; ivec2 c = ivec2(int(aBI[k]+.5)*2, row); vec4 q = texelFetch(tBones, c, 0); if (dot(q, r0) < 0.) w = -w; r += q*w; d += texelFetch(tBones, c+ivec2(1, 0), 0)*w; }
  float l = 1./length(r); r *= l; d *= l; p = qr(r, b) + 2.*(r.w*d.xyz - d.w*r.xyz + cross(r.xyz, d.xyz)); }
vec3 joint(int row, int bone, vec3 v){ vec4 q = texelFetch(tBones, ivec2(bone*2, row), 0), d = texelFetch(tBones, ivec2(bone*2+1, row), 0); return qr(q, v)+2.*(q.w*d.xyz-d.w*q.xyz+cross(q.xyz, d.xyz)); }
void shard(int row, inout vec3 p, inout vec3 n){ ivec2 c = ivec2(0, int(aMisc.x+.5)+row*256); vec4 q = texelFetch(tShards, c, 0), v = texelFetch(tShards, c+ivec2(1, 0), 0), o = texelFetch(tShards, c+ivec2(2, 0), 0); p = v.xyz + qr(q, (p-v.xyz)*v.w) + o.xyz; n = qr(q, n); vHeat = o.w; }
// lids turn about the line from corner to corner; lashes ride on their edges
void blink(inout vec3 b, inout vec3 n, float o){ vec3 f = toFace(b), m = vec3(n.xy, -n.z); if (int(aMisc.w+.5) == ${MAT.LASH}){ float sg = f.x < 0. ? -1. : 1.; vec3 q = vec3(f.x*sg, f.yz)-EC; float s = clamp(dot(q, EE), -HALF_*.97, HALF_*.97); vec2 e = lidEdges(s); float g = aUV.x > .4 ? e.x : e.y, a = lidTurn(EE*s+(EF*cos(g)+EU*sin(g))*1.6, o), c = cos(a), z = sin(a), F = dot(q, EF), U = dot(q, EU); q = EC+EE*dot(q, EE)+EF*(F*c-U*z)+EU*(F*z+U*c); f = vec3(q.x*sg, q.yz); } else lid(f, m, o); b = vec3(f.x, f.y*${FU}+${glf(FACE.y)}, -f.z*${FU}-${glf(FACE.z)})*vec3(${FU}, 1., 1.); n = vec3(m.xy, -m.z); }
`;
const VERT = /* glsl */`
  vec3 b = position+vec3(0., .93, 0.), b1 = b, n0 = normal, n1 = normal, p, pp; vec4 r, r1; vHeat = 0.; vB = b; vMat = int(aMisc.w+.5);
  if (b.y > 1.69 && b.z < -.03 && (vMat == ${MAT.SKIN} || vMat == ${MAT.LASH})){ blink(b, n0, LID_OPEN*uLid.x); blink(b1, n1, LID_OPEN*uLid.y); }
  skin(0, b, p, r); skin(1, b1, pp, r1); N = qr(r, n0);
  { float sd = b.x < 0. ? -1. : 1.; vec3 w = vec3(.5019*sd, 1.0418, -.0192); float t = dot(b-w, vec3(.5203*sd, -.8455, -.1201)); if (t > -.01 && abs(b.x) > .40 && b.y < 1.12){ int hb = sd > 0. ? ${B.handR} : ${B.handL}; float k = .15*smoothstep(-.005, .05, t); p += (p-joint(0, hb, w))*k; pp += (pp-joint(1, hb, w))*k; } } // hands as one draws them: a little larger than they are
  if (uApart > .5){ vec3 n2 = N; shard(1, pp, n2); shard(0, p, N); }
  P = uOrg+p; PP = uOrgPrev+pp; vL = vec4(aUV*2., aNor.w, aWall); vM = aMisc.yz/255.;
#if defined(LO) && !defined(SHADOW_PASS)
  if (uMirrorPass < .5 && uMain < .5) P = vec3(0); // the light copy lives in shadows and mirrors, and in front of the camera only on small machines
#endif
`;
const PAINT = /* glsl */`${HERO}${INK}${CLOTH}${TO_FACE}
uniform vec2 uLid; uniform float uHair, uStain, uShade; const vec3 EC = ${glv(EYE.C)}, EE = ${glv(EYE.e)}, EF = ${glv(EYE.f)}, EU = ${glv(EYE.u)};
vec2 lidLine(float s, float o){ float g = pow(max(0., 1.-s*s*${glf(1 / EYE.half ** 2)}), .8), c = ${glf(EYE.shut * Math.PI / 180)}; return c+vec2(${glf((EYE.up - EYE.shut) * Math.PI / 180)}, ${glf((EYE.low - EYE.shut) * Math.PI / 180)})*g*o; }
float seg(vec2 p, vec2 a, vec2 b){ p -= a; b -= a; return length(p-b*saturate(dot(p, b)/dot(b, b))); }
const vec2 TEAR[11] = vec2[11](vec2(1.52, -.30), vec2(1.70, -.95), vec2(1.58, -1.75), vec2(2.02, -2.65), vec2(2.12, -3.75), vec2(2.72, -4.75), vec2(2.78, -5.95), vec2(3.30, -7.15), vec2(3.26, -8.35), vec2(3.72, -9.75), vec2(3.60, -11.4));
float tear(vec2 q){ float d = 9.; for (int i = 0; i < 10; i++) d = min(d, seg(q, TEAR[i], TEAR[i+1])); d = min(d, seg(q, vec2(2.12, -3.75), vec2(2.72, -3.35))+.012); d = min(d, seg(q, vec2(2.78, -5.95), vec2(2.20, -6.55))+.012); return min(d, seg(q, vec2(3.26, -8.35), vec2(4.05, -8.75))+.012); }
vec3 lipRims(float t){ float s = min(t, 1.), m = -6.95-.04*(1.-min(1., sq(t*1.6)))-.10*exp(-sq(t/.17))-.10*s*s*s; return vec3(m+(.80*pow(max(1.-pow(s, 1.8), 0.), .85)+.02)*(1.-.20*exp(-sq(s*2.32/.30))), m, m-.98*pow(max(1.-pow(s, 2.4), 0.), .8)-.02); }
// what a painter would do to the bare face. q in units of the face, a: one pixel in the same units
void face(vec3 q, float a, inout Surface s, vec3 V){
  float ax = abs(q.x), front = smoothstep(2., 5., q.z), e = max(a, .035); vec3 l = lipRims(ax/1.90); float soft = max(e, .085), lip = front*smoothstep(soft, -soft*1.4, max(q.y-l.x, l.z-q.y))*smoothstep(1.92+e, 1.68, ax), seam = exp(-sq((q.y-l.y)/max(.070, a*.6)))*step(ax, 2.1)*front;
  vec2 o = vec2(ax-3.25, q.y-.05); float pit = exp(-dot(o/vec2(2.9, 1.75), o/vec2(2.9, 1.75))*1.5)*front, under = exp(-sq((q.y+1.35+.10*(ax-3.)*(ax-3.))/.75))*smoothstep(1.2, 2.2, ax)*smoothstep(5.8, 4.2, ax)*front; // tired, not made up
  s.albedo *= mix(vec3(1), vec3(.62, .50, .45), pit*.22)*mix(vec3(1), vec3(.84, .72, .66), under*.18);
  { float d = abs(q.x-(.62+.10*smoothstep(1., -4., q.y))*uShade), l_ = smoothstep(-1.3, -2.6, q.y)*smoothstep(-4.4, -3.5, q.y), w_ = .035+.055*smoothstep(1.6, -3.6, q.y); s.albedo *= 1.-.80*(1.-smoothstep(w_, w_+max(.05, a), d))*l_*front; } // one drawn line for the nose
  { float lx = q.x*3.1+.5, lt = saturate((l.y-q.y)/max(l.y-l.z, .05)), hl = (1.-smoothstep(.030, .030+a, abs(fract(lx)-.5)/3.1))*smoothstep(0., .14, .30+.65*hash11(floor(lx)+9.)-lt); s.albedo = mix(s.albedo, vec3(.0085, .0040, .0052), lip*mix(mix(hl, .45*(1.-.6*lt), smoothstep(.05, .13, a)), .98, step(l.y, q.y))); } /* the upper lip solid ink, the lower one a dozen hairlines hanging from the seam */ s.rough = mix(s.rough, .52, lip); s.ao *= 1.-.35*lip; { float k = seam*max(lip, .55*front)*smoothstep(1.98, 1.70, ax); s.albedo *= 1.-.85*k; s.ao *= 1.-.9*k; s.N = normalize(mix(s.N, V, .9*k)); } s.param *= 1.-.7*lip;
  { float t = (ax-1.25)/4.75, yc = 2.38+.13*(ax-1.25)-.036*sq(ax-1.25), h = (.35-.09*t)*smoothstep(1.05, .55, t)*smoothstep(-.03, .05, t), v = (q.y-yc)/max(h, .02), near = saturate(1.4-a*14.), hr = strokes(ax*.92-q.y*(.85-1.2*t)+.12*v*v, q.y+ax*.8, .92); float k = 1.-smoothstep(mix(.7, .35, near), 1.25+e/max(h, .05), abs(v)); k *= mix(1., .25+.75*hr, near*smoothstep(.15, .85, abs(v)+.35*abs(t-.4))); s.albedo = mix(s.albedo, vec3(.0085, .007, .0075), saturate(k)*front*step(-.05, t)*step(t, 1.05)); } // brows: two straight strokes of a broad pen
  { vec3 r = vec3(ax, q.yz)-EC; float S = dot(r, EE), F = dot(r, EF), U = dot(r, EU), rho = length(vec2(F, U)); if (F > 0. && rho > 1.36 && rho < 2.1 && abs(S) < 2.25){ float ph = atan(U, F); vec2 ed = lidLine(clamp(S, -1.955, 1.955), ${glf(EYE.open)}); float up = (ph-ed.x)*rho+.05, lo = (ed.y-ph)*rho, th = max(mix(.20, .66, smoothstep(-1.5, 1.5, S)), a*mix(.7, 1.7, smoothstep(-1.5, 1.5, S))), k = (1.-smoothstep(th, th+max(.05, a*.8), up))*smoothstep(-2.0, -1.7, S); if (ph < (ed.x+ed.y)*.5) k = (1.-smoothstep(.01, .01+max(.05, a), lo))*mix(.25, .70, smoothstep(-.6, 1.9, S)); if (S > 1.93) k = max(k, (1.-smoothstep(.05, .05+max(.05, a), abs(up-.16-.55*(S-1.93))))*smoothstep(2.25, 2.0, S)); s.albedo = mix(s.albedo, vec3(.010, .007, .009), k); s.ao *= 1.-.9*k; s.N = normalize(mix(s.N, V, .9*k)); }
    vec2 f0 = vec2(4.62, .52), f1 = vec2(6.35, 1.10), fd = f1-f0; float ft = saturate(dot(vec2(ax, q.y)-f0, fd)/dot(fd, fd)), fw = max(mix(.27, .03, pow(ft, .8)), a*mix(1.4, .4, ft)), fk = (1.-smoothstep(fw-a*.4, fw+a*.6, length(vec2(ax, q.y)-f0-fd*ft)))*front; s.albedo = mix(s.albedo, vec3(.006), fk); s.ao *= 1.-.9*fk; s.N = normalize(mix(s.N, V, .9*fk)); } // the line of the lashes, and the flick in which the pen leaves it
  { vec3 n = (vec3(ax, q.yz)-vec3(.42, -4.74, 10.1))/vec3(.21, .30, .52); float k = 1.-smoothstep(.75, 1.2, length(n)); s.albedo *= 1.-.94*k; s.ao *= 1.-k; s.N = normalize(mix(s.N, V, k)); } // nostrils
  { float roof = smoothstep(2.35, 3.7, q.y+.10*vnoise(vec2(q.x*3.1, 2.))), side = smoothstep(5.75, 6.75, ax+.012*sq(q.y+3.))*smoothstep(9., 5., q.z)*smoothstep(-9., -7., q.y)*uHair, k = max(roof, side)*(1.-uLive.y); s.albedo *= mix(vec3(1.), vec3(.030, .029, .034), k); s.ao *= 1.-.85*k; s.param *= 1.-k; s.N = normalize(mix(s.N, V, .92*k)); } // turned towards the eye, it has no edge the light behind the head could catch
  { float side_ = q.x*uShade, edge_ = max(a*1.2, .05), under_ = smoothstep(.50, .62, -s.N.y)*smoothstep(-8.6, -9.4, q.y), low = -11.2-.46*clamp(side_+3.2, 0., 7.)+.03*sq(max(side_+3.2, 0.)), neck = smoothstep(low-2.4, low+.6, q.y)*smoothstep(8.4, 7.6, q.z)*smoothstep(-9.6, -10.4, q.y)*smoothstep(-3.6, -2.0, side_), k = saturate(max(under_, strokes((side_*.90-q.y*.42)*${FU}, (q.y*.90+side_*.42)*${FU}, .80*neck, 5.0*nib())*step(.02, neck))); s.albedo *= mix(vec3(1.), vec3(.018, .017, .020), k); s.ao *= 1.-.9*k; s.param *= 1.-k; s.N = normalize(mix(s.N, V, .9*k)); }
  float scalp = max(smoothstep(7.5, 8.9, q.y+.045*ax*ax*step(q.z, 9.9)), smoothstep(1.7, .5, q.z)*smoothstep(-6.4, -5., q.y)); s.albedo = mix(s.albedo, vec3(.008), scalp); s.param *= 1.-scalp;
  if (q.x < .8 && q.z > 1.){ float d = tear(vec2(-q.x, q.y)), g = hairline(d, .036, a)*uGlow.y; if (g > .002){ gild(s, min(g, 1.), s.N, .22); s.emissive += FIRE*g*uGlow.x*(.16+1.5*uLive.x+2.*uLive.y); } }
}
// the sun at a point, one soft look at its shadow
float keySeen(vec3 P){ float lit = terrainSun(P);
#ifdef GBUFFER_PASS
  P += uSunDir*.05; for (int c = 0; c < 2; c++){ vec3 q = (uShadowVP[c]*vec4(P, 1.)).xyz; vec2 m = abs(q.xy*2.-1.); if (max(m.x, m.y) > .96 || q.z > 1.) continue; ivec2 at = ivec2(q.xy*uShadowInfo.y)+ivec2(c&1, c>>1)*int(uShadowInfo.y); float s = 0.; for (int i = 0; i < 4; i++) s += step(q.z-.00002, texelFetch(tShadow, at+ivec2(i&1, i>>1), 0).x); return lit*s*.25; }
#endif
  return lit; }
/** where the pen works on a face, and only there: the hollow between eye and brow, one side of the nose, under nose, lip and jaw. every line follows the form it lies on. sh: how dark the light leaves it */
float pen(vec3 q, vec3 N, float sh, float near){ // and down the cheek beside which the hair hangs thickest, from temple to jaw
  float ax = abs(q.x), r = length(vec2(ax-3.2, (q.y-.05)*1.22)), front = smoothstep(4., 6., q.z), m = 0., x = 0., y = 0., k;
  k = smoothstep(1.75, 2.35, r)*smoothstep(3.7, 2.5, r)*smoothstep(-.4, .9, q.y)*front*mix(.20, .55, smoothstep(3.6, 1.6, ax)); m = k; x = r; y = atan(q.y, ax-3.2)*2.4;
  k = smoothstep(.75, 1.25, ax)*smoothstep(2.5, 1.5, ax)*smoothstep(-4.8, -3.7, q.y)*smoothstep(2.4, .6, q.y)*front*(q.x > 0. ? 1. : .25); if (k > m){ m = k; x = ax*.95-q.y*.10; y = q.y; }
  k = exp(-sq((q.y+8.66)/.36))*smoothstep(2.0, .5, ax)*front; if (k > m){ m = k; x = q.y+.055*ax*ax; y = q.x; }
  k = smoothstep(-.18, -.62, N.y)*smoothstep(-3.9, -4.4, q.y); k *= .45; if (k > m){ m = k; x = q.y+.030*ax*ax; y = q.x; }
  k = smoothstep(4.7, 6.2, ax)*smoothstep(1.5, -.5, q.y)*smoothstep(3., 5., q.z)*.55; if (k > m){ m = k; x = ax*.84+q.y*.36; y = q.y-ax*.3; }
  { float sd = q.x*uShade; k = smoothstep(3.3, 6.2, sd-.10*q.y)*smoothstep(2.9, 1.2, q.y)*smoothstep(-9.4, -7.2, q.y)*smoothstep(.8, 2.6, q.z)*1.25; if (k > m){ m = k; x = sd*.93-q.y*.36; y = q.y*.93+sd*.36; } }
  if (m < .03) return 0.; float t = m*(.30+.55*sh); x *= ${FU}; y *= ${FU}; return max(strokes(x, y, t, 4.4), strokes(x*.55+y*.83, y*.55-x*.83, smoothstep(.55, 1., m)*sh*.55, 4.4)*.8)*smoothstep(.03, .22, m); }
void eyes(vec3 q, float a, inout Surface s){ // dark eyes with a thread of ember in them
  float sg = q.x < 0. ? -1. : 1.; vec3 c = vec3(EC.x*sg, EC.yz), g = normalize(vec3(uLive.z, uLive.w-.03, 1.)), R = normalize(cross(vec3(0., 1., 0.), g)), U = cross(g, R), d = q-c; vec2 uv = vec2(dot(d, R), dot(d, U))/1.10; float r = length(uv), an = atan(uv.y, uv.x), e = max(a/.96, .02);
  vec3 b = vec3(q.x*sg, q.yz)-EC; float white = paper(), ph = atan(dot(b, EU), dot(b, EF)); vec2 ed = lidLine(dot(b, EE), ${glf(EYE.open)}*uLid.x); float sh = mix(.12, 1., smoothstep(-.02, .46, ed.x-ph))*mix(.45, 1., smoothstep(-.02, .16, ph-ed.y)); float corner = smoothstep(1.2, 1.9, abs(dot(b, EE)));
  float iris = 1.-smoothstep(1.-e, 1.+e, r), fib = .6+.8*vnoise(vec2(an*9., r*3.)), rr = mix(.47, .80, uLive.x), ring = exp(-sq((r-rr)/max(.050+.05*uLive.x, e*.8)))*min(1., .07/e); 
  s.albedo = mix(mix(vec3(.50, .48, .46), vec3(.34, .22, .21), corner*.6), mix(vec3(.002), vec3(.0095, .0048, .0032)*fib, smoothstep(.40, .50, r))*(1.-.75*smoothstep(.80, 1., r)), iris)*sh; s.rough = .045; s.ao = sh; s.model = iris > .5 ? M_LIT : M_SSS; s.param = .3;
  s.emissive = (FIRE*ring*fib*(.035+.045*uGlow.w+3.2*uLive.x)*iris+BONE*white*(1.15*smoothstep(.20+e, .20-e*.5, length(uv-vec2(-.30, .10)))*smoothstep(.15, .5, sh)+.42*(1.-iris)*sh*(1.-.4*corner)))*step(.05, uLid.x); }
// one layer of rings, so many metres from row to row. every ring is one stroke of the pen on the side of the light, and leans its own way, so they come and go as the body moves
float rings(vec2 uv, float size, float px, vec3 T, vec3 B, vec3 N, vec3 H){ float ry = uv.y/size, ink = 0., w = nib(); vec2 l2 = normalize(vec2(dot(H, T), dot(H, B))+vec2(-.35, .45));
  for (int k = 0; k < 2; k++){ float rw = floor(ry-.5)+float(k), m = max(floor(mix(17., 52., pow(saturate((rw+.5)*size/.24), .9))*.0205/size), 5.), x = uv.x*m+.5*mod(rw, 2.), id = floor(x); vec2 f = vec2(fract(x)-.5, rw+.5-ry), h = hash22(vec2(mod(id, m), rw)+floor(1./size)); float l = length(f), a = dot(f/max(l, .01), l2);
    float lit = smoothstep(.76, .95, dot(normalize(N+(T*(h.x-.5)+B*(h.y-.5))*1.25), H)), d = abs(l-.50)*size/px; ink = max(ink, (1.-smoothstep(.55*w-.5+.35*w*a, .55*w+.5+.35*w*a, d))*smoothstep(mix(.55, .10, lit), mix(.95, .55, lit), a)*mix(.07, 1., lit)); } return ink*smoothstep(0., .5, ry); }
void mail(vec2 uv, float px, inout Surface s, vec3 V){ // a hood of iron rings let down over the shoulders. from further away the pen draws fewer and larger ones
  float open_ = s.ao, white = paper(), e = max(log2(px*nib()*6.2/.0165), 0.), k = floor(e); vec3 N0 = s.N, T = normalize(cross(vec3(0., 1., 0.), N0)+vec3(1e-4, 0., 0.)), B = cross(N0, T), H = normalize(normalize(uCamUp*.60-uCamRight*.62+V*.35)+V*.55);
  float ink = mix(rings(uv, .0165*exp2(k), px, T, B, N0, H), rings(uv, .0330*exp2(k), px, T, B, N0, H), smoothstep(.15, .85, e-k))*smoothstep(mix(.33, .21, saturate(e)), mix(.15, .06, saturate(e)), uv.y), form = smoothstep(-.10, .75, dot(N0, H)), turn = contour(N0, V, 1.2*nib())*(1.-smoothstep(.36, .60, white));
  matt(s, V); blot(s); vec3 Lh = uHalo.xyz-vWP; float sun_ = smoothstep(.15, .85, dot(N0, normalize(Lh)))*exp(-dot(Lh, Lh)*7.); s.emissive += mix(BONE, vec3(1., .60, .20), sun_*.85)*white*max(ink*.92*mix(.35, 1., max(form, sun_))*mix(.4, 1., open_), turn*.8); }
`;
const FRAG = /* glsl */`
  float px = pxAt(vWP); vec3 p = vB; s.ao = vL.z; vec2 uv = vL.xy; int m = vMat; bool wall = vL.w > .5;
  if (wall){ s.albedo = vec3(.040, .032, .029); s.rough = .85; }
  else if (m == ${MAT.SKIN}){ s.albedo = vec3(.505, .474, .448); s.rough = .56; s.model = M_SSS; s.param = .30; vec3 q = toFace(p); bool hd = p.y > 1.52; float l = lightness(vWP, s.N, s.ao), near = saturate(1.35-px/.0022);
    if (hd){ s.ao = mix(max(s.ao, .55), s.ao, smoothstep(-4.2, -4.6, q.y)*smoothstep(-5.8, -5.2, q.y)); face(q, px/${FU}, s, V); } else { s.albedo *= mix(vec3(.86, .74, .74), vec3(1), smoothstep(.2, .8, s.ao)); }
    vec3 d = normalize(vec3(-.52, .80, .20)), g = normalize(vec3(.80, .50, .30)); float sh = smoothstep(.40, .03, l), away = smoothstep(.10, -.45, dot(s.N, normalize(uCamUp*.55-uCamRight*.65+V*.55))), ink = hd ? pen(q, s.N, sh, near) : max(max(strokes(dot(p, d), dot(p, g), max(sh*.55, away*.8), 5.*nib()), strokes(dot(p, normalize(d+g*.9)), dot(p, g), away*away*.7, 5.*nib())), smoothstep(.46, .26, vL.z));
    float e = 1.-saturate(dot(s.N, V)), edge = max(hd ? smoothstep(.80, .98, e)*.55 : smoothstep(.62, .80, e), contour(s.N, V, 1.9*nib())); s.albedo *= 1.-max(ink*mix(.20, .85, near), edge*.92)*vec3(.94, .97, .95); s.emissive += rimLight(vWP, s.N, V, 40., .30, .9)*smoothstep(.25, .85, s.ao)+s.albedo*vec3(1., .87, .72)*uHalo.w*.045;
    // skin takes coloured light from below only softly, or it turns into a mask: most of its soft light is its own, two thirds of the way to grey
    { vec3 c = textureLod(tEnv, normalize(s.N+vec3(0., .30, 0.)), 5.5).rgb*uAmbient; c = mix(vec3(lum(c)), c, .36)*vec3(1.03, 1., .95)*min(1., .50/max(lum(c), 1e-4)); s.emissive += s.albedo*c*s.ao*(hd ? .66 : .30); s.ao *= .40; }
    // and it stays the white of the page where a world has no light for it: the sun behind the head would leave only a black shape
    { float form = (hd ? .66 : .86)+(hd ? .34 : .20)*smoothstep(-.10, .22, dot(s.N, normalize(uCamUp*.55-uCamRight*.65+V*.55))); s.emissive += s.albedo*vec3(1.02, 1., .975)*paper()*1.45*form*smoothstep(.0, .30, vL.z); }
    // nor may a pane of coloured glass cut the face in two: there most of the sun reaches skin as plain light
    if (uStain > 0.){ s.emissive += s.albedo*uSunColor*(saturate((dot(s.N, uSunDir)+.135)/1.29)*keySeen(vWP)*uStain*.40); s.albedo *= 1.-.68*uStain; } } // the last: the sun behind the head shows through a little
  else if (m == ${MAT.EYE}) eyes(toFace(p), px/${FU}, s);
  else if (m == ${MAT.LASH}){ s.albedo = vec3(.006); s.rough = .5; }
  else if (m == ${MAT.MAIL}) mail(uv, px, s, V);
  else if (m == ${MAT.GOLD}){ s.albedo = GOLD*.92; s.metal = 1.; s.rough = .24; s.emissive += FIRE*uGlow.x*.05+rimLight(vWP, s.N, V, 60., .6, 1.); }
  else if (m == ${MAT.NAIL}) blot(s);
  else if (m == ${MAT.LACQUER} || m == ${MAT.BOOT}){ // lacquer as a pen sees it: black, and a hard white light where it turns to the lamp
    float white = paper(), h_ = dot(s.N, normalize(normalize(uCamUp*.60-uCamRight*.62+V*.35)+V*.6)), gl = smoothstep(.978, .988, h_)*.85+smoothstep(.850, .862, h_)*smoothstep(.885, .873, h_)*.40, turn = contour(s.N, V, 1.1*nib())*(1.-smoothstep(.36, .60, white)); vec3 N0 = s.N;
    blot(s); s.emissive += BONE*white*max(gl*(m == ${MAT.BOOT} ? .6 : 1.), turn*.7);
    if (m == ${MAT.LACQUER})
    { float d = uv.y < .75 ? abs(uv.x-.0024) : uv.y < 1.25 ? min(uv.x, .045-uv.x) : 1., g = hairline(d, uv.y < .75 ? .00075 : .00060, px); gild(s, g, s.N, .25); s.emissive += FIRE*g*uGlow.x*(.10+.9*uLive.x+uLive.y); } }
  else if (m == ${MAT.SILK}) silk(uv.yx, px, s, V);
  else if (m == ${MAT.RUFFLE}){ inkCloth(vec2(uv.x, uv.y), px, 0., 0., s, V); float d = .0265-uv.y, g = hairline(abs(d), .0011, px); s.emissive += BONE*paper()*g*.80; }
  else if (m == ${MAT.COLLAR}){ inkCloth(uv, px, .0, 0., s, V); }
  else { inkCloth(vec2(dot(p, vec3(.8, .06, .6)), p.y), px, 1., -1., s, V); }
  // the cracks along which this was once broken: they burn while it closes, and again when it calls
  { float c = hairline(vM.x*.03, .00075, px)*(1.-smoothstep(.55, .9, vM.x)), run = smoothstep(0., .06, uGlow.z*1.1-vM.y), front = exp(-sq((uGlow.z*1.1-vM.y)/.045))*step(uGlow.z, .995), heat = max(uLive.y, .55*uLive.x*exp(-sq((vM.y*1.6-uLive.x*1.7)*2.2))); if (!wall && c*run*heat > .003){ float g = c*run*min(heat, 1.); gild(s, g, s.N, .24); s.emissive += (FIRE*uGlow.x*1.2+LIGHT*front*7.)*g; } }
#ifdef GBUFFER_PASS
  if (s.model != M_UNLIT && s.param > -5.) s.param -= 10.;
#endif
  s.emissive += (FIRE*exp(-vM.x*5.)*.9 + LIGHT*exp(-vM.x*17.)*3.6)*vHeat*(wall ? .5 : 1.); // fresh breaks are still hot
`;
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class Body {
  constructor() {
    this.group = new THREE.Group(); this.bones = dataTex(NB * 2, 2); this.pieces = dataTex(3, 512); this.cur = new Float32Array(256 * 12); this.fresh = true; this.apart = false;
    const u = this.u = { ...hero, tBones: { value: this.bones }, tShards: { value: this.pieces }, uApart: { value: 0 }, uMain: { value: 0 } }, mk = lo => makeSurface({ name: lo ? 'pilgrim-light' : 'pilgrim', defines: lo ? { LO: 1 } : {}, doubleSided: true, attributes: 'in vec4 aNor, aBI, aBW, aMisc; in vec2 aUV; in float aWall;', varyings: 'vec3 vB; vec4 vL; vec2 vM; float vHeat; flat int vMat', uniforms: u, vertexPars: SKIN, vertex: VERT, fragmentPars: PAINT, surface: FRAG, shadow: lo, mirror: lo });
    this.hi = mk(false); this.lo = mk(true); this.ready = bytes('mesh/pilgrim.bin').then(b => this.build(b)).catch(e => console.warn('The Pilgrim has no body:', e.message));
  }
  build(b) {
    const n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, arr = (T, at, c) => new T(b.slice(o + at, o + at + c * T.BYTES_PER_ELEMENT));
    const mesh = (h, surf, opt) => { const g = new THREE.BufferGeometry(), pos = new THREE.InterleavedBuffer(arr(Int16Array, h.pos, h.n * 4), 4), nor = new THREE.BufferAttribute(arr(Int16Array, h.nor, h.n * 4), 4, true), at = (k, T, src, c, norm) => g.setAttribute(k, new THREE.BufferAttribute(arr(T, src, h.n * c), c, norm)); g.setAttribute('position', new THREE.InterleavedBufferAttribute(pos, 3, 0, true)); g.setAttribute('aWall', new THREE.InterleavedBufferAttribute(pos, 1, 3, true)); g.setAttribute('normal', nor); g.setAttribute('aNor', nor); at('aBI', Uint8Array, h.bi, 4, false); at('aBW', Uint8Array, h.bw, 4, true); at('aUV', Uint16Array, h.uv, 2, true); at('aMisc', Uint8Array, h.misc, 4, false); g.setIndex(new THREE.BufferAttribute(arr(h.wide ? Uint32Array : Uint16Array, h.index, h.tris * 3), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3); const m = surfaceMesh(g, surf, { cull: false, ...opt }); this.group.add(m); return m; };
    this.skin = mesh(head.hi, this.hi, { shadow: false, mirror: false, name: 'pilgrim' }); mesh(head.lo, this.lo, { name: 'pilgrim-light' }); this.walls = mesh(head.walls, this.hi, { shadow: false, mirror: false, name: 'pilgrim-breaks' }); this.walls.visible = this.apart; this.plain(this.small);
    this.shards = head.shards.map(([x, y, z, bone, size], i) => { const c = [x, y, z], r = [1, 2, 3, 4, 5, 6].map(k => hash(i * 7.3 + k)); return { c, bone, size, r, axis: unit([r[0] - .5, r[1] - .5, r[2] - .5]), order: clamp(Math.hypot(x - HEART[0], y - HEART[1], z - HEART[2]) / 1.35) }; });
  }
  /** small machines see the light copy */
  plain(small) { this.small = !!small; this.u.uMain.value = small ? 1 : 0; if (this.skin) this.skin.visible = !small; }
  /** k: 0 nothing … .34 shards hang in the shape of a person … 1 whole. broken: 0 whole … 1 gone */
  scatter(k, broken, t, dancer) {
    const apart = this.apart = k < .76 || broken > 0; this.u.uApart.value = apart ? 1 : 0; if (!this.shards) return; this.walls.visible = apart && !this.small; if (!apart) return;
    const ka = clamp(k / .34), kb = (k - .34) / .34, a = this.cur, mid = dancer.P[2];
    this.shards.forEach((s, i) => {
      const { r, c } = s, piv = dancer.at(s.bone, s.c), w = clamp(ka * 1.5 - r[2] * .5), e1 = w * w * w * (w * (w * 6 - 15) + 10), x = kb * 1.5 - s.order * .5, tt = clamp(x), e2 = tt * tt * (2.1 * tt - 1.1), open = 1 - e2;
      const out = unit([(piv[0] - mid[0]) * 2.2 + (r[0] - .5) * .5, (c[1] - 1.05) * .30 + (r[1] - .5) * .35, (piv[2] - mid[2]) * 2.6 + (r[3] - .5) * .5]), amp = .030 + .062 * r[4], hang = [out[0] * amp, out[1] * amp + (c[1] - .95) * .070 + .010 * Math.sin(t * 1.1 + r[5] * 40), out[2] * amp];
      const g = (r[3] * 2 + (1 - e1) * .75) * Math.PI, far = 1.1 + 2.3 * r[4], from = [Math.cos(g) * far, -c[1] - .12 + r[1] * .25, Math.sin(g) * far], b = broken * (1 + .4 * broken), o = [0, 1, 2].map(q => mix(from[q], hang[q], e1) * open + out[q] * b * (.5 + 1.7 * r[4]) + (q === 1 ? broken * (.7 * r[5] - .9 * broken * broken) : 0));
      const spin = open * ((r[5] - .5) * 1.15 + (1 - e1) * 7 * (r[0] - .5) + .10 * Math.sin(t * .7 + r[1] * 30)) + broken * 7 * (r[2] - .5), q = qaxis(s.axis, spin), j = i * 12, heat = broken > 0 ? 1.6 * (1 - ss(0, .8, broken)) : x < 1 ? e1 * (.15 + .07 * Math.sin(t * 1.9 + r[0] * 30)) + 1.3 * ss(.45, 1, tt) : 2.1 * Math.exp(-(x - 1) * 10);
      a.set(q, j); a[j + 4] = piv[0]; a[j + 5] = piv[1]; a[j + 6] = piv[2]; a[j + 7] = ss(0, .45, w) * (1 - ss(.65, 1, broken)); a[j + 8] = o[0]; a[j + 9] = o[1]; a[j + 10] = o[2]; a[j + 11] = heat;
    });
  }
  /** just before a frame is drawn: what was shown last becomes "previous" */
  present(dancer) {
    const put = (t, src, n) => { const d = t.image.data; d.copyWithin(n, 0, n); d.set(src, 0); if (this.fresh) d.copyWithin(n, 0, n); t.needsUpdate = true; }; put(this.bones, dancer.dq, NB * 8); if (this.apart) put(this.pieces, this.cur, 256 * 12); this.fresh = false;
  }
}
