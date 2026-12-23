// A dream of stone: a coast of six-sided pipes that remembers how to be a sea.
// Asleep it is broken steps. Awake the whole shore swells like water, the gaps between the stones let the light below come up, and under your feet every stone is a key:
// they rise to meet your step, sink as you leave, and what you ran is what is played. Across the bay stands the organ, with the sun in its door.
import * as THREE from 'three';
import { F } from '../../core/globals.js';
import { makeSurface, surfaceMesh, makeFX } from '../../core/surface.js';
import { rng } from '../../kit/geo.js';
import { Bell } from '../parts/bell.js';
import { BUMP } from '../parts/shapes.js';
import { Petals } from '../parts/tree.js';

const SIZE = 4096, HR = 1.55, HW = Math.sqrt(3) * HR, HD = 1.5 * HR, OFF = 1.25, TN = 8, LK = [0, -40], OR = [0, -470], SP = [0, 344]; // stone radius, lattice steps, how high the stones stand above the land, stones per tile edge
const f = x => (x < 0 ? `(${(+x).toFixed(4)})` : (+x).toFixed(4)), v3 = a => `vec3(${a.map(f)})`;
export const ORGANS = [
  { key: 'ember', air: 'rose', stone: [.060, .055, .058], stone2: [.026, .025, .031], hue: [.03, .82, .74], hue2: [.12, .42, 1], sun: [0, .100, -.995], sunc: [7.0, 3.5, 1.5], sky: { giant: { dir: [.62, .30, -.725], R: .27, axis: [-.30, .93, .20], tint: [1, .95, .90] }, moons: [{ dir: [-.34, .34, -.876], R: .016, seed: 5.2 }], stars: .8, sheet: .9, sunR: .021 }, fog: [1, .80, .66], motes: [[.40, 1, .92], [1, .84, .55]] },
  { key: 'aurora', night: true, air: 'night', stone: [.050, .056, .064], stone2: [.022, .027, .034], hue: [1, .40, .09], hue2: [1, .16, .30], sun: [0, .168, -.9858], sunc: [.66, .82, 1.12], sky: { giant: null, moons: [], stars: 1.25, sheet: .10, night: true, luna: { R: .112, seed: 2.7, tint: [.84, 1.0, 1.20], gain: 1.5 }, aurora: { low: [.10, 1.0, .46], high: [.62, .16, .95], gain: 1.5 }, galaxy: { axis: [.80, .40, .45], tint: [1, .84, .66], gain: .7 } }, fog: [.82, .96, 1.1], motes: [[1, .62, .26], [.50, 1, .75]] },
  { key: 'opal', air: 'jade', glass: true, stone: [.70, .62, .62], stone2: [.34, .30, .38], hue: [1, .34, .62], hue2: [.12, .80, 1], sun: [0, .112, -.9937], sunc: [6.2, 4.4, 3.2], sky: { giant: { dir: [-.60, .34, -.724], R: .20, axis: [.36, .90, .24], tint: [.95, .85, 1.15], sat: .7 }, moons: [{ dir: [.36, .30, -.884], R: .050, seed: 4.4, tint: [1, .88, .94] }, { dir: [.20, .47, -.86], R: .012, seed: 9.1 }], stars: 1, sheet: .7, sunR: .021 }, fog: [.94, .97, 1], motes: [[.86, .60, 1], [.52, .92, 1]] },
];
const KEYS = new Float32Array(64 * 64 * 4); { const R = rng(4711); for (let i = 0; i < 9; i++) R(); for (let i = 0; i < KEYS.length; i++) KEYS[i] = R(); }
const keyOf = (i, j) => (((j % 64) + 64) % 64 * 64 + ((i % 64) + 64) % 64) * 4;
/** which stone is under (x, z)? → [i, j, centre x, centre z] */
const cellAt = (x, z) => { const j = Math.round(z / HD); let b = null, m = 1e9; for (let q = j - 1; q <= j + 1; q++) { const o = .5 * (((q % 2) + 2) % 2), i = Math.round(x / HW - o), cx = HW * (i + o), cz = HD * q, d = (x - cx) ** 2 + (z - cz) ** 2; if (d < m) { m = d; b = [i, q, cx, cz]; } } return b; };

