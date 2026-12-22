// The shape and the light of the cloud ocean (see passes/clouds.js for the parameters).
export const CLOUD_LAND = 8192, MAX_TOWERS = 16;   // the sea repeats every 8 km
// The lie of the cloud, painted once: r long swells with round backs and sharp troughs, g thunderheads heaped up from domes.
export const CLOUD_MAP = /* glsl */`
uniform vec4 uTowers[${MAX_TOWERS}];   // x, z, radius, height 0..1
float bil(vec2 u, float f){ return abs(gnoisedP(u*f, f).x); }
void main(){ vec2 u = vUV+.018*vec2(gnoisedP(vUV*5., 5.).x, gnoisedP(vUV.yx*5.+2.5, 5.).x); float r = 1.7*bil(u, 7.)+.9*bil(u.yx+.37, 15.)+.50*bil(u+.11, 31.)+.26*bil(u.yx+.71, 63.)-.62, g = 0.;
  for (int c=0;c<${MAX_TOWERS};c++){ vec4 T = uTowers[c]; if (T.w <= 0.) continue; vec2 d = (fract(u-T.xy/${CLOUD_LAND}.+.5)-.5)*${CLOUD_LAND}.; if (dot(d, d) > 6.*T.z*T.z) continue; g = max(g, .16*T.w*exp(-dot(d, d)/(T.z*T.z)*1.4));
    for (int k=0;k<14;k++){ vec3 h = vec3(pcg3(uvec3(c, k, 71)))*U2F, j = vec3(pcg3(uvec3(c, k, 173)))*U2F; float far = sqrt(h.x)*.86, a = h.y*TAU, w = T.z*mix(.22, .52, h.z)*(1.1-.45*far); vec2 e = d-T.z*far*vec2(cos(a), sin(a)); float q = 1.-dot(e, e)/(w*w); if (q > 0.) g = smax(g, T.w*(1.-.72*far*far)*mix(.62, 1., j.x)*pow(q, .42), .05*T.w); } }
  o = vec4(r, g, 0., 1.); }`;

export const CLOUD_SHAPE = /* glsl */`
uniform vec4 uCloudL, uCloudS, uCloudW, uCloudM; uniform sampler2D tCloudMap;   // sea, swell, tower, skin | scale, density, erode, billow | drift, far | shadow map centre xz, 1/span, on
float clTop(vec3 p){ vec2 w = textureLod(tNoise3, p*vec3(1., .5, 1.)*(1./640.)+.2, 0.).wy-.5, m = textureLod(tCloudMap, (p.xz+w*vec2(230., 150.))*(1./${CLOUD_LAND}.), 0.).xy; return uCloudL.x+uCloudL.y*m.x+uCloudL.z*m.y; }
float clReach(){ return .5*uCloudS.w*uCloudL.w; }                                             // billows never rise further than this above clTop
float clCeil(){ return uCloudL.x+uCloudL.y+uCloudL.z+clReach(); }
// how deep inside cloud p is: ≤ 0 clear air, 1 = one skin under the surface. det 0 shape, 1 every wisp
float clBody(vec3 p, float top, float det){ vec3 k = (p+uCloudW.xyz)/uCloudS.x; float n = textureLod(tNoise3, k, 0.).x*.64+textureLod(tNoise3, k*3.13+.3, 0.).x*.36, d = (top-p.y)/uCloudL.w+(n-.5)*uCloudS.w;
  if (det > 0. && d > 0. && d < 1.6){ float w = textureLod(tNoise3, k*8.7+.1, 0.).y*.58+textureLod(tNoise3, k*25.7+uTime*.003, 0.).z*.42; d -= (1.-w)*uCloudS.z*saturate(1.25-d*.8)*det; } return d; }
`;

export const CLOUD_SHADOW_MAP = /* glsl */`${CLOUD_SHAPE}
void main(){ float C = clCeil(), S = max(uSunDir.y, .06), t = 0., od = 0., first = 1e4; vec3 d = -vec3(uSunDir.x, S, uSunDir.z); d /= length(d); vec3 p0 = vec3(uCloudM.x+(vUV.x-.5)/uCloudM.z, C, uCloudM.y+(vUV.y-.5)/uCloudM.z); float len = (uCloudL.y*1.6+uCloudL.z+clReach()+150.)/-d.y, dt = len/28.;
  for (int i=0;i<28;i++){ vec3 p = p0+d*(t+dt*.5); float b = saturate(clBody(p, clTop(p), 0.)*2.2); if (b > 0.) first = min(first, t); od += b*dt*uCloudS.y; t += dt; if (od > 6.) break; } o = vec4(first, od/max(t-first, 1.), od, 1.); }`;
const SHADOW_TAP = /* glsl */`
float cloudShadow(vec3 P){ if (uCloudM.w < .5) return 1.; float C = uCloudL.x+uCloudL.y+uCloudL.z+.5*uCloudS.w*uCloudL.w; vec3 d = vec3(uSunDir.x, max(uSunDir.y, .06), uSunDir.z); d /= length(d); float t = (C-P.y)/d.y; if (t <= 0.) return 1.; vec2 u = (P.xz+d.xz*t-uCloudM.xy)*uCloudM.z+.5; vec4 s = textureLod(tCloudShadow, u, 0.); vec2 e = abs(u-.5); return mix(exp(-max(t-s.x, 0.)*s.y), 1., smoothstep(.44, .5, max(e.x, e.y))); }`;
/** cloudShadow(P): sunlight that reaches P through the clouds, 0..1. One tap. */
export const CLOUD_SHADOW = `uniform vec4 uCloudL, uCloudM, uCloudS; uniform sampler2D tCloudShadow;${SHADOW_TAP}`;

