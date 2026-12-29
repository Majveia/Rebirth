// VESPER's plan: one avenue, a grid of streets, what stands on every lot and what hangs on every wall.
// Pure numbers. Geometry, the light bake, the ground you walk on and the shaders all read this one plan.
export const SIZE = 2048, P = 64, CORE = 470, DROWN = 690;                      // metres: torus, street to street, where the streets begin to sink, where they are gone
export const WAY = { x: k => k === 0 ? [8, 14] : Math.abs(k) === 2 ? [7, 9] : [4, 6], z: k => k === 1 ? [6, 10] : [4, 6] }; // half width of the roadway, half width of the street
export const NAVE = { x: 0, front: -262, back: -520, half: 18, aisle: 38, eye: -424 }, PLAZA = { x: 70, z0: -262, z1: -186 };
export const STATION = { x: 94.5, z: 30, hx: 24.5, hz: 24, y: -3.4 }, GARDEN = { x: -94.5, z: 30, hx: 24, hz: 23.5, y: 58 }, ARCADE = { z: 224, hw: 5, x0: -14, x1: -44, court: [-51, 224, 9] };
export const GATES = [330, 124, 40, -62, -178];                                   // torii over the avenue
export const HUES = [[1, .07, .42], [.04, .62, 1], [.36, .09, 1], [.10, 1, .42], [1, .50, .10], [1, .16, .05], [1, .76, .46]]; // magenta, cyan, ultraviolet, laser green, gold, vermilion, warm white
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- the ground, once for the CPU, once for the GPU
const wrap = v => v - SIZE * Math.round(v / SIZE);
/** distance to the kerb: negative on the roadway; and whether the roadway here is a canal */
export function road(x, z) {
  const kx = Math.round(x / P), kz = Math.round(z / P), a = Math.abs(x - kx * P) - WAY.x(kx)[0], b = Math.abs(z - kz * P) - WAY.z(kz)[0], r = 3; let d = a > 0 && b > 0 ? (a < r && b < r ? r - Math.hypot(r - a, r - b) : Math.min(a, b)) : Math.min(a, b);
  const canal = Math.abs(kx) === 2 && a < 0 && b > 1.5; if (Math.abs(x) < PLAZA.x && z < PLAZA.z1 && z > NAVE.back - 20) d = Math.max(d, Math.min(PLAZA.x - Math.abs(x), PLAZA.z1 - z, z - NAVE.back + 20)); return [d, canal];
}
/** exact height of the paving (the height map only knows it to a metre) */
export function street(x, z) {
  x = wrap(x); z = wrap(z); const [d, canal] = road(x, z), r = Math.hypot(x, z + 70), sink = 3.4 * sst(CORE, DROWN, r); let h = d < 0 ? (canal ? -2.6 : .045 + .035 * sst(0, -3.5, d) - .05 * sst(-.9, -.1, d)) : .045 + .16 * sst(0, .25, d);
  if (Math.abs(x - STATION.x) < STATION.hx && Math.abs(z - STATION.z) < STATION.hz) h = STATION.y;
  if (Math.abs(x) < NAVE.half - 4 && z < NAVE.front - 14 && z > NAVE.back + 30) h = -.35;
  return h - sink;
}
const f = v => v < 0 ? `(${(+v).toFixed(3)})` : (+v).toFixed(3);
export const PLAN_GLSL = /* glsl */`
  vec2 wayX(float k){ return k == 0. ? vec2(8., 14.) : abs(k) == 2. ? vec2(7., 9.) : vec2(4., 6.); } vec2 wayZ(float k){ return k == 1. ? vec2(6., 10.) : vec2(4., 6.); }
  vec2 cwrap(vec2 p){ return p-${f(SIZE)}*floor(p/${f(SIZE)}+.5); }
  // x: metres to the kerb, negative on the roadway · y: canal · z: metres to the building line, negative inside a street · w: 1 plaza and nave
  vec4 road(vec2 p){ vec2 k = floor(p/${f(P)}+.5), a = abs(p-k*${f(P)}), wx = wayX(k.x), wz = wayZ(k.y); float A = a.x-wx.x, B = a.y-wz.x, r = 3.; float d = A > 0. && B > 0. ? (A < r && B < r ? r-length(vec2(r-A, r-B)) : min(A, B)) : min(A, B); float ca = abs(k.x) == 2. && A < 0. && B > 1.5 ? 1. : 0., w = 0.;
    float q = min(min(${f(PLAZA.x)}-abs(p.x), ${f(PLAZA.z1)}-p.y), p.y-(${f(NAVE.back - 20)})); if (q > 0.){ d = max(d, q); w = 1.; } return vec4(d, ca, min(a.x-wx.y, a.y-wz.y), w); }
  float streetH(vec2 p){ p = cwrap(p); vec4 R = road(p); float d = R.x, sink = 3.4*smoothstep(${f(CORE)}, ${f(DROWN)}, length(p-vec2(0.,-70.))); float h = d < 0. ? (R.y > .5 ? -2.6 : .045+.035*smoothstep(0., -3.5, d)-.05*smoothstep(-.9, -.1, d)) : .045+.16*smoothstep(0., .25, d);
    if (abs(p.x-${f(STATION.x)}) < ${f(STATION.hx)} && abs(p.y-${f(STATION.z)}) < ${f(STATION.hz)}) h = ${f(STATION.y)}; if (abs(p.x) < ${f(NAVE.half - 4)} && p.y < ${f(NAVE.front - 14)} && p.y > ${f(NAVE.back + 30)}) h = -.35; return h-sink; }
`;

