// Air. A physically based atmosphere (Rayleigh, dust, ozone, a second bounce) marched into a small table whenever the sun or the air changes,
// then read with two taps. Two halves: what the clear air scatters, and what the dust scatters (its sharp sun-ward glow is added per pixel).
export const AIR_W = 192, AIR_H = 96;
const blend = (asleep, alive) => l => Object.fromEntries(Object.keys(alive).map(k => [k, alive[k].map((v, i) => asleep[k][i] + (v - asleep[k][i]) * l)]));
/**
 * The air of each finished sky, as life → { ray, mie, abs, ozo, gnd, sun }. Scattering and absorption per km.
 * ray/mie: rgb + scale height km · gnd: rgb of the land + altitude of the eye km · sun: how low the light really comes in (degrees), second bounce, dust forwardness, strength
 */
export const AIRS = {
  skyAurum: blend(
    { ray: [0.00132, 0.002, 0.02339, 8], mie: [0.00884, 0.01245, 0.00348, 5.00], abs: [0.00005, 0.00684, 0.01791], ozo: [0.00003, 0.00207, 0.00003], gnd: [.16, .09, .045, .9], sun: [2.47, 0.90, 0.43, 5.6] },
    { ray: [0.001, 0.002, 0.05, 8], mie: [0.02114, 0.02304, 0.01213, 5.00], abs: [0.00261, 0.01673, 0.00018], ozo: [0.00006, 0.00256, 0.0008], gnd: [.42, .22, .12, .9], sun: [4.24, 0.42, 0.55, 18.8] }),
  skyCaelum: blend(
    { ray: [0.00102, 0.002, 0.00337, 8], mie: [0.0138, 0.01634, 0.03411, 4.64], abs: [0.01133, 0.01, 0.00004], ozo: [0.00123, 0.00009, 0.00001], gnd: [.05, .06, .09, .9], sun: [8.56, 0.85, 0.30, 1.4] },
    { ray: [0.00199, 0.00817, 0.04619, 8], mie: [0.01462, 0.04081, 0.00125, 5.00], abs: [0.01027, 0.0004, 0.00024], ozo: [0.00022, 0.00563, 0.00003], gnd: [.55, .45, .42, .9], sun: [4.53, 0.29, 0.45, 24.0] }),
};

export const AIR_BAKE = /* glsl */`
uniform vec4 uRay, uMie, uAbs, uOzo, uGnd, uSunA, uAirK;   // uSunA: where the light comes from, w = second bounce. uAirK: sine of the visible sun's height, strength
const float RG = 6360., RT = 6440.;
vec2 sph(vec3 p, vec3 d, float r){ float b = dot(p,d), h = b*b-dot(p,p)+r*r; return h < 0. ? vec2(-1) : vec2(-b-sqrt(h), -b+sqrt(h)); }
vec3 air(float h){ h = max(h, 0.); return vec3(exp(-h/uRay.w), exp(-h/uMie.w), max(0., 1.-abs(h-24.)/14.)); }
vec3 ext(vec3 a){ return uRay.rgb*a.x+(uMie.rgb+uAbs.rgb)*a.y+uOzo.rgb*a.z; }
vec3 depthTo(vec3 p, vec3 s){ float T = sph(p, s, RT).y; vec3 d = vec3(0); for (int i=0;i<8;i++){ float x = (float(i)+.5)/8.; d += ext(air(length(p+s*(T*x*x))-RG))*(2.*x*T/8.); } return d; }
float ground(vec3 p, vec3 s){ float b = dot(p, s); return b > 0. ? 1. : smoothstep(RG-14., RG+10., sqrt(max(dot(p,p)-b*b, 0.))); }
void main(){ ivec2 px = ivec2(gl_FragCoord.xy); bool M = px.y >= ${AIR_H}; vec2 u = vec2(px.x, px.y%${AIR_H})/vec2(${AIR_W - 1}, ${AIR_H - 1}); float az = u.x*u.x*PI, v = u.y*2.-1., e = sign(v)*v*v*PI*.5;
  vec3 p0 = vec3(0., RG+uGnd.w, 0.), s = uSunA.xyz; if (px == ivec2(0)){ o = vec4(exp(-depthTo(p0, s)), 1.); return; }   // straight down nobody looks: keep the colour of the sun there
  vec3 rd = vec3(cos(e)*cos(az), sin(e), cos(e)*sin(az)), eye = vec3(sqrt(1.-sq(uAirK.x)), uAirK.x, 0.); float mu = dot(rd, eye), pr = .0596831*(1.+mu*mu), g = sph(p0, rd, RG).x, T = g > 0. ? g : sph(p0, rd, RT).y;
  vec3 R = vec3(0), D = vec3(0), tr = vec3(1);
  for (int i=0;i<32;i++){ float x = (float(i)+.5)/32., t = T*x*x, dt = T*x/16.; vec3 p = p0+rd*t, a = air(length(p)-RG), k = ext(a), od = depthTo(p, s), q = exp(-k*dt), w = tr*(1.-q)/max(k, vec3(1e-7)); float sh = ground(p, s); vec3 sr = uRay.rgb*a.x, sm = uMie.rgb*a.y;
    R += w*(sr*exp(-od)*sh*pr + (sr+sm)*exp(-od*.32)*mix(.25, 1., sh)*.0796*uSunA.w); D += w*sm*exp(-od)*sh; tr *= q; }
  if (g > 0.) R += tr*uGnd.rgb*exp(-depthTo(p0+rd*g, s))*max(s.y, .02)*.6;
  o = M ? vec4(D*uAirK.y, tr.b) : vec4(R*uAirK.y, tr.r); }`;

