// Sky organs. Realms compose `vec3 skyColor(vec3 rd, float life, float detail)` from these. (Owned by the sky builder.)
export const SKY_LIB = /* glsl */`
// Tiny crisp stars: one candidate per cell of a cube-face grid. density 0..1
vec3 starLayer(vec3 rd, float cells, float density, float tw){ vec3 a = abs(rd); vec2 uv; float f; if (a.x>a.y&&a.x>a.z){ uv = rd.yz/a.x; f = rd.x>0.?0.:1.; } else if (a.y>a.z){ uv = rd.xz/a.y; f = rd.y>0.?2.:3.; } else { uv = rd.xy/a.z; f = rd.z>0.?4.:5.; }
  uv = (uv*.5+.5)*cells; vec2 c = floor(uv); vec3 h = hash32(c+f*977.); if (h.z > density) return vec3(0); vec2 p = c+.2+h.xy*.6; float d = length(uv-p); vec3 h2 = hash32(c+f*977.+371.); float mag = pow(h2.x, 9.)*14.+pow(h2.x, 2.)*.35; float px = max(cells*uProjInfo.y*uRes.w, .0006); float r = max(px*.62, .02); float core = exp(-d*d/(r*r))*min(1., sq(.045/r)); float glow = mag > 1.5 ? .0012*mag/(d*d+.004)*smoothstep(.5, .1, d) : 0.;
  float t = 1.+tw*.35*sin(uTime*(2.+h2.y*5.)+h2.z*TAU); return kelvin(mix(2900., 13000., h2.y*h2.y))*mag*(core+glow)*t; }
vec3 stars(vec3 rd, float dens){ return starLayer(rd, 90., .5*dens, 1.) + starLayer(rd.zxy, 210., .6*dens, .6)*.55 + starLayer(rd.yzx, 420., .55*dens, .3)*.22; }
// Milky-way like band with dust lanes. axis = galaxy pole
vec3 galaxy(vec3 rd, vec3 axis, vec3 core, float detail){ vec3 a = normalize(axis); vec3 b = normalize(cross(a, vec3(.13,.97,.2))); vec3 c = cross(a,b); float h = dot(rd, a), ang = atan(dot(rd,c), dot(rd,b)); vec3 q = rd*2.6; float n1 = textureLod(tNoise3, q*.21, 0.).x, n2 = textureLod(tNoise3, q*.53+.3, 0.).x, n3 = textureLod(tNoise3, q*1.31+.7, 0.).y; float w = h + (n1-.5)*.22; float band = exp(-w*w*26.), bulge = exp(-sq(ang)*1.1-h*h*9.);
  float dust = smoothstep(.36, .74, n2*.62+n3*.38)*exp(-sq(h*1.0+(n1-.5)*.13)*90.); vec3 col = core*(band*(.28+n2*.6)+bulge*1.3) ; col *= 1.-.88*dust; vec3 neb = pal(n1*.9+ang*.12, vec3(.42,.2,.5), vec3(.42,.22,.42), vec3(1.), vec3(.05,.33,.62)); col += neb*band*pow(n2, 2.6)*2.2*(1.-dust*.7); return max(col, vec3(0)); }
float sunDisc(vec3 rd, vec3 d, float cosR){ return smoothstep(cosR, cosR+(1.-cosR)*.18, dot(rd,d)); }
`;
