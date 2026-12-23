// The Hand of the Buried King, twice. makeHand(): open, rising out of the sand as if something light had just left it; the line of life in its palm is a seam of gold.
// makeHands(): the same hand flat, on an arm that stands in a fluted sleeve, bearing whatever is laid on it: the columns of a hall.
import * as THREE from 'three';
import { surfaceMesh } from '../core/surface.js';
import { loadKit, Lod } from './mesh.js';
import { kitSurface, Rig, instance, instanceProxy } from './surf.js';
import { Drift } from './drift.js';
import { clamp, smooth, RAD } from './geo.js';
import { textGLSL } from './glyphs.js';
import { stone, bronze, veins, WORN, WOUND, DRIFTED, FORGE } from './stone.js';
// no unwrapping: surface coordinates come from the axis the stone faces most; axis_ is 0 where that changes, so no line is ever torn there
const PX = 'max(length(fwidth(vLP))*.62, 1e-4)*uU', MAP = `vec3 an_ = abs(normalize(vLN)); float hi_ = max(an_.x, max(an_.y, an_.z)), lo_ = min(an_.x, min(an_.y, an_.z)), axis_ = smoothstep(.02, .16, 2.*hi_+lo_-an_.x-an_.y-an_.z), px = ${PX}; vec2 tu = an_.y == hi_ ? vLP.xz : an_.x == hi_ ? vLP.zy : vLP.xy;`;
const N = 48, PARS = /* glsl */`
uniform float uU; uniform mat4 uTip[5], uFore, uPalm; uniform vec4 uNail[5], uLine[${N}]; varying_
// distance to the lines of the palm; t = 0..1 along the line, w = which one (0 life, 1 head, 2 heart)
float palmLine(vec2 x, out float t, out float w){ float m = 1e9; t = 0.; w = 0.; for (int i = 0; i < ${N - 1}; i++) { vec4 a = uLine[i], b = uLine[i+1]; if (b.w != a.w) continue; if (b.w < 0.) break; vec2 e = b.xy-a.xy, q = x-a.xy; float h = saturate(dot(q, e)/dot(e, e)); q -= e*h; float d = dot(q, q); if (d < m) { m = d; t = mix(a.z, b.z, h); w = a.w; } } return sqrt(m); }
`.replace(' varying_', '');
const DETAIL = (o) => /* glsl */`
float l = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, gold = 0., halo = 0., near_ = smoothstep(.35, 1., vWound)*.8, joint_ = ${o.sleeve ? '.45' : '1.'}; bool deep_ = vTag.y < .5; vec3 p = vLP, f = (uFore*vec4(p, 1.)).xyz;
if (vTag.z > 200.) { // cuff, ring and hoops
  ${bronze(PX)} float glowing = 0., an = atan(f.x, f.z);
  if (is(T_GLYPH)) { float ax = an*3.6, gi = floor(ax); vec2 gq = vec2((ax-gi)*5.4-.7, (f.y+2.45+.44)/.88*6.); float gd = glyph(gq, CUFFAt(int(gi)), .40)*.15*uU, k = saturate(.5-gd/max(px, .05)); s.albedo = mix(s.albedo*.30, GOLD, k); s.rough = mix(.5, .25, k); glowing = k; }
  if (is(T_SCALE)) { float r = length(f.xz), a = an*57.29578, un = r*.01745*uU, t = r-5.08; vec2 d = abs(fract(vec2(a/3., a/15.)-.5)-.5)*vec2(3., 15.)*un; float ln = max(ink(d.x-.05, .05, px)*step(t, .22), ink(d.y-.10, .10, px)); s.albedo *= 1.-.7*ln*(1.-l); glowing = ln; }
  if (is(T_TOOTH)) { s.albedo = mix(s.albedo, GOLD*.95, .5*(1.-pat*.6)); glowing = .15; }
  if (is(T_RAIL)) { s.albedo = vec3(.02,.05,.16); s.metal = 0.; s.rough = .10; s.emissive += vec3(.10,.22,.60)*.5*(.03+l+.6*fr); }
  s.emissive += EMBER*glowing*(uGlow.x*.35+uGlow.y*.8*l+uGlow.z*fr);
} else {
if (vBake.w > .13) ${WOUND} // by depth, not by tag: the edge of a break stays sharp however coarse the triangles are
else {
  ${o.sleeve ? 'float R = length(vec2(f.x, f.z/.9)); bool cloth = f.y < SLEEVE_+.05 && R > 4.5; if (cloth) joint_ = .22;' : ''}
  ${WORN}
  ${o.sleeve ? /* glsl */`
  { if (cloth) { // cloth keeps a memory of its red
    float worn = smoothstep(.30, .72, vnoise(p*.55)*.6+vnoise(p*2.2)*.4+.25*(vBake.z-.5)), v = f.y-SLEEVE_; s.albedo = mix(s.albedo, s.albedo*vec3(.98,.42,.30), (.62-.40*worn)*(.75+.5*l)); if (v > -1.45) { gold = max(gold, max(ink(abs(v+.12)*uU-.035, .035, px), ink(abs(v+1.32)*uU-.035, .035, px))*.9); float ax = atan(f.x, f.z)*5.6, gi = floor(ax); vec2 gq = vec2((ax-gi)*5.4-.7, (v+1.16)/.88*6.); float gd = glyph(gq, CUFFAt(int(gi)), .40)*.15*uU; rel -= .05*(1.-smoothstep(-.05, .05, gd)); gold = max(gold, saturate(.5-gd/max(px, .04))*(.3+.7*l)); } } }` : ''}
  // the ends of the fingers: nails of alabaster in a thread of gold, and prints cut like the orbits of planets
  for (int i = 0; i < 5; i++) { vec3 q = (uTip[i]*vec4(p, 1.)).xyz; vec4 n = uNail[i]; if (dot(q.xz, q.xz) > 2.6 || q.y < -.5 || q.y > n.w*2.+.6) continue; float g = n.x/.67;
    if (q.z < 0.) { vec2 b = abs(vec2(q.x, q.y-n.z))-n.xy+.66*n.x; float d = length(max(b, 0.))+min(max(b.x, b.y), 0.)-.66*n.x, in_ = 1.-smoothstep(-.03, .01, d), moon = 1.-smoothstep(.52, .60, length(vec2(q.x, (q.y-n.z+n.y)*1.15))/n.x); s.albedo = mix(s.albedo, vec3(.60,.485,.36)*(.82+.3*g1)*(1.+.3*moon), in_*.85); s.albedo *= 1.-.6*exp(-d*d*500.); s.rough = mix(s.rough, .30, in_*.85); rel *= 1.-in_; gold = max(gold, ink(abs(d+.045)*uU-.022*uU, .022*uU, px)*.95*smoothstep(.75, .45, vnoise(p*2.3)-.35*l)); }
    else { vec2 e = vec2(q.x, q.y-n.w)/g; e += .20*vec2(vnoise(p*1.1+float(i)*7.), vnoise(p*1.1+40.))-.10; float k = smoothstep(1.08, .84, length(e*vec2(1.22, .95))), ph = length(e*vec2(1.2, e.y > 0. ? 1. : .68))*5.5+(i == 1 || i == 3 ? atan(e.x, e.y)*.15915 : 0.), dm = abs(fract(ph)-.5)/6.2*g*uU, wd = .020*g*uU; if (k > 0.) { rel -= .06*uU*k*(1.-smoothstep(0., .055*g*uU, dm))*(1.-smoothstep(.06, .4, px)); gold = max(gold, ink(dm-wd, wd, px)*k*(.28+.72*l)*smoothstep(.72, .5, vnoise(p*1.9)-.4*l)); halo = max(halo, k*l*.10); } } }
  // the lines of the palm run full of gold as life comes, and a light keeps travelling down the line of life
  { vec3 h = (uPalm*vec4(p, 1.)).xyz; if (h.z > .25 && h.y > .3 && h.y < 10.4 && vTag.y < .5) { float t, w, d = palmLine(h.xy, t, w); if (d < 1.) { float full = smoothstep(t-.12, t, .22+1.1*l), wd = .066*uU*(w < .5 ? 1.35 : 1.)*smoothstep(-.02, .16, t)*smoothstep(1.05, .78, t); gold = max(gold, ink(d*uU-wd, wd, px)*(.35+.65*full)); float run = w < .5 ? exp(-fract(t-uTime*.09)*5.) : .25; halo = max(halo, exp(-d*uU*1.6)*full*(.25*l+1.6*run*l)); } } }
  ${veins(o.vein)}
  halo = max(halo, smoothstep(.84, 1., vWound)*.6*(.1+l)); if (vTag.y > .5) gold = max(gold, smoothstep(.93, .98, vWound));
  ${DRIFTED}
}
${FORGE}
}
`;
function handSurface(M, { name, unit, rig = null, glow, instanced = false, foot = 0, vein = 1 }) {
  const mats = a => a.map(e => new THREE.Matrix4().fromArray(e)), L = []; M.lines.forEach((P, w) => { const c = new THREE.CatmullRomCurve3(P.map(q => new THREE.Vector3(q[0], q[1], 0)), false, 'catmullrom', .5), n = (P.length - 1) * 3; for (let i = 0; i <= n; i++) { const q = c.getPoint(i / n); L.push(new THREE.Vector4(q.x, q.y, i / n, w)); } }); while (L.length < N) L.push(new THREE.Vector4(0, 0, 0, -1));
  return kitSurface({ name, mat: stone(MAP), rig, instanced, glow, varyings: 'vec3 vLP; vec3 vLN', vertex: 'vLP = position; vLN = normal;', uniforms: { uU: { value: unit }, uTip: { value: mats(M.tips) }, uFore: { value: mats([M.fore])[0] }, uPalm: { value: mats([M.palm])[0] }, uNail: { value: M.nails.map(n => new THREE.Vector4(...n)) }, uLine: { value: L } },
    pars: `${PARS} const float FOOT = ${foot.toFixed(1)}, SAND_ = .66, SLEEVE_ = ${(M.sleeve ?? -99).toFixed(2)}; ${textGLSL('CUFF', 'WHAT YOU HOLD LIGHTLY STAYS. ')}`, detail: DETAIL({ sleeve: M.sleeve !== null, vein }) });
}
/** a mesh without its loose parts, for rays and feet */
const solid = g => { const c = g.clone(), ix = c.index, t = c.attributes.aTag, keep = []; for (let i = 0; i < ix.count; i += 3) if (t.getY(ix.getX(i)) < 1) keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); c.setIndex(keep); return c; };
const LOOK = { albedo: [.46, .35, .25], rough: .85 }, ZERO = new THREE.Vector3();
/**
 * await makeHand({ height: 70, tilt: [pitch, yaw, roll]°, glow }) → { group, bell, tips, near, open(k), update(dt, time, world), solids(world), dispose() }
 * Origin on the sand line at the wrist, +y up, the palm looks along +z and up. height = sand to the highest fingertip. bell = world position for something light between the fingertips
 */
