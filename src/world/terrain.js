// Endless land: a height field baked on the GPU from realm GLSL, tiled as a torus, drawn as a camera-centred clipmap,
// read back for physics, and swept for its own soft shadow volume.
import * as THREE from 'three';
import { Pass, rt, NEAREST } from '../core/fsq.js';
import { G } from '../core/globals.js';
import { makeSurface, surfaceMesh } from '../core/surface.js';

/** GLSL helpers realms can use inside `float landHeight(vec2 p)`; p in metres, world repeats every SIZE metres */
export const LAND_GLSL = /* glsl */`
uniform float uSize;
float pn(vec2 p, float cells){ return gnoisedP(p/uSize*cells, cells).x; }              // periodic gradient noise
vec3  pnd(vec2 p, float cells){ vec3 n = gnoisedP(p/uSize*cells, cells); n.yz *= cells/uSize; return n; }
float pfbm(vec2 p, float cells, int oct){ float a=.5, s=0.; for (int i=0;i<oct;i++){ s += a*pn(p, cells); cells *= 2.; a *= .5; } return s; }
float pridge(vec2 p, float cells, int oct){ float a=.5, s=0., w=1.; for (int i=0;i<oct;i++){ float n = 1.-abs(pn(p, cells)*1.7); n *= n*w; w = saturate(n*1.6); s += a*n; cells *= 2.; a *= .5; } return s; }
// slope-following gullies: stripes oriented down the local gradient, each octave bends to the one before
vec3 gully(vec2 p, vec2 grad, float cell){ vec2 q = p/cell; vec2 i = floor(q), f = q-i; float per = floor(uSize/cell+.5); vec2 dir = vec2(-grad.y, grad.x)*TAU/max(length(grad), 1e-3); vec3 s = vec3(0); float w = 0.;
  for (int y=-1;y<=2;y++) for (int x=-1;x<=2;x++){ vec2 o_ = vec2(x,y); vec2 h = hash22(mod(i+o_, per))-.5; vec2 d = f-o_-h*.8; float k = exp(-dot(d,d)*2.2); float ph = dot(d, dir); s += vec3(cos(ph), -sin(ph)*dir)*k; w += k; } return s/w; }
float erode(vec2 p, float h, vec2 g, float cell, float amp, int oct){ float a = amp; float slope = smoothstep(.04, .7, length(g)); for (int i=0;i<oct;i++){ vec3 e = gully(p, g, cell); h += e.x*a*slope; g += e.yz*a*slope/cell; cell *= .52; a *= .5; } return h; }
`;
export class Terrain {
  /** spec: { size, res, glsl (defines landHeight), surface (GLSL, fills s), surfacePars, uniforms, detail (GLSL: float landDetail(vec2 p, vec3 n, float dist)) } */
  constructor(engine, spec) {
    this.engine = engine; this.spec = spec; this.size = spec.size || 4096; const res = this.res = spec.res || 1024; const r = engine.renderer;
    const o = { type: THREE.FloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; const U = { uSize: { value: this.size }, tH: { value: null }, uRes_: { value: res }, ...(spec.uniforms || {}) };
    const h0 = rt(res, res, { ...o, ...NEAREST }), p0 = new Pass('land-height', { uniforms: U, frag: `${LAND_GLSL}${spec.glsl}\nuniform float uRes_; void main(){ vec2 c = (vUV-.5)*uSize; float e = uSize/uRes_, h = 0., w = 0.; /* a knife-sharp crest must be filtered before it is sampled, or it comes out as a saw */ for (int i = 0; i < TAPS; i++){ vec2 q = fract(vec2(.5, .5)+float(i)*vec2(.7548777, .5698403))*2.-1.; float k = exp(-dot(q, q)*1.2); h += landHeight(c+q*e*1.15)*k; w += k; } o = vec4(h/w); }`, defines: { TAPS: engine.quality.id === 'low' ? 4 : 9 } }); p0.render(r, h0);
    this.tex = rt(res, res, { ...o, type: THREE.HalfFloatType }); U.tH.value = h0.texture; const p1 = new Pass('land-slope', { uniforms: U, frag: 'uniform sampler2D tH; uniform float uSize, uRes_; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int n = int(uRes_); float e = uSize/uRes_; float l = texelFetch(tH, ivec2((p.x+n-1)%n,p.y),0).x, r_ = texelFetch(tH, ivec2((p.x+1)%n,p.y),0).x, d = texelFetch(tH, ivec2(p.x,(p.y+n-1)%n),0).x, u = texelFetch(tH, ivec2(p.x,(p.y+1)%n),0).x, c = texelFetch(tH, p, 0).x; float k = floor(c/8.)*8.; o = vec4(k, (r_-l)/(2.*e), (u-d)/(2.*e), c-k); }' /* height split over two half-float channels: filters exactly, keeps mm precision, works on every phone */ }); p1.render(r, this.tex);
    const buf = new Float32Array(res * res * 4); r.readRenderTargetPixels(h0, 0, 0, res, res, buf); this.h = new Float32Array(res * res); for (let i = 0; i < res * res; i++) this.h[i] = buf[i * 4]; h0.dispose(); p0.dispose(); p1.dispose();
    this.sunTex = rt(512, 512, { ...o, type: THREE.HalfFloatType }); this.sunPass = new Pass('land-sun', { uniforms: { ...U }, frag: /* glsl */`uniform float uSize; void main(){ vec2 p = (vUV-.5)*uSize; vec2 d = normalize(uSunDir.xz+1e-5); float tl = max(uSunDir.y, .02)/max(length(uSunDir.xz), 1e-3); float best = -1e4, dist = 0.; float t = uSize/512.*.7; for (int i=0;i<72;i++){ float h = terrainH(p+d*t)-t*tl; if (h > best){ best = h; dist = t; } t *= 1.062; t += 1.5; } o = vec4(best, .6+dist*.022, 0, 0); }` });
    G.tHeight.value = this.tex.texture; G.tTerrainSun.value = this.sunTex.texture; G.uTerrain.value.set(this.size, 1 / this.size, 1, 0); this.lastSun = new THREE.Vector3(); this.build(spec);
  }
  build(spec) {
    const N = { low: 80, medium: 112, high: 160, ultra: 192 }[this.engine.quality.id] || 128, levels = 9, pos = [], idx = []; // nested square rings, spacing doubles each level; edges morph so there are no cracks
    for (let l = 0; l < levels; l++) { const b = pos.length / 3; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) pos.push(i - N / 2, l, j - N / 2); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { if (l > 0 && i >= N / 4 + 2 && i < N * 3 / 4 - 2 && j >= N / 4 + 2 && j < N * 3 / 4 - 2) continue; const a = b + j * (N + 1) + i, c = a + N + 1; ((i + j) & 1) ? idx.push(a, c, a + 1, a + 1, c, c + 1) : idx.push(a, c, c + 1, a, c + 1, a + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
    const s0 = spec.spacing || .5;
    const HB = /* glsl */`
      // bicubic B-spline-ish height so 4 m texels never show facets
      vec3 landS(vec2 xz){ float n = float(textureSize(tHeight, 0).x); vec2 p = (xz*uTerrain.y+.5)*n-.5, i = floor(p), f = p-i; vec2 w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = (4.-6.*f*f+3.*f*f*f)/6., w3 = f*f*f/6., w2 = 1.-w0-w1-w3; vec2 g0 = w0+w1, g1 = w2+w3, h0 = (i-.5+w1/g0)/n, h1 = (i+1.5+w3/g1)/n;
        vec3 a = landTap(vec2(h0.x,h0.y)), b = landTap(vec2(h1.x,h0.y)), c = landTap(vec2(h0.x,h1.y)), d = landTap(vec2(h1.x,h1.y)); return g0.y*(g0.x*a+g1.x*b)+g1.y*(g0.x*c+g1.x*d); }
      ${spec.detail || 'float landDetail(vec2 p, vec3 n, float dist){ return 0.; }'}`;
    this.surf = makeSurface({ name: 'terrain', uniforms: spec.uniforms || {}, varyings: 'float vDist', vertexPars: HB, fragmentPars: HB + (spec.surfacePars || ''), shadowSide: THREE.DoubleSide,
      vertex: /* glsl */`float l = position.y, sp = ${s0.toFixed(4)}*exp2(l); vec2 org = floor(uPlayer_c.xz/(sp*2.)+.5)*sp*2.; vec2 g = position.xz; vec2 xz = org + g*sp;
        float edge = max(abs(xz.x-uPlayer_c.x), abs(xz.y-uPlayer_c.z))/(sp*${(N / 2).toFixed(1)}); float mo = smoothstep(.72, .94, edge); vec2 odd = fract(g*.5)*2.; xz -= odd*sp*mo; // collapse odd verts onto the coarser grid
        // each vertex sees the land through a footprint as wide as its own cell, so far ridges stay lines, not saws; it doubles with the ring, so rings meet
        float fr = sp*.62*(1.+mo); vec2 r1 = vec2(fr, fr*.41), r2 = vec2(-r1.y, r1.x); vec3 t = .25*(landS(xz+r1)+landS(xz-r1)+landS(xz+r2)+landS(xz-r2)); float dist = distance(xz, uPlayer_c.xz); vDist = dist; N = normalize(vec3(-t.y, 1., -t.z)); P = vec3(xz.x, t.x + landDetail(xz, N, dist), xz.y); PP = P;`.replaceAll('uPlayer_c', 'uClip'),
      surface: `vec3 T_ = landS(vWP.xz); vec3 LN = normalize(vec3(-T_.y, 1., -T_.z)); s.N = LN; float slope = 1.-LN.y; float dist = distance(uCam, vWP); ${spec.surface || 's.albedo = mix(vec3(.12,.11,.10), vec3(.05), smoothstep(.2,.5,slope)); s.rough = .9;'}` });
    // clip centre = camera, but identical in every pass (shadow, mirror) so the mesh never differs
    this.uClip = { value: G.uCam.value.clone() }; for (const m of [this.surf.material, this.surf.shadowMaterial, this.surf.mirrorMaterial]) { m.uniforms.uClip = this.uClip; m.vertexShader = m.vertexShader.replace('uniform mat4 modelMatrix;', 'uniform mat4 modelMatrix; uniform vec3 uClip;'); }
    this.mesh = surfaceMesh(g, this.surf, { cull: false, name: 'terrain' }); this.engine.scene.add(this.mesh);
  }
  update(cam) { this.uClip.value.copy(cam); if (this.lastSun.distanceToSquared(G.uSunDir.value) > 1e-6) { this.sunPass.render(this.engine.renderer, this.sunTex); this.lastSun.copy(G.uSunDir.value); } }
  /** CPU height (matches the GPU to within a few cm) */
  heightAt(x, z) { const n = this.res, u = (x / this.size + .5) * n - .5, v = (z / this.size + .5) * n - .5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j; const w = f => { const a = 1 - f; return [a * a * a / 6, (4 - 6 * f * f + 3 * f * f * f) / 6, 0, f * f * f / 6]; }, a = w(fx), b = w(fz); a[2] = 1 - a[0] - a[1] - a[3]; b[2] = 1 - b[0] - b[1] - b[3]; let s = 0; for (let y = 0; y < 4; y++) for (let k = 0; k < 4; k++) s += a[k] * b[y] * this.h[(((j + y - 1) % n + n) % n) * n + ((i + k - 1) % n + n) % n]; return s; }
  normalAt(x, z, out = new THREE.Vector3(), e = 1) { return out.set(this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e, this.heightAt(x, z - e) - this.heightAt(x, z + e)).normalize(); }
  dispose() { this.engine.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.surf.dispose(); this.tex.dispose(); this.sunTex.dispose(); G.uTerrain.value.set(4096, 1 / 4096, 0, 0); G.tHeight.value = G.tTerrainSun.value = this.engine.white; }
}
