// High clouds of ice, combed by the wind: painted once into one square that repeats. x runs with the wind, y across it.
// Ice is born in small heads and falls out of them along one bent path: first a hook, then a long tail that the wind draws out. Three sizes of it, with clear sky between.
const NOISE = /* glsl */`float pg(vec2 i, vec2 f, vec2 n){ return dot(hash22(mod(i, n)+n.yx*.37)*2.-1., f); }
float pn(vec2 u, vec2 n){ vec2 x = u*n, i = floor(x), f = x-i, w = f*f*f*(f*(f*6.-15.)+10.); return 1.25*mix(mix(pg(i, f, n), pg(i+vec2(1,0), f-vec2(1,0), n), w.x), mix(pg(i+vec2(0,1), f-vec2(0,1), n), pg(i+1., f-1., n), w.x), w.y); }   // repeats over the square: n whole numbers
float some(vec2 u, vec2 n, float p){ return pow(saturate(.5+1.25*pn(u, n)), p); }`;
/** where ice is born: heads inside plumes inside herds, r g b = large, middling, fine */
export const CIRRUS_SEED = /* glsl */`${NOISE}
void main(){ vec2 u = vUV+.022*vec2(pn(vUV+.31, vec2(4, 4)), pn(vUV+.77, vec2(5, 5))); float herd = smoothstep(-.10, .20, pn(u+.13, vec2(2, 4)));
  o = vec4(some(u, vec2(44, 132), 5.)*smoothstep(.04, .24, pn(u+.50, vec2(4, 8)))*herd, some(u+.37, vec2(72, 288), 4.)*smoothstep(.05, .26, pn(u+.21, vec2(8, 16)))*smoothstep(-.25, .15, pn(u+.13, vec2(2, 4))), some(u+.11, vec2(128, 512), 3.)*smoothstep(.00, .24, pn(u+.83, vec2(12, 36))), 1.); }`;
/** every head lets its ice go along the same path */
export const CIRRUS_COMB = /* glsl */`${NOISE} uniform sampler2D tSeed;
vec2 path(float s, float len, float hook){ float x = s*len; return vec2(x, hook*(1.-exp(-x/(hook*.75)))+.07*len*s*s); }
void main(){ float w = .80+1.3*pn(vUV+.4, vec2(3, 6)); vec3 I = vec3(0); vec2 u = vUV+.012*vec2(0., pn(vUV+.6, vec2(5, 5)));
  for (int i=0;i<72;i++){ float x = (float(i)+.5)/72., s = x*x; I.r += textureLod(tSeed, u-path(s, .40, .075*w), 0.).r*exp(-s*2.6)*x; I.g += textureLod(tSeed, u-path(s, .20, .036*w), 0.).g*exp(-s*2.6)*x; if (i < 36) I.b += textureLod(tSeed, u-path(s*4., .09, .015*w), 0.).b*exp(-s*10.4)*x*2.; }
  o = vec4(I/36., 1.); }`;
/** r: how much ice, down to single fibres. g: the soft body they lie in. b: which side of a fibre this is (.5 = neither). a: free */
export const CIRRUS_PACK = /* glsl */`uniform sampler2D tComb;
float ice(vec2 u, out float body){ vec3 c = textureLod(tComb, u, 0.).rgb*vec3(26., 24., 11.); body = 1.-exp(-c.r*.9); float x = c.r*(.45+.8*c.b)+c.g*(.55+.7*c.b)+c.b*.16; return 1.-exp(-max(x-.05, 0.)*1.15); }
void main(){ vec2 e = vec2(0., 1.6/float(textureSize(tComb, 0).y)); float g, h, a = ice(vUV, g), l = ice(vUV+e, h), r = ice(vUV-e, h); o = vec4(a, g, .5+clamp((l-r)*1.1, -.5, .5), 1.); }`;