export async function makeHand({ height = 70, tilt = [0, 0, 0], glow = [.10, 2.0, 7] } = {}) {
  const { lods, meta: M } = await loadKit('hand'), unit = height / M.top, rig = new Rig(10, { same: true }), surf = handSurface(M, { name: 'hand', unit, rig, glow }), group = new THREE.Group(), body = new THREE.Group(); group.add(body); body.scale.setScalar(unit); body.rotation.set(tilt[0] * RAD, tilt[1] * RAD, tilt[2] * RAD);
  const meshes = lods.map((g, i) => surfaceMesh(g, surf, { name: 'hand' + i, cull: false })); body.add(...meshes); const lod = new Lod(meshes, [46 * unit, 160 * unit]), drift = new Drift(rig, M.poses.map((m, i) => ({ part: i + 1, c: M.sites[i], m, slow: 1 + .1 * i })), { bob: .14, time: 4.5 });
  // two hoops, fallen around the wrist: [part, pivot, fall, lean x, lean z °, turns]
  const axis = new THREE.Vector3(...M.axis).normalize(), HOOPS = [[8, M.hoops[0], [.55, -1.75, .5], 13, -15, .13], [9, M.hoops[1], [-.35, -1.9, -.2], -17, 12, -.21]].map(h => { h[1] = new THREE.Vector3(...h[1]); return h; }), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), r = new THREE.Quaternion(), v = new THREE.Vector3(), tmp = new THREE.Vector3(); let k = 0, spin = 0;
  const at = a => { group.updateMatrixWorld(true); return body.localToWorld(new THREE.Vector3(...a)); }, lifeAt = (w, p) => { tmp.copy(p).applyMatrix4(body.matrixWorld); return w ? w.lifeAt(tmp.x, tmp.z) : 0; };
  const it = { group, body, meshes, surf, rig, drift, unit, height, tris: lods.map(g => g.index.count / 3), get bell() { return at(M.bell); }, get tips() { return M.tips.map(e => at(new THREE.Vector3(0, 0, 0).applyMatrix4(new THREE.Matrix4().fromArray(e).invert()).toArray())); }, get near() { return at([7, 0, 15]).setY(group.position.y + 1.7); },
    /** 1 = healed at once, 0 = broken, null = follow life */
    open(o) { drift.open(o); if (o !== null) k = o; return it; },
    update(dt, time, world) {
      const cam = world?.engine?.camera?.position; if (cam) lod.update(cam); body.updateWorldMatrix(true, false); drift.update(dt, time, p => lifeAt(world, p.v)); const want = (drift.forced ?? lifeAt(world, ZERO)) > .5 ? 1 : 0; k = clamp(k + clamp(want - k, -dt * .25, dt * .22)); spin += dt * smooth(.6, 1, k);
      for (const [part, c, m, ax, az, w] of HOOPS) { const e = 1 - smooth(part === 8 ? .1 : 0, part === 8 ? .95 : .8, k), wob = Math.sin(time * .5 + part) * (1 - e) * 1.6; q.setFromAxisAngle(X, (ax * e + wob) * RAD).multiply(r.setFromAxisAngle(Z, (az * e - wob) * RAD)).multiply(r.setFromAxisAngle(axis, spin * w)); rig.set(part, q, c, v.set(m[0] * e, m[1] * e + Math.sin(time * .4 + part) * .08 * (1 - e), m[2] * e)); }
    },
    solids(world, look = {}) { world.solids.add(meshes[0], { ...LOOK, ...look }, { proxy: solid(lods[2]) }); return it; }, dispose() { surf.dispose(); } };
  it.update(0, 0, null); return it;
}
/**
 * await makeHands({ at: [[x, y, z, yaw°, left?], …], height: 26, glow }) → { group, load(i), update(dt, time, world), solids(world), dispose() }
 * Bearing hands in at most six draws. y = the floor; height = floor to the plane they carry. yaw 0: the fingers point to -z, the sleeve looks along +z. load(i) = middle of the palm on that plane, in world space
 */
