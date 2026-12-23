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
/** Curtains of light. Each is a thin wall that winds around the watcher at its own distance, so a ray meets it once and nothing needs marching: a sharp hem, rays that climb and fade, brighter where a fold is seen along its length */
const AURORA = /* glsl */`vec3 aurora(vec3 rd, vec3 lo, vec3 hi){ if (rd.y < .02) return vec3(0); float q = length(rd.xz)+1e-4, e = rd.y/q; vec2 d = rd.xz/q, s = vec2(-d.y, d.x); vec3 c = vec3(0);
  for (int i=0;i<4;i++){ float k = float(i); vec2 u = d*(.115+.030*k)+vec2(.31*k+uTime*.0012, .47*k-uTime*.0007); float f = textureLod(tNoise2, u, 0.).x, g = textureLod(tNoise2, u+s*.0040, 0.).x, r = 1.05*exp(k*.63)*(1.+1.35*(f-.5)), y = r*e-1.; if (y < -.05 || y > 5.) continue;
    vec4 n = textureLod(tNoise2, d*(.62+.21*k)+vec2(.13*k-uTime*.0021, uTime*.0013), 0.); float fold = min(abs(g-f)*26., 1.), ray = .22+1.4*smoothstep(.36, .70, n.x*.55+n.z*.45), tall = mix(.7, 2.4, smoothstep(.35, .65, n.x)), part = smoothstep(.30, .66, textureLod(tNoise2, u.yx*.7+.2*k, 0.).x);
    float hem = smoothstep(-.012, .035+.10*n.z, y); c += (lo*hem*(1.5*exp(-y*8.)+exp(-y*3.0/tall)) + hi*smoothstep(.04, .75, y)*exp(-y*.95/tall)*1.35)*ray*(.30+1.4*fold*fold)*part*(1.-.15*k); }
  return c*.15*smoothstep(.02, .14, rd.y); }`;
/** o: { giant: { dir, R, axis, tint, sat } | null, moons: [{ dir, R, seed, tint }], sunR, galaxy: { axis, tint, gain } | null, stars, sheet, aurora: { low, high, gain }, luna: { R, seed, tint, gain } = the light is a full moon, near and enormous } */
export function dreamSky(o) {
  const g = o.giant, m = o.moons || [], ga = o.galaxy, au = o.aurora, lu = o.luna; return `${SKY_LIB}${au ? AURORA : ''}
    vec3 skyColor(vec3 rd, float life, float detail){ vec3 c = skAir(rd), T = skAirT, s = uSunDir; float px = 2.*uProjInfo.y*uRes.w, up = smoothstep(-.012, .004, rd.y), K = uAir.y*.10+.30;
      if (detail < .5) return c${ga ? `+galaxy(rd, ${v3(unit(ga.axis))}, ${v3(ga.tint)}, 0.)*${f(ga.gain)}*life*up` : ''}${au ? `+mix(${v3(au.low)}, ${v3(au.high)}, saturate(rd.y))*.045*${f(au.gain)}*life*up` : ''};
      if (rd.y < -.03) return c; vec3 b = vec3(0); float hide = 0.; vec4 g;
      ${lu ? `{ vec3 e = normalize(cross(vec3(0.,1.,0.), s)), z = normalize(-s*.94+e*.22+vec3(0.,.26,0.)); g = skMoon(rd, s, ${f(lu.R)}, z, ${f(lu.seed)}, px); b = g.rgb*${v3(lu.tint)}*${f(lu.gain)}*mix(.55, 1., life); hide = g.a; float q = acos(clamp(dot(rd, s), -1., 1.))/${f(lu.R)}; b += ${v3(lu.tint)}*(.050*exp(-max(q-1., 0.)*1.7)+.022*exp(-sq((q-2.55)/.16)))*(1.-g.a)*life; }` : ''}
      ${m.map(q => `g = skMoon(rd, ${v3(unit(q.dir))}, ${f(q.R)}, s, ${f(q.seed || 3.1)}, px); b = b*(1.-g.a)+g.rgb*${v3(q.tint || [1, 1, 1])}*K; hide = max(hide, g.a);`).join('\n      ')}
      ${g ? `g = skGiant(rd, ${v3(unit(g.dir))}, ${f(g.R)}, ${v3(unit(g.axis))}, s, px); g.rgb = max(mix(vec3(lum(g.rgb)), g.rgb, ${f(g.sat ?? 1)}), vec3(0))*${v3(g.tint || [1, 1, 1])}; b = b*(1.-g.a)+g.rgb*K*1.55; hide = max(hide, g.a);` : ''}
      float dark = saturate(1.-lum(c)*${f(o.night ? .7 : 2.2)}); b += stars(rd, ${f(o.stars ?? .8)})*(1.-hide)*dark;
      ${ga ? `b += galaxy(rd, ${v3(unit(ga.axis))}, ${v3(ga.tint)}, 1.)*${f(ga.gain)}*(1.-hide)*life*dark;` : ''}
      ${au ? `b += aurora(rd, ${v3(au.low)}, ${v3(au.high)})*${f(au.gain)}*life*(1.+.8*uAudio.x)*(1.-hide);` : ''}
      c += b*T*up; float d = skSheet(rd, px)*${f(o.sheet ?? .8)}; vec3 lit = uSunColor*(skHG(dot(rd, s), .62)*.85+.085); c = c*(1.-d*.34)+lit*d*sqrt(T)*up;
      return c${lu ? '' : `+skSun(rd, s, ${f(o.sunR ?? .017)}, skSunT(), s, 0., px)*up*mix(.10, 1., life)*(1.-hide)*(1.-d*.4)`}; }`;
}
