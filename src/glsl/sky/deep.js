// The deep sky: our galaxy from the painted fields, far galaxies, and the way it all wakes.
import { FIELD_MAX } from './paint.js';
export const SKY_DEEP = /* glsl */`
#ifdef SKY_PROBE
vec3 skSeen = vec3(0); vec4 skFields(vec3 q, float px){ skSeen = q; return vec4(.1); }
#else
vec4 skFields(vec3 q, float px){ float t = float(textureSize(tSkyMap, 0).x), blur = px*t*.64; vec4 f = blur < 2.2 ? textureLod(tSkyMap, q, 0.) : textureLod(tSkyLow, q, max(0., log2(px*float(textureSize(tSkyLow, 0).x)*.64))); return f*f*${FIELD_MAX}; }
#endif
mat3 skBasis(vec3 pole, vec3 core){ vec3 a = normalize(pole), b = normalize(core-a*dot(core, a)); return mat3(cross(a, b), a, b); }
mat3 skFrame(vec3 axis){ vec3 a = normalize(axis), b = normalize(cross(a, vec3(.13,.97,.2))); return mat3(cross(a, b), a, b); }  // columns: x, pole, core
// 0 asleep → 1 awake, spreading over the sky from direction o (same frame as q); y = the travelling edge
vec2 skWake(vec3 q, vec3 o_, float life){ if (life >= .999) return vec2(1., 0.); float d = acos(clamp(dot(q, o_), -1., 1.))*(1.+.8*abs(q.y))+.12*sin(q.x*9.+q.y*13.)+.06*sin(q.x*31.-q.y*23.), f = life*3.6-.25; return vec2(smoothstep(f, f-.55, d), exp(-sq((d-f+.08)/.07))*step(.001, life)*(1.-sq(life))); }

// Light the painted matter. q in the galactic frame. warm = tint of old starlight. wake from skWake
vec3 skGalaxy(vec3 q, SkPix k, vec3 warm, vec2 wake, float detail){
  float old = exp(-3.2*(1.-q.z)); vec3 star = mix(vec3(.62,.77,1.10), warm, saturate(old*1.25));
  if (detail < .5){ vec4 f = textureLod(tSkyLow, q, 2.); f *= f*${FIELD_MAX}; return (f.x*star*exp(-f.y*vec3(.5,.8,1.2)) + f.z*vec3(1.,.24,.34) + f.w*vec3(.22,.55,1.))*wake.x; }
  // everything drifts, dust against stars, slower than the eye can catch
  vec3 m = q+.0030*sin(q.yzx*5.+vec3(.0,2.1,4.2)+uTime*vec3(.050,.041,.033)); vec4 f = skFields(m, k.px);
  vec3 z = m*6.5+vec3(uTime*.0009, 0., uTime*.0006); float fine = saturate(1.6-k.px*500.); vec2 n = vec2(textureLod(tNoise3, z, 0.).w, textureLod(tNoise3, z*3.7+.3, 0.).y)-.5; float tau = f.y*(1.+fine*(n.x*.9+n.y*1.1));  // the painter's texels never show: dust is carved again at pixel scale
  vec3 ext = exp(-tau*vec3(.70,.96,1.34)); float S = f.x, lit = S*wake.x, grain = lit > .003 ? mix(1., skGrain(q, k), smoothstep(.003, .02, lit)) : 1.; vec3 c = S*star*(ext*mix(1., grain, .42)+.022*grain);   // .035: stars in front of the lanes
  float h = f.z*(1.+fine*n.y*.9), u = f.w; c += (h*mix(vec3(1.,.09,.24), vec3(1.,.66,.62), smoothstep(.12, 1.1, h))*1.5 + u*mix(vec3(.06,.36,1.), vec3(.62,.90,1.), smoothstep(.08, .8, u))*1.2)*exp(-tau*.30);   // colour lives at the rims, hearts burn pale
  c *= wake.x;
  // kintsugi: where the lanes are deepest their rims carry a hairline of gold; it runs ahead of the light when the sky wakes
  float line = exp(-sq((f.y*(1.+fine*n.x*.5)-1.5)/.13))*smoothstep(.05, .5, S), seam = smoothstep(.54, .78, textureLod(tNoise3, q*1.9+.4, 0.).w);   // width follows the slope of the dust: razor where it is steep
  return c + vec3(1.,.55,.16)*line*(seam*.55*wake.x+wake.y*3.) + vec3(1.,.62,.30)*wake.y*S*ext*(.5+1.2*grain); }
/** milky-way band. axis = galaxy pole, core = colour of the old stars */
vec3 galaxy(vec3 rd, vec3 axis, vec3 core, float detail){ vec3 q = rd*skFrame(axis); return skGalaxy(q, skPix(q), core, vec2(1., 0.), detail); }

// distant galaxies: tilted discs a few pixels wide, warm hearts and blue rims, no two alike
vec3 deepField(vec3 rd, SkPix k, float dens){ const float N = 30.; vec3 F = skFace(rd); vec2 g = floor(F.xy*N); vec3 h = vec3(pcg3(uvec3(ivec3(g, int(F.z)+7))))*U2F; if (h.z > .22*dens) return vec3(0); vec3 j = vec3(pcg3(uvec3(ivec3(g, int(F.z)+99))))*U2F;
  vec3 c = skDir((g+.3+.4*h.xy)/N, F.z), v = rd-c; mat3 B = basis(c); vec2 p = vec2(dot(v, B[0]), dot(v, B[1])); p = rot2(j.x*PI)*p; float R = mix(.0011, .0075, pow(j.y, 5.)), tilt = mix(.16, .95, j.z); p.y /= tilt; float r = length(p)/R, w = k.px/R; if (r > 7.) return vec3(0);
  float a = atan(p.y, p.x), arm = .62+.5*cos(2.*(a-log(r+.15)*2.6)+j.x*9.)*smoothstep(.4, 1.2, r)*smoothstep(.7, .1, w); float I = exp(-r*1.5)*arm+1.6*exp(-r*r*9.); I *= smoothstep(7., 4., r)/(1.+w*w*1.4);
  return mix(vec3(1.,.70,.44), mix(vec3(.50,.70,1.), vec3(1.,.62,.45), step(.7, h.x)), smoothstep(.15, 1.3, r))*I*mix(.10, .34, h.y); }
`;
