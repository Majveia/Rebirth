// Spindrift. Where the wind meets a knife crest it tears the sand off and carries it out over the slip face in long veils, and the low sun shines through them.
// The crests are looked for once, in the land itself, along the wind; every one that is near enough breathes with the gusts that also bow the flowers. Asleep there is no wind, and the desert holds its breath.
import * as THREE from 'three';
import { G } from '../../core/globals.js';
import { makeFX } from '../../core/surface.js';
import { GUST } from '../parts/grass.js';

const TILE = 128, STEP = 6, { floor, hypot, min, max } = Math, reach = r => 95 + 680 * (1 - r) ** 1.7; // how far a veil of this rank is seen: the farther, the fewer and the larger

export class Drift {
  constructor({ fx, engine, world, wind: [wx, wz] }) {
    const T = world.terrain, S = this.S = T.size, n = Math.round(S / STEP), M = this.M = S / TILE, l = hypot(wx, wz), x = wx / l, z = wz / l, H = (a, b) => (T.bare || T.heightAt).call(T, a, b), tiles = this.tiles = Array.from({ length: M * M }, () => []); let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647; this.count = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let px = (i + .5) * STEP - S / 2, pz = (j + .5) * STEP - S / 2, h = H(px, pz); if (h - min(H(px + x * 12, pz + z * 12), H(px - x * 4 + x * 12, pz - z * 4 + z * 12)) < .8) continue; // no slope to leeward: no edge
      let t = 0; for (let k = -4; k <= 4; k++) { const q = H(px + x * k, pz + z * k); if (q > h) { h = q; t = k; } } if (t <= -4 || t >= 4) continue; px += x * t; pz += z * t; const drop = h - H(px + x * 9, pz + z * 9); if (drop < 1.15 || h - H(px - x * 9, pz - z * 9) < -.2) continue; // the edge itself, within this cell
      const k = min(1, (drop - .7) / 2.2) * min(1, .4 + max(0, h - H(px - x * 40, pz - z * 40)) / 9); if (k < .12) continue; const I = floor((pz + S / 2) / TILE), J = floor((px + S / 2) / TILE); if (I < 0 || J < 0 || I >= M || J >= M) continue; tiles[I * M + J].push([px, h, pz, R(), k]); this.count++; }
    const cap = this.cap = { low: 90, medium: 220, high: 420, ultra: 680 }[engine.quality.id] || 220, seg = 8, P = [], U = [], I = []; for (let i = 0; i <= seg; i++) for (const s of [-1, 1]) { P.push(i / seg, s, 0); U.push(0, 0); } for (let i = 0; i < seg; i++) { const o = i * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); this.A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); for (const [k, a] of [['iA', this.A], ['iB', this.B]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0;
    this.mat = makeFX({ name: 'spindrift', blend: 'over', attributes: 'in vec4 iA; in vec2 iB;', varyings: 'vec3 vQ; vec4 vK; float vLit', vertexPars: GUST, vertex: /* glsl */`
      vec3 c = iA.xyz; float r = iA.w, sd = fract(r*91.7+iB.x*13.1), d = distance(uCam, c), al = lifeAt(c), gu = gustAt(c.xz, uTime), br = textureLod(tNoise2, vec2(uTime*.021+sd*7.3, sd*3.7), 0.).x;
      float k = iB.x*al*uWind.z*(.42+.95*gu)*smoothstep(.24, .52, br)*(1.-smoothstep(iB.y*.78, iB.y, d))*smoothstep(4., 16., d); vQ = vec3(0.); vK = vec4(0.); vLit = 1.;
      if (k < .02) P = vec3(0., -1e4, 0.); else {
        vec2 w = normalize(uWind.xy); vec3 W = vec3(w.x, 0., w.y), v = normalize(c-uCam); float L = mix(64., 13., sqrt(r))*(.62+.55*gu), H = L*.19*(.7+.6*sd), on = dot(W, v), t = position.x, u = position.y;
        vec3 ax = W-v*on; float la = length(ax); ax /= max(la, 1e-3); vec3 sd_ = normalize(cross(ax, v)); if (sd_.y < 0.) sd_ = -sd_; // a veil is a ribbon along the wind that turns its face to the eye; seen from behind it closes up to a glow over the crest
        float x_ = t*(L*la+H*1.6*abs(on))-H*.8*abs(on), h_ = H*mix(.10, 1., pow(t, .6)); P = c+ax*x_+W*on*t*L*.35+sd_*(u*h_+h_*.62); P.y += (.25+1.1*sd*t)*(1.-.3*t)-L*.10*t*t+(textureLod(tNoise2, vec2(t*.35-uTime*.09+sd, sd*5.), 0.).x-.5)*H*1.3*t;
        vQ = vec3(t, u, L); vK = vec4(sd, k, gu, H); vLit = terrainSun(c+vec3(0., 1.2, 0.)+W*4.); }`,
      fragment: /* glsl */`float t = vQ.x, u = vQ.y, L = vQ.z, sd = vK.x, tm = uTime;
      float s1 = textureLod(tNoise2, vec2(t*L/52.-tm*.27+sd*9., u*.09*vK.w/6.+sd*5.), 0.).x, s2 = textureLod(tNoise2, vec2(t*L/21.-tm*.62+sd*3.+s1*.2, u*.33*vK.w/6.+sd), 0.).z, s3 = mix(.45, textureLod(tNoise2, vec2(t*L/9.-tm*1.35, u*1.1*vK.w/6.+sd*2.), 0.).z, smoothstep(320., 60., distance(uCam, vWP)));
      float low = exp(-sq((u+.62-.35*t)*1.75)), th = s1*.62+s2*.42+s3*.22, a = smoothstep(.34+.26*t, .92, th+.10*vK.z)*(low+.16*smoothstep(1., .2, abs(u)))*smoothstep(1., .72, abs(u))*smoothstep(0., .05, t)*(1.-smoothstep(.30, 1., t+(s2-.5)*.4));
      a = saturate(a*vK.y*1.35)*softFade(1.+vK.w*.25); if (a < .003) discard; float mu = saturate(dot(normalize(vWP-uCam), uSunDir)); vec3 c = vec3(.70,.45,.225)*(shIrr(vec3(0.,1.,0.))*uAmbient*.42+uSunColor*vLit*(.24+.60*pow(mu, 3.)+1.5*pow(mu, 18.)*(1.-.6*a))*(.70+.60*s3)); o = vec4(applyFog(c, uCam, vWP)*a, a*.8);` });
    const m = this.m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.name = 'spindrift'; m.renderOrder = 4; m.visible = false; fx.add(m); this.at = new THREE.Vector3(1e9, 0, 0); this.wait = 0;
  }
  /** which crests are near enough? The world repeats, so do they */
  update(cam, dt) {
    const c = cam.position; if ((this.wait -= dt) > 0 && this.at.distanceTo(c) < 12) return; this.wait = 1.5; this.at.copy(c); const { S, M, tiles, cap } = this, A = this.A.array, B = this.B.array, I = floor((c.x + S / 2) / TILE), J = floor((c.z + S / 2) / TILE), all = [];
    for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const X = I + i, Z = J + j, ox = floor(X / M) * S, oz = floor(Z / M) * S; for (const p of tiles[((Z % M + M) % M) * M + (X % M + M) % M]) { const far = reach(p[3]), d = hypot(p[0] + ox - c.x, p[2] + oz - c.z); if (d < far + 14) all.push([d / far, p, ox, oz, far]); } }
    if (all.length > cap) all.sort((a, b) => a[0] - b[0]); const n = min(cap, all.length), edge = all.length > cap ? all[cap - 1][0] : 1; for (let i = 0; i < n; i++) { const [, p, ox, oz, far] = all[i]; A.set([p[0] + ox, p[1], p[2] + oz, p[3]], i * 4); B.set([p[4], far * min(1, edge)], i * 2); } // too many: all of them end a little sooner, none of them suddenly
    this.g.instanceCount = this.shown = n; for (const a of [this.A, this.B]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } this.m.visible = n > 0 && G.uWind.value.z > .05;
  }
  dispose() { this.m.removeFromParent(); this.g.dispose(); this.mat.dispose(); }
}
