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
  mat3 M = skBasis(vec3(-.9437,.3288,-.0374), vec3(.0689,.1564,-.9853)); vec3 q = rd*M, warm = vec3(1.,.80,.55); vec2 w = skWake(q, NOX_EMBER*M, life); vec3 c = vec3(.00020,.00028,.00055)*exp(-abs(rd.y)*5.) + ember(rd, NOX_EMBER, 1.-.8*life, detail);
  if (life < .001) return c; if (detail < .5) return c + skGalaxy(q, SkPix(vec3(0),vec3(0),vec3(0),1.,1.), warm, w, 0.);
  SkPix k = skPix(q); vec4 f = skFields(q, k.px); float crowd = .55+.45*min(f.x*2., 1.);
  return c + skGalaxy(q, k, warm, w, 1.) + (skStars(q, k, crowd, skTwinkle(rd.y))*mix(vec3(1), exp(-f.y*vec3(.8,1.,1.3)), .97) + deepField(q, k, 1.)*exp(-f.y*2.))*w.x; }
`;
