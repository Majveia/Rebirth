// Finished skies. Each is a complete `skyColor`: vec3 skyXxx(rd, life, detail).
export const SKY_HEROES = /* glsl */`
// One coal on the rim of the world. dir = where it sits, on the horizon. s = strength
vec3 ember(vec3 rd, vec3 dir, float s, float detail){ if (s <= 0. || dot(rd.xz, dir.xz) <= 0.) return vec3(0); vec2 h = normalize(rd.xz), e = normalize(dir.xz); float el = rd.y-dir.y, az = abs(h.x*e.y-h.y*e.x);
  float br = 1.+.10*sin(uTime*1.7)+.07*sin(uTime*4.3+1.), a = length(vec2(az, el)), up = abs(el);
  vec3 c = vec3(1.,.30,.07)*.030*exp(-a/.055)*exp(-up/.050) + vec3(1.,.16,.03)*.012*exp(-up/.018)*exp(-az/.34);              // breath of light in the haze
  if (detail > .5){ float px = 2.*uProjInfo.y*uRes.w; c += vec3(1.,.42,.13)*(.50*exp(-up/max(.0011, px*.6))*exp(-az/.050) + 1.2*exp(-a*a/sq(max(.0042, px))) + 46.*exp(-a*a/sq(max(.00125, px*.75)))); }
  return c*s*br; }

// NOX. Asleep: an almost empty black, one coal on the horizon. Reborn: out of that coal rises a river of stars, its heart just above the glass.
#define NOX_EMBER vec3(.0349, 0., -.99939)
vec3 skyNox(vec3 rd, float life, float detail){
  mat3 M = skBasis(vec3(-.9437,.3288,-.0374), vec3(.0689,.1564,-.9853)); vec3 q = rd*M, warm = vec3(1.,.78,.54); vec2 w = skWake(q, NOX_EMBER*M, life); vec3 c = skAirglow(rd) + ember(rd, NOX_EMBER, 1.-.8*life, detail);
  if (life < .999 && rd.y > -.05){ vec2 p = rd.xz/(rd.y+.45); p += .5*sin(p.yx*vec2(2.1,1.7)+vec2(uTime*.004, 1.3)); float n = sin(p.x*2.3+1.3*sin(p.y*1.9+.7))*sin(p.y*2.9-1.1*sin(p.x*2.6))*.5+.5; c += vec3(.16,.36,1.)*(.0022+.0145*n*n*n)*(1.-life)*smoothstep(-.05, .30, rd.y); }   // before the light the night is empty, not nothing: something very large and very blue is breathing in it
  if (life < .001) return c; skThrough = mix(skAirmass(rd.y), vec3(.76,.63,.47), .8*smoothstep(.972, .9985, q.z)); if (detail < .5) return c + skGalaxy(q, SkPix(vec3(0),vec3(0),vec3(0),1.,1.), warm, w, 0.);
  SkPix k = skPix(q); c += skGalaxy(q, k, warm, w, 1.); return c + (skStars(q, k, 1., skTwinkle(rd.y)) + (skTau < 2. ? deepField(q, k, 1.)*exp(-skTau*2.) : vec3(0)))*skThrough*w.x; }

// AURUM. Asleep: a bronze dusk, the sun put out by a moon, only its crown left. Reborn: the moon lets go and the whole sky burns from rose to ultramarine.
vec3 skyAurum(vec3 rd, float life, float detail){ vec3 c = skAir(rd), T = skAirT, s = uSunDir; float mu = dot(rd, s), px = 2.*uProjInfo.y*uRes.w; c *= 1.-vec3(.58,.64,.68)*(life*smoothstep(-.10, .66, mu)*(1.-exp(-6.8*sqrt(max(1.-mu, 0.))))); c *= mix(vec3(1), vec3(.62,.80,1.34), life*smoothstep(.06, .62, rd.y));   // the haze around the sun may not outshine the land; overhead the rose turns ultramarine
  if (detail < .5 || rd.y < -.03) return c;
  float up = smoothstep(-.012, .004, rd.y), K = uAir.y*.10+.35; vec3 r = normalize(vec3(-s.z, 0., s.x)), u = cross(r, s);
  skSink = smoothstep(-.012, .088, rd.y); vec4 g = skGiant(rd, vec3(0.4173,0.1564,-0.8952), .185, vec3(-0.4103,0.8888,0.2042), s, px); float day = smoothstep(.10, .55, lum(g.rgb)); vec3 b = mix(g.rgb, lum(g.rgb)*vec3(1.03,1.02,1.16), day*.70)*K*(1.35+4.2*day)/(.35+.65*sqrt(T)); float hide = g.a;   // where the sun strikes, cream, brighter than any land
  float go = smoothstep(.02, 1., life); vec3 m1 = normalize(s+r*.52*go+u*.03*go); vec4 m = skMoon(rd, m1, .0202, s, 3.1, px); float m0 = m.a*(1.-go)*(1.-go); b = b*(1.-m.a)+m.rgb*K; hide = max(hide, m.a);   // while it covers the sun the moon is a hole in the sky
  m = skMoon(rd, vec3(.0524,.3894,-.9196), .0098, s, 8.7, px); b = b*(1.-m.a)+m.rgb*K; hide = max(hide, m.a);
  if (life < .95) b += stars(rd, .9)*(1.-smoothstep(0., .04, hide))*(1.-life)*skDrown(c);
  c = c*(1.-m0*.90*up)*(1.-(g.a*vec3(.66,.69,.56)+.45*skBow)*up)+b*T*up;   // a world without light is darker than the air before it, whatever physics says: it has a body, and its night is violet
  float d = smoothstep(.955, .80, dot(rd, vec3(.4173,.1564,-.8952)))*(.45+.55*life)*mix(.22, 1., smoothstep(.995, .84, mu)); if (d > .002) d *= skSheet(rd, px, .7); vec3 lit = uSunColor*(min(skHG(mu, .62)*.62, .15)+.115)*(1.+skEdge); c = c*(1.-d*.35)+lit*d*sqrt(T)*up;   // high dust catches the last light
  return c+skSun(rd, s, .0190, skSunT(), m1, 1.055, px)*up*(1.-d*.4); }

// CAELUM. Asleep: iron and indigo, no sun, light only far away under the storm. Reborn: coral dawn over a sea of pearl.
vec3 skyCaelum(vec3 rd, float life, float detail){ vec3 c = skAir(normalize(vec3(rd.x, max(rd.y, .002), rd.z))), T = skAirT, s = uSunDir; float px = 2.*uProjInfo.y*uRes.w; c *= mix(vec3(1), vec3(.44,.49,.74), life*smoothstep(.05, .62, rd.y));   // night still stands overhead: the sun on the rim has the sky to itself
  if (detail < .5) return rd.y > 0. ? c : mix(c, c*.45+uSunColor*(.10+.55*max(s.y, 0.)), smoothstep(0., -.35, rd.y));   // to light probes the cloud sea is a wide soft reflector
  if (rd.y < -.03) return c; float up = smoothstep(-.012, .004, rd.y), d = skSheet(rd, px), roof = (1.-life)*smoothstep(.02, .22, rd.y);
  if (roof > .01){ vec2 p = rd.xz/(rd.y+.10); float n = textureLod(tNoise3, vec3(p*.16+uTime*.0016, .2), 0.).x*.6+textureLod(tNoise3, vec3(p*.47-uTime*.0021, .7), 0.).x*.4; c *= mix(1., .35+1.35*smoothstep(.25, .85, n), roof); }
  else if (rd.y > .30) c += stars(rd, .8)*T*smoothstep(.30, .80, rd.y)*skDrown(c*.6);
  vec3 lit = uSunColor*(min(skHG(dot(rd, s), .62)*1.1, .42)+.13)*(1.+skEdge); c = c*(1.-d*.30)+lit*d*sqrt(T)*up;
  return life > .01 ? c+skSun(rd, s, .0245, vec3(.0237,.0200,.0146), s, -1., px)*up*life*(1.-d*.25) : c; }
`;
