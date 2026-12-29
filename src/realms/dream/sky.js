// What hangs over a dream. One composed sky, tuned by numbers: air, a sun (or the moon that eats it), a ringed giant, moons, stars, the river of the galaxy, sheets of ice.
import { SKY_LIB } from '../../glsl/sky.js';
const f = x => { const s = (+x).toFixed(5); return x < 0 ? `(${s})` : s; }, v3 = a => `vec3(${a.map(f)})`, unit = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
const mix = (a, b, l) => a.map((x, i) => x + (b[i] - x) * l);
/** named airs: { ray, mie, abs, ozo, gnd, sun } as in glsl/sky/air.js */
export const AIR = {
  ash:    { ray: [.0011, .0019, .0034, 8], mie: [.0150, .0160, .0190, 4.4], abs: [.0060, .0060, .0050], ozo: [.0010, .0006, .0002], gnd: [.10, .10, .10, .9], sun: [6.0, 1.0, .40, 1.5] },
  rose:   { ray: [.0010, .0020, .0500, 8], mie: [.0211, .0230, .0121, 5.0], abs: [.0026, .0167, .0002], ozo: [.0001, .0026, .0008], gnd: [.42, .22, .16, .9], sun: [5.2, .42, .55, 19] },
  coral:  { ray: [.0020, .0082, .0462, 8], mie: [.0146, .0408, .0013, 5.0], abs: [.0103, .0004, .0002], ozo: [.0002, .0056, .0000], gnd: [.45, .36, .32, .9], sun: [5.0, .29, .45, 21] },
  jade:   { ray: [.0030, .0190, .0240, 8], mie: [.0190, .0200, .0070, 4.2], abs: [.0010, .0002, .0070], ozo: [.0050, .0002, .0012], gnd: [.20, .34, .26, .9], sun: [9.0, .45, .55, 17] },
  violet: { ray: [.0110, .0036, .0390, 8], mie: [.0230, .0100, .0190, 4.2], abs: [.0004, .0100, .0003], ozo: [.0002, .0060, .0004], gnd: [.26, .14, .32, .9], sun: [6.5, .50, .55, 18] },
  night:  { ray: [.0040, .0080, .0240, 8], mie: [.0040, .0048, .0070, 2.4], abs: [.0004, .0003, .0002], ozo: [.0006, .0012, .0001], gnd: [.10, .13, .20, .9], sun: [24, .60, .50, 1.05] },
};
export const airBlend = (a, b) => l => Object.fromEntries(Object.keys(b).map(k => [k, mix(a[k], b[k], l)]));
/** One great ribbon of light. Where it stands is a smooth curve on the map (the eye at 0, lengths in heights of its hem above us), so every direction meets it at the roots of a quadratic: nothing is marched,
 * textures are read only where there is light. Out of the far left it climbs over the moon, dips, hooks back and leaves overhead, and turns once around the watcher. Brightest where it is seen along its length */
const AURORA = /* glsl */`const vec2 RIBBON[20] = vec2[20](vec2(-43.75,-35.31), vec2(-16.67,-20.93), vec2(-5.85,-12.02), vec2(-1.16,-4.38), vec2(-0.05,-3.02), vec2(0.66,-3.38), vec2(1.96,-5.28), vec2(3.82,-6.35), vec2(2.55,-3.69), vec2(1.44,-3.02), vec2(0.62,-2.60), vec2(-0.04,-2.12), vec2(-0.66,-1.62), vec2(-0.90,-1.20), vec2(-1.75,-0.55), vec2(-1.50,0.50), vec2(-0.30,1.40), vec2(1.80,1.90), vec2(6.00,3.50), vec2(19.00,8.00));
float crs(vec2 a, vec2 b){ return a.x*b.y-a.y*b.x; }
vec3 aurora(vec3 rd, vec3 lo, vec3 hi){ if (rd.y < .015) return vec3(0); float q = length(rd.xz)+1e-4, e = rd.y/q; vec2 d = rd.xz/q; vec3 c = vec3(0); vec4 w = textureLod(tNoise2, d*.21+vec2(uTime*.0011, -uTime*.0007), 0.);
  float a = (w.x-.5)*.16; vec2 D = mat2(cos(a), sin(a), -sin(a), cos(a))*d; float f = .5*(crs(D, RIBBON[0])+crs(D, RIBBON[1])), g = crs(D, RIBBON[1]);
  for (int i=2;i<20;i++){ float o = crs(D, RIBBON[i]), h = .5*(g+o), dis = g*g-f*h;
    if ((f*g <= 0. || g*h <= 0.) && dis >= 0.){ vec2 B = RIBBON[i-1], p = .5*(RIBBON[i-2]+B), n = .5*(B+RIBBON[i]); dis = sqrt(dis); float m = f-g, z = m-g+h;   // a span that lies on one side of the ray cannot meet it
      for (int j=0;j<2;j++){ float s = j == 0 ? 1. : -1., u = abs(z) > 1e-5 ? (m+s*dis)/z : (j == 0 ? f/(2.*m) : -1.); if (u < 0. || u >= 1.) continue; float r = dot(mix(mix(p, B, u), mix(B, n, u), u), D), y = r*e-1.; if (r <= 0. || y < -.07 || y > 3.6) continue;
        float U = float(i)+u, along = max(abs(crs(D, normalize(mix(B-p, n-B, u)))), .16); vec4 v = textureLod(tNoise2, vec2(U*.40, .13+U*.17)+vec2(-uTime*.0016, uTime*.0009), log2(1.+r*.09/along)); r *= 1.+.035*(v.x-.5); y = r*e-1.; if (y < -.045) continue;
        vec4 b = textureLod(tNoise2, vec2(.61+U*.052, U*.021-uTime*.0012), 0.); float ray = (.16+1.75*smoothstep(.36, .70, v.x*.35+v.z*.65))*(.55+.75*smoothstep(.36, .62, b.x)), tall = mix(.35, 1.5, smoothstep(.36, .64, b.z*.5+v.x*.5)), hem = smoothstep(-.012-.03*v.z, .010+.03*v.z, y), k = smoothstep(.36, .64, v.x*.5+b.z*.5);   // k: the hem swells and thins along the ribbon
        float end = i > 6 && i < 11 ? smoothstep(0., .034+.05*min(y, 1.)+.03*v.x, crs(D, vec2(.5472,-.8370))) : smoothstep(0., .030, dis/length(B));   // at its last fold the curtain frays out instead of ending like cut cloth
        float foot = hem*exp(-max(y, 0.)*mix(66., 14., k)); c += (lo*(mix(.08, .80, k*k)*foot*(.45+.55*ray)/max(ray,.25)+.36*hem*exp(-y*5.0/tall))+vec3(.75,1.,.85)*foot*smoothstep(1.15, 1.9, ray)*k+hi*smoothstep(.04, .50, y)*exp(-y*2.7/tall-r*.09)*.50)*ray*(.42/along)*end*exp(-r*.035); } }
    f = h; g = o; }
  return c*smoothstep(.015, .09, rd.y); }`;
