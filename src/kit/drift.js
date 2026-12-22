// Broken things that remember where they belong. Each piece hangs a little out of place, breathes, and comes home when life reaches it.
import * as THREE from 'three';
import { clamp, smooth, RAD } from './geo.js';
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), O = new THREE.Vector3(), W = new THREE.Vector3(), AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
export class Drift {
  /** pieces: [{ part, c: [x,y,z] pivot, m: [dx, dy, dz, rx, ry, rz°], slow? }] in the mesh's own units. bob = size of the floating */
  constructor(rig, pieces, { bob = .15, time = 3 } = {}) { this.rig = rig; this.bob = bob; this.time = time; this.onDock = null; this.forced = null; this.p = pieces.map((p, i) => ({ d: 0, home: false, v: new THREE.Vector3(...p.c), ph: i * 1.9 + 1, ...p })); }
  /** 0 = apart … 1 = whole. null = follow life */
  open(k) { this.forced = k; if (k !== null) for (const p of this.p) p.d = k; return this; }
  get whole() { return this.p.reduce((m, p) => Math.min(m, p.d), 1); }
  update(dt, time, lifeOf) {
    this.rig.begin(); this.p.forEach((p, i) => { const l = this.forced ?? lifeOf(p); p.d = clamp(p.d + clamp((l > .5 ? 1 : l * .25) - p.d, -dt * .4, dt / (this.time * (p.slow || 1) * (.85 + (i * .37) % .5)))); if (p.d > .985 !== p.home) { p.home = p.d > .985; if (p.home) this.onDock?.(i, p); }
      const e = 1 - smooth(0, 1, p.d ** 1.4), m = p.m, s = (f, q) => Math.sin(time * f + p.ph * q); Q.setFromAxisAngle(AX[0], (m[3] + 3 * s(.21, 1)) * RAD * e).multiply(Q2.setFromAxisAngle(AX[1], (m[4] + 4 * s(.17, 2)) * RAD * e)).multiply(Q2.setFromAxisAngle(AX[2], (m[5] + 3 * s(.13, 3)) * RAD * e)); O.set(m[0] + this.bob * .5 * s(.19, 2.3), m[1] + this.bob * s(.31, 1.3), m[2] + this.bob * .6 * s(.23, 2.1)).multiplyScalar(e); this.rig.set(p.part, Q, W.copy(p.v), O); });
  }
}
