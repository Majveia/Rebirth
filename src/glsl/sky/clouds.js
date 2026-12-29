// The shape and the light of the cloud ocean (see passes/clouds.js for the parameters).
import { SKY_CORE } from './core.js';
import { SKY_AIR } from './air.js';
// Everything large is sculpted and lit once, into a volume that repeats every 8 km: x how deep inside the cloud (metres), y kilometres of cloud towards the sun, z how much sky it sees.
// Only billows, crumbs and the light on them are marched per pixel.
export const CLOUD_LAND = 8192, MAX_TOWERS = 16, CLOUD_N = 256, CLOUD_D = 48;
const KM = `(1./${CLOUD_LAND}.)`;
// the lie of the sea: long swells with round backs and sharp troughs
export const CLOUD_MAP = /* glsl */`
float bil(vec2 u, float f){ float n = gnoisedP(u*f, f).x; return sqrt(n*n+.012)-.10; }
void main(){ vec2 u = vUV+.018*vec2(gnoisedP(vUV*5., 5.).x, gnoisedP(vUV.yx*5.+2.5, 5.).x); o = vec4(1.7*bil(u, 7.)+.9*bil(u.yx+.37, 15.)+.50*bil(u+.11, 31.)+.26*bil(u.yx+.71, 63.)-.62, 0., 0., 1.); }`;

// thunderheads: each a central column and a crowd of turrets, all of different height, bulging, leaning, no two alike
export const CLOUD_FORM = /* glsl */`
uniform vec4 uTowers[${MAX_TOWERS}], uForm; uniform sampler2D tCloudMap;   // x, z, radius, height 0..1 | height of this slice, sea, swell, tower
void main(){ vec3 p = vec3(vUV.x*${CLOUD_LAND}., uForm.x, vUV.y*${CLOUD_LAND}.), w = textureLod(tNoise3, p*(1./512.)+.2, 1.).wyz-vec3(.5,.52,.5); float sea = uForm.y+uForm.z*textureLod(tCloudMap, vUV, 0.).x, best = -1e4; p += w*vec3(110., 60., 110.);
  for (int c=0;c<${MAX_TOWERS};c++){ vec4 T = uTowers[c]; if (T.w <= 0.) continue; vec3 g = vec3(pcg3(uvec3(c, 5, 29)))*U2F; vec2 d = (fract((p.xz-T.xy)*${KM}+.5)-.5)*${CLOUD_LAND}.; float R = T.z, H = T.w*uForm.w*mix(.60, 1.10, g.x), r2 = dot(d, d); sea += .13*H*exp(-r2/(R*R)*1.3); if (r2 > sq(R*1.9+160.)) continue;
    for (int k=0;k<7;k++){ vec3 h = vec3(pcg3(uvec3(c, k, 71)))*U2F, j = vec3(pcg3(uvec3(c, k, 173)))*U2F; bool mid = k == 0; float a = (float(k)+h.y*.85)*1.0472, r = R*(mid ? .44 : mix(.17, .36, j.x)), top = H*(mid ? 1. : mix(.24, .92, h.z*h.z)), y = p.y-uForm.y+20., s = saturate(y/max(top-r*.7, 20.));
      float rr = r*mix(1.24, .64, s)*(.80+.30*abs(sin((s*mix(2.2, 3.8, j.y)+j.z)*PI))); if (mid && g.y > .62) rr *= 1.+1.2*smoothstep(.80, 1., s);   // some spread into an anvil
      vec2 e = d-(mid ? 0. : R*mix(.28, .72, h.x))*vec2(cos(a), sin(a))-r*.5*s*vec2(sin(s*4.+j.z*6.), cos(s*3.3+h.y*6.)); float yc = clamp(y, 0., max(top-rr*.85, 1.)); best = smax(best, rr-length(vec3(e.x, (y-yc)*1.15, e.y)), 45.); } }
  o = vec4(smax((sea-uForm.x)*.86, best, 70.), 0., 0., 1.); }`;

