// Small goldsmith's parts shared by the crown, the halo and the armillary rings.
import { Solid, TAG } from '../../src/kit/geo.js';
const { PI, sin, cos, max } = Math;
/** a star pointer: a blade with a waist and a small ring under the flame, 4 sided. grows along +y from 0 to 1 × h */
export const pointer = (h, w, n = 4) => new Solid(TAG.TOOTH).lathe([[.0005, 0], [.52 * w, .0], [.40 * w, .05 * h], [.62 * w, .13 * h], [.30 * w, .24 * h], [.30 * w, .27 * h], [.50 * w, .33 * h], [.38 * w, .52 * h], [.0005, h]], n, { a0: PI / 4, a1: PI / 4 + 2 * PI });
export const pearl = (r, n) => new Solid(TAG.RAIL).lathe(Array.from({ length: max(4, n / 2 | 0) + 1 }, (_, i, a) => { const t = PI * (i / max(4, n / 2 | 0) - .5); return [max(.0005, r * cos(t)), r * sin(t)]; }), n);
