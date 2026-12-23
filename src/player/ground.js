// What is under these feet? One question, one reusable answer: land with its exact slope, water, solids, things that move.
import * as THREE from 'three';

const wx = new Float64Array(4), wz = new Float64Array(4), dx = new Float64Array(4), dz = new Float64Array(4);
// cubic B-spline weights and their derivatives: the same surface Terrain.heightAt walks on, plus its slope for free
function weights(f, w, d) { const a = 1 - f, f2 = f * f; w[0] = a * a * a / 6; w[1] = (4 - 6 * f2 + 3 * f2 * f) / 6; w[3] = f2 * f / 6; w[2] = 1 - w[0] - w[1] - w[3]; d[0] = -a * a / 2; d[1] = (3 * f2 - 4 * f) / 2; d[2] = (1 + 2 * f - 3 * f2) / 2; d[3] = f2 / 2; }
/** exact normal of the land at (x,z) */
export function landNormal(t, x, z, out) {
  const n = t.res, u = (x / t.size + .5) * n - .5, v = (z / t.size + .5) * n - .5, i = Math.floor(u), j = Math.floor(v); weights(u - i, wx, dx); weights(v - j, wz, dz); let sx = 0, sz = 0;
  for (let y = 0; y < 4; y++) { const row = (((j + y - 1) % n + n) % n) * n; for (let k = 0; k < 4; k++) { const h = t.h[row + ((i + k - 1) % n + n) % n]; sx += h * dx[k] * wz[y]; sz += h * wx[k] * dz[y]; } }
  const s = n / t.size; return out.set(-sx * s, 1, -sz * s).normalize();
}

export class Ground {
  constructor(world) { this.world = world; this.y = 0; this.kind = 'void'; this.normal = new THREE.Vector3(0, 1, 0); this.carry = new THREE.Vector3(); this.deep = false; this.sink = 0; this.info = { kind: 'void', item: null, mover: null, normal: null }; }
  /** fills y, kind, normal, carry (velocity of what you stand on), deep (out of your depth) for feet at height y */
  at(x, z, y) {
    const w = this.world, i = this.info, n = this.normal; i.normal = i.mover = null; this.y = w.groundAt(x, z, y, i); this.kind = i.kind; this.carry.set(0, 0, 0); this.deep = false;
    const sea = w.realm?.water; // water you cannot walk on still carries you: skating while fast, chest-deep once you slow down
    if (sea && !w.realm.walkWater && this.y < sea.y) { const top = sea.y - this.sink; if (top > this.y) { this.y = top; this.kind = 'water'; this.deep = this.sink > .5; n.set(0, 1, 0); return this; } }
    if (i.kind === 'land' && w.terrain) landNormal(w.terrain, x, z, n);
    else if (i.normal) n.copy(i.normal);
    else if (i.kind === 'water' || i.kind === 'void') n.set(0, 1, 0);
    else w.normalAt(x, z, n, .3, y);
    if (i.mover) { const g = i.mover.ground(x, z, y); if (g?.vel) this.carry.copy(g.vel); }
    return this;
  }
}
