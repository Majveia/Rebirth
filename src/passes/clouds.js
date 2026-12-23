// An ocean of cloud you can fly through. Ray-marched at half resolution, accumulated over time, laid over the sky and the land before water.
// Realms opt in with realm.clouds = life => ({ … }) (or a plain object). Lengths in metres:
//   sea      height of the mean surface            swell   height of the long waves        tower  height of the thunderheads     skin   depth over which cloud gathers density
//   scale    size of the largest billows           density extinction per metre            erode  how torn the edges are 0..1    billow how far billows push the surface (in skins)
//   ambient  gain on sky light                     sun     gain on sun light               haze   metres to dissolve into sky    storm  0..1 lightning
//   rays     light held by the clear air per metre (about 5e-5): towers cast shafts through it
//   wind     [x, y, z] metres per second           far     how far to march
//   towers   [[x, z, radius, height 0..1], …] up to 16 thunderheads (default: a dozen around a clearing of `clear` metres at the origin). Fixed when the realm loads.
// engine.passes.clouds.strike(x, y, z, power) lights the inside of the clouds; .bolt (xyz, w = brightness now) can drive sound and drawn lightning.
// Other shaders: `${CLOUD_SHADOW}` gives cloudShadow(P) 0..1, the sunlight that clouds let through to any point.
import * as THREE from 'three';
import { Pass, rt } from '../core/fsq.js';
import { G, F } from '../core/globals.js';
import { CLOUD_TRACE, CLOUD_SHADOW_MAP, CLOUD_MAP, CLOUD_LAND, MAX_TOWERS } from '../glsl/sky/clouds.js';
export { CLOUD_SHADOW } from '../glsl/sky/clouds.js';