// light, baked: how much cloud lies towards the sun, and five looks at the sky
export const CLOUD_LIGHT = /* glsl */`
uniform sampler3D tForm; uniform vec4 uForm;   // this slice 0..1, floor, height
float body(vec3 p){ return saturate(textureLod(tForm, vec3(p.xz*${KM}, min((p.y-uForm.y)/uForm.z, 1.)), 0.).x*(1./36.)+.42); }
void main(){ vec3 p = vec3(vUV.x*${CLOUD_LAND}., uForm.y+uForm.x*uForm.z, vUV.y*${CLOUD_LAND}.); float od = 0., l = 22., s = 0., sky = 0.; for (int i=0;i<12;i++){ od += body(p+uSunDir*(s+l*.5))*l; s += l; l *= 1.34; }
  for (int j=0;j<5;j++){ float a = float(j)*1.5708+.4; vec3 u = j == 4 ? vec3(0,1,0) : vec3(cos(a)*.876, .482, sin(a)*.876); sky += exp(-.016*(body(p+u*26.)*36.+body(p+u*80.)*75.+body(p+u*210.)*180.)); }
  o = vec4(textureLod(tForm, vec3(vUV, uForm.x), 0.).x, od*.001, sky*.2, 1.); }`;

const VOLUME = /* glsl */`
uniform vec4 uCloudL, uCloudS, uCloudW, uCloudV; uniform sampler3D tCloudVol;   // sea, swell, tower, skin | scale, density, erode, billow | drift, far | floor, 1/height, shoulder, stretch above it
vec4 clVol(vec3 p){ float y = p.y-uCloudV.z; y *= y > 0. ? uCloudV.w : 1.; return textureLod(tCloudVol, vec3(p.xz*${KM}, (y+uCloudV.z-uCloudV.x)*uCloudV.y), 0.); }
float cloudShadow(vec3 P){ return uCloudV.y > 0. ? exp(-clVol(P).y*1000.*uCloudS.y) : 1.; }
`;
/** cloudShadow(P): sunlight that reaches P through the clouds, 0..1. One tap. */
export const CLOUD_SHADOW = VOLUME;
/** cloudVeil(P): what the clouds in front of P leave of it, 0..1, for effects drawn after them. Two taps, one where the air is clear */
export const CLOUD_VEIL = /* glsl */`
uniform sampler2D tCloudSeen, tCloudFar;
float cloudVeil(vec3 P){ vec2 u = gl_FragCoord.xy*uRes.zw; float T = textureLod(tCloudSeen, u, 0.).a; if (T > .99) return 1.; float D = textureLod(tCloudFar, u, 0.).x; return mix(1., T, smoothstep(D-50., D+70., distance(P, uCam))); }
`;

