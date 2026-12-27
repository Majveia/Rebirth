// Small solid-modelling helpers shared by the realms.
import * as THREE from 'three';
/** surface of revolution from [[radius, y], …]; smooth where the profile is smooth, sharp where it turns */
export function lathe(points, seg, hard = .5) { // smooth where the profile is smooth, sharp where it turns
  const pos = [], nor = [], uv = [], idx = [], P = []; for (let i = 0; i < points.length - 1; i++) { const a = points[i], b = points[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; P.push({ a, b, n: [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], l }); }
  let s = 0; for (let i = 0; i < P.length; i++) { const { a, b, n, l } = P[i], mix = o => { if (!o) return n; const c = o.n[0] * n[0] + o.n[1] * n[1]; if (c < hard) return n; const x = o.n[0] * l + n[0] * o.l, y = o.n[1] * l + n[1] * o.l, h = Math.hypot(x, y) || 1; return [x / h, y / h]; }, na = mix(P[i - 1]), nb = mix(P[i + 1]); const base = pos.length / 3; for (const [p, m, v] of [[a, na, s], [b, nb, s + l]]) for (let j = 0; j <= seg; j++) { const t = j / seg * Math.PI * 2, c = Math.cos(t), d = Math.sin(t); pos.push(p[0] * c, p[1], p[0] * d); nor.push(m[0] * c, m[1], m[0] * d); uv.push(j / seg, v); } for (let j = 0; j < seg; j++) { const q = base + j, r = q + seg + 1; idx.push(q, r, q + 1, q + 1, r, r + 1); } s += l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** a bevelled band (ring with a rectangular section): R middle radius, w half width along the axis (z), t half thickness, e bevel */
export function band(R, w, t, seg = 256, e = Math.min(w, t) * .22) {
  const S = [[-t, -w + e], [-t, w - e], [-t + e, w], [t - e, w], [t, w - e], [t, -w + e], [t - e, -w], [-t + e, -w]], pos = [], nor = [], uv = [], idx = [];
  for (let k = 0; k < 8; k++) { const a = S[k], b = S[(k + 1) % 8], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l, base = pos.length / 3; for (let i = 0; i <= seg; i++) { const q = i / seg * Math.PI * 2, c = Math.cos(q), s = Math.sin(q); for (const p of [a, b]) { pos.push((R + p[0]) * c, (R + p[0]) * s, p[1]); nor.push(nx * c, nx * s, ny); uv.push(q, k); } } for (let i = 0; i < seg; i++) { const q = base + i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
/** GLSL: relief from any height you can compute in the pixel (metres), without tangents */
export const BUMP = 'vec3 bumpN(vec3 N, vec3 p, float h){ vec3 dx = dFdx(p), dy = dFdy(p); float hx = dFdx(h), hy = dFdy(h); vec3 a = cross(dy, N), b = cross(N, dx); float d = dot(dx, a); vec3 r = abs(d)*N-sign(d)*(hx*a+hy*b); float l = dot(r, r); return l > 1e-24 && l < 1e24 ? r/sqrt(l) : N; }';
/** GLSL: gold lines that stay honest at any distance: e = metres to the line, w = half width in metres, px = metres per pixel */
export const SEAM = /* glsl */`float lineAA(float e, float w, float px){ float W = max(w, px*.6); return smoothstep(W+px*.5, max(0., W-px*.5), e)*saturate(w/W); }
  float seam(vec3 q, vec3 n, float size, float w, float few, float px){ vec3 a = abs(n); vec2 p = a.y > max(a.x, a.z) ? q.xz : a.x > a.z ? q.zy : q.xy; p = p/size+.13*vec2(gnoise(q.xz*(1.9/size)+q.y*(1.1/size)), gnoise(q.zy*(1.9/size)+9.))+.03*vec2(gnoise(p*(9./size)), gnoise(p.yx*(9./size)+4.));
    float k = smoothstep(few, few+.16, fbm(q*(.75/size)+7., 3)+.5); return k <= 0. ? 0. : lineAA(voroEdge(p).x*size, w*k, px); }`;