export async function makeHands({ at = [], height = 26, glow = [.08, 1.7, 6] } = {}) {
  const { lods, meta: M } = await loadKit('hand-carry'), unit = height / M.top, surf = handSurface(M, { name: 'hands', unit, glow, instanced: true, foot: -99, vein: .55 }), group = new THREE.Group(), all = at.map(([x, y, z, yaw = 0, left = false], i) => ({ p: new THREE.Vector3(x, y, z), left, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(AY, yaw * RAD), new THREE.Vector3(left ? -unit : unit, unit, unit)), seed: [(i * .7548776) % 1, (i * .5698403) % 1, (i * .3819) % 1, i] })), sides = [], v = new THREE.Vector3();
  // left hands are the same meshes in a mirrored group, so that every instance keeps its winding
  for (const left of [false, true]) { const flip = new THREE.Matrix4().makeScale(-1, 1, 1), items = all.filter(a => a.left === left).map(a => ({ ...a, m: left ? flip.clone().multiply(a.m) : a.m })); if (!items.length) continue; const side = new THREE.Group(); side.scale.x = left ? -1 : 1; group.add(side); const meshes = lods.map((g, i) => surfaceMesh(instance(g, items), surf, { name: 'hands' + i, cull: false })); side.add(...meshes); sides.push({ items, meshes, key: '' }); }
  const fill = (m, list) => { const g = m.geometry, a = [0, 1, 2].map(r => g.attributes['iM' + r]), s = g.attributes.iSeed; list.forEach((it, i) => { const e = it.m.elements; for (let r = 0; r < 3; r++) a[r].setXYZW(i, e[r], e[4 + r], e[8 + r], e[12 + r]); s.setXYZW(i, ...it.seed); }); for (const b of [...a, s]) b.needsUpdate = true; g.instanceCount = list.length; m.visible = list.length > 0; };
  const it = { group, surf, unit, height, tris: lods.map(g => g.index.count / 3), load(i) { group.updateMatrixWorld(true); return v.set(M.load[0], M.top, M.load[2]).applyMatrix4(all[i].m).applyMatrix4(group.matrixWorld).clone(); },
    update(dt, time, world) { const cam = world?.engine?.camera?.position; group.updateWorldMatrix(true, false); v.copy(cam || ZERO); group.worldToLocal(v); for (const s of sides) { const lod = s.items.map(a => { const d = v.distanceTo(a.p); return d < height * 2.6 ? 0 : d < height * 9 ? 1 : 2; }), key = lod.join(''); if (key !== s.key) { s.key = key; s.meshes.forEach((m, l) => fill(m, s.items.filter((_, i) => lod[i] === l))); } } },
    solids(world, look = {}) { const a = new THREE.Mesh(instanceProxy(solid(lods[2]), all), sides[0].meshes[0].material); a.visible = false; group.add(a); a.updateWorldMatrix(true, false); world.solids.add(a, { ...LOOK, ...look }, { proxy: a.geometry }); return it; }, dispose() { surf.dispose(); sides.forEach(s => s.meshes.forEach(m => m.geometry.dispose())); } };
  it.update(0, 0, null); return it;
}
const AY = new THREE.Vector3(0, 1, 0);