const RIVER = /* glsl */`
  float river(vec2 p, float t){ float a = textureLod(tNoise2, p*.0031+vec2(t*.0012, 0.), 0.).x, b = textureLod(tNoise2, p*.0083+vec2(a*.35, -t*.0021), 0.).x; return smoothstep(.055, .0, abs(b-.5))*smoothstep(.36, .56, a)+.10; }
`;
const STONES = RIVER + /* glsl */`
  uniform sampler2D tKey; uniform vec4 uRip[16]; uniform float uFarS;
  vec2 cellC(vec2 id){ return vec2(HW*(id.x+.5*mod(id.y, 2.)), HD*id.y); }
  vec4 keyAt(vec2 id){ return texelFetch(tKey, ivec2(id)&63, 0); }
  // the sea in the stone, and the music in the sea
  float sea(vec2 c, vec4 k, float t){ return .42*sin(dot(c, vec2(.046, .029))-t*.92+k.y*.5)+.27*sin(dot(c, vec2(-.027, .069))-t*1.27+k.z*.7)+.10*sin(dot(c, vec2(.19, -.11))-t*2.3+k.x*2.); }
  float plays(vec4 k){ float b = k.z < .40 ? uAudio.x : k.z < .74 ? uAudio.y : uAudio.z; return b*smoothstep(.30, 1., k.w); }
  // how far a stone stands off its place, and how brightly it sounds. calm = 1 under your feet: the shore holds still for you
  float lift(vec2 c, float L, vec4 k, float al, out float gl, out float calm){
    float d = distance(c, uPlayer.xz); calm = (1.-smoothstep(4.2, 12.5, d))*(1.-smoothstep(2.5, 6., abs(uPlayer.y-L-OFF))); float p = plays(k)*al; gl = p*(1.-calm*.6);
    float rest = (k.x*k.x*1.25-.30)*(1.-.30*al)-step(.955, k.y)*1.5*(1.-al); vec3 w = vec3(c.x, L+OFF, c.y); float fr = frontAt(w)*uWaveGlow, ca = callAt(w);
    float up = (rest+al*sea(c, k, uTime)+.38*p+fr*2.3)*(1.-calm)+ca*.9*(1.-.7*calm); gl += fr*1.4+ca*1.6;
    if (d < 70.) for (int i = 0; i < 16; i++){ vec4 q = uRip[i]; if (q.w <= 0.) continue; float a = uTime-q.z, r = distance(c, q.xy); float e = q.w*exp(-a*1.35)*exp(-sq((r-a*10.5)/1.8)), s = q.w*exp(-a*3.2)*smoothstep(1.9, .5, r); up += e*.62*smoothstep(1., 5., r)*(1.-.75*calm)-s*.055; gl += e*.55+s*1.5; }
    return up; }`;
const LATT = `\n  const float HR = ${f(HR)}, HW = ${f(HW)}, HD = ${f(HD)}, OFF = ${f(OFF)};\n`;
const HEX = /* glsl */`
  float hexIn(vec2 q, float r, out vec2 n){ vec2 a = abs(q); float e0 = r*.8660254-a.x, e1 = r*.8660254-dot(a, vec2(.5, .8660254)); n = e0 < e1 ? vec2(sign(q.x), 0.) : vec2(.5, .8660254)*sign(q+1e-6); return min(e0, e1); }
  // polished basalt, or glass. dust lies on it until the wave comes
  void rock(inout Surface s, vec3 p, float top, float n, float m, vec4 k, float al, float wet){ vec3 c = mix(STONE2, STONE, saturate(n*1.5-.25+.3*(k.x-.5))); vec3 du = vec3(.20,.195,.19)*(.7+.6*m); s.albedo = mix(c, mix(c*1.6, du, .35+.5*top*smoothstep(.35, .62, n+.2*m)), 1.-al); s.rough = mix(.24+.34*m, .78, (1.-al)*(.4+.6*top)); s.albedo *= 1.-.45*wet; s.rough = mix(s.rough, .07, wet*.9);
    #ifdef GLASS
    s.model = M_CLEARCOAT; s.param = .02+.16*k.x+.10*n; s.param2 = .26*al; s.rough = mix(s.rough, .16, .8*al);
    #endif
  }`;

/** a pipe of the great organ: six bevelled sides and a lid. uv = metres along the side, metres up; normal.y tells lid from side */
function pipe(R, h, b = .16 * R) {
  const P = [], N = [], U = [], I = [], pt = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r], quad = (q, n, u) => { const o = P.length / 3; q.forEach((v, i) => { P.push(...v); N.push(...n); U.push(...u[i]); }); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); };
  for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3, c = a + Math.PI / 3, m = a + Math.PI / 6, n = [Math.cos(m), 0, Math.sin(m)], k = Math.SQRT1_2, w = R / 2; quad([pt(a, R, h - b), pt(c, R, h - b), pt(a, R, 0), pt(c, R, 0)], n, [[-w, h - b], [w, h - b], [-w, 0], [w, 0]]); quad([pt(a, R - b, h), pt(c, R - b, h), pt(a, R, h - b), pt(c, R, h - b)], [n[0] * k, k, n[2] * k], [[-w, h], [w, h], [-w, h - b], [w, h - b]]); const o = P.length / 3; for (const v of [[0, h, 0], pt(c, R - b, h), pt(a, R - b, h)]) { P.push(...v); N.push(0, 1, 0); U.push(v[0], v[2]); } I.push(o, o + 1, o + 2); }
  return { P, N, U, I };
}

