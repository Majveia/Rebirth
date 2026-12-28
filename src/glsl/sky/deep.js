// The deep sky: our galaxy from the painted fields, far galaxies, and the way it all wakes.
import { FIELD_MAX } from './paint.js';
export const SKY_DEEP = /* glsl */`
#ifdef SKY_PROBE
vec3 skSeen = vec3(0); vec4 skFields(vec3 q, float px){ skSeen = q; return vec4(.1); }
#else
vec4 skFields(vec3 q, float px){ float t = float(textureSize(tSkyMap, 0).x), blur = px*t*.64; vec4 f = blur < 2.2 ? textureLod(tSkyMap, q, 0.) : textureLod(tSkyLow, q, max(0., log2(px*float(textureSize(tSkyLow, 0).x)*.64))); return f*f*${FIELD_MAX}; }
#endif
vec3 skThrough = vec3(1); float skTau = 0.;   // what the air leaves of the deep sky in this direction · the dust skGalaxy met
mat3 skBasis(vec3 pole, vec3 core){ vec3 a = normalize(pole), b = normalize(core-a*dot(core, a)); return mat3(cross(a, b), a, b); }
mat3 skFrame(vec3 axis){ vec3 a = normalize(axis), b = normalize(cross(a, vec3(.13,.97,.2))); return mat3(cross(a, b), a, b); }  // columns: x, pole, core
// 0 asleep → 1 awake, spreading over the sky from direction o (same frame as q); y = the travelling edge
vec2 skWake(vec3 q, vec3 o_, float life){ if (life >= .999) return vec2(1., 0.); float d = acos(clamp(dot(q, o_), -1., 1.))*(1.+.8*abs(q.y))+.12*sin(q.x*9.+q.y*13.)+.06*sin(q.x*31.-q.y*23.), f = life*3.6-.25; return vec2(smoothstep(f, f-.55, d), exp(-sq((d-f+.08)/.07))*step(.001, life)*(1.-sq(life))); }

// Light the painted matter. q in the galactic frame. warm = tint of old starlight. wake from skWake
vec3 skGalaxy(vec3 q, SkPix k, vec3 warm, vec2 wake, float detail){
  float old = exp(-2.4*(1.-q.z)); vec3 star = mix(vec3(.80,.86,1.), warm, saturate(old*1.25));
  if (detail < .5){ vec4 f = textureLod(tSkyLow, q, 2.); f *= f*${FIELD_MAX}; return (f.x*star*exp(-f.y*vec3(.7,1.,1.5)) + f.z*vec3(1.,.30,.32) + f.w*vec3(.34,.60,1.))*skThrough*wake.x; }
  // everything drifts, dust against stars, slower than the eye can catch
  vec3 m = q+.0030*sin(q.yzx*5.+vec3(.0,2.1,4.2)+uTime*vec3(.050,.041,.033)); 
  vec3 z = m*6.5+vec3(uTime*.0009, 0., uTime*.0006); float fine = saturate(1.6-k.px*500.)*smoothstep(.62, .46, abs(q.y)); vec4 nz = vec4(.5); vec2 n = vec2(0); if (fine > 0.){ nz = textureLod(tNoise3, z*3.7+.3, 0.); n = vec2(textureLod(tNoise3, z, 0.).w, nz.w)-.5; }
  vec4 f = skFields(m+fine*.0036*(nz.xzw-.5), k.px); float tau = max(0., f.y+min(f.y, 1.4)*fine*(n.x*1.1+n.y*1.5));   // the painter's texels never show: dust is carved again at pixel scale
  float S = f.x, hot = smoothstep(.07, .55, S); tau *= 1.+.45*hot; S *= 1.+2.4*hot; float core = smoothstep(.30, 1.5, f.x); star = mix(star, vec3(1.05,1.,.93), core);   // the heart burns behind its dust: cream, then gold at the rim, and the lanes before it stay black
  skTau = tau; vec3 ext = exp(-tau*mix(vec3(.70,1.,1.50), vec3(.90,1.,1.18), core)); float V = S*ext.y, lit = V*wake.x, con = max(.37*sqrt(ext.y)/(1.+22.*V)*smoothstep(.0012, .006, lit)*mix(1., .30+1.4*smoothstep(.40, .62, nz.y), fine)-.016, 0.); con = max(con, .55*hot*smoothstep(.30, .80, tau)*smoothstep(3.4, 1.6, tau));   // and along the lanes the heart itself falls apart into stars
    // the heart is too crowded to resolve, the rim dissolves into stars
  vec3 grain = con > 0. ? min(skGrain(q, k), 7.) : vec3(1), c = S*star*ext*mix(vec3(1), grain, con);
  float h = f.z*(1.+fine*n.y*.9), u = f.w; c += (h*mix(vec3(1.,.15,.12), vec3(1.,.60,.46), smoothstep(.05, .8, h)) + u*mix(vec3(.24,.46,1.), vec3(.80,.94,1.04), smoothstep(.02, .35, u)))*exp(-tau*vec3(.26,.40,.62));   // colour lives at the rims, hearts burn pale
  c += vec3(.62,.78,1.28)*exp(-sq((q.y-.135)/.14))*smoothstep(-.5, .7, q.z)*(.014+min(S*4.2, .040))*ext;   // on the far side of the rift the disc is only a breath of light: enough to cut the dust out of the night
  c *= wake.x*skThrough;
  if (wake.y < .002) return c;
  // kintsugi: when the sky wakes, a hairline of gold runs along the rims of the lanes ahead of the light
  float line = exp(-sq((f.y*(1.+fine*n.x*.5)-1.5)/.30))*smoothstep(.010, .11, S);   // width follows the slope of the dust: razor where it is steep
  return c + (vec3(1.,.55,.16)*line*1.5 + vec3(1.,.62,.30)*2.0*max(S-.003, 0.)*exp(-tau*vec3(.80,1.,1.28))*(1.4+1.6*grain))*wake.y; }
/** milky-way band. axis = galaxy pole, core = colour of the old stars */
vec3 galaxy(vec3 rd, vec3 axis, vec3 core, float detail){ vec3 q = rd*skFrame(axis); return skGalaxy(q, skPix(q), core, vec2(1., 0.), detail); }

// distant galaxies: tilted discs a few pixels wide, warm hearts and blue rims, no two alike
vec3 deepField(vec3 rd, SkPix k, float dens){ const float N = 30.; vec3 F = skFace(rd); vec2 g = floor(F.xy*N); vec3 h = vec3(pcg3(uvec3(ivec3(g, int(F.z)+7))))*U2F; if (h.z > .22*dens) return vec3(0); vec3 j = vec3(pcg3(uvec3(ivec3(g, int(F.z)+99))))*U2F; float R = mix(.0011, .0075, pow(j.y, 5.)); float full = h.z < .352 ? 1. : saturate((.22*dens-h.z)*9.);   // where the crowd thins out they fade: none is ever cut in two
  vec3 c = skDir((g+.3+.4*h.xy)/N, F.z), v = rd-c; if (dot(v, v) > R*R*49.2) return vec3(0); mat3 B = basis(c); vec2 p = vec2(dot(v, B[0]), dot(v, B[1])); p = rot2(j.x*PI)*p; float tilt = mix(.16, .95, j.z); p.y /= tilt; float r = length(p)/R, w = k.px/R; if (r > 7.) return vec3(0);
  float a = atan(p.y, p.x), arm = .62+.5*cos(2.*(a-log(r+.15)*2.6)+j.x*9.)*smoothstep(.4, 1.2, r)*smoothstep(.7, .1, w); float I = exp(-r*1.5)*arm+1.6*exp(-r*r*9.); I *= smoothstep(7., 4., r)/(1.+w*w*1.4);
  return mix(vec3(1.,.70,.44), mix(vec3(.50,.70,1.), vec3(1.,.62,.45), step(.7, h.x)), smoothstep(.15, 1.3, r))*I*mix(.10, .34, h.y)*full; }
// what is too small to have a shape: one point in every cell the gas has filled, few of them bright. knot = how much this is a place where threads meet: there they gather, and burn warm white
vec3 beads(vec3 rd, SkPix k, float gas, float knot){ if (gas < .003) return vec3(0); const float N = 110.; vec3 F = skFace(rd); vec2 g = floor(F.xy*N); vec3 h = vec3(pcg3(uvec3(ivec3(g, int(F.z)+311))))*U2F; float p = min(gas*22.+knot*.22, .85), u = h.z/p; if (u > 1.) return vec3(0);
  vec3 v = rd-skDir((g+.2+.6*h.xy)/N, F.z); float r2 = dot(v, v)/(k.px*k.px); vec2 m = .5-abs(fract(F.xy*N)-.5); return (mix(vec3(1.,.66,.34), vec3(.72,.82,1.), smoothstep(.45, .8, fract(h.x*7.3)))*(1.-knot)*(.030+.0022/(u*u+.0012))*exp(-r2*2.6) + vec3(1.,.84,.62)*knot*(.05+1.2*pow(1.-u, 5.))*(exp(-r2*.60)+.12*exp(-r2*.10))*smoothstep(0., .22, min(m.x, m.y)))*min(5.3e-6/(k.px*k.px), 9.)*smoothstep(1., .8, u); }
/** the web of all galaxies, for realms whose skyPaint is WEB_PAINT. wake from skWake: a third of it glows before the light has passed; gas = how strongly the threads shine here */
vec3 web(vec3 rd, vec2 wake, float detail, float gas){ vec4 f; float hue = .5+.5*sin(dot(rd, vec3(3.7,-2.7,1.8))+.8), g = .32+.68*wake.x; vec3 thin = mix(vec3(.08,.24,1.), vec3(.46,.12,1.), hue);
  if (detail < .5){ f = textureLod(tSkyLow, rd, 2.); f *= f*${FIELD_MAX}; return (f.w*thin*1.9+f.z*vec3(1.,.40,.30)+f.x*vec3(.50,.30,.50))*g*gas; }
  SkPix k = skPix(rd); f = skFields(rd, k.px); float dens = 1.6+90.*f.w; vec3 c = (f.w*1.9*mix(thin, vec3(.42,.40,1.), smoothstep(.010, .12, f.w)) + f.z*mix(vec3(1.,.46,.34), vec3(1.,.80,.58), smoothstep(.01, .05, f.z)) + f.x*vec3(.50,.30,.50) + f.y*vec3(.80,.71,1.))*gas;   // violet to the core: gas and the light of unseen stars must not add up to grey
  float on = 1.+2.5*smoothstep(.0025, .020, f.w); c += beads(rd, k, f.w, smoothstep(.014, .050, f.z)) + deepField(rd, k, dens)*on; c += deepField(rd.yzx*vec3(1,-1,1), k, dens)*.8*on; return c*g + (vec3(1.,.66,.30)*f.w*4.+vec3(1.,.45,.12)*f.z*6.)*wake.y; }
`;