export const CLOUD_TRACE = /* glsl */`${VOLUME}${SKY_CORE}${SKY_AIR}
layout(location=0) out vec4 o; layout(location=1) out vec4 oFar; uniform vec4 uCloudA, uBolt, uSub, uHaze;   // uHaze: does the realm have air, radius of the sun's disc, its road, how bright the lining burns
#define SOFT .085
float hgc(float c, float g){ float k = 1.+g*g-2.*g*c; return (1.-g*g)/(4.*PI*k*sqrt(k)); }
// metres inside the cloud. f = depth from the volume. det 1 billows and cauliflower, 2 + crumbs, 3 + threads close to the eye. clLod: how much noise fits into a pixel here
// clBulge: on the back of a billow (> 0) or in the crease between two (< 0). clAhead: how deep the great form is 48 m nearer to the sun
float clLod = 0., clBulge = 0., clAhead = 0.;
float clBody(vec3 p, float f, float det){ vec3 k = (p+uCloudW.xyz)/uCloudS.x; float b = textureLod(tNoise3, k*2.3+.31, max(clLod+1.2, 0.)).y-.52, d = f+(textureLod(tNoise3, k, max(clLod, 0.)).x-.56)*uCloudL.w*uCloudS.w*.62+b*uCloudS.z*56.; clBulge = b;
  if (det > 1.) d += (textureLod(tNoise3, k*8.1+.17, max(clLod+3., 0.)).y-.52)*uCloudS.z*17.*min(det-1., 1.); if (det > 2.) d += (textureLod(tNoise3, k*25.3+.07+uTime*.002, max(clLod+4.7, 0.)).z-.45)*uCloudS.z*7.*(det-2.); return d; }
// metres of cloud between p and the sun: three close steps for the relief, the volume for the rest
float clSun(vec3 p, float det){ vec3 q = p+uSunDir*5.; float od = saturate(clBody(q, clVol(q).x, min(det, 2.))*SOFT)*10.; q = p+uSunDir*18.; od += saturate(clBody(q, clVol(q).x, 1.)*SOFT)*20.; q = p+uSunDir*48.; vec4 V = clVol(q); clAhead = V.x; return od+saturate(clBody(q, V.x, 1.)*SOFT)*36.+V.y*1000.; }
void main(){ vec2 px = floor(gl_FragCoord.xy)*uSub.z+uSub.xy+.5, uv = min(px*uRes.zw, vec2(1))+uJitter; vec4 bn = blueT(ivec2(px)); vec3 rd = viewRay(uv);   // a grid that does not tremble: the history stays sharp
  float z = linZ(uv), n = bn.x, n2 = bn.y, C = uCloudV.z+(1./uCloudV.y-uCloudV.z+uCloudV.x)/uCloudV.w, far = uCloudW.w, t1 = min(z > 9e4 ? far : z/max(dot(rd, uCamFwd), .05), far), t = 0.; o = vec4(0,0,0,1); oFar = vec4(t1, z, 0., 0.);
  if (uCam.y > C){ if (rd.y >= -1e-4) return; t = (C-uCam.y)/rd.y; } else if (rd.y > 1e-4) t1 = min(t1, (C-uCam.y)/rd.y); if (t >= t1) return;
  float mu = dot(rd, uSunDir), reach = .27*uCloudL.w*uCloudS.w+uCloudS.z*40., T = 1., dm = 0., dw = 0., last = 0., d0 = -1., od = 0., high = .5; vec3 L = vec3(0), low = normalize(vec3(uSunDir.x, .20, uSunDir.z)), tint = vec3(.54,.76,1.32)*uAmbient*uCloudA.x, up = textureLod(tEnv, vec3(0,1,0), 3.5).rgb*tint, dawn = textureLod(tEnv, low, 4.5).rgb*uAmbient*uCloudA.x*.30, dusk = textureLod(tEnv, low*vec3(-1,1,-1), 4.5).rgb*tint*vec3(.80,.90,1.10)*.24, shade = up*.55+dusk*.3;
  // two lobes: silver towards the sun, a soft glow away from it; then what is scattered twice, and many times
  float p1 = min(mix(hgc(mu, -.2), hgc(mu, .8), .68), 1.7), p2 = mix(hgc(mu, -.12), hgc(mu, .45), .35); vec3 sun = uSunColor*uCloudA.y*10., ray = uSunColor*uCloudA.w*(min(hgc(mu, .74)*.85, .8)+.012);
  float road = uHaze.z > 0. && rd.y < .06 ? exp(-(1.-dot(normalize(rd.xz), normalize(uSunDir.xz)))/.006)*smoothstep(.06, -.02, rd.y) : 0.; sun *= 1.+uHaze.z*road*(.55+1.6*exp(rd.y*9.));   // the road of a low sun over the crests, brightest where it begins
  bool in_ = false; t += (3.+t*.008)*n; int i = 0; float fine = 2.*uProjInfo.y*uRes.w*64./uCloudS.x*uSub.z*.7;
  for (;i<STEPS;i++){ if (t >= t1 || T < .016) break; vec3 p = uCam+rd*t; vec4 V = clVol(p); float f = V.x; clLod = log2(t*fine+1e-4);
    if (f < -reach){ last = max((-f-reach)*.85, 6.+t*mix(.018, .045, smoothstep(1500., 7000., t))); if (uCloudA.w > 0.) L += T*min(last, t1-t)*ray*cloudShadow(p+rd*last*n2); t += last; d0 = f; in_ = false; continue; }
    float det = 1.+smoothstep(5200., 1400., t)+smoothstep(700., 120., t), d = clBody(p, f, det);
    if (d <= 0.){ last = max(-d*.75, 2.2+t*mix(.011, .026, smoothstep(1500., 7000., t))); if (uCloudA.w > 0.) L += T*min(last, t1-t)*ray*cloudShadow(p+rd*last*n2); t += last; d0 = d; in_ = false; continue; }
    if (!in_ && last > 0.){ float a = t-last, da = min(d0, -.5), b = t, db = d; for (int j=0;j<2;j++){ float m = mix(a, b, clamp(da/(da-db), .08, .92)); vec3 q = uCam+rd*m; float e = clBody(q, clVol(q).x, det); if (e > 0.){ b = m; db = e; } else { a = m; da = e; } } t = b; p = uCam+rd*t; V = clVol(p); d = max(db, .3); }   // land on the surface
    in_ = true; last = 0.; float dt = (1.1+t*.0045+4.*saturate(d*.04))*(1.+1.4*(1.-T)); float bulge = clBulge, k = saturate(d*mix(.17, SOFT, smoothstep(250., 1800., t)))*uCloudS.y*smoothstep(-36., -17., V.x);   // what the noise throws far outside the great form is only breath: no loose flakes
   
    // far behind the light three looks at the sun would tell nothing: one look upwards shows the billows, light backs and dark bellies
    if (T <= .22) od += dt*.6; else { vec3 u = p+vec3(0., 30., 0.); float fu = clVol(u).x, deep = smoothstep(3.6, 6.4, V.y*1000.*uCloudS.y);   // where both views meet they are blended: chosen by noise they would sparkle
      if (deep < 1.){ od = clSun(p, det); high = saturate((f-fu)*.018+.5); }
      if (deep > 0.){ od = mix(od, V.y*1000., deep); clAhead = mix(clAhead, f+22., deep); high = mix(high, smoothstep(26., -20., clBody(u, fu, 1.)), deep); } }
    float q = od*uCloudS.y;
    // the great form decides where the sun reaches: a rim on its side, a blush around the corner, none behind. Folds and creases see less of the sky
    float face = clamp((f-clAhead)*.024, -1., 1.), lit = mix(.14, 1., smoothstep(-.20, .45, face)), fold = mix(.50, 1.40, saturate(.5-f*.022))*mix(.74, 1.20, smoothstep(-.26, .24, bulge));
    float turn = face*.5+.5; vec3 c = sun*(p1*lit*exp(-q) + (p2*.42*mix(.45, 1., lit)*exp(-q*.36)+.0070*exp(-q*.09))*mix(vec3(.30,.185,.66), vec3(1), smoothstep(17., 6., q)))   // what light is left deep in the shade has wandered long: it comes out the colour of wine
      + (up*(.12+.62*high*high)+mix(dusk, dawn*mix(vec3(.50,.36,.86), vec3(1), high), turn*turn)*(1.15-.75*high))*V.z*(.45+.55*exp(-d*.06))*fold;
    if (uBolt.w > 0.){ float r = distance(p, uBolt.xyz); c += vec3(.60,.70,1.)*uBolt.w*(70.*exp(-r/170.)/(1.+sq(r/60.))+.55*exp(-r/480.)); }
    float a = exp(-k*dt); L += T*(1.-a)*c; dm += t*T*(1.-a); dw += T*(1.-a); T *= a; t += dt*(.85+.3*n2); }
  if (T > .03 && rd.y < 0. && z > 9e4){   // beyond the reach of the march the sea is a lit sheet: three looks along the pixel's long footprint
    float Y = uCloudL.x+uCloudL.y*.3, h = max(uCam.y-Y, 12.), s = max(t, h/max(-rd.y, 1e-4)), w = min(s*s*2.*uProjInfo.y*uRes.w/h, 2600.); vec3 c = vec3(0);
    for (int j=0;j<3;j++){ vec3 p = uCam+rd*(s+w*((float(j)+n2)/3.-.5)); p.y = Y; p.y += clVol(p).x*1.16+6.; vec4 V = clVol(p); float q = V.y*1000.*uCloudS.y; c += sun*(p1*.42*exp(-q)+p2*.42*exp(-q*.36)+.0070*exp(-q*.09))+shade*V.z*.8; }
    L += T*c/3.; dm += s*T; dw += T; T = 0.; }
  if (T < .03){ L /= max(1.-T, .5); T = 0.; } float D = dw > 1e-4 ? dm/dw : min(t1, far), hz = (1.-exp(-sq(D/uCloudA.z)*1.2-D/uCloudA.z*.35))*(1.-.35*road); L *= 1.-hz;
  if (T < 1.){ vec3 a = normalize(vec3(rd.x, max(rd.y, .002), rd.z)), air; if (uHaze.x > .5){ float m = dot(a, uSunDir); vec3 blaze = uSunColor*skBlaze(m, uHaze.y); air = skAir(a)+blaze;
      L += blaze*.45*(1.-T)*(1.-hz)*exp(-clVol(uCam).y*1000.*uCloudS.y); } else air = textureLod(tEnv, a, 2.).rgb; L += air*(1.-T)*hz; }   // the light of the sun spills over whatever stands beside it, as long as the eye can see the sun
  o = vec4(max(L, vec3(0)), T); oFar = vec4(D, z, 0., 0.); }
`;