export const SKY_AIR = /* glsl */`
vec3 skAirT = vec3(1);   // after skAir: what the air leaves of anything behind it in that direction
vec3 skAir(vec3 rd){ vec2 h = rd.xz/max(length(rd.xz), 1e-5), s = uSunDir.xz/max(length(uSunDir.xz), 1e-5); float az = acos(clamp(dot(h, s), -1., 1.))/PI, e = asin(clamp(rd.y, -1., 1.))*.63662; const vec2 N = vec2(${AIR_W}., ${AIR_H}.);
  vec2 u = (vec2(sqrt(az), .5+.5*sign(e)*sqrt(abs(e)))*(N-1.)+.5)/N; u.y *= .5; vec4 R = textureLod(tAir, u, 0.), D = textureLod(tAir, u+vec2(0., .5), 0.); skAirT = vec3(R.a, sqrt(R.a*D.a), D.a);
  float mu = dot(rd, uSunDir); return R.rgb + D.rgb*(.80*skHG(mu, uAir.x)+.20*skHG(mu, uAir.x*.35)); }
vec3 skSunT(){ return texelFetch(tAir, ivec2(0), 0).rgb; }   // colour of the sun seen through the air
// the glow around a sun of angular radius R, too bright to look at: forward scatter. mu = cosine of the angle to it
float skHalo(float mu, float R){ if (mu < .7) return 0.; float r = sqrt(max(1.-mu*mu, 0.))/R, q = max(r-1., 0.); return .60*exp(-q*1.5)+.24*exp(-q*.32)+.045*exp(-r*.085)*smoothstep(.70, .90, mu); }
// a sun that burns: a tight pale glow, gone two widths out, in a wide breath of peach. Times the colour of the sun
vec3 skBlaze(float mu, float R){ if (mu < .7) return vec3(0); float r = sqrt(max(1.-mu*mu, 0.))/R, q = max(r-1., 0.); return vec3(1.,.95,.74)*.20*exp(-q*1.15)+.15*exp(-q*.30)+.045*exp(-r*.085)*smoothstep(.70, .90, mu); }
// ice or fine dust, very high, combed out by the wind (painted, see cirrus.js). 0..1. more = how much further it spreads. skEdge: 0..1 on the flank of a fibre that looks at the sun
float skEdge = 0.;
float skSheet(vec3 rd, float px, float more){ skEdge = 0.; if (rd.y <= .012) return 0.; float h = rd.y+.05; vec2 w = normalize(uWind.xy+vec2(1e-4, 0.)), n = vec2(-w.y, w.x), p = rd.xz/h, q = vec2(dot(p, w)+uTime*.004, dot(p, n))+more*vec2(-1.7, 2.3);
  float cover = (.10+.90*smoothstep(.36-more*.15, .68-more*.12, textureLod(tNoise2, q*vec2(.031, .060)+vec2(.37, .11), max(0., log2(px*31./(h*h)))).x))*smoothstep(.012, .12, rd.y); if (cover <= 0.) return 0.;   // no field ends on a line: between them a few single fibres run on
  // a pixel up there is long towards the horizon. The fibres are long too, along the wind, and only fine across it: how blurred a look may be is decided across them, so they stay fibres down to the horizon
  vec2 r = normalize(p+1e-5), a = vec2(dot(r, w), dot(r, n))*px/(h*h), b = vec2(-a.y, a.x)*h; float l = log2(max(max(abs(a.y), abs(b.y))*.285, max(abs(a.x), abs(b.x))*.045)*float(textureSize(tCirrus, 0).x)); const mat2 K = mat2(.150, 0., 0., .285), L = mat2(.402, .058, -.106, .764);
  vec4 A = textureLod(tCirrus, K*q, max(l, 0.)); if (A.r+A.g < .012) return 0.; vec4 B = textureLod(tCirrus, L*q+.31, max(l+1.42, 0.)); skEdge = saturate((dot(uSunDir.xz, n) > 0. ? 1. : -1.)*(1.-A.b-B.b)*1.6);   // the second look is finer and a little askew
  return cover*saturate(A.r*(.50+.95*B.r)+A.g*.07); }
float skSheet(vec3 rd, float px){ return skSheet(rd, px, 0.); }
`;
