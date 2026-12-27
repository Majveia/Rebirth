// The superbloom. Seeds have lain in this sand since the last bell was rung, waiting for one rain. The wave is that rain:
// a breath behind its edge the hollows turn green, and then every colour the desert had been saving opens at once. Knife crests and slip faces stay bare: flowers draw the dunes, they do not hide them.
import * as THREE from 'three';
import { G, F } from '../../core/globals.js';
import { Pass, rt } from '../../core/fsq.js';
import { Grass } from '../parts/grass.js';
import { PLACES, POOL_Y } from './land.js';

const MOTE = 1, PETAL = 5, N = 512, SPOTS = 8, { max, min, floor, hypot, random } = Math, f = x => (x < 0 ? `(${(+x).toFixed(3)})` : (+x).toFixed(3));

/** shared with the sand. map: r how thick it grows · g violet … gold · b how many white ones stand among them */
export const BLOOM_PARS = /* glsl */`
  uniform sampler2D tBloom;
  vec4 bloomMap(vec2 p){ return textureLod(tBloom, p*uTerrain.y+.5, 0.); }
  // 0 seed … 1 grown: it follows a breath behind the wave, shoots up a little too far and settles
  float risen(vec3 p){ float l = max(uLifeBase, uLifeOverride); if (l < .99){ float e = waveEdge(p); for (int i = 0; i < 8; i++){ vec4 w = uWaves[i]; if (w.w > 0.) l = max(l, (w.w-distance(p.xz, w.xz)-e)/(22.+min(w.w, 1000.)*.34)); } } l = saturate(l); float q = l-1.; return l*max(0., 1.+2.7016*q*q*q+1.7016*q*q); }
  // three peoples: violet and magenta, gold, and white ones scattered through both. They march with the wind in long drifts, and where two meet they mix. k: one plant · from afar: what a hundred of them look like together
  vec3 folk(vec2 m, vec3 k){ vec3 v = mix(vec3(.30,.030,.98), vec3(.92,.020,.60), smoothstep(.25, .75, fract(k.x*7.3+m.x*2.))), w = mix(vec3(.96,.92,.90), vec3(1.,.72,.82), k.z), y = mix(vec3(1.,.50,.015), vec3(1.,.25,.012), k.z*k.z); return fract(k.x*13.7+k.y*5.1) < m.y ? w : m.x+(k.y-.5)*.46 < .5 ? v : y; }
  vec3 folkFar(vec2 m, float n){ vec3 v = mix(vec3(.46,.030,.90), vec3(.88,.022,.66), smoothstep(.3, .7, n)), y = mix(vec3(1.,.44,.015), vec3(1.,.27,.012), n); return mix(mix(v, y, smoothstep(.27, .73, m.x+(n-.5)*.10)), vec3(.98,.84,.86), m.y*.85); }`;

const BAKE = /* glsl */`uniform vec4 uAt[${SPOTS}];
  void main(){ vec2 p = (vUV-.5)*uTerrain.x; vec3 c = terrainS(p); float a = 0., b = 0.; for (int i = 0; i < 8; i++){ float t = float(i)*.7854; vec2 d = vec2(cos(t), sin(t)); a += terrainS(p+d*34.).x; b += terrainS(p+d.yx*96.).x; } a = a/8.-c.x; b = b/8.-c.x;
    float wet = smoothstep(.10, 1.9, a)*.55+smoothstep(.6, 9., b)*.75, sl = length(c.yz), even = smoothstep(.40, .20, sl); vec2 q = p*vec2(.0068, .0026); float dr = textureLod(tNoise2, q, 0.).x, mo = textureLod(tNoise2, p*vec2(.017, .0085)+.3, 0.).x;
    float d = wet*1.15-.30+(dr-.5)*2.1+(mo-.5)*.9, near = 0.; for (int i = 0; i < ${SPOTS}; i++){ vec4 A = uAt[i]; if (A.w <= 0.) continue; float r = distance(p, A.xy)*(1.+.30*(mo-.5)); near = max(near, smoothstep(A.w, A.w*.55, r)*smoothstep(A.z*.55, A.z, r)*(.62+1.1*(dr-.42)+.5*(mo-.5))); } d = max(saturate(d), saturate(near*1.35))*even;
    d *= smoothstep(${f(POOL_Y + .10)}, ${f(POOL_Y + .9)}, c.x); { vec2 k = rot2(.42)*(p-vec2(${f(PLACES.hall[0])}, ${f(PLACES.hall[1])})); d *= 1.-smoothstep(27., 19., abs(k.y))*smoothstep(150., 132., abs(k.x)); } // nothing grows on the pavement of the hall
    float g = textureLod(tNoise2, p*vec2(.0052, .0021)+.61, 0.).x*.66+textureLod(tNoise2, p*vec2(.021, .0088)+.17, 0.).x*.34, w = textureLod(tNoise2, p*vec2(.0098, .0040)+.37, 0.).x*.6+textureLod(tNoise2, p*vec2(.030, .013)+.77, 0.).x*.4; o = vec4(d, saturate((g-.5)*2.4+.5), smoothstep(.50, .70, w)*.80+.05, 1.); }`;

