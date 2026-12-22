// The porcelain: loads the sculpture (tools/sculpt/pilgrim.mjs), bends it with dual quaternions, breaks it into shards and mends it with gold.
import * as THREE from 'three';
import { makeSurface, surfaceMesh } from '../core/surface.js';
import { NEAREST } from '../core/fsq.js';
import { NB, HEART, unit } from './skeleton.js';
import { clamp, mix, ss, add, qaxis } from './anim.js';

/** uniforms shared by everything the Pilgrim is made of. uHalo: position + strength of the light behind the head. uGlow: gold · seam of the mask · how far the gold has run · energy */
export const hero = { uOrg: { value: new THREE.Vector3() }, uOrgPrev: { value: new THREE.Vector3() }, uHalo: { value: new THREE.Vector4() }, uGlow: { value: new THREE.Vector4(1, 1, 1, 1) } };
export const dataTex = (w, h) => { const t = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType); Object.assign(t, NEAREST, { generateMipmaps: false }); t.needsUpdate = true; return t; };
export const VPARS = /* glsl */`uniform vec3 uOrg, uOrgPrev;
vec3 qr(vec4 q, vec3 v){ vec3 t = 2.*cross(q.xyz, v); return v + q.w*t + cross(q.xyz, t); }
`;
export const HERO = /* glsl */`
uniform vec4 uHalo, uGlow;
const vec3 GOLD = vec3(1., .70, .31), FIRE = vec3(1., .53, .16), LIGHT = vec3(1., .80, .50);
float pxAt(vec3 p){ return max(distance(uCam, p), .05)*uProjInfo.y*2.*uRes.w; } // one pixel in metres
// gold laid over a surface by coverage g. no dithering: thin lines fade instead of breaking up
void gild(inout Surface s, float g, vec3 N, float rough){ if (g < .004) return; if (g > .5){ s.model = M_LIT; s.N = N; } s.albedo = mix(s.albedo, GOLD, g); s.metal = g; s.rough = mix(s.rough, rough, g); }
float hairline(float d, float hw, float a){ float w = max(hw, a*.55); return (1.-smoothstep(w-a*.45, w+a*.55, d))*min(1., hw/(a*.32)); }
vec3 rimLight(vec3 P, vec3 N, vec3 V, float gl, float halo, float star){ vec3 L = uHalo.xyz-P; float d2 = dot(L, L); L *= inversesqrt(d2+1e-6); float nl = dot(N, L), e = 1.-saturate(dot(N, V)), f = pow5(e);
  return halo*vec3(1., .64, .30)*uHalo.w*(saturate(nl*.7+.3)*(.010+f*.42) + pow(saturate(dot(N, normalize(L+V))), gl)*saturate(nl*3.)*.30)/(.22+d2*4.5) + star*vec3(.42, .60, 1.)*pow(e, mix(5., 2.3, saturate(pxAt(P)/.008)))*saturate(.55+.45*N.y)*.36/(1.+26.*lum(textureLod(tEnv, vec3(0., .35, -1.), 6.).rgb*uAmbient)); } // the second term: starlight, only where the world is dark, a pixel wide at any distance
`;
const SKIN = /* glsl */`${VPARS}
uniform highp sampler2D tBones, tShards; uniform float uApart;
void skin(int row, vec3 b, out vec3 p, out vec4 r){ vec4 d = vec4(0), r0 = texelFetch(tBones, ivec2(int(aBI.x+.5)*2, row), 0); r = vec4(0);
  for (int k = 0; k < 4; k++){ float w = aBW[k]; if (w < .002) continue; ivec2 c = ivec2(int(aBI[k]+.5)*2, row); vec4 q = texelFetch(tBones, c, 0); if (dot(q, r0) < 0.) w = -w; r += q*w; d += texelFetch(tBones, c+ivec2(1, 0), 0)*w; }
  float l = 1./length(r); r *= l; d *= l; p = qr(r, b) + 2.*(r.w*d.xyz - d.w*r.xyz + cross(r.xyz, d.xyz)); }
void shard(int row, inout vec3 p, inout vec3 n){ ivec2 c = ivec2(0, int(aMisc.x+.5)+row*256); vec4 q = texelFetch(tShards, c, 0), v = texelFetch(tShards, c+ivec2(1, 0), 0), o = texelFetch(tShards, c+ivec2(2, 0), 0); p = v.xyz + qr(q, (p-v.xyz)*v.w) + o.xyz; n = qr(q, n); vHeat = o.w; }
`;
const VERT = /* glsl */`
  vec3 b = position+vec3(0., .93, 0.), p, pp; vec4 r, r1; vHeat = 0.; skin(0, b, p, r); skin(1, b, pp, r1); N = qr(r, normal);
  if (uApart > .5){ vec3 n1 = N; shard(1, pp, n1); shard(0, p, N); }
  P = uOrg+p; PP = uOrgPrev+pp; vB = b; vL = vec3(aLine, aNor.w); vM = aMisc.yzw/255.;
#if defined(LO) && !defined(SHADOW_PASS)
  if (uMirrorPass < .5) P = vec3(0); // the light copy only lives in shadows and mirrors
#endif
`;
const FRAG = /* glsl */`
  float px = pxAt(vWP); vec3 p = vB; bool wall = vM.z > .9;
  float d = vL.x*.05, hw = vL.y*.01, big = step(.00112, hw), fill = smoothstep(0., .06, uGlow.z*1.1-vM.y);
  float w = max(hw*mix(.25, 1., fill), px*.52*big), g = hw < 1e-5 || fill < .01 ? 0. : (1.-smoothstep(w-px*.35, w+px*.5, d))*mix(saturate(hw/(px*.55)), 1., big);
  g *= 1.-.55*saturate((px-.0030)/.0045); // from afar only the spine is left
  float keel = step(.012, p.z)*step(1.555, p.y)*(1.-smoothstep(max(.0012, px*.5)-px*.35, max(.0012, px*.5)+px*.5, abs(p.x)))*fill; if (keel > g){ g = keel; d = abs(p.x); w = .0012; }
  vec3 q1 = dFdx(vWP), q2 = dFdy(vWP), r1 = cross(q2, s.N), r2 = cross(s.N, q1); float dt = dot(q1, r1); vec3 up = (dFdx(d)*r1+dFdy(d)*r2)*sign(dt)/max(abs(dt), 1e-12);
  // black glaze over a breath of blue, with gold dust deep in it
  float n1 = vnoise(p*9.+3.), n2 = vnoise(p*36.);
  s.albedo = mix(vec3(.0095, .0100, .0128), vec3(.010, .015, .032), smoothstep(.5, .9, n1)); s.rough = .15+.05*n2; s.model = M_CLEARCOAT; s.param = .20; s.param2 = -.168+.036*smoothstep(.45, .85, n1); /* −.176 = no film at all: black stays black */ s.ao = vL.z;
  float fine = saturate(1.5-px/.0007); if (fine > 0. && !wall){ vec3 c = p*640., h = hash33(c); s.albedo += vec3(.34, .22, .09)*step(.986, h.x)*(1.-smoothstep(.16, .40, length(fract(c)-.5)))*fine*(.35+.65*h.y); }
  if (wall){ s.albedo = vec3(.040, .032, .029); s.rough = .85; s.model = M_LIT; }
  s.emissive += rimLight(vWP, s.N, V, 60., 1., 1.9);
  // kintsugi: light travels out from the heart
  float pu = exp(-sq((vM.y*1.6-fract(uTime*.21)*3.6)*3.)), front = exp(-sq((uGlow.z*1.1-vM.y)/.045))*step(uGlow.z, .995);
  gild(s, g, normalize(s.N + up*.95*saturate(d/w)*saturate(1.6-px/.0012)), .24); s.emissive += (FIRE*uGlow.x*(.34+1.7*pu+1.2*max(uGlow.y-1., 0.)) + LIGHT*front*7.)*g;
  // the mask has no eyes, only a door
  float ys = (p.y-1.7262)/.0660, op = uGlow.y, on = step(p.z, -.035)*step(abs(ys), 1.)*step(.001, op), sw = (.00065+.00085*op)*sqrt(max(1.-ys*ys, 0.))*min(op*3., 1.), sl = on*(1.-smoothstep(sw-px*.3, max(sw, px*.5*min(op, 1.))+px*.5, abs(p.x)));
  s.emissive += LIGHT*op*(sl*7. + on*exp(-abs(p.x)/(.0030+.003*op))*.20*saturate(1.-ys*ys)); if (sl > .5) s.model = M_UNLIT;
  // fresh breaks are still hot
  s.emissive += (FIRE*exp(-vM.x*5.)*.9 + LIGHT*exp(-vM.x*17.)*3.6)*vHeat*(wall ? .5 : 1.);
`;
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class Body {
  constructor() {
    this.group = new THREE.Group(); this.bones = dataTex(NB * 2, 2); this.pieces = dataTex(3, 512); this.cur = new Float32Array(256 * 12); this.fresh = true; this.apart = false;
    const u = this.u = { ...hero, tBones: { value: this.bones }, tShards: { value: this.pieces }, uApart: { value: 0 } }, mk = lo => makeSurface({ name: lo ? 'porcelain-light' : 'porcelain', defines: lo ? { LO: 1 } : {}, doubleSided: true, attributes: 'in vec4 aNor, aBI, aBW, aMisc; in vec2 aLine;', varyings: 'vec3 vB; vec3 vL; vec3 vM; float vHeat', uniforms: u, vertexPars: SKIN, vertex: VERT, fragmentPars: HERO, surface: FRAG, shadow: lo, mirror: lo });
    this.hi = mk(false); this.lo = mk(true); this.ready = fetch(new URL('mesh/pilgrim.bin', document.baseURI)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => this.build(b)).catch(e => console.warn('The Pilgrim has no body:', e.message));
  }
  build(b) {
    const n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, arr = (T, at, c) => new T(b.slice(o + at, o + at + c * T.BYTES_PER_ELEMENT));
    const mesh = (h, surf, opt) => { const g = new THREE.BufferGeometry(), nor = new THREE.BufferAttribute(arr(Int16Array, h.nor, h.n * 4), 4, true), at = (k, T, src, c, norm) => g.setAttribute(k, new THREE.BufferAttribute(arr(T, src, h.n * c), c, norm)); at('position', Int16Array, h.pos, 4, true); g.setAttribute('normal', nor); g.setAttribute('aNor', nor); at('aBI', Uint8Array, h.bi, 4, false); at('aBW', Uint8Array, h.bw, 4, true); at('aLine', Uint16Array, h.line, 2, true); at('aMisc', Uint8Array, h.misc, 4, false); g.setIndex(new THREE.BufferAttribute(arr(h.wide ? Uint32Array : Uint16Array, h.index, h.tris * 3), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3); const m = surfaceMesh(g, surf, { cull: false, ...opt }); this.group.add(m); return m; };
    this.skin = mesh(head.hi, this.hi, { shadow: false, mirror: false, name: 'pilgrim' }); mesh(head.lo, this.lo, { name: 'pilgrim-light' }); this.walls = mesh(head.walls, this.hi, { shadow: false, mirror: false, name: 'pilgrim-breaks' }); this.walls.visible = this.apart;
    this.shards = head.shards.map(([x, y, z, bone, size], i) => { const c = [x, y, z], r = [1, 2, 3, 4, 5, 6].map(k => hash(i * 7.3 + k)); return { c, bone, size, r, axis: unit([r[0] - .5, r[1] - .5, r[2] - .5]), order: clamp(Math.hypot(x - HEART[0], y - HEART[1], z - HEART[2]) / 1.35) }; });
  }
  /** k: 0 nothing … .34 shards hang in the shape of a person … 1 whole. broken: 0 whole … 1 gone */
  scatter(k, broken, t, dancer) {
    const apart = this.apart = k < .76 || broken > 0; this.u.uApart.value = apart ? 1 : 0; if (!this.shards) return; this.walls.visible = apart; this.hi.material.side = apart ? THREE.DoubleSide : THREE.FrontSide; if (!apart) return;
    const ka = clamp(k / .34), kb = (k - .34) / .34, a = this.cur, mid = dancer.P[2];
    this.shards.forEach((s, i) => {
      const { r, c } = s, piv = dancer.at(s.bone, s.c), w = clamp(ka * 1.5 - r[2] * .5), e1 = w * w * w * (w * (w * 6 - 15) + 10), x = kb * 1.5 - s.order * .5, tt = clamp(x), e2 = tt * tt * (2.1 * tt - 1.1), open = 1 - e2;
      const out = unit([(piv[0] - mid[0]) * 2.2 + (r[0] - .5) * .5, (c[1] - 1.05) * .30 + (r[1] - .5) * .35, (piv[2] - mid[2]) * 2.6 + (r[3] - .5) * .5]), amp = .030 + .062 * r[4], hang = [out[0] * amp, out[1] * amp + (c[1] - .95) * .070 + .010 * Math.sin(t * 1.1 + r[5] * 40), out[2] * amp];
      const g = (r[3] * 2 + (1 - e1) * .75) * Math.PI, far = 1.1 + 2.3 * r[4], from = [Math.cos(g) * far, -c[1] - .12 + r[1] * .25, Math.sin(g) * far], b = broken * (1 + .4 * broken), o = [0, 1, 2].map(q => mix(from[q], hang[q], e1) * open + out[q] * b * (.5 + 1.7 * r[4]) + (q === 1 ? broken * (.7 * r[5] - .9 * broken * broken) : 0));
      const spin = open * ((r[5] - .5) * 1.15 + (1 - e1) * 7 * (r[0] - .5) + .10 * Math.sin(t * .7 + r[1] * 30)) + broken * 7 * (r[2] - .5), q = qaxis(s.axis, spin), j = i * 12, heat = broken > 0 ? 1.6 * (1 - ss(0, .8, broken)) : x < 1 ? e1 * (.15 + .07 * Math.sin(t * 1.9 + r[0] * 30)) + 1.3 * ss(.45, 1, tt) : 2.1 * Math.exp(-(x - 1) * 10);
      a.set(q, j); a[j + 4] = piv[0]; a[j + 5] = piv[1]; a[j + 6] = piv[2]; a[j + 7] = ss(0, .45, w) * (1 - ss(.65, 1, broken)); a[j + 8] = o[0]; a[j + 9] = o[1]; a[j + 10] = o[2]; a[j + 11] = heat;
    });
  }
  /** just before a frame is drawn: what was shown last becomes "previous" */
  present(dancer) {
    const put = (t, src, n) => { const d = t.image.data; d.copyWithin(n, 0, n); d.set(src, 0); if (this.fresh) d.copyWithin(n, 0, n); t.needsUpdate = true; }; put(this.bones, dancer.dq, NB * 8); if (this.apart) put(this.pieces, this.cur, 256 * 12); this.fresh = false;
  }
}
