// The shortest way for something large that can only turn in wide curves: an arc, a straight line, an arc (L. E. Dubins, 1957).
const { sin, cos, atan2, sqrt, hypot, min, PI } = Math, TAU = PI * 2, turn = a => ((a % TAU) + TAU) % TAU;
/** from (x0, z0) swimming towards the angle a0 to (x1, z1) towards a1, never tighter than the radius r. → { len, trace(step, f(x, z)) } */
export function dubins(x0, z0, a0, x1, z1, a1, r) {
  const dx = x1 - x0, dz = z1 - z0, D = hypot(dx, dz) / r, th = atan2(dz, dx), a = turn(a0 - th), b = turn(a1 - th), sa = sin(a), ca = cos(a), sb = sin(b), cb = cos(b), c = cos(a - b); let best = null, k, q;
  const take = (first, last, t, p, u) => { const len = (t + p + u) * r; if (!best || len < best.len) best = { len, arcs: [[first, t], [0, p], [last, u]] }; };
  q = 2 + D * D - 2 * c + 2 * D * (sa - sb); if (q >= 0) { k = atan2(cb - ca, D + sa - sb); take(1, 1, turn(k - a), sqrt(q), turn(b - k)); }
  q = 2 + D * D - 2 * c + 2 * D * (sb - sa); if (q >= 0) { k = atan2(ca - cb, D - sa + sb); take(-1, -1, turn(a - k), sqrt(q), turn(k - b)); }
  q = -2 + D * D + 2 * c + 2 * D * (sa + sb); if (q >= 0) { const p = sqrt(q); k = atan2(-ca - cb, D + sa + sb) - atan2(-2, p); take(1, -1, turn(k - a), p, turn(k - b)); }
  q = -2 + D * D + 2 * c - 2 * D * (sa + sb); if (q >= 0) { const p = sqrt(q); k = atan2(ca + cb, D - sa - sb) - atan2(2, p); take(-1, 1, turn(a - k), p, turn(b - k)); }
  best.trace = (step, f) => { let x = x0, z = z0, h = a0; for (const [s, n] of best.arcs) for (let u = 0, l = n * r; u < l - 1e-6;) { const d = min(step, l - u); if (s) { const g = h + s * d / r; x += r * s * (sin(g) - sin(h)); z -= r * s * (cos(g) - cos(h)); h = g; } else { x += cos(h) * d; z += sin(h) * d; } u += d; f(x, z); } };
  return best;
}