/** o: { giant: { dir, R, axis, tint, sat } | null, moons: [{ dir, R, seed, tint }], sunR, galaxy: { axis, tint, gain } | null, stars, sheet, aurora: { low, high, gain }, luna: { R, seed, tint, gain } = the light is a full moon, near and enormous } */
export function dreamSky(o) {
  const g = o.giant, m = o.moons || [], ga = o.galaxy, au = o.aurora, lu = o.luna; return `${SKY_LIB}${au ? AURORA : ''}
    vec3 skyColor(vec3 rd, float life, float detail){ vec3 c = skAir(rd), T = skAirT, s = uSunDir; float px = 2.*uProjInfo.y*uRes.w, up = smoothstep(-.012, .004, rd.y), K = uAir.y*.10+.30;
      if (detail < .5) return c${ga ? `+galaxy(rd, ${v3(unit(ga.axis))}, ${v3(ga.tint)}, 0.)*${f(ga.gain)}*life*up` : ''}${au ? `+(${v3(au.low)}*.11*exp(-sq((rd.y-.24)/.20))*smoothstep(-.3, .9, -rd.z)+mix(${v3(au.low)}, ${v3(au.high)}, saturate(rd.y))*.012)*${f(au.gain)}*life*up` : ''};
      if (rd.y < -.03) return c; vec3 b = vec3(0); float hide = 0.; vec4 g;
      ${lu ? `{ g = skLuna(rd, s, ${f(lu.R)}, px); vec3 k = ${v3(lu.tint)}*mix(vec3(1), lum(T)/max(T, vec3(.05)), .8); b = g.rgb*k*${f(lu.gain * 1.45)}*mix(.35, 1., life); hide = g.a; float q = max(acos(clamp(dot(rd, s), -1., 1.))/${f(lu.R)}-1., 0.); b += k*(.14*exp(-q*2.4)+.060*exp(-q*.80))*smoothstep(3.4, .4, q)*(1.-g.a)*life; }   // its light stands round it one and a half moons wide` : ''}
      ${m.map(q => `g = skMoon(rd, ${v3(unit(q.dir))}, ${f(q.R)}, s, ${f(q.seed || 3.1)}, px); b = b*(1.-g.a)+g.rgb*${v3(q.tint || [1, 1, 1])}*K; hide = max(hide, g.a);`).join('\n      ')}
      ${g ? `g = skGiant(rd, ${v3(unit(g.dir))}, ${f(g.R)}, ${v3(unit(g.axis))}, s, px); g.rgb = max(mix(vec3(lum(g.rgb)), g.rgb, ${f(g.sat ?? 1)}), vec3(0))*${v3(g.tint || [1, 1, 1])}; b = b*(1.-g.a)+g.rgb*K*1.55; hide = max(hide, g.a); c *= 1.-g.a*vec3(.50,.53,.43)*up;` : ''}
      float dark = ${o.night ? 'skDrown(c*.35)' : 'skDrown(c*.7)'}; b += stars(rd, ${f(o.stars ?? .8)})*(1.-hide)*dark;
      ${ga ? `b += galaxy(rd, ${v3(unit(ga.axis))}, ${v3(ga.tint)}, 1.)*${f(ga.gain)}*(1.-hide)*life*dark;` : ''}
      ${au ? `b += aurora(rd, ${v3(au.low)}, ${v3(au.high)})*${f(au.gain)}*life*(1.+.8*uAudio.x)*(1.-hide);` : ''}
      c += b*T*up; float d = skSheet(rd, px)*${f(o.sheet ?? .8)}; vec3 lit = uSunColor*(skHG(dot(rd, s), .62)*.85+.085)*(1.+skEdge); c = c*(1.-d*.34)+lit*d*sqrt(T)*up;
      return c${lu ? '' : `+skSun(rd, s, ${f(o.sunR ?? .017)}, skSunT(), s, 0., px)*up*mix(.10, 1., life)*(1.-hide)*(1.-d*.4)`}; }`;
}