// One pixel of every block is traced per frame; this puts them together at full resolution and keeps what was seen before.
// Its grid does not move with the camera's jitter (every ray is taken at uv+uJitter), so the memory is read at p itself, without uJitterWas.
export const CLOUD_RESOLVE = /* glsl */`
uniform sampler2D tCur, tFar, tHist; uniform vec4 uSub;   // offset in the block, block, weight of a new sample (< 0: forget)
void main(){ ivec2 P = ivec2(gl_FragCoord.xy); int n = int(uSub.z); ivec2 q = P/n, R = textureSize(tCur, 0)-1; bool mine = P-q*n == ivec2(uSub.xy); float z = min(linZ(vUV+uJitter), 3e4), D = 1e9, W = 0.; vec3 rd = viewRay(vUV+uJitter); vec4 a = vec4(0), m = vec4(0), v = vec4(0);
  for (int i=0;i<9;i++){ ivec2 s = clamp(q+ivec2(i%3-1, i/3-1), ivec2(0), R); vec4 c = texelFetch(tCur, s, 0); vec2 f = texelFetch(tFar, s, 0).xy, e = vec2(s*n)+uSub.xy-vec2(P); float k = (min(f.y, 3e4)-z)/(.3+z*.02), w = exp(-dot(e, e)*(n == 2 ? .42 : .20))+1e-4; m += c; v += c*c; D = min(D, f.x);
    if (k > 1.){ c = mix(vec4(0,0,0,1), c, smoothstep(z, z*.8, f.x*max(dot(rd, uCamFwd), .05))); w *= .12; } else w /= 1.+k*k; a += c*w; W += w; }   // a ray that went on behind this surface: keep only the cloud hanging before it
  a /= W; m /= 9.; v = sqrt(max(v/9.-m*m, 0.)); vec4 g = uPrevVP*vec4(uCam+rd*D, 1.), h; vec2 p = g.xy/g.w*.5+.5; if (mine) a = texelFetch(tCur, q, 0);
  if (uSub.w < 0. || !(g.w > .01) || any(lessThan(p, vec2(0))) || any(greaterThan(p, vec2(1)))){ o = a; return; }
  h = clamp(textureLod(tHist, p, 0.), m-v*1.6-.002, m+v*1.6+.002); o = mix(h, a, mine ? uSub.w : .03); }`;