// ---------------------------------------------------------------- the city
// styles of wall: 0 lancets (cathedral) · 1 tenement · 2 fins and glass · 3 deep concrete coffers · 4 plain · 5 podium with shutters and arches · 6 roof garden glass
export function makePlan(seed = 7) {
  const boxes = [], spires = [], signs = [], stairs = [], lamps = [], wires = [], vents = [], R = rng(seed), blocks = [];
  // a box: centre x, z, bottom y, size w h d, style, seed, tower base y and height (so a wall knows where it is), hue, block
  let B = 0; const box = (x, y, z, w, h, d, style, sd, hue = 0, main = 0) => boxes.push({ x, y, z, w, h, d, style, sd, hue, main, b: B });
  const skyloop = (x, z) => { const ax = Math.abs(x), near = ax > 20 && ax < 100 && (Math.abs(z - 192) < 46 || Math.abs(z + 192) < 46); return near; }; // the skyway cuts these corners
  function tower(x0, z0, x1, z1, h, style, o = {}) {
    const sd = R(), hue = o.hue ?? Math.floor(R() * 5), w = x1 - x0, d = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, ph = o.drowned ? 0 : 5.2 + Math.floor(R() * 3) * .9; let y = 0, W = w, D = d, X = x, Z = z;
    if (ph) { box(x, -1, z, w, ph + 1, d, 5, sd, hue, 1); box(x, ph, z, w + .9, .55, d + .9, 4, sd, hue); y = ph + .55; W -= 1.2; D -= 1.2; } else { y = -6; }
    const tiers = h < 34 ? 1 : h < 80 ? 1 + Math.floor(R() * 2) : 2 + Math.floor(R() * 3), top = h, cath = style === 0; let left = top - y;
    for (let i = 0; i < tiers; i++) {
      const last = i === tiers - 1, th = last ? left : left * (.42 + .2 * R()); box(X, y, Z, W, th, D, style, sd + i * .013, hue, 1);
      if (cath || style === 3 && W > 14) { const p = cath ? 1.7 : 2.2, q = cath ? .75 : .5; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { box(X + sx * (W / 2 - p / 2 + q), y, Z + sz * (D / 2 - p / 2 + q), p, th + (cath ? 2.6 : .8), p, 4, sd, hue); if (cath) spires.push({ x: X + sx * (W / 2 - p / 2 + q), y: y + th + 2.6, z: Z + sz * (D / 2 - p / 2 + q), w: p * .92, h: 7 + 6 * R(), kind: 0, sd, hue, b: B }); } }
      if (cath && W > 12) for (const s of [-1, 1]) { box(X + s * (W / 2 + .35), y, Z, .8, th + .4, 1.5, 4, sd, hue); box(X, y, Z + s * (D / 2 + .35), 1.5, th + .4, .8, 4, sd, hue); }
      y += th; left -= th; box(X, y - .1, Z, W + (cath ? 1.9 : 1.1), cath ? 1.15 : .8, D + (cath ? 1.9 : 1.1), 4, sd, hue); y += cath ? 1.05 : .7; left -= .7;
      if (!last) { const s = 1.6 + 2.6 * R(), ox = (R() - .5) * s, oz = (R() - .5) * s; W = Math.max(7, W - 2 * s); D = Math.max(7, D - 2 * s); X += ox; Z += oz; }
    }
    // the crown
    if (cath) { spires.push({ x: X, y: y - .2, z: Z, w: Math.min(W, D) * .82, h: Math.min(W, D) * (1.5 + 1.3 * R()), kind: 1, sd, hue, b: B }); }
    else if (style === 1) { const n = 1 + Math.floor(R() * 2); for (let i = 0; i < n; i++) spires.push({ x: X + (R() - .5) * (W - 5), y, z: Z + (R() - .5) * (D - 5), w: 3 + R(), h: 6.4 + 2 * R(), kind: 2, sd: R(), hue, b: B }); for (let i = 0; i < 4; i++) box(X + (R() - .5) * (W - 3), y - .2, Z + (R() - .5) * (D - 3), 1.2 + 2 * R(), 1 + 1.6 * R(), 1.2 + 2 * R(), 4, R(), hue); }
    else { const s = .35 + .3 * R(); box(X, y - .2, Z, W * s, 4 + 5 * R(), D * s, style === 2 ? 2 : 4, sd, hue); }
    if (h > 90 && !cath) spires.push({ x: X, y: y + 3, z: Z, w: .5, h: 18 + 26 * R(), kind: 3, sd, hue, b: B }); // a mast with a lamp that breathes
    blocks[B].top = Math.max(blocks[B].top, y + 12); return { x0, z0, x1, z1, h, ph, sd, hue, style, top: y, X, Z, W, D };
  }
  // what hangs on a wall that faces a street. n: outward normal, (cx, cz) middle of the wall at the building line, L its length
  function dress(t, nx, nz, big) {
    const L = nx ? t.z1 - t.z0 : t.x1 - t.x0, cx = nx > 0 ? t.x1 : nx < 0 ? t.x0 : (t.x0 + t.x1) / 2, cz = nz > 0 ? t.z1 : nz < 0 ? t.z0 : (t.z0 + t.z1) / 2, at = (u, out, y) => [cx + nx * out + nz * u, y, cz + nz * out - nx * u]; const wall = nx ? (nx > 0 ? 1 : 3) : (nz > 0 ? 0 : 2); // yaw/90°: sign faces +z when 0
    const top = Math.min(t.h - 3, big ? 58 : 30); if (top < 12) return; const n = big ? 2 + Math.floor(R() * 3) : R() < .72 ? 1 + Math.floor(R() * 1.6) : 0; const hue = () => R() < .55 ? t.hue : Math.floor(R() * 6);
    for (let i = 0; i < n; i++) { // blades stand out from the wall and are read along the street
      const w = big ? 1.5 + 1.5 * R() : 1.1 + .7 * R(), h = Math.min(top - 8, w * (3.4 + 3.2 * R())), y = t.ph + 2.2 + (top - t.ph - 3 - h) * Math.pow(R(), 1.5) + h / 2, u = (i + .5 + (R() - .5) * .5) / n * L - L / 2; const p = at(u, .55 + w / 2, y); signs.push({ x: p[0], y: p[1], z: p[2], w, h, yaw: (wall + 1) % 4, kind: 0, hue: hue(), word: Math.floor(R() * 24), sd: R(), big, b: B });
    }
    if (R() < (big ? .9 : .45)) { const w = Math.min(L - 3, 4 + 7 * R()), h = 1.1 + .9 * R(), p = at((R() - .5) * (L - w - 2), .42, t.ph - .9 + .6 * R()); signs.push({ x: p[0], y: p[1], z: p[2], w, h, yaw: wall, kind: 1, hue: hue(), word: Math.floor(R() * 24), sd: R(), big, b: B }); }
    if (big && R() < .55 && L > 15 && t.h > 44) { const w = Math.min(L * .62, 8 + 5 * R()), h = w * (1.1 + .7 * R()), p = at((R() - .5) * (L - w - 3), .5, t.ph + 9 + h / 2 + (Math.min(t.h, 70) - 14 - h) * R() * .6); signs.push({ x: p[0], y: p[1], z: p[2], w, h, yaw: wall, kind: 2, hue: hue(), word: Math.floor(R() * 24), sd: R(), big, b: B }); }
    if (R() < (big ? .4 : .15)) { const w = 2.6 + 2.8 * R(), p = at((R() - .5) * (L - w - 2), .5, t.ph + 4 + w + 14 * R()); signs.push({ x: p[0], y: p[1], z: p[2], w, h: w, yaw: wall, kind: 3, hue: hue(), word: Math.floor(R() * 24), sd: R(), big, b: B }); }
    if (t.style === 1 && t.h > 20) { const u = (R() - .5) * (L - 7), p = at(u, .95, 0), fl = Math.min(16, Math.floor((t.h - t.ph - 4) / 3.4)); for (let i = 1; i < fl; i++) stairs.push({ x: p[0], y: t.ph + .55 + i * 3.4, z: p[2], yaw: wall, flip: i % 2, b: B }); }
  }
  for (let bx = -16; bx < 16; bx++) for (let bz = -16; bz < 16; bz++) {
    const X0 = bx * P + WAY.x(bx)[1], X1 = (bx + 1) * P - WAY.x(bx + 1)[1], Z0 = bz * P + WAY.z(bz)[1], Z1 = (bz + 1) * P - WAY.z(bz + 1)[1], cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2, r = Math.hypot(cx, cz + 70), av = bx === 0 || bx === -1, far = r > CORE + 90; B = blocks.length; blocks.push({ x: cx, z: cz, top: 0 });
    if (Math.abs(cx) < 70 && cz < PLAZA.z1 && cz > NAVE.back - 30) continue;                                            // the nave and its square
    if (bx === 1 && bz === 0) continue;                                                                               // the drowned station
    if (bx === -2 && bz === 0) { const t = tower(X0, Z0, X1, Z1, GARDEN.y - .6, 3, { hue: 3 }); boxes.splice(boxes.findIndex(q => q.b === B && q.y > GARDEN.y - 1.5), boxes.length); spires.splice(0, spires.length, ...spires.filter(q => q.b !== B)); box(cx, GARDEN.y - .7, cz, X1 - X0 + 1.2, .7, Z1 - Z0 + 1.2, 6, t.sd, 3, 1); for (const n of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dress(t, n[0], n[1], n[0] === 1); blocks[B].top = GARDEN.y + 12; continue; }
    if (far && R() < .42) continue;
    // cut the block into lots
    const lots = [], gap = 3.2, hero = av && r < CORE + 60; const cutZ = hero ? (R() < .5 ? 3 : 2) : R() < .3 ? 1 : 2, cutX = R() < .22 && !hero ? 1 : 2; const zs = [Z0]; for (let i = 1; i < cutZ; i++) zs.push(Z0 + (Z1 - Z0) * (i / cutZ + (R() - .5) * .10)); zs.push(Z1); const mid = cutX === 1 ? null : cx + (R() - .5) * 8;
    for (let i = 0; i < cutZ; i++) { const a = zs[i] + (i ? gap / 2 : 0), b = zs[i + 1] - (i < cutZ - 1 ? gap / 2 : 0); if (mid === null) lots.push([X0, a, X1, b]); else lots.push([X0, a, mid - gap / 2, b], [mid + gap / 2, a, X1, b]); }
    for (let [a, c, b, d] of lots) {
      if (bx === -1 && bz === 3) { const lo = ARCADE.z - ARCADE.hw, hi = ARCADE.z + ARCADE.hw; if (d > lo && c < hi) { if (c < lo - 8 && (lo - c) >= (d - hi)) d = lo; else if (d > hi + 8) c = hi; else continue; } } // the alley of shrines runs through this one
      if (far && R() < .35) continue; const ax = Math.abs((a + b) / 2), front = av && (bx === 0 ? a < 15 : b > -15); const near = Math.exp(-r / 420); let h = (far ? 14 + 46 * R() : 26 + 70 * R() * R() + 60 * near * R()) + (R() < .07 ? 60 + 60 * R() : 0); if (front) h = 44 + 58 * R() + (R() < .3 ? 50 * R() : 0); if (skyloop((a + b) / 2, (c + d) / 2)) h = Math.min(h, 70); if (Math.min(b - a, d - c) < 13) h = Math.min(h, 64);
      const q = R(), style = front ? (q < .36 ? 0 : q < .60 ? 1 : q < .80 ? 2 : 3) : q < .22 ? 0 : q < .60 ? 1 : q < .80 ? 2 : 3; const t = tower(a, c, b, d, h, style, { drowned: far }); void ax; if (far) { if (R() < .3) dress(t, R() < .5 ? 1 : -1, 0, false); continue; }
      if (Math.abs(a - X0) < .1) dress(t, -1, 0, bx === 0); if (Math.abs(b - X1) < .1) dress(t, 1, 0, bx === -1); if (Math.abs(c - Z0) < .1) dress(t, 0, -1, false); if (Math.abs(d - Z1) < .1) dress(t, 0, 1, false);
    }
  }
  // the nave: two towers, walls with buttresses, and no roof for a thousand years
  const both = fn => { for (const q of [-1, 1]) fn(q); }, blk = (x, z) => (Math.floor(x / P) + 16) * 32 + Math.floor(z / P) + 16, put = (x, y, z, w, h, d, style, sd, hue = 0, main = 0) => both(q => { B = blk(q * x, z); box(q * x, y, z, w, h, d, style, sd, hue, main); blocks[B].top = Math.max(blocks[B].top, y + h + 12); }), pin = (x, y, z, w, h, kind, hue = 0) => both(q => { B = blk(q * x, z); spires.push({ x: q * x, y, z, w, h, kind, sd: .31, hue, b: B }); blocks[B].top = Math.max(blocks[B].top, y + h); });
  { const X = 28, Z = NAVE.front - 11; let y = -1; [[20, 36.2], [18.6, 34.2], [17, 34.2], [14.6, 22.8]].forEach(([w, h], i) => { put(X, y, Z, w, h, w + 1.6, 0, .213 + i * .017, i & 1 ? 2 : 0, 1); const e = w / 2 - .55; for (const a of [-1, 1]) for (const b of [-1, 1]) { put(X + a * e, y, Z + b * (e + .8), 2.5 - i * .3, h + 3.4, 2.5 - i * .3, 4, .4, 0); pin(X + a * e, y + h + 3.4, Z + b * (e + .8), 2.2 - i * .25, 9.5 - i, 0, i & 1 ? 2 : 0); } for (const a of [-1, 1]) put(X + a * 1.9, y, Z + (w + 1.6) / 2 + .3, .7, h + .4, .9, 4, .4, 0); y += h; put(X, y, Z, w + 1.7, 1.25, w + 3.3, 4, .62, 0); y += 1.15; }); pin(X, y, Z, 14.2, 66, 1, 0);
    for (let k = 0; k < 14; k++) { const z = NAVE.front - 30.25 - 16.5 * k; put(NAVE.aisle, -1, z, 1.6, 24, 16.5, 0, .517 + k * .003, [2, 0, 1, 0][k % 4], 1); put(NAVE.aisle, 23, z, 2.4, .9, 16.5, 4, .4, 2); put(NAVE.aisle + 3.4, -1, z - 8.25, 5.6, 21, 1.9, 4, .4, 0, 1); put(NAVE.aisle + 4.4, 20, z - 8.25, 2.6, 7, 1.9, 4, .4, 0); pin(NAVE.aisle + 4.4, 27, z - 8.25, 1.9, 8, 0, 0); }
    put(28, -1, NAVE.back - 1.5, 20, 34.2, 1.8, 0, .7, 2, 1); put(28, 33.2, NAVE.back - 1.5, 21, 1, 2.8, 4, .4, 2); put(9, -1, NAVE.back - 8, 18, 58, 1.8, 0, .71, 0, 1); put(9, 57, NAVE.back - 8, 19, 1.2, 3, 4, .4, 2); }
  // lamps along the avenue; the one you wake beside still works, more or less
  for (let z = 396; z > -186; z -= 33) for (const s of [-1, 1]) lamps.push({ x: s * 9.1, z, s, alive: z === 396 && s === 1 ? 1 : z === 231 && s < 0 ? .5 : z === 66 && s > 0 ? .4 : z === -132 && s < 0 ? .5 : 0 });
  // wires over the avenue and the streets that cross it
  for (let z = 400; z > -180; z -= 11 + 9 * R()) { const y = 15 + 20 * R(), k = R(); wires.push({ a: [-14, y + 6 * (R() - .5), z + 8 * (R() - .5)], b: [14, y + 6 * (R() - .5), z + 8 * (R() - .5)], sag: 1.2 + 2.2 * R(), kind: k < .42 ? 1 : k < .6 ? 2 : 0, hue: Math.floor(R() * 6) }); }
  vents.push([-64, 30, 3.4, 0, 88, 13], [64, -96, 3.4, 0, 132, 14], [0, 300, 2.6, 0, 60, 11], [64, 150, 3, 0, 120, 13], [-64, -150, 3, 0, 120, 13]);
  return { boxes, spires, signs, stairs, lamps, wires, vents, blocks };
}
export const WORDS = ['REMEMBER', 'SING', 'HOTEL', 'HOLY', 'SOUP', 'RISE', 'LOVE', 'TATTOO', 'DAWN', 'OPEN', 'BREATHE', 'PAWN', 'AMEN', 'WAKE', 'NOODLES', 'PRAY', 'LOUD', 'LIGHT', 'BAR', 'GRACE', 'KARAOKE', 'MERCY', 'TOGETHER', 'REBIRTH'];
/** the skyway: a road in the air around the heart of the city, above the streets left and right of the avenue. t in metres */
export function skyway() {
  const X = 64, Z = 192, r = 34, pts = []; const arc = (cx, cz, a0) => { for (let i = 0; i <= 14; i++) { const a = a0 + i / 14 * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } }; arc(X - r, Z - r, 0); arc(-X + r, Z - r, Math.PI / 2); arc(-X + r, -Z + r, Math.PI); arc(X - r, -Z + r, Math.PI * 1.5);
  const q = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 4)); for (let k = 0; k < n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; q.push([x, 96 + 9 * Math.sin(Math.atan2(z / Z, x / X) * 2 + .6) + 4 * Math.cos(Math.atan2(z / Z, x / X) * 3), z]); } } return q;
}
void TAU;