/** what the sand looks like where it has flowered: earth between the stems close by, and from afar the carpet itself, as fine as the eye can follow it */
export const BLOOM_LAND = /* glsl */`{ vec4 bl_ = bloomMap(p); float den = bl_.r; if (den > .015){ den *= min(1., risen(vWP)); vec4 n1 = texture(tNoise2, p*.61), n2 = texture(tNoise2, p*.117+.4), n4 = texture(tNoise2, p*vec2(.031, .012)+.2); float far = smoothstep(28., 125., dist), nv = max(dot(V, LN), .05), soft = smoothstep(.02, .55, den+(n4.x-.5)*.50+(n2.x-.5)*.45+(n1.z-.45)*.30);
    float see = (1.-pow(max(1.-.36*soft, .02), min(1./nv, 6.)))*far, soil = soft*(1.-far); vec3 fl = folkFar(bl_.gb+(vec2(n2.x, n4.x)-.5)*vec2(.55, .35), saturate(n4.x+(n2.z-.45)*.8)), leaf = mix(vec3(.10,.15,.075), vec3(.32,.38,.27), n1.x), car = mix(leaf, fl*(.70+.55*n2.z), smoothstep(.10, .58, soft*.85+.75*(n1.z-.45)+.35*(n2.z-.45)));
    s.albedo = mix(s.albedo, s.albedo*vec3(.60,.56,.48), soil*.7); s.albedo = mix(s.albedo, car, see*.94); s.rough = mix(s.rough, .85, see); s.ao *= 1.-.30*soil; s.N = normalize(mix(s.N, normalize(LN+vec3(n1.x-.5, 0., n1.z-.45)*.9), max(see, soil*.5))); s.emissive = mix(s.emissive, car*(vec3(.018,.018,.048)*al+fr*1.6), see); if (see > .45){ s.model = M_FOLIAGE; s.param = .75; } } }`;

/** where the flowers are before anybody planted them */
export const bloomUniforms = () => { const t = new THREE.DataTexture(new Uint8Array([0, 128, 0, 255]), 1, 1); t.needsUpdate = true; return { tBloom: { value: t } }; };