export const CLOUD_LAY = /* glsl */`uniform sampler2D tCur; uniform vec4 uHaze;
void main(){ float z = min(linZ(vUV), 3e4), W = 0.; vec2 f = (vUV-uJitter)*uRes.xy-.5, r = fract(f); ivec2 b = ivec2(floor(f)), R = ivec2(uRes.xy)-1, J = ivec2(floor(uJitter*uRes.xy+.5)); vec4 s = vec4(0);
  for (int i=0;i<4;i++){ ivec2 q = clamp(b+ivec2(i&1, i>>1), ivec2(0), R); float e = (min(texelFetch(tDepth, clamp(q+J, ivec2(0), R), 0).x, 3e4)-z)/(.3+z*.02), w = (((i&1) == 1 ? r.x : 1.-r.x)*((i>>1) == 1 ? r.y : 1.-r.y)+.002)/(1.+e*e); s += texelFetch(tCur, q, 0)*w; W += w; } o = s/W; if (uHaze.z > 0.) o.rgb *= min(1., 8.5/max(lum(o.rgb), 1e-3));   // where a sun stands over the sea no cloud, and no road on it, outshines a quarter of it
  // a gold-white line where a cloud ends against the sky on the side of the sun: 14 thousandths of a radian wide, only where the sun has reached that flank, torn where a billow folds
  if (uHaze.w <= 0. || o.a > .9 || z < 2.9e4) return; vec3 rd = viewRay(vUV); if (rd.y < -.02) return; float dx = dot(normalize(cross(rd, vec3(0,1,0))+1e-6), uSunDir), sx = dx/(abs(dx)+.03), px = 2.*uProjInfo.y*uRes.w, open = 0.; vec2 dir = vec2(sign(dx), -.12)*uRes.zw/px;
  for (int i=1;i<4;i++){ vec2 u = vUV+dir*(.0042*float(i)); if (u.x > 0. && u.x < 1. && linZ(u) > 9e4) open = max(open, textureLod(tCur, u-uJitter, 0.).a*(1.22-.30*float(i))); }
  float day = smoothstep(.10, .27, lum(o.rgb)/max(1.-o.a, .05)/max(lum(uSunColor), 1e-3)); o.rgb += uSunColor*vec3(1.,1.24,1.52)*uHaze.w*min(1.-o.a, .8)*open*open*day*abs(sx)*smoothstep(.43, .55, textureLod(tNoise2, rd.xy*vec2(3.1, 4.3)+rd.z, 0.).x)*smoothstep(-.02, .05, rd.y); }`;
