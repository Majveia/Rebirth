// What the colossi of Aurum are made of: sandstone in courses, desert varnish, drifted sand, gold in every wound, and old bronze.
// GLSL chunks for kitSurface(). They share the names s, m, p, tu, px, rel, gold, halo, near_, l (life), fr (front of the wave), and the uniform uU = metres per unit.
/** bedding. m = metres in the statue; map must declare tu (surface coordinates in units), px (metres per pixel) and axis_ (0 where tu jumps) */
export const stone = (map = 'vec2 tu = vUV; float px = pxOf(vUV)*uU, axis_ = 1.;') => /* glsl */`${map}
vec3 m = vOP*uU; float rel = 0., bend = vnoise(m*.031), st = vnoise(vec3(m.x*.02, m.y*.42+3.*bend, m.z*.02)), st2 = vnoise(vec3(m.x*.05, m.y*1.9+4.*bend, m.z*.05)), g1 = vnoise(m*2.3), g2 = vnoise(m*9.);
s.albedo = mix(vec3(.37,.255,.17), vec3(.60,.475,.345), st*.6+st2*.4)*mix(.84, 1.08, g1)*mix(.93, 1.05, g2); s.rough = mix(.72, .94, g2);
`;
/** courses of blocks and the weather on them. needs p (units) and joint_ (0..1, how deep the joints are) */
export const WORN = /* glsl */`
{ float fade_ = 1.-smoothstep(.06, .5, px); rel += (.10*st2+.07*g1+.020*g2)*fade_; float pit = smoothstep(.66, .80, vnoise(m*.9+11.)); rel -= .10*pit*fade_; s.albedo *= 1.-.16*pit;
  // courses of blocks, four metres high
  float bh = 1.72, bw = 3.3, cy = p.y/bh+.05*gnoise(p.xz*.12), c = floor(cy), bu = tu.x/bw+.5*mod(c, 2.)+.3*hash12(vec2(c, 7.)), id = mix(.5, hash12(vec2(floor(bu), c)), axis_), j = min((.5-abs(fract(cy)-.5))*bh, (.5-abs(fract(bu)-.5))*bw+(1.-axis_)*9.)*uU, g = ink(j-.05, .05, px); s.albedo *= (.94+.12*id)*(1.-.5*g*joint_); rel -= .12*joint_*(1.-smoothstep(.02, .22, j))*fade_; s.N = normalize(s.N+(vec3(hash12(vec2(id, 1.)), hash12(vec2(id, 2.)), hash12(vec2(id, 3.)))-.5)*.022);
  // dark varnish runs down from every ledge
  float run = vnoise(vec3(tu.x*1.9, p.y*.10, 2.))*vnoise(vec3(tu.x*.6, p.y*.05, 9.)); s.albedo *= 1.-.42*axis_*smoothstep(.20, .62, run); }
`;
/** sand on every ledge, and climbing from the ground (FOOT = height of the sand line in units, SAND_ = steepness that still holds it: .42 a lot, .7 little) */
export const DRIFTED = /* glsl */`
{ float up_ = max(smoothstep(SAND_, SAND_+.44, vN.y+.35*(1.-vBake.x)+.25*(vnoise(m*.5)-.5)), .85*(1.-smoothstep(1., 6., (p.y-FOOT)*uU+4.*vnoise(m*.3)))); s.albedo = mix(s.albedo, vec3(.50,.33,.185)*(.9+.2*g2), up_*.85); s.rough = mix(s.rough, .92, up_); gold *= 1.-up_*.8; if (up_ > .5) { rel = 0.; } }
`;
/** veins of gold. needs near_ (0..1 closeness to a wound), l (life), fr (front); adds to gold and halo */
export const veins = (k = 1) => /* glsl */`
{ vec2 q_ = tu*uU, a1 = cracks(q_, ${(27*k).toFixed(1)}), a2 = cracks(q_+91., ${(11*k).toFixed(1)}); float t1 = .95-.30*near_-.40*l, t2 = 1.04-.32*near_-.42*l, o1 = smoothstep(t1, t1+.16, a1.y)*axis_, o2 = smoothstep(t2, t2+.16, a2.y)*axis_, w1 = mix(.05, .15, l), w2 = w1*.5, pulse = .72+.28*sin(uTime*.7+m.y*.10); gold = max(gold, max(ink(a1.x-w1, w1, px)*o1, ink(a2.x-w2, w2, px)*o2*.8)); halo = max(halo, (exp(-a1.x*1.1)*o1*.32+exp(-a2.x*2.4)*o2*.15)*l*pulse); rel -= .06*(1.-smoothstep(0., .3, a1.x))*o1; }
`;
/** rock where it broke, with the gold that ran into it */
export const WOUND = /* glsl */`
{ float dp = vBake.w; s.albedo = mix(vec3(.30,.19,.115), vec3(.50,.35,.225), st*.5+g1*.5)*mix(.8, 1.05, g2); s.rough = .92; rel = (.35*g1+.12*g2)*(1.-smoothstep(.1, .8, px)); vec2 k = cracks(vec2(m.x+m.z*.8, m.y+m.z*.3), 13.); float w = .09*(1.+5.*smoothstep(.5, .95, k.y)); gold = ink(k.x-w, w, px)*smoothstep(.34, .58, k.y); halo = exp(-k.x*.5)*smoothstep(.3, .8, k.y)*.45*(.3+.7*l); if (deep_) { float f_ = smoothstep(.30, .62, dp); gold = max(gold, f_); halo = max(halo, .25+f_); } }
`;
export const FORGE = /* glsl */`
if (rel != 0.) s.N = relief(s.N, vWP, rel);
s.albedo = mix(s.albedo, GOLD, gold); s.metal = gold; s.rough = mix(s.rough, .28, gold); if (gold > .5) s.model = M_LIT; s.emissive += EMBER*((gold*.9+halo*.32)*(uGlow.x+uGlow.y*l+uGlow.z*fr));
`;
/** gold gone green in the hollows. declares m, px, pat (0 bare … 1 patina) */
export const bronze = (px = 'pxOf(vUV)*uU') => /* glsl */`
vec3 m = vOP*uU; float px = ${px}, g1 = grain(m*.45), g2 = vnoise(m*6.), pat = smoothstep(.40, .74, g1*.75+(1.-vBake.y)*.45-(vBake.z-.5)*.8); s.albedo = mix(mix(vec3(.62,.38,.155), vec3(.86,.58,.26), g2), mix(vec3(.045,.13,.115), vec3(.11,.27,.23), g2), pat*.85); s.metal = 1.-pat*.9; s.rough = mix(.24+.14*g2, .80, pat);
`;