export const CLOUD_TRACE = /* glsl */`${CLOUD_SHAPE}
layout(location=0) out vec4 o; layout(location=1) out vec4 oFar; uniform vec4 uCloudA, uBolt, uHalf; uniform sampler2D tCloudShadow;${SHADOW_TAP}
float hgc(float c, float g){ float k = 1.+g*g-2.*g*c; return (1.-g*g)/(4.*PI*k*sqrt(k)); }
float clSun(vec3 p, float n){ float od = 0., s = 0., l = uCloudS.x*.020*(.7+.6*n); for (int i=0;i<6;i++){ vec3 q = p+uSunDir*(s+l*.5); od += saturate(clBody(q, clTop(q), i<3 ? 1. : 0.)*2.6)*l; s += l; l *= 2.1; if (od*uCloudS.y > 9.) break; } return od*uCloudS.y; }
void main(){ vec3 rd = viewRay(vUV); float z = linZ(vUV); for (int i=0;i<4;i++) z = max(z, linZ(vUV+(vec2(i&1, i>>1)*2.-1.)*uRes.zw));   // silhouettes belong to what lies behind them
  float far = uCloudW.w, t1 = min(z > 9e4 ? far : z/max(dot(rd, uCamFwd), .05), far), t = 0., C = clCeil(), n = blueT(ivec2(gl_FragCoord.xy)).x, n2 = blueT(ivec2(gl_FragCoord.xy)).y; o = vec4(0,0,0,1); oFar = vec4(min(t1, far), z, 0., 0.);
  if (uCam.y > C){ if (rd.y >= -1e-4) return; t = (C-uCam.y)/rd.y; } else if (rd.y > 1e-4) t1 = min(t1, (C-uCam.y)/rd.y); if (t >= t1) return;
  float mu = dot(rd, uSunDir), reach = clReach(), T = 1., dm = 0., dw = 0., last = 0.; vec3 L = vec3(0), up = textureLod(tEnv, vec3(0,1,0), 5.).rgb*uAmbient, side = textureLod(tEnv, normalize(vec3(rd.x, .15, rd.z)), 4.5).rgb*uAmbient; vec3 ph; { float a = .80, w = 1.; for (int k=0;k<3;k++){ ph[k] = w*mix(hgc(mu, -a*.35), hgc(mu, a), .72); a *= .55; w *= .58; } }
  bool in_ = false; t += (4.+t*.010)*n; vec3 ray = uSunColor*uCloudA.w*(hgc(mu, .74)*.85+.012);   // clear air between the clouds: light and the shadows of towers
  int i = 0; for (;i<STEPS;i++){ if (t >= t1 || T < .012) break; vec3 p = uCam+rd*t; float top = clTop(p), above = p.y-top-reach, fine = smoothstep(9000., 2600., t);
    if (above > 0.){ last = max(above*(rd.y < 0. ? 1./(.9-rd.y*1.5) : 1.4), 8.+t*.024); if (uCloudA.w > 0.) L += T*min(last, t1-t)*ray*cloudShadow(p+rd*last*n2); t += last; in_ = false; continue; }
    float d = clBody(p, top, fine); if (d <= 0.){ last = max(-d*uCloudL.w*.9, 3.+t*.021); if (uCloudA.w > 0.) L += T*min(last, t1-t)*ray*cloudShadow(p+rd*last*n2); t += last; in_ = false; continue; }
    if (!in_ && last > 0.){ float a = t-last, b = t; for (int j=0;j<5;j++){ float m = .5*(a+b); vec3 q = uCam+rd*m; if (clBody(q, clTop(q), fine) > 0.) b = m; else a = m; } t = b; p = uCam+rd*t; top = clTop(p); d = max(clBody(p, top, fine), .001); }   // land exactly on the surface
    in_ = true; float k = saturate(d*2.6)*uCloudS.y, dt = 1.4+t*.0060+6.*saturate(d); last = 0.;
    float od = clSun(p, n2), deep = saturate((top+reach*.5-p.y)/(uCloudL.w*3.5)), edge = 1.-.74*exp(-(d*2.6+od*.26)); vec3 e = exp(-od*vec3(1., .20, .040))*vec3(1.25, 1.1, .62);
    vec3 S = uSunColor*uCloudA.y*4.6*dot(ph, e)*mix(edge, 1., saturate(mu*1.1)) + (up*vec3(.95,1.05,1.30)+side*.12)*uCloudA.x*mix(1., .20, deep)*(.40+.60*exp(-d*1.1));
    vec3 b = p-uBolt.xyz; float r = length(b); S += vec3(.60,.70,1.)*uBolt.w*(70.*exp(-r/170.)/(1.+sq(r/60.))+.55*exp(-r/480.));
    float a = exp(-k*dt); L += T*(1.-a)*S; dm += t*T*(1.-a); dw += T*(1.-a); T *= a; t += dt*(.85+.3*n2); }
  if (i == STEPS && T > .05 && rd.y < 0.){ L += T*(uSunColor*uCloudA.y*.22+up*.5); dm += t*T; dw += T; T = 0.; }   // ran out of breath far away: it is cloud, and haze will cover it
  if (T < .03){ L /= max(1.-T, .5); T = 0.; } float D = dw > 1e-4 ? dm/dw : min(t1, far); float hz = 1.-exp(-sq(D/uCloudA.z)*1.2-D/uCloudA.z*.35); vec3 air = textureLod(tEnv, normalize(vec3(rd.x, max(rd.y, .03), rd.z)), 2.).rgb; L = mix(L, air*(1.-T), hz); o = vec4(max(L, vec3(0)), T); oFar = vec4(D, z, 0., 0.); }
`;
