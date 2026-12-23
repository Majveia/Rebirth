// The sacred alphabet: 26 signs + a full stop on a 4 × 6 grid. Hung from a headline like Tibetan, square like Kufic, bent at 45° like
// a circuit, cut with a slanted nib like handstyle. One table feeds the shader (engraving, neon, at any size) and the geometry.
// Real words can be written with it: every inscription in the universe can be read by whoever cares to learn it.
import * as THREE from 'three';
import { Solid, contour2, area2, TAG } from './geo.js';
// 'xyXY' a stroke from (x,y) to (X,Y) · 'oxyr' a ring of radius r/2 · '*xy' a diamond (y = 6 is the headline)
const SIGNS = ['0646 3630 3303 0300', '0646 0600 0040 4043 4313', '0646 4640 4010 1013 *24', '0646 1610 1040 4044 4424', '0646 0600 0333 0040 *45', '0646 2620 2204 *40', '0646 0602 0220 2040 4044 4424', '0600 4640 0343 *26', '1636 2620 1030 o231', '0646 3631 3120 2001 *14', '0600 0246 1340', '0646 1612 1230 3040 *33', '0004 0426 2644 4440 *21', '0600 0644 4640 *11', '0646 o232 2220', '0646 0600 4643 4303 *31', '0646 o232 3340', '0646 0600 4643 4303 2340', '4606 0603 0343 4340 4000', '0646 2620 *11 *31', '0600 0040 4046 *23', '0603 0320 2043 4346', '0600 0022 2240 4046 *24', '0440 0044 0646 *25', '0624 4624 2420 1030', '0646 4600 0040 *23', '*22 *24'];
const parse = s => s.split(' ').map(t => { const n = [...t].map(Number); return t[0] === '*' ? { k: 2, a: [n[1], n[2]], b: [0, 0] } : t[0] === 'o' ? { k: 1, a: [n[1], n[2]], b: [n[3], 0] } : { k: 0, a: [n[0], n[1]], b: [n[2], n[3]] }; });
export const STROKES = SIGNS.map(parse);
export const signOf = ch => { const c = ch.toUpperCase().charCodeAt(0) - 65; return c >= 0 && c < 26 ? c : 26; };
const packed = STROKES.map(g => { const u = Array(8).fill(0xffff); g.forEach((s, i) => { u[i] = s.a[0] | s.a[1] << 3 | s.b[0] << 6 | s.b[1] << 9 | s.k << 12; }); return `uvec4(${[0, 2, 4, 6].map(i => ((u[i] | u[i + 1] << 16) >>> 0) + 'u').join(',')})`; });
export const GLYPH_GLSL = /* glsl */`
const uvec4 SIGN[27] = uvec4[27](${packed.join(',')});
// signed distance in grid units to sign id. p.x 0..4, p.y 0..6, w = half stroke width (~.36). uprights are heavier, ends are cut on the slant
float glyph(vec2 p, int id, float w){ uvec4 g = SIGN[clamp(id, 0, 26)]; float d = 9.; for (int i = 0; i < 6; i++){ uint c = i < 2 ? g.x : i < 4 ? g.y : g.z; c = (i & 1) == 1 ? c>>16u : c & 0xFFFFu; if (c == 0xFFFFu) break; vec2 a = vec2(c & 7u, (c>>3u) & 7u), b = vec2((c>>6u) & 7u, (c>>9u) & 7u); uint k = c>>12u; vec2 q = p-a;
    if (k == 0u){ vec2 e = b-a; float L = length(e); e /= L; float s = e.x*q.y-e.y*q.x, h = w*(.62+.5*abs(e.y)); d = min(d, max(abs(s)-h, abs(dot(q, e)-L*.5+s*.4)-L*.5-w*.8)); } else if (k == 1u) d = min(d, abs(length(q)-b.x*.5)-w*.8); else d = min(d, (abs(q.x)+abs(q.y))*.7071-w*1.55); } return d; }
`;
/** const text for shaders: int NAMEAt(int i) → sign id of letter i (wraps) */
export const textGLSL = (name, text) => { const c = [...text].map(signOf), n = Math.ceil(c.length / 6), u = Array.from({ length: n }, (_, i) => c.slice(i * 6, i * 6 + 6).reduce((s, x, k) => s + x * 2 ** (5 * k), 0) + 'u'); return `const uint ${name}[${n}] = uint[${n}](${u.join(',')});\nint ${name}At(int i){ i = ((i % ${c.length}) + ${c.length}) % ${c.length}; return int((${name}[i/6] >> uint(5*(i%6))) & 31u); }\n`; };
/** the same distance on the CPU */
export function glyphSDF(id, x, y, w = .36) { let d = 9; for (const { k, a, b } of STROKES[id]) { const qx = x - a[0], qy = y - a[1]; if (k === 0) { let ex = b[0] - a[0], ey = b[1] - a[1]; const L = Math.hypot(ex, ey); ex /= L; ey /= L; const s = ex * qy - ey * qx, h = w * (.62 + .5 * Math.abs(ey)); d = Math.min(d, Math.max(Math.abs(s) - h, Math.abs(qx * ex + qy * ey - L / 2 + s * .4) - L / 2 - w * .8)); } else if (k === 1) d = Math.min(d, Math.abs(Math.hypot(qx, qy) - b[0] / 2) - w * .8); else d = Math.min(d, (Math.abs(qx) + Math.abs(qy)) * .7071 - w * 1.55); } return d; }
/** a sign as a raised, bevelled solid: `h` metres tall, centred on x, standing on y = 0, facing +z */
export function glyphSolid(id, { h = 6, depth = .5, bevel = .08, w = .36, tag = TAG.INLAY, z = 0 } = {}) { const s = h / 6, L = contour2((x, y) => glyphSDF(id, x, y, w), [-.9, -.9, 4.9, 6.9], 120, .006).map(p => p.map(([x, y]) => [(x - 2) * s, y * s])), S = new Solid(tag); for (const o of L.filter(p => area2(p) > 0)) S.plate(o, L.filter(p => area2(p) < 0 && inside(o, p)), z, z + depth, { bevel, face: tag, wall: tag, noBack: true }); return S; }
const inside = (o, p) => { let c = false; const [x, y] = p[0]; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i][1] > y) !== (o[j][1] > y) && x < (o[j][0] - o[i][0]) * (y - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) c = !c; return c; };
/** polyline centre lines of a sign, for neon tubes: [[ [x,y], [x,y] ], …] in grid units */
export const glyphLines = id => STROKES[id].flatMap(({ k, a, b }) => k === 0 ? [[a, b]] : k === 1 ? [Array.from({ length: 17 }, (_, i) => [a[0] + b[0] / 2 * Math.cos(i / 16 * Math.PI * 2), a[1] + b[0] / 2 * Math.sin(i / 16 * Math.PI * 2)])] : []);
void THREE;