const v4 = () => ({ value: new THREE.Vector4() }), BASE = { sea: 0, swell: 170, tower: 800, skin: 62, scale: 430, density: .080, erode: .68, billow: 2.9, ambient: 1, sun: 1, haze: 9000, storm: 0, rays: 0, wind: [6, 0, 2], far: 16000, clear: 1100 };
G.uCloudL ||= v4(); G.uCloudS ||= v4(); G.uCloudW ||= v4(); G.uCloudM ||= v4(); G.tCloudShadow ||= { value: null }; G.tCloudMap ||= { value: null };
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export class CloudPass {
  constructor(engine) { this.engine = engine; this.enabled = false; this.bolt = new THREE.Vector4(0, 0, 0, 0); this.drift = new THREE.Vector3(); this.next = 2; this.power = 0; this.age = 9; this.u = { uCloudA: v4(), uBolt: { value: this.bolt }, tCur: { value: null }, tFar: { value: null }, tHist: { value: null }, uHalf: v4() }; }
  setRealm(realm) { this.of = realm.clouds; this.enabled = !!this.of; this.fresh = true; if (!this.enabled) { G.uCloudM.value.w = 0; return; } this.build(); this.chart(this.state(0)); if (this.w) this.resize(this.w, this.h); }
  state(life) { return { ...BASE, ...(typeof this.of === 'function' ? this.of(life) : this.of) }; }
  /** paint swells and thunderheads into the 8 km map */
  chart(c) {
    const rnd = mulberry(c.seed || 7), list = c.towers || Array.from({ length: 13 }, (_, i) => { const a = i * 2.39996 + rnd() * .7, d = c.clear + 420 + (CLOUD_LAND * .5 - c.clear) * Math.sqrt(rnd()); return [Math.cos(a) * d, Math.sin(a) * d, 260 + 360 * rnd(), .42 + .58 * rnd()]; });
    const u = { uTowers: { value: Array.from({ length: MAX_TOWERS }, (_, i) => new THREE.Vector4(...(list[i] || [0, 0, 1, 0]))) } }; this.map ||= rt(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); G.tCloudMap.value = this.map.texture; const p = new Pass('clouds-chart', { uniforms: u, frag: CLOUD_MAP }); p.render(this.engine.renderer, this.map); p.dispose();
  }
  build() {
    if (this.trace) return; const steps = { low: 40, medium: 56, high: 72, ultra: 96 }[this.engine.quality.id] || 72;
    this.trace = new Pass('clouds', { uniforms: this.u, defines: { STEPS: steps }, out: false, frag: CLOUD_TRACE });
    this.temporal = new Pass('clouds-temporal', { uniforms: this.u, frag: /* glsl */`uniform sampler2D tCur, tFar, tHist; uniform vec4 uHalf;
      void main(){ vec4 c = textureLod(tCur, vUV, 0.), m = c, v = c*c; float d = textureLod(tFar, vUV, 0.).x; for (int i=0;i<9;i++){ if (i == 4) continue; vec2 e = vUV+(vec2(i%3, i/3)-1.)*uHalf.zw; vec4 s = textureLod(tCur, e, 0.); d = min(d, textureLod(tFar, e, 0.).x); m += s; v += s*s; } m /= 9.; v = sqrt(max(v/9.-m*m, 0.));
        vec4 q = uPrevVP*vec4(uCam+viewRay(vUV)*d, 1.); vec2 p = q.xy/q.w*.5+.5+uJitterWas; bool bad = q.w < 0.||any(lessThan(p, vec2(0)))||any(greaterThan(p, vec2(1)))||uHalf.x < 0.; vec4 h = textureLod(tHist, p, 0.); o = bad ? m : mix(clamp(h, m-v*1.4, m+v*1.4), c, .085); }` });
    this.comp = new Pass('clouds-comp', { uniforms: this.u, blend: 'fog', frag: /* glsl */`uniform sampler2D tCur, tFar; uniform vec4 uHalf;
      void main(){ float z = min(linZ(vUV), 3e4), k = max(dot(viewRay(vUV), uCamFwd), .05); vec2 R = abs(uHalf.xy), f = vUV*R-.5; ivec2 b = ivec2(floor(f)); vec2 r = fract(f); vec4 s = vec4(0); float W = 0.;
        for (int i=0;i<4;i++){ ivec2 q = clamp(b+ivec2(i&1,i>>1), ivec2(0), ivec2(R)-1); vec2 d = texelFetch(tFar, q, 0).xy; vec4 c = texelFetch(tCur, q, 0); float w = ((i&1)==1?r.x:1.-r.x)*((i>>1)==1?r.y:1.-r.y)+.001, e = (min(d.y, 3e4)-z)/(.3+z*.02);
          if (e > 1.){ c = mix(vec4(0,0,0,1), c, smoothstep(z, z*.8, d.x*k)); w *= .12; } else w /= 1.+e*e;   // a ray that went on behind this surface: keep only the cloud hanging before it
          s += c*w; W += w; } o = s/W; }` });
    this.shadow = rt(256, 256); G.tCloudShadow.value = this.shadow.texture; this.shade = new Pass('clouds-shadow', { frag: CLOUD_SHADOW_MAP });
  }
  resize(w, h) {
    this.w = w; this.h = h; if (!this.enabled) return; const k = Math.min(1, .5 * Math.sqrt(this.engine.quality.clouds || 1)), W = Math.ceil(w * k), H = Math.ceil(h * k); for (const t of ['raw', 'a', 'b']) this[t]?.dispose();
    this.raw = rt(W, H, { count: 2 }); this.a = rt(W, H); this.b = rt(W, H); this.u.uHalf.value.set(W, H, 1 / W, 1 / H); this.fresh = true;
  }
  strike(x, y, z, power = 1) { this.bolt.set(x, y, z, 0); this.power = power; this.age = 0; }
  update() {
    const life = Math.max(G.uLifeSky.value, G.uLifeOverride.value), c = this.state(life), dt = F.dt; this.drift.x -= c.wind[0] * dt; this.drift.y -= c.wind[1] * dt; this.drift.z -= c.wind[2] * dt;
    G.uCloudL.value.set(c.sea, c.swell, c.tower, c.skin); G.uCloudS.value.set(c.scale, c.density, c.erode, c.billow); G.uCloudW.value.set(this.drift.x, this.drift.y, this.drift.z, c.far); this.u.uCloudA.value.set(c.ambient, c.sun, c.haze, c.rays);
    const span = 6000, s = span / 256, cam = G.uCam.value; G.uCloudM.value.set(Math.round(cam.x / s) * s, Math.round(cam.z / s) * s, 1 / span, 1);
    // lightning: a few stuttering strokes, then dark again
    this.age += dt; if (!F.test && c.storm > 0 && (this.next -= dt) < 0) { this.next = (2 + 9 * Math.random() ** 2) / c.storm; const a = Math.random() * 6.283, d = 500 + 3800 * Math.random(); this.strike(cam.x + Math.cos(a) * d, c.sea + 60 + Math.random() * c.tower * .5, cam.z + Math.sin(a) * d, .5 + Math.random()); }
    const t = this.age; this.bolt.w = t > 1.2 ? 0 : this.power * (Math.exp(-t * 14) + .7 * Math.exp(-Math.abs(t - .16) * 30) + .9 * Math.exp(-Math.abs(t - .31) * 18) + .15 * Math.exp(-t * 3));
  }
  render(t) {
    if (!this.enabled || !this.raw) return; const r = this.engine.renderer, u = this.u; this.update(); this.shade.render(r, this.shadow); if (this.fresh) u.uHalf.value.x *= -1;
    this.trace.render(r, this.raw); u.tCur.value = this.raw.textures[0]; u.tFar.value = this.raw.textures[1]; u.tHist.value = this.b.texture; this.temporal.render(r, this.a); if (this.fresh) { u.uHalf.value.x *= -1; this.fresh = false; }
    u.tCur.value = this.a.texture; this.comp.render(r, t.hdr);[this.a, this.b] = [this.b, this.a];
  }
}