export class Bloom {
  /** spots: [x, z, bare within, flowers out to] */
  constructor({ scene, engine, world, player, uniforms, spots }) {
    Object.assign(this, { engine, world, player, k: uniforms }); this.none = uniforms.tBloom.value; const at = Array.from({ length: SPOTS }, (_, i) => new THREE.Vector4(...(spots[i] || [0, 0, 0, 0]))), r = engine.renderer, was = r.getRenderTarget();
    const T = this.map = rt(N, N, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }), p = new Pass('bloom-map', { frag: BAKE, uniforms: { uAt: { value: at } } }); p.render(r, T); const px = new Uint8Array(N * N * 4); r.readRenderTargetPixels(T, 0, 0, N, N, px); r.setRenderTarget(was); p.dispose(); uniforms.tBloom.value = T.texture;
    const D = this.D = new Float32Array(N * N); this.S = new Float32Array(N * N); for (let i = 0; i < N * N; i++) { D[i] = px[i * 4] / 255; this.S[i] = px[i * 4 + 1] / 255; } this.cell = world.terrain.size / N;
    const grow = R => { const a = new Float32Array(N * N), b = new Float32Array(N * N), w = i => (i + N) % N; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let m = 0; for (let k = -R; k <= R; k++) m = max(m, D[y * N + w(x + k)]); a[y * N + x] = m; } for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let m = 0; for (let k = -R; k <= R; k++) m = max(m, a[w(y + k) * N + x]); b[y * N + x] = m; } return b; }; this.W1 = grow(1); this.W2 = grow(7);
    const TUFT = /* glsl */`float cover(vec2 p, float h, vec2 g){ vec4 b = bloomMap(p); if (b.r < .02) return 0.; float t = textureLod(tNoise2, p*.105, 0.).y, m = textureLod(tNoise2, p*.041+.2, 0.).x; return smoothstep(.0, .26, b.r*1.02-t*.95+(m-.5)*.55+.16)*(.55+.55*b.r)*risen(vec3(p.x, h, p.y)); }`;
    this.grass = new Grass({ scene, engine, world, uniforms, pars: BLOOM_PARS, cover: TUFT, height: .25, tuft: .36, thin: [.62, .70, 1, 1], // low silver leaves, as things grow where every drop counts
      color: /* glsl */`vec3 grassColor(vec2 p, float t, vec3 k, float al){ return mix(vec3(.045,.062,.040), mix(vec3(.25,.33,.30), vec3(.44,.50,.52), k.y), smoothstep(.0, .9, t))*(.70+.40*k.z); }`,
      plumes: { height: .72, size: [.40, .46, .5, .5], spike: true, color: /* glsl */`vec3 plumeColor(vec2 p, vec3 k, float al){ vec4 b = bloomMap(p); vec3 v = mix(vec3(.20,.055,.92), vec3(.66,.050,.80), k.y*k.y); return mix(v, mix(vec3(1.,.72,.86), vec3(1.,.36,.05), step(.5, k.z)), smoothstep(.55, .72, b.g+(k.x-.5)*.3)); }` },
      flowers: { n: [15, 15, 7], size: [.86, 1.05, 1.12], height: .40, color: /* glsl */`vec3 flowerColor(vec2 p, vec3 k, float al){ return folk(bloomMap(p).gb, k)*(.80+.30*k.z); }`, cover: /* glsl */`float flowerAt(vec2 p){ float b = bloomMap(p).r, n = textureLod(tNoise2, p*.063+.1, 0.).x; return saturate(b*1.35-.10+(n-.5)*.9); }`,
        form: /* glsl */`vec2 flowerForm(vec2 p, vec3 k){ vec2 m = bloomMap(p).gb; return fract(k.x*13.7+k.y*5.1) < m.y ? vec2(1.30, .0) : m.x+(k.y-.5)*.46 < .5 ? vec2(.80, .16) : vec2(1.10, .52); }` }, // evening primroses lie open, verbena holds its small stars up, poppies are cups
      skip: (x, z, h) => this.reach(x, z, h) < .03 || this.life(x, z, h) < .02 });
  }
  i(x, z) { const n = v => { const q = floor((v / this.cell + N / 2)); return ((q % N) + N) % N; }; return n(z) * N + n(x); }
  /** how thick it grows here, once the wave has passed */
  at(x, z) { return this.D[this.i(x, z)] * min(1, this.life(x, z, 0)); }
  reach(x, z, h) { return (h < 20 ? this.W1 : this.W2)[this.i(x, z)]; }
  life(x, z, h) { const w = this.world, o = G.uLifeOverride.value; if (o > .5) return o; let l = w.lifeAt(x, z); if (h > 0 && l < .5) for (const [a, b] of [[-h, -h], [h, -h], [-h, h], [h, h]]) l = max(l, w.lifeAt(x + a * .7, z + b * .7)); return l; }
  /** petals: a few always on the wind, and a wake of them behind whoever runs through */
  update(dt) {
    this.grass.update(this.engine.camera, dt, this.player); if (!(dt > 0) || !F.fx) return; const { world, player: P } = this, fx = F.fx, c = this.engine.camera.position, W = G.uWind.value, T = world.terrain, hue = (x, z) => { const g = this.S[this.i(x, z)]; return random() < .25 ? [1, .92, .90] : g + (random() - .5) * .46 < .5 ? (random() < .5 ? [.42, .06, 1] : [.95, .05, .62]) : [1, .52, .06]; };
    for (let i = fx.owed('bloom', 26 + 30 * W.z, dt); i-- > 0;) { const a = random() * 6.283, r = 3 + 34 * random() ** .7, x = c.x + Math.cos(a) * r - W.x * 6, z = c.z + Math.sin(a) * r - W.y * 6; if (random() > this.at(x, z) * 1.4) continue; const y = T.heightAt(x, z), s = 1.6 + 3.2 * random() * W.z; if (random() < .72) fx.put(PETAL, x, y + .2 + .4 * random(), z, W.x * s, .7 + 1.3 * random(), W.y * s, 3 + 4 * random(), .018 + .022 * random(), .9, .55, hue(x, z), null); else fx.put(MOTE, x, y + .5 + random(), z, W.x * s * .3 + random() - .5, .15 + .3 * random(), W.y * s * .3 + random() - .5, 4 + 3 * random(), .012, .6, -.05, [1, .66, .20], null); }
    const p = P.pos, v = hypot(P.vel.x, P.vel.z); if (P.grounded && P.kind === 'land' && v > 3) { const d = this.at(p.x, p.z); if (d > .12) for (let i = fx.owed('bloomrun', min(150, v * 5) * d, dt); i-- > 0;) { const a = random() * 6.283, q = random(); fx.put(PETAL, p.x + Math.cos(a) * .4, p.y + .15 + .25 * q, p.z + Math.sin(a) * .4, P.vel.x * .42 * q + Math.cos(a) * (.6 + v * .10), .8 + v * .16 * random() + 1.2 * q, P.vel.z * .42 * q + Math.sin(a) * (.6 + v * .10), 1.6 + 2.4 * random(), .020 + .026 * random(), 1.5, 1.4, hue(p.x, p.z), p.y); } }
  }
  dispose() { this.k.tBloom.value = this.none; this.map.dispose(); this.grass.dispose(); }
}