export function organ(R, M) {
  const sd = 40 + Math.floor(R() * 900), defs = { STONE: v3(M.stone), STONE2: v3(M.stone2), HUE: v3(M.hue), HUE2: v3(M.hue2), ...(M.glass ? { GLASS: 1 } : {}) };
  const LAND = /* glsl */`
    float tiers(float h, float s, float w){ float u = h/s, i = floor(u); return s*(i+smoothstep(.5-w, .5+w, u-i)); }
    float landHeight(vec2 p){ vec2 q = p+${f(sd)}; float A = pn(q, 4.), B = pn(q+90., 9.), C = pn(q+300., 23.), E = pn(q+700., 61.); float ax = abs(p.x);
      // far away: islands of the same stone, and open sea behind the organ
      float h = -9.+62.*smoothstep(.02, .42, A+.45*B)+12.*C*smoothstep(0., .3, A); h = mix(h, -9., smoothstep(700., 380., ax+90.*B)*smoothstep(-360., -520., p.y)); h = mix(h, -9., smoothstep(420., 250., ax)*smoothstep(-720., -560., p.y)*smoothstep(760., 560., p.y));
      // cliffs on both sides of the bay, stepped like choir stalls
      float edge = ax-(214.+34.*sin(p.y*.0113+sign(p.x)*1.7)+46.*B); float cl = tiers(smoothstep(-4., 58., edge)*(74.+46.*A+30.*C)*(.62+.38*smoothstep(120., -260., p.y)), 11., .14)+.08*max(edge-50., 0.); h = max(h, mix(-9., cl, smoothstep(-6., 10., edge)*smoothstep(-640., -470., p.y)*smoothstep(700., 540., p.y)));
      // the shore you wake on: a theatre of stone around the Eye
      vec2 v = p-vec2(${LK.map(f)}); float r = length(v), dz = v.y/max(r, 1.), am = smoothstep(-.10, .42, dz-.10*B); float t = saturate((r-72.)/312.); float th = -1.9+smoothstep(0., .035, t)*1.7+48.*pow(t, 1.30)+3.*C*smoothstep(.1, .4, t)*smoothstep(8., 40., ax)-.0016*sq(max(r-392., 0.)); th = mix(th, tiers(th, 4.4, .13), smoothstep(7., 24., ax)*smoothstep(.02, .1, t)); h = mix(h, th, am*smoothstep(640., 470., r)*smoothstep(330., 250., ax));
      h = mix(h, -8., smoothstep(74., 62., r));
      // the road through the water, broken twice
      float cw = smoothstep(13.5+5.*C, 8.5, abs(p.x+5.*sin(p.y*.021)))*smoothstep(-92., -106., p.y)*smoothstep(${f(OR[1] + 30)}, ${f(OR[1] + 60)}, p.y); h = mix(h, -.55+.9*C+.5*E, cw*smoothstep(3., 9., abs(p.y+196.))*smoothstep(4., 12., abs(p.y+301.)));
      // the place before the organ
      float ro = length((p-vec2(${OR.map(f)}))*vec2(.60, 1.)); float pl = 11.*smoothstep(104., 60., ro+3.*C); h = mix(h, tiers(pl, 2.2, .3)-1.2, smoothstep(112., 100., ro)); return h; }`;
  const DEF = Object.entries(defs).map(([k, v]) => `#define ${k} ${v}`).join('\n') + '\n';
  return {
    spawn: [0, 0, SP[1]], yaw: 0, mist: .5,
    // where the whale swims: up the left side of the bay, over your head, and behind the organ, across the light
    road: { at: [[-140, 132, -400], [-126, 98, -320], [-112, 62, -240], [-94, 28, -165], [-82, 3, -105], [-80, -3.2, -62], [-94, 10, -14], [-112, 27, 30], [-150, 64, 120], [-108, 102, 232], [4, 122, 330], [122, 132, 250], [172, 128, 60], [156, 138, -140], [196, 160, -360], [150, 196, -560], [0, 212, -640], [-130, 200, -620], [-196, 172, -540]], from: M.night ? [64, 208, -622] : [-120, 80, -280] }, water: { y: 0, mode: 'glass' }, walkWater: true, feet: { land: 'stepStone', water: 'stepGlass', solid: 'stepStone' }, bed: [[120, .6, .36], [1500, 3.5, .045]],
    land: { size: SIZE, res: 2048, spacing: .55, albedo: M.stone.map(x => x * 1.2), rough: .5, glsl: LAND, surfacePars: '\n' + DEF + LATT + HEX + RIVER + /* glsl */`
      vec4 cellOf(vec2 p){ float j = floor(p.y/HD+.5), m = 1e9; vec4 b = vec4(0); for (int i = -1; i <= 1; i++){ float q = j+float(i), o = .5*mod(q, 2.), x = floor(p.x/HW-o+.5); vec2 c = vec2(HW*(x+o), HD*q); float d = dot(p-c, p-c); if (d < m){ m = d; b = vec4(p-c, x, q); } } return b; }`,
      // seen from near this is only what lies in the gaps; far away it carries the pattern of the stones by itself
      surface: /* glsl */`vec4 c = cellOf(vWP.xz); vec4 k = vec4(hash32(c.zw), hash12(c.zw+7.7)); vec2 en; float e = hexIn(c.xy, HR, en), al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, px = length(fwidth(vWP.xz)), far = smoothstep(2.6, .7, px)*smoothstep(${f(120)}, 300., dist); float gap = smoothstep(.10+px, .02, e), wet = smoothstep(1.4, .2, vWP.y-uWaterY); vec3 hue = mix(HUE, HUE2, k.y);
        rock(s, vWP, 1., textureLod(tNoise2, vWP.xz*.021, 0.).x, k.w, k, al, wet); s.N = normalize(LN+vec3(k.x-.5, 0., k.y-.5)*.34*far); s.albedo *= mix(1., (.55+.9*k.z)*(1.-.8*gap), far); s.ao = mix(1., 1.-.6*gap, far); s.emissive = hue*al*river(vWP.xz, uTime)*mix(.5, .10+.9*gap*far+.12*(1.-far), smoothstep(80., 260., dist))*(.8+.7*uAudio.x)+hue*fr*(.8+2.*gap);` },
    build(k) {
      const { scene, fx, engine, world } = k, T = world.terrain, H = (x, z) => T.heightAt(x, z), id = engine.quality.id, RN = { low: 60, medium: 90 }[id] || 130, RF = { low: 170, medium: 300, ultra: 540 }[id] || 430, rip = Array.from({ length: 16 }, () => new THREE.Vector4()); let ri = 0;
      const tex = new THREE.DataTexture(KEYS, 64, 64, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; const u = { tKey: { value: tex }, uRip: { value: rip }, uFarS: { value: RF } };
      // ---- the shore: tiles of 8 × 8 stones, one draw for the near ones (they cast shadows), one for the rest
      const P = [], N = [], U = [], I = []; for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) { const o = P.length / 3, C = q => [Math.cos(Math.PI / 6 + q * Math.PI / 3), Math.sin(Math.PI / 6 + q * Math.PI / 3)]; for (let q = 0; q < 6; q++) { P.push(...C(q), 1); N.push(i, j, 0); U.push(0, 0); } for (let q = 1; q < 5; q++) I.push(o, o + q + 1, o + q); for (let q = 0; q < 6; q++) { const a = P.length / 3, n = q; for (const [c, y] of [[q, 1], [q + 1, 1], [q, 0], [q + 1, 0]]) { P.push(...C(c), y); N.push(i, j, 1 + n); U.push(c === q ? -1 : 1, y); } I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const sets = [[0, RN, true], [RN, RF, false]].map(([a, b, near]) => {
        const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const cap = Math.ceil(Math.PI * (b + 24) ** 2 / (TN * TN * HW * HD)) + 8, at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iT', at); g.instanceCount = 0;
        const S = makeSurface({ name: 'organ-stones' + (near ? 0 : 1), attributes: 'in vec2 iT;', varyings: 'vec3 vQ; vec4 vK; vec4 vG; float vR', uniforms: u, defines: { NEAR: near ? 1 : 0, ...defs }, vertexPars: LATT + STONES, vertex: /* glsl */`
            vec2 id = iT+normal.xy, c = cellC(id); vec4 k = keyAt(id); vec3 LS = terrainS(c); float L = LS.x, dc = distance(c, uCam.xz), al = lifeAt(vec3(c.x, L+OFF, c.y)), gl, calm; float up = lift(c, L, k, al, gl, calm); float sink = smoothstep(uFarS-60., uFarS-6., dc)*2.6; vec2 o = position.xy*HR*.984; vec2 w = c+o; float top = position.z, y = L+OFF+up;
            #if NEAR
            if (calm > .002) y += (terrainH(w)-L)*calm;
            #endif
            P = vec3(w.x, (top > .5 ? y : L+OFF+up-8.)-sink, w.y); PP = P;
            #if !defined(SHADOW_PASS) && NEAR
            PP.y -= al*(sea(c, k, uTime)-sea(c, k, uTime-uDt))*(1.-calm);
            #endif
            float a = normal.z*1.0471976; bool side = normal.z > .5; N = side ? vec3(cos(a), 0., sin(a)) : normalize(mix(vec3(0.,1.,0.), vec3(-LS.y, 1., -LS.z), calm)); vQ = side ? vec3(uv.x*HR*.492, top > .5 ? 0. : 8., 1.) : vec3(o, 0.); vK = k; vG = vec4(gl, al, calm, y-sink); vR = river(c, uTime);`,
          fragmentPars: BUMP + LATT + HEX, surface: /* glsl */`
            float al = vG.y, gl = vG.x, fr = frontAt(vWP)*uWaveGlow, dist = distance(uCam, vWP), px = max(length(fwidth(vWP)), 1e-4); vec3 hue = mix(HUE, HUE2, vK.y); float wet = smoothstep(1.3, .15, vWP.y-uWaterY); vec2 h = vK.xy*13.;
            if (vQ.z < .5){ vec2 q = vQ.xy, en; float e = hexIn(q, HR*.984, en), rr = length(q); float n = texture(tNoise2, vWP.xz*.17+h).x, m = texture(tNoise2, vWP.xz*.83+h.yx).z, g = texture(tNoise2, vWP.xz*3.1).z; rock(s, vWP, 1., n, m, vK, al, wet);
              // cooled from the rim inward: faint rings, a worn edge, a chipped corner
              float ring = sin(rr*17.+n*9.+vK.x*20.), b = smoothstep(.10+.05*m, .0, e); s.N = normalize(s.N+vec3(q.x, 0., q.y)/max(rr, .05)*ring*.030*saturate(1.-px*22.)+vec3(en.x, 0., en.y)*b*.75*saturate(1.6-px*9.)+vec3(m-.5, 0., g-.5)*vec3(.10,0.,.10)*saturate(1.-px*6.)); s.albedo *= 1.+1.5*b*(1.-wet)*(.6+.8*g); s.rough = saturate(s.rough+.10*ring*.3+.12*(g-.5)); s.ao = 1.-.35*smoothstep(.12, 0., e);
              float gd = step(.93, vK.w)*smoothstep(.44, .56, n+.25*(m-.5)); vec2 v = voroEdge(vWP.xz*.62+h); float cr = smoothstep(.010+px*.35, .003, v.x)*step(.80, vK.y)*smoothstep(.46, .58, n)*saturate(1.5-px*14.); s.albedo = mix(s.albedo, vec3(1.,.72,.33), max(gd, cr)); s.metal = max(gd, cr); s.rough = mix(s.rough, .22+.2*m, max(gd, cr)); if (s.metal > .5) s.model = M_LIT;
              s.emissive = hue*(gl*(1.6*exp(-e*9.)+.16)+al*vR*.16*exp(-e*11.)+fr*(.35+2.4*exp(-e*6.)))+vec3(1.,.55,.18)*cr*(.03+.5*al); }
            else { float dep = vG.w-vWP.y, u_ = vQ.x, yw = vWP.y; vec3 tg = normalize(cross(vec3(0.,1.,0.), s.N)); vec2 sp = vec2(u_+vK.x*31.+s.N.x*7., yw); float n = texture(tNoise2, sp*vec2(.21,.10)).x, m = texture(tNoise2, sp*vec2(.9,.33)).z; rock(s, vWP, 0., n, m, vK, al, wet);
              // it cooled in slices as well: joints, and between them a face that is almost round
              float jy = yw/1.12+vK.z*9.+.10*(n-.5), jf = abs(fract(jy)-.5), jo = smoothstep(.5-.022-px*.6, .5, jf); s.N = normalize(s.N+tg*u_*.62+vec3(0., (fract(jy)-.5)*.22+.5*smoothstep(.07, 0., dep), 0.)+tg*(m-.5)*.16*saturate(1.-px*8.)); s.albedo *= (1.-.55*jo)*(.82+.36*hash12(vec2(floor(jy), vK.x*97.)))*(1.+1.2*smoothstep(.09, .01, dep)); s.ao = (.16+.84*exp(-dep*.50))*(1.-.4*jo);
              float lo = smoothstep(.5, 4.2, dep); s.emissive = hue*(al*lo*vR*(1.7+.8*sin(uTime*.7+vK.x*25.)+2.2*uAudio.x)*(1.-.5*jo)+gl*1.5*exp(-dep*1.3)+fr*(1.2+1.6*lo)); }` });
        const m = surfaceMesh(g, S, { shadow: near, mirror: true, cull: false }); m.name = 'stones'; m.visible = false; scene.add(m); return { a, b, g, at, cap, m, S };
      });
      // ---- the organ, and the stacks that stand in the bay
      const big = [], add = (x, z, r, h, y = -9, mouth = 0) => big.push({ x, z, r, h: h - y, y, mouth }), r01 = R; for (const s of [-1, 1]) { let x = 17, last = 0; for (let i = 0; i < 17; i++) { const r = 6.6 * .935 ** i; x += i ? .866 * (last + r) + .3 : .866 * r; last = r; const z = OR[1] - 34 + .50 * i * i, h = 226 * Math.exp(-i * .150) + 14 + 7 * Math.sin(i * 1.9 + s); add(s * x, z, r, h, -9, 1); add(s * (x + .2 * r), z - r * 1.9, r * .8, h * (.80 + .1 * r01()), -9); if (i < 15) for (const [q, w] of [[.5, .55], [1.35, .36]]) if (r01() < .86) add(s * (x + (q - .5) * r * 1.4), z + r * (1.02 + .5 * w), r * (.30 + .12 * r01()), h * w * (.8 + .4 * r01()) + 8, -9, 2); } }
      const stacks = [[-146, -172, 3.0, 62], [92, -236, 2.7, 48], [-74, -318, 2.3, 34], [128, -128, 3.3, 84], [-152, -64, 2.6, 40], [146, 26, 2.2, 28], [-168, -262, 3.4, 96], [58, -352, 1.9, 22]]; for (const [X, Z, r, h] of stacks) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const d = Math.max(Math.abs(a), Math.abs(b), Math.abs(a + b)); if (d > 2) continue; add(X + 1.745 * r * (a + b / 2), Z + 1.51 * r * b, r, h * (1 - .26 * d) * (.72 + .5 * r01()) + 2); }
      const bp = [], bn = [], bu = [], bc = [], bi = []; for (const p of big) { const q = pipe(p.r, p.h), o = bp.length / 3; for (let i = 0; i < q.P.length; i += 3) { bp.push(q.P[i] + p.x, q.P[i + 1] + p.y, q.P[i + 2] + p.z); bn.push(q.N[i], q.N[i + 1], q.N[i + 2]); bc.push(p.r, p.h, p.y, p.mouth + .5 * (((p.x * 7.13 + p.z * 3.7) % 1 + 1) % 1)); } bu.push(...q.U); for (const i of q.I) bi.push(o + i); }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(bn, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2)); bg.setAttribute('aP', new THREE.Float32BufferAttribute(bc, 4)); bg.setIndex(bi); bg.computeBoundingSphere();
      const BS = makeSurface({ name: 'organ-pipes', attributes: 'in vec4 aP;', varyings: 'flat vec4 vP', defines: defs, vertex: 'vP = aP;', fragmentPars: BUMP + LATT + HEX, surface: /* glsl */`
          float R_ = vP.x, Hh = vP.y, kind = floor(vP.w), id = fract(vP.w)*2.; vec4 k = vec4(id, fract(id*7.3), fract(id*13.7), fract(id*29.1)); float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, px = max(length(fwidth(vWP)), 1e-4), wet = smoothstep(2.2, .2, vWP.y-uWaterY); vec3 hue = mix(HUE, HUE2, k.y); float y = vUV.y, u_ = vUV.x, n = fbm(vWP*vec3(.10,.035,.10)+id*9., 3)+.5, m = texture(tNoise2, vec2(u_+vWP.x*.3, y)*.23+id).z;
          if (s.N.y > .9){ rock(s, vWP, 1., n, m, k, al, 0.); }
          else { rock(s, vWP, 0., n, m, k, al, wet); vec3 tg = normalize(cross(vec3(0.,1.,0.), vec3(s.N.x, 0., s.N.z)));
            // each face is a bundle of thinner pipes, and each of those cooled in slices
            float cn = max(3., floor(R_/.95)), cu = (u_/R_+.5)*cn, ci = floor(cu), cf = fract(cu)-.5, sh = hash12(vec2(ci, id*91.)); float jy = y/(1.9+.8*sh)+sh*7., jf = abs(fract(jy)-.5), jo = smoothstep(.5-.018-px*.35, .5, jf), gr = smoothstep(.5-.05-px*.5, .5, abs(cf)); s.N = normalize(s.N+tg*cf*1.5*saturate(1.3-px*1.2)+vec3(0., (fract(jy)-.5)*.14, 0.)+tg*(m-.5)*.12); s.albedo *= (1.-.5*jo)*(1.-.75*gr)*(.72+.56*hash12(vec2(floor(jy), ci+id*50.))); s.ao = 1.-.55*gr;
            float seep = al*gr*(.55+.6*sin(y*.19-uTime*.8+sh*20.))*saturate(1.4-px*2.); s.emissive = hue*(max(seep, 0.)*.9+fr*(.5+2.*gr));
            // the mouth of the pipe: a pointed slot with the breath in it, and a gold lip
            if (kind > .5 && vN.z > .8){ float w = R_*.29, y0 = kind > 1.5 ? 20.+4.*k.z : 24.+.11*Hh, h_ = R_*(kind > 1.5 ? 2.2 : 3.3); vec2 q = vec2(abs(u_), y-y0)/w; float hh = h_/w, a_ = q.y < hh*.5 ? 1. : sqrt(saturate(1.-sq((q.y-hh*.5)/(hh*.5)))); float in_ = smoothstep(.03+px/w, -.02, q.x-a_)*smoothstep(-.02, .03, q.y)*step(q.y, hh); float lip = smoothstep(.16, .10, abs(q.y+.12))*smoothstep(1.32, 1.22, q.x), rim = smoothstep(.20, .06, abs(q.x-a_))*step(-.02, q.y)*step(q.y, hh)*(1.-in_);
              float beat = floor(uBeat), on = step(.62, hash12(vec2(id*77., beat)))*exp(-fract(uBeat)*2.2); float breath = al*(1.1+1.4*uAudio.y+3.*on*(.3+uAudio.x)); float back = saturate(1.-q.y/hh); s.albedo = mix(s.albedo, vec3(1.,.72,.34), max(lip, rim*.8)); s.metal = max(s.metal, max(lip, rim*.8)); s.rough = mix(s.rough, .24, max(lip, rim*.8)); if (s.metal > .5) s.model = M_LIT; s.albedo *= 1.-in_; s.emissive = mix(s.emissive, mix(hue, vec3(1.,.80,.52), .55*back*back)*(.012+breath*(.35+2.2*back*back))*(.75+.5*m)*(1.-.8*smoothstep(.16, .08, abs(fract(q.y*.42)-.5))*step(px, .5)), in_)+hue*max(lip, rim)*(.02+.5*breath*back); s.ao *= 1.-.5*in_;
              // and what it says goes up along the stone
              float line = smoothstep(.10+px, .02, abs(u_)); float puls = exp(-fract((y-y0)/90.-uBeat*.25+id)*7.); s.emissive += hue*line*step(y0+h_, y)*al*puls*(.5+2.*uAudio.x); } }` });
      const pipes = surfaceMesh(bg, BS); pipes.name = 'organ'; scene.add(pipes); world.solids.add(pipes, { albedo: M.stone.map(x => x * 1.3), emissive: M.hue.map(x => x * .02), rough: .5 });
      // ---- strings from the crown of the organ to the road in the water. Ride them down; the music shakes them
      const rails = []; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const p = big.filter(q => q.mouth === 1 && Math.sign(q.x) === s)[i * 2]; if (!p) continue; const A = new THREE.Vector3(p.x - s * p.r * .5, p.y + p.h + .1, p.z + p.r * .5), z = -112 - i * 38, B = new THREE.Vector3(s * 7.5 - 5 * Math.sin(z * .021), Math.max(H(s * 7.5, z) + OFF, 0) + 1.0, z), n = Math.ceil(A.distanceTo(B) / 6), l = []; for (let j = 0; j <= n; j++) { const t = j / n; l.push(new THREE.Vector3().lerpVectors(A, B, t).add(new THREE.Vector3(0, -A.distanceTo(B) * .035 * 4 * t * (1 - t), 0))); } rails.push(l); }
      const rg = (() => { const p = [], n = [], uv = [], ix = []; rails.forEach((l, q) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l), l.length * 2, .045, 5), o = p.length / 3; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.uv.count; i++) uv.push(g.attributes.uv.getX(i) * .999 + q, g.attributes.uv.getY(i)); for (const i of g.index.array) ix.push(i + o); g.dispose(); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; })();
      const RS = makeSurface({ name: 'organ-strings', defines: defs, vertex: /* glsl */`float s_ = fract(uv.x), q_ = floor(uv.x), al = lifeAt(P); vec3 sway = vec3(sin(q_*2.1), .3, cos(q_*1.7))*sin(PI*s_)*sin(uTime*37.+q_*2.)*(.02+.16*uAudio.y)*al; float d = distance(uCam, P), w = max(1., d*uProjInfo.y*2.*uRes.w*.62/.045); P += N*.045*(w-1.)+sway; PP = P; vC = vec4(s_, q_, 0., 0.);`, surface: /* glsl */`float al = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow; float run = exp(-fract(vC.x*2.-uBeat*.5+vC.y*.37)*9.); s.albedo = vec3(1.,.74,.38); s.metal = 1.; s.rough = .28; s.emissive = mix(HUE, HUE2, fract(vC.y*.41))*(.02+al*(.35+3.*run*(.3+uAudio.x+uAudio.y))+fr*4.);` });
      const rm = surfaceMesh(rg, RS, { shadow: false, cull: false }); rm.name = 'strings'; scene.add(rm);
      // ---- notes that leave the stones as light
      const bN = Math.round(260 * (engine.quality.particles || 1)), ba = new Float32Array(bN * 2); for (let i = 0; i < bN; i++) { const a = i * 2.39996, q = 9 + 118 * Math.sqrt((i + .5) / bN); ba[i * 2] = Math.cos(a) * q; ba[i * 2 + 1] = Math.sin(a) * q; }
      const ng = new THREE.InstancedBufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); ng.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); ng.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); ng.setIndex([0, 1, 2, 1, 3, 2]); ng.setAttribute('iB', new THREE.InstancedBufferAttribute(ba, 2)); ng.instanceCount = bN;
      const NM = makeFX({ name: 'organ-notes', uniforms: u, attributes: 'in vec2 iB;', varyings: 'vec2 vQ; float vA; float vH_', vertexPars: LATT + STONES, vertex: /* glsl */`vec2 g = vec2(HW, HD)*vec2(1., 2.), a_ = floor((uCam.xz+uCamFwd.xz*60.)/(g*8.))*g*8.; vec2 id = floor((a_+iB)/vec2(HW, HD)+.5); vec2 c = cellC(id); vec4 k = keyAt(id); float L = terrainH(c), al = lifeAt(vec3(c.x, L, c.y)), n = floor(uBeat+k.x), t = fract(uBeat+k.x); float on = step(.80, hash12(id+n*7.13))*al*step(uWaterY-.4, L+OFF); float e = on*(exp(-t*2.6)-.074)*(.25+.9*plays(k)); float d = distance(uCam.xz, c), w = max(.05, d*uProjInfo.y*2.*uRes.w*1.1), h = (6.+34.*k.w*k.w)*(1.-exp(-t*7.)); vec3 b = vec3(c.x, L+OFF+.1, c.y); vec3 rt = normalize(cross(vec3(0.,1.,0.), uCam-b)); P = b+rt*position.x*w+vec3(0., position.y*h, 0.); vQ = vec2(position.x, position.y); vA = max(e, 0.)*min(1., .05/w*1.6+.18)*smoothstep(5., 14., d)*(1.-smoothstep(110., 150., d)); vH_ = k.y; if (vA < .002) P = vec3(0., -1e4, 0.);`,
        fragment: `float a = vA*(1.-vQ.x*vQ.x)*pow(1.-vQ.y, 1.6); o = vec4(mix(${v3(M.hue)}, ${v3(M.hue2)}, vH_)*a*5., 0.);` }); const nm = new THREE.Mesh(ng, NM); nm.frustumCulled = false; nm.name = 'notes'; fx.add(nm);
      const motes = new Petals({ fx, engine, hue: M.motes[0], hue2: M.motes[1], count: 420, size: .016, box: [52, 22, 52], fall: -.35 }), by = H(0, OR[1] - 18) + OFF, bell = new Bell({ ...k, pos: new THREE.Vector3(0, by + 9.0, OR[1] - 18), size: 6.4, skin: M.glass ? 3 : 1, hue: M.hue.map((x, i) => (x + M.hue2[i]) / 2) });
      // ---- playing it
      const me = { t: 0, cell: '', at: -9 }, press = (x, z, w) => rip[ri = (ri + 1) % 16].set(x, z, me.t, w), off = world.on('hero', e => { if (e.type === 'land' && e.pos) press(e.pos.x, e.pos.z, 1.9); }); const fr = new THREE.Frustum(), m4 = new THREE.Matrix4(), sp = new THREE.Sphere(), cache = new Map(), tw = TN * HW, td = TN * HD, half = Math.hypot(tw, td) / 2, pl = k.player;
      const tile = (I_, J_) => { const q = I_ * 65536 + J_; let v = cache.get(q); if (!v) { let a = 1e9, b = -1e9; for (let y = 0; y <= 2; y++) for (let x = 0; x <= 2; x++) { const h = H((I_ + x / 2) * tw, (J_ + y / 2) * td); a = Math.min(a, h); b = Math.max(b, h); } cache.set(q, v = [a, b]); } return v; };
      const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      return {
        bells: [bell], eye: { pos: new THREE.Vector3(LK[0], 0, LK[1]), radius: 34 }, rails,
        /** under you the stones lie flat; a camera further off keeps clear of the ones that rise */
        groundAt(x, z, y, h, info) { const L = H(x, z) + OFF; if (L < -.02) return h; const d = Math.hypot(x - pl.pos.x, z - pl.pos.z), s = L + .95 * smooth(7, 15, d); if (s <= h) return h; if (info) { info.kind = 'land'; info.item = info.mover = null; } return s; },
        update(dt, t) {
          me.t = t = F.time; const C = engine.camera, X = C.position.x, Z = C.position.z; m4.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); fr.setFromProjectionMatrix(m4); const I0 = Math.floor(X / tw), J0 = Math.floor(Z / td), n = Math.ceil(RF / td) + 1, L = [[], []];
          for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const x = (I0 + i + .5) * tw, z = (J0 + j + .5) * td, d = Math.hypot(x - X, z - Z); if (d - half > RF) continue; const [a, b] = tile(I0 + i, J0 + j); if (b + OFF < -1.2) continue; sp.center.set(x, (a + b) / 2, z); sp.radius = half + (b - a) / 2 + 5; const near = d - half < RN; if (near) sp.radius += 9; if (d > half + 6 && !fr.intersectsSphere(sp)) continue; L[near ? 0 : 1].push((I0 + i) * TN, (J0 + j) * TN); }
          sets.forEach((s, q) => { const c = Math.min(s.cap, L[q].length / 2); s.g.instanceCount = c; s.m.visible = c > 0; if (c) { s.at.array.set(L[q].length > c * 2 ? L[q].slice(0, c * 2) : L[q]); s.at.clearUpdateRanges(); s.at.addUpdateRange(0, c * 2); s.at.needsUpdate = true; } });
          const p = pl.pos, g = H(p.x, p.z); if (pl.grounded && g + OFF > 0 && Math.abs(p.y - g - OFF) < .6) { const [i, j, cx, cz] = cellAt(p.x, p.z), key = i + ',' + j; if (key !== me.cell && t - me.at > (pl.speed > 13 ? .115 : .05)) { me.cell = key; me.at = t; const K = keyOf(i, j), v = Math.min(1, .45 + pl.speed / 40); press(cx, cz, v * (pl.speed > 13 ? .8 : .62)); if (dt > 0) k.audio?.play?.('key', { pos: p, note: Math.round(Math.min(1, Math.max(0, g / 56)) * 17 + KEYS[K] * 4), gain: v }); } } else me.cell = '';
          bell.update(dt, t);
        },
        weight: () => sets.map(s => [s.g.instanceCount, s.g.instanceCount * TN * TN * 16]),
        dispose() { off(); for (const s of sets) s.S.dispose(); BS.dispose(); RS.dispose(); NM.dispose(); motes.dispose(); bell.dispose(); tex.dispose(); },
      };
    },
  };
}
