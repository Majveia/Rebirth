// The Buried King: a crowned colossus, sunk in the dunes to his chest, asleep behind his eyelids. When life comes his shoulder gathers itself out of the air,
// the rings of his crown stand up and turn, the astrolabe behind his head runs again, and he looks at you.
import * as THREE from 'three';
import { surfaceMesh } from '../core/surface.js';
import { loadKit, Lod } from './mesh.js';
import { kitSurface, Rig } from './surf.js';
import { Drift } from './drift.js';
import { clamp, smooth, RAD, TAU } from './geo.js';
import { lidGLSL, LID_VERTEX, LID_EDGE, LidMotion, makeEyes, glf } from './lids.js';
import { textGLSL } from './glyphs.js';

/** ground shared by all the stone colossi of Aurum: bedding, blocks, weather, drifted sand. m = metres in the statue, writes s, rel, px */
export const STONE = /* glsl */`
vec3 m = vOP*uU; float px = pxOf(vUV)*uU, rel = 0., bend = vnoise(m*.031), st = vnoise(vec3(m.x*.02, m.y*.42+3.*bend, m.z*.02)), st2 = vnoise(vec3(m.x*.05, m.y*1.9+4.*bend, m.z*.05)), g1 = vnoise(m*2.3), g2 = vnoise(m*9.);
s.albedo = mix(vec3(.37,.255,.17), vec3(.60,.475,.345), st*.6+st2*.4)*mix(.84, 1.08, g1)*mix(.93, 1.05, g2); s.rough = mix(.72, .94, g2);
`;
export const WORN = /* glsl */`
{ float fade_ = 1.-smoothstep(.06, .5, px); rel += (.10*st2+.07*g1+.020*g2)*fade_; float pit = smoothstep(.66, .80, vnoise(m*.9+11.)); rel -= .10*pit*fade_; s.albedo *= 1.-.16*pit;
  // courses of blocks, four metres high
  float bh = 1.72, bw = 3.3, cy = p.y/bh+.05*gnoise(p.xz*.12), c = floor(cy), bu = vUV.x/bw+.5*mod(c, 2.)+.3*hash12(vec2(c, 7.)), id = hash12(vec2(floor(bu), c)), j = min((.5-abs(fract(cy)-.5))*bh, (.5-abs(fract(bu)-.5))*bw)*uU, g = ink(j-.05, .05, px); s.albedo *= (.94+.12*id)*(1.-.5*g); rel -= .12*(1.-smoothstep(.02, .22, j))*fade_; s.N = normalize(s.N+(vec3(hash12(vec2(id, 1.)), hash12(vec2(id, 2.)), hash12(vec2(id, 3.)))-.5)*.022);
  // dark varnish runs down from every ledge
  float run = vnoise(vec3(vUV.x*1.9, p.y*.10, 2.))*vnoise(vec3(vUV.x*.6, p.y*.05, 9.)); s.albedo *= 1.-.42*smoothstep(.20, .62, run); }
`;
export const DRIFTED = /* glsl */`
{ float up_ = smoothstep(.42, .86, vN.y+.35*(1.-vBake.x)+.25*(vnoise(m*.5)-.5)); s.albedo = mix(s.albedo, vec3(.50,.33,.185)*(.9+.2*g2), up_*.85); s.rough = mix(s.rough, .92, up_); gold *= 1.-up_*.8; if (up_ > .5) { rel = 0.; } }
`;
/** veins of gold. needs near_ (0..1 closeness to a wound), l (life), fr (front); adds to gold and halo */
export const VEINS = /* glsl */`
{ vec2 q_ = vUV*uU, a1 = cracks(q_, 27.), a2 = cracks(q_+91., 11.); float t1 = .95-.30*near_-.40*l, t2 = 1.04-.32*near_-.42*l, o1 = smoothstep(t1, t1+.16, a1.y), o2 = smoothstep(t2, t2+.16, a2.y), w1 = mix(.05, .15, l), w2 = w1*.5, pulse = .72+.28*sin(uTime*.7+m.y*.10); gold = max(gold, max(ink(a1.x-w1, w1, px)*o1, ink(a2.x-w2, w2, px)*o2*.8)); halo = max(halo, (exp(-a1.x*1.1)*o1*.32+exp(-a2.x*2.4)*o2*.15)*l*pulse); rel -= .06*(1.-smoothstep(0., .3, a1.x))*o1; }
`;
/** rock where it broke, with the gold that ran into it */
export const WOUND = /* glsl */`
{ float dp = vBake.w; s.albedo = mix(vec3(.30,.19,.115), vec3(.50,.35,.225), st*.5+g1*.5)*mix(.8, 1.05, g2); s.rough = .92; rel = (.35*g1+.12*g2)*(1.-smoothstep(.1, .8, px)); vec2 k = cracks(vec2(m.x+m.z*.8, m.y+m.z*.3), 13.); float w = .09*(1.+5.*smoothstep(.5, .95, k.y)); gold = ink(k.x-w, w, px)*smoothstep(.34, .58, k.y); halo = exp(-k.x*.5)*smoothstep(.3, .8, k.y)*.45*(.3+.7*l); if (deep_) { float f_ = smoothstep(.30, .62, dp); gold = max(gold, f_); halo = max(halo, .25+f_); } }
`;
export const FORGE = /* glsl */`
if (rel != 0.) s.N = relief(s.N, vWP, rel);
s.albedo = mix(s.albedo, GOLD, gold); s.metal = gold; s.rough = mix(s.rough, .28, gold); if (gold > .5) s.model = M_LIT; s.emissive += EMBER*((gold*.9+halo*.32)*(uGlow.x+uGlow.y*l+uGlow.z*fr));
`;
const DETAIL = /* glsl */`
float l = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, gold = 0., halo = 0., near_ = smoothstep(.0, .9, vWound); bool deep_ = vTag.y < 1.5; vec3 p = vOP; bool bod = p.y < -15.;
if (is(T_BREAK)) ${WOUND}
else if (!is(T_CORE)) {
  ${WORN}
  float e = dot(p.xy-vec2(6.2,-19.4), vec2(.7617,-.648)), al = dot(p.xy-vec2(6.2,-19.4), vec2(-.648,-.7617)), sx = abs(p.x-12.8-.02*(p.y+20.)); bool cloth = bod && e > 0. && p.y < -17.; float fine = 1.-smoothstep(.15, .7, px);
  if (cloth) { // the robe keeps a memory of its red
    float worn = smoothstep(.30, .72, vnoise(p*.55)*.6+vnoise(p*2.2)*.4+.25*(vBake.z-.5)); s.albedo = mix(s.albedo, s.albedo*vec3(.98,.42,.30), (.62-.40*worn)*(.75+.5*l));
    if (p.z > -4. && sx < 3.15) { float b = min(abs(sx-2.72), abs(sx-1.72)), ln = ink(b*uU-.10, .10, px); gold = max(gold, ln*.9); float gy = (-p.y)*1.15, gi = floor(gy/6.4); vec2 gq = vec2((p.x-12.8-.02*(p.y+20.))*1.25+2., 6.-(gy-gi*6.4)+.2); float gd = glyph(gq, int(mod(gi*7.+3., 26.)), .34)/1.2*uU; rel -= .16*(1.-smoothstep(-.12, .12, gd))*step(sx, 1.6); gold = max(gold, saturate(.5-gd/max(px, .12))*step(sx, 1.6)*(.25+.75*l)*.9); }
    else if (e < 1.7) { float ln = max(ink(abs(e-.16)*uU-.09, .09, px), ink(abs(e-1.54)*uU-.09, .09, px)); gold = max(gold, ln*.9); float ax = al/.98, gi = floor(ax/.95); vec2 gq = vec2((ax-gi*.95)/.95*5.6-.8, (e-.36)/.98*6.); float gd = glyph(gq, HEMAt(int(gi)), .40)*.163*uU; rel -= .14*(1.-smoothstep(-.1, .1, gd)); gold = max(gold, saturate(.5-gd/max(px, .10))*(.25+.75*l)); }
  } else if (bod) { // the collar: enamel, writing, beads
    float u = sqrt(p.x*p.x+(p.z+1.5)*(p.z+1.5)+sq((p.y+18.5)*1.12)), psi = atan(p.x, -(p.y+17.4)); if (u > 8.8 && u < 16.4 && p.y > -36.) {
      if (u < 9.5 || (u > 11.3 && u < 11.9) || (u > 13.8 && u < 14.6)) { float n = u < 9.5 ? .070 : u < 11.9 ? .055 : .050, r0 = u < 9.5 ? 9.15 : u < 11.9 ? 11.6 : 14.2, bx = (fract(psi/n)-.5)*n*u, by = u-r0, h = 1.-(bx*bx+by*by)/.075; rel += .30*sqrt(max(h, 0.))*fine; gold = max(gold, smoothstep(.0, .3, h)*.92*(1.-.5*smoothstep(.5, .7, vnoise(p*1.7)))); }
      else if (u < 11.3) { float c = psi/.0713, k = floor(c), f = abs(fract(c)-.5); vec3 en = mod(k, 3.) < .5 ? vec3(.02,.17,.20) : mod(k, 3.) < 1.5 ? vec3(.03,.05,.20) : vec3(.28,.045,.03); float chip = smoothstep(.50, .62, vnoise(p*1.3+k)*.6+vnoise(p*4.)*.4); s.albedo = mix(s.albedo, en*(.7+.6*g1), (1.-chip)*.92); s.rough = mix(.22, s.rough, chip); gold = max(gold, ink((.5-f)*.0713*u*uU-.10, .10, px)*.9); }
      else if (u < 13.8) { float ax = psi*13.; float gi = floor(ax/1.25); vec2 gq = vec2((ax-gi*1.25)/1.25*5.4-.7, (13.45-u)/1.2*6.); float gd = glyph(gq, int(mod(gi*11.+40., 26.)), .40)*.2*uU; rel -= .14*(1.-smoothstep(-.1, .1, gd)); gold = max(gold, saturate(.5-gd/max(px, .10))*(.25+.75*l)); }
      else gold = max(gold, .75*(1.-smoothstep(.45, .7, vnoise(p*1.7)))); } }
  if (is(T_RAIL)) { s.albedo *= vec3(.42,.40,.42); gold = max(gold, (1.-smoothstep(.2, .5, vBake.y))*.5*vnoise(p*1.3)); }
  if (is(T_INLAY)) { gold = 1.; halo = 1.4*(.15+l); }
  ${VEINS}
  if (!bod) { ${LID_EDGE} float leaf = 1.-smoothstep(.30, .62, length((p-vec3(0.,-6.95,10.2))*vec3(.36,.72,.5))+.5*vnoise(p*3.)); gold = max(gold, leaf*.7*step(6., p.z)); }
  halo = max(halo, smoothstep(.55, 1., vWound)*.8*(.1+l)); if (vTag.y > 1.5) gold = max(gold, smoothstep(.93, .98, vWound));
  ${DRIFTED}
}
${FORGE}
`;
export const BRONZE = /* glsl */`
vec3 m = vOP*uU; float px = pxOf(vUV)*uU, g1 = grain(m*.45), g2 = vnoise(m*6.), pat = smoothstep(.40, .74, g1*.75+(1.-vBake.y)*.45-(vBake.z-.5)*.8); s.albedo = mix(mix(vec3(.62,.38,.155), vec3(.86,.58,.26), g2), mix(vec3(.045,.13,.115), vec3(.11,.27,.23), g2), pat*.85); s.metal = 1.-pat*.9; s.rough = mix(.24+.14*g2, .80, pat);
`;
const CROWN = /* glsl */`
float l = lifeAt(vWP), fr = frontAt(vWP)*uWaveGlow, gold = 0., glowing = 0., rel = 0.; vec3 p = vOP;
if (is(T_SCALE)) { vec2 c = p.xy-HC; float r = length(c), a = atan(c.y, c.x)*57.29578, un = r*.01745*uU; bool rete = r < 15.; vec3 d = abs(fract(vec3(a, a/5., a/15.)-.5)-.5)*vec3(1.,5.,15.)*un; float R0 = rete ? 99. : 19.95, t = r-R0; if (!rete) { float ln = max(max(ink(d.x-.05, .05, px)*step(t, .30), ink(d.y-.09, .09, px)*step(t, .62)), ink(d.z-.16, .16, px)*step(t, .95)); ln = max(ln, ink(abs(t-.02)*uU-.05, .05, px)); rel -= .12*ln*(1.-smoothstep(.1, .5, px)); s.albedo *= 1.-.75*ln*(1.-l); glowing = ln; } else { float ln = ink(d.x*3.-.07, .07, px); s.albedo *= 1.-.6*ln*(1.-l); glowing = ln*.7; } }
if (is(T_GLYPH)) { float w = 1.02, gi = floor(vUV.x/w), h = (vBake.w); vec2 gq = vec2((vUV.x-gi*w)/w*5.4-.7, vGl*6.); float gd = glyph(gq, CROWNAt(int(gi)+int(vTag.y)*9), .40)*.185*uU, k = saturate(.5-gd/max(px, .08)); rel -= .10*(1.-smoothstep(-.08, .08, gd)); s.albedo = mix(s.albedo*.30, GOLD, k); s.rough = mix(.5, .25, k); glowing = k; }
if (is(T_TOOTH)) { float t = smoothstep(.25, 1., 1.-vBake.y+.6*(vBake.z-.4)); gold = .55; glowing = .10+.25*t; }
if (is(T_RAIL)) { float orb = smoothstep(29., 30., p.y); s.albedo = mix(vec3(.02,.05,.16), vec3(.9,.62,.3), orb); s.metal = orb; s.rough = .10; s.emissive += mix(vec3(.10,.22,.60)*.5, vec3(1.,.62,.24)*7., orb)*(.03+l+.6*fr); }
s.albedo = mix(s.albedo, GOLD*.95, gold*(1.-pat*.6)); if (rel != 0.) s.N = relief(s.N, vWP, rel); s.emissive += EMBER*glowing*(uGlow.x*.35+uGlow.y*.8*l+uGlow.z*fr);
`;
const Z = new THREE.Vector3(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
/**
 * await makeKing({ height: 190, tilt: [pitch, yaw, roll]°, hold, glow }) → { group, eye, brow, near, uLids, open(k), update(dt, time, world), solids(world), dispose() }
 * Origin on the sand line under the middle of his chest, +y up, he looks along +z. About 10 % of the height lies ready below the sand. height = sand to the tip of the crown.
 * uLids.value: 0 = follow life, above 0 = how far the lids are open (.001 shut … 1). open(1) = healed at once, open(null) = follow life
 */
export async function makeKing({ height = 190, tilt = [-2, 0, 2.2], hold = Infinity, glow = [.10, 2.0, 7] } = {}) {
  const [stone, metal] = await Promise.all([loadKit('king'), loadKit('king-gold')]), M = stone.meta, H = metal.meta.halo, unit = height / (M.top - M.sand), E = M.eye, rig = new Rig(9, { same: true }), orb = new Rig(12, { same: true }), lids = new LidMotion({ hold, blink: 17 }), uU = { value: unit };
  const surf = kitSurface({ name: 'king', mat: STONE, rig, glow, uniforms: { uU, uLid: lids.uLid }, vertexPars: lidGLSL(E), vertex: `vUV = vec2(position.y < -15. ? atan(position.x, position.z+1.)*20. : atan(position.x, position.z)*8., position.y); ${LID_VERTEX}`, pars: `uniform float uU; ${lidGLSL(E)} ${textGLSL('HEM', 'ALL THAT SLEEPS IN GOLD IS ONLY WAITING TO BE SUNG AWAKE. ')}`, detail: DETAIL });
  const gold = kitSurface({ name: 'king-gold', mat: BRONZE, rig: orb, glow, uniforms: { uU }, varyings: 'float vGl', vertex: `vGl = 0.; { const float Y[5] = float[5](${metal.meta.tiers.map(t => glf(t[0] + .58))}), T[5] = float[5](${metal.meta.tiers.map(t => glf(t[2] - 1.16))}); int i = int(aTag.y+.5)-1; if (i >= 0 && i < 5) vGl = 1.-(position.y-Y[i])/T[i]; }`, pars: `uniform float uU; const vec2 HC = vec2(${glf(H.c[0])}, ${glf(H.c[1])}); ${textGLSL('CROWN', 'HE COUNTED EVERY STAR AND THEN HE COUNTED DOWN. ')}`, detail: CROWN });
  const group = new THREE.Group(), body = new THREE.Group(), eyes = makeEyes(E, lids.uLid, { outer: [.10, .035, .010], arms: [.62, .34, .09], heart: [1.3, .85, .42], shine: 1.7 }); group.add(body); body.scale.setScalar(unit); body.rotation.set(tilt[0] * RAD, tilt[1] * RAD, tilt[2] * RAD); body.position.set(0, M.sand * unit, 0).applyEuler(body.rotation).negate();
  const A = stone.lods.map((g, i) => surfaceMesh(g, surf, { name: 'king' + i, cull: false })), B = metal.lods.map((g, i) => surfaceMesh(g, gold, { name: 'king-gold' + i, cull: false })); body.add(...A, ...B, eyes.mesh); const la = new Lod(A, [95 * unit, 420 * unit]), lb = new Lod(B, [80 * unit, 330 * unit]);
  const drift = new Drift(rig, M.poses.map((m, i) => ({ part: i + 2, c: M.sites[i], m, slow: 1 + .12 * i })), { bob: .30, time: 5 }), tmp = new THREE.Vector3(), at = (...a) => { group.updateMatrixWorld(true); return body.localToWorld(new THREE.Vector3(...a)); }, lifeAt = (w, v) => { tmp.copy(v).applyMatrix4(body.matrixWorld); return w ? w.lifeAt(tmp.x, tmp.z) : 0; };
  // crown rings slipped (parts 1–5), the ring round the orb (6), four arcs of the limb (7–10), the rete (11): [dx, dy, dz, tilt x, tilt z °]
  const SLIP = [null, [.1, -.25, .3, 2.5, -1.5], [.9, -1.6, .5, 9, -7], [-.8, -.9, -.3, -6, 9], [.7, -1.7, .4, 11, 12], [-.5, -1.1, 0, -9, -10], [0, 0, 0, 38, 20], [0, -.6, 0, 0, -3], [-1.6, 2.6, .8, 7, 9], [-3.4, 1.2, 1.6, -9, 15], [.4, -2.4, -.6, 5, -6], [1.2, -1.6, .2, 8, 14]], T = metal.meta.tiers, C = [Z, ...T.map(t => new THREE.Vector3(0, t[0] + t[2] / 2, -1)), new THREE.Vector3(0, 31.4, -1), ...[34, 142, 182, 253].map(a => new THREE.Vector3(H.c[0] + Math.cos(a * RAD) * H.R, H.c[1] + Math.sin(a * RAD) * H.R, H.c[2])), new THREE.Vector3(...H.c)], HC = new THREE.Vector3(...H.c), q = new THREE.Quaternion(), q1 = new THREE.Quaternion(), qz = new THREE.Quaternion(), v = new THREE.Vector3(), FACE = new THREE.Vector3(0, 0, 8), TIP = new THREE.Vector3(0, 20, 0); let k = 0, spin = 0, turn = 0;
  const it = { group, body, meshes: [...A, ...B], surf, gold, rig, drift, lids, uLids: lids.uLids, unit, height, tris: stone.lods.map((g, i) => (g.index.count + metal.lods[i].index.count) / 3),
    /** world positions: between the eyes, the gem on his brow, the tip of the crown, and a place to look from */
    get eye() { return at(0, 0, 9); }, get brow() { return at(0, 4.15, 9.6); }, get tip() { return at(0, M.top, -1); }, get near() { return at(16, -44, 62).setY(group.position.y + 2); },
    open(o) { drift.open(o); if (o !== null) k = o; return it; },
    update(dt, time, world) {
      const cam = world?.engine?.camera?.position; if (cam) { la.update(cam); lb.update(cam); } body.updateWorldMatrix(true, false); eyes.update(body.matrixWorld); drift.update(dt, time, p => lifeAt(world, p.v)); const f = drift.forced ?? lifeAt(world, FACE); lids.update(dt, time, f); const up = drift.forced ?? lifeAt(world, TIP); k = clamp(k + clamp((up > .5 ? 1 : 0) - k, -dt * .25, dt * .16)); turn += (smooth(.75, 1, k) - turn) * Math.min(1, dt * .5); spin += dt * turn;
      orb.begin(); for (let i = 1; i < 12; i++) { const m = SLIP[i], e = 1 - smooth(clamp(i * .045), clamp(i * .045 + .5), k), wob = Math.sin(time * .23 + i * 2.1) * .6 * e; q.setFromAxisAngle(AX, (m[3] + wob) * RAD * e).multiply(q1.setFromAxisAngle(AZ, (m[4] - wob) * RAD * e)); if (i > 1 && i < 6) q.multiply(q1.setFromAxisAngle(AY, spin * (i % 2 ? -.10 : .075) * (1 + i * .12))); if (i === 6) q.multiply(q1.setFromAxisAngle(AY, spin * .7)); v.copy(C[i]).applyQuaternion(q).negate().add(C[i]); v.x += m[0] * e; v.y += (m[1] + .25 * wob) * e; v.z += m[2] * e;
        if (i > 6) { qz.setFromAxisAngle(AZ, spin * (i === 11 ? -.031 : .018)); v.sub(HC).applyQuaternion(qz).add(HC); q.premultiply(qz); } orb.set(i, q, Z, v); }
    },
    solids(world, look = {}) { const g = stone.lods[2].clone(), ix = g.index, tg = g.attributes.aTag, keep = []; for (let i = 0; i < ix.count; i += 3) if (tg.getY(ix.getX(i)) < 2) keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); g.setIndex(keep); world.solids.add(A[0], { albedo: [.46, .35, .25], rough: .85, ...look }, { proxy: g }); const c = new THREE.ConeGeometry(9.5, 26, 14, 3, true); c.translate(0, 20, -1); world.solids.add(B[0], { albedo: [.5, .34, .16], rough: .4, metal: 1 }, { proxy: c }); return it; },
    dispose() { surf.dispose(); gold.dispose(); eyes.dispose(); } };
  void TAU; it.update(0, 0, null); return it;
}
