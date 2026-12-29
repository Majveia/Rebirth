// Between two worlds: through the Eye, down a clockwork of light, into one ring on black (the new world is built while it breathes), and out of the sky.
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { makeFX } from '../core/surface.js';
import { SKINS, WORLD_IDS } from './orrery.js';
import { Track, mix, sat, smooth, smoother, swell } from './tracks.js';

const FULL = 'P = uCam+uCamFwd+uCamRight*position.x*uProjInfo.x*1.02+uCamUp*position.y*uProjInfo.y*1.02;';
const HUES = { nox: [[1, .56, .2], [.5, .62, 1]], aurum: [[1, .48, .16], [1, .22, .42]], sylva: [[.1, 1, .5], [.5, .16, 1]], caelum: [[1, .55, .48], [.45, .62, 1]], vesper: [[1, .08, .52], [.05, .72, 1]], omega: [[1, .8, .55], [1, .3, .08]], dream: [[.7, .4, 1], [.2, 1, .8]] };
const hue = id => HUES[id.split(':')[0]] || HUES.dream;

/** black with one gold ring; the ring opens and is the door. Lives above every world. */
export class Wipe {
  constructor(engine) { this.u = { uWipe: { value: new THREE.Vector4(.1, 0, 1, 0) } }; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), makeFX({ name: 'wipe', blend: 'over', depthTest: false, uniforms: this.u, vertex: FULL, fragmentPars: 'uniform vec4 uWipe;', // radius (half heights), black outside, ring gain, black inside
    fragment: 'vec2 q = (gl_FragCoord.xy*uRes.zw*2.-1.)*vec2(uRes.x/uRes.y, 1.); float r = length(q), px = 2.*uRes.w, R = uWipe.x, d = r-R, w = max(px*1.1, .0035*(1.+R)); float th = atan(q.y, q.x), n = 1.+.35*gnoise(vec2(th*3., uTime*1.4)); float out_ = smoothstep(-px, px, d); float a = max(out_*uWipe.y, (1.-out_)*uWipe.w); vec3 c = vec3(1.,.66,.30)*(exp(-d*d/(w*w))*5.+.05*w/(abs(d)+w)*exp(-abs(d)*3.)*6.)*uWipe.z*n; o = vec4(c, max(a, .001));' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 99; this.mesh.visible = false; this.engine = engine; engine.fx.add(this.mesh); }
  set(radius, outside, ring, inside = 0) { this.u.uWipe.value.set(radius, outside, ring, inside); this.mesh.visible = outside > .001 || ring > .001 || inside > .001; }
}

class Passage {
  constructor(engine, from, to) {
    const A = hue(from), B = hue(to), i = WORLD_IDS.indexOf(to.split(':')[0]); this.engine = engine;
    this.u = { uP: { value: new THREE.Vector4(0, 0, 0, i < 0 ? 2 : i) }, uQ: { value: new THREE.Vector4(1, 0, 1, 0) }, uHues: { value: [...A, ...B].map(c => new THREE.Vector3(...c)) } }; // uP: depth, seconds, roll; uQ: gain, planet radius, thread gain, collapse
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), makeFX({ name: 'passage', blend: 'over', depthTest: false, uniforms: this.u, vertex: FULL, fragmentPars: `uniform vec4 uP, uQ; uniform vec3 uHues[4]; ${SKINS}`, fragment: /* glsl */`
      vec2 q = (gl_FragCoord.xy*uRes.zw*2.-1.)*vec2(uRes.x/uRes.y, 1.); q = rot2(uP.z)*q; float asp = uRes.x/uRes.y, px = 2.*uRes.w, r = length(q), th = atan(q.y, q.x), t = uP.y; vec3 c = vec3(0); vec3 h0 = mix(uHues[0], uHues[2], smoothstep(.25,.75,uQ.w*0.+saturate(uP.x*.004))), h1 = mix(uHues[1], uHues[3], smoothstep(.25,.75,saturate(uP.x*.004)));
      float pr = uQ.y; if (r < pr*1.9){ float z = sqrt(max(0., 1.-r*r/(pr*pr))); vec3 glow, air, n = vec3(q/pr, z), m = n; m.xz = rot2(t*.06)*m.xz; vec3 al = skin(int(uP.w+.5), m, t, length(fwidth(q))/pr, glow, air); float nl = dot(n, normalize(vec3(-.55,.45,.55))); if (r < pr) c = al*smoothstep(-.1,.6,nl)*(saturate(nl)+.08)*2.4+glow*(1.-.8*smoothstep(0.,.4,nl))+air*pow(1.-z, 3.)*(.3+1.4*smoothstep(-.3,.5,nl)); else c = air*exp(-(r-pr)/pr*9.)*(.3+smoothstep(-.6,.8,nl))*1.1; }
      for (int i = 0; i < 18; i++){ // rings of a great clock, each on its own plane, passing
        float SP = 7., k = floor(uP.x/SP)+float(i)+1., dz = k*SP-uP.x; vec3 h = vec3(hash11(k*7.+1.), hash11(k*7.+2.), hash11(k*7.+3.)); float R = 2.2+3.4*h.x*h.x, f = dz*.62; vec2 p = q*f; float rr = length(p), d = abs(rr-R), foot = px*f*1.05, w = max(.018+.05*step(.8, h.y), foot); float fade = exp(-dz*.020)*smoothstep(.4, 5., dz); if (d > 2.6) continue;
        float spin = (h.y-.5)*1.4*t+h.z*TAU, a = th+spin, gap = smoothstep(-.02,.02, cos(a*floor(1.+h.z*3.)+h.x*9.)+.55+.45*step(.5, h.z)); float e = exp(-d*d/(w*w)*1.6)*min(1., .018/foot+.35); float N = floor(24.+96.*h.z), cell = abs(fract(a/TAU*N)-.5)/N*TAU*R, L = .16+.22*step(mod(floor(a/TAU*N), 5.), .5); e += smoothstep(.012+foot, .004, cell)*step(R, rr)*step(rr, R+L)*.7*saturate(.05/foot); float R2 = R+L+.10; e += smoothstep(max(.007, foot), 0., abs(rr-R2))*.5*min(1., .02/foot);
        vec3 col = mix(vec3(1.,.66,.28), mix(h0, h1, h.y), .55*step(.45, h.x)); c += col*(e*gap*(1.+3.*pow(.5+.5*cos(a-t*3.*(h.x-.5)*4.), 30.))+.012/(d+.05)*gap*.35)*fade*1.25; }
      float iz = 1./max(r, .02); for (int j = 0; j < 14; j++){ // threads of the old song, running ahead
        float g = float(j)/14., R = 1.25+1.1*fract(g*5.3), z = R*iz/.62, ph = g*TAU+(z+uP.x)*.035*(fract(g*7.)>.5 ? 1. : -1.)+.20*sin(z*.24+t*3.4+g*20.)*exp(-z*.02); float dl = abs(mod(th-ph+PI, TAU)-PI)*r, w = max(px*1.15, .0012*iz); float ln = exp(-dl*dl/(w*w))+.0011/(dl+.012); c += mix(h0, h1, g)*ln*exp(-z*.016)*smoothstep(1.4, .5, r*.6)*uQ.z*(.5+2.5*pow(.5+.5*sin((z+uP.x*1.6)*.12-t*8.+g*40.), 16.)); }
      c *= smoothstep(uQ.w*2.4, uQ.w*2.4+.25, 3.2-r); o = vec4(c*uQ.x, 1.);` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 90; engine.fx.add(this.mesh);
  }
  dispose() { this.engine.fx.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** through the Eye. opts: { to, load } */
export function dive(ctx, dir, { to, load }) {
  const { world, engine, player, rig, audio, ui, pilgrim } = ctx, eye = world.story.eye, from = world.realm.id, wipe = dir.wipe; let pass = null, phase = 'fall', T0 = 0, done = false, arrival = null; const V = (...a) => new THREE.Vector3(...a);
  const r = dir.rigCamera(), cam0 = r.pos.clone(), look0 = r.target.clone(), fov0 = r.fov, hero0 = player.pos.clone(), C = eye?.pos?.clone() || hero0.clone(), R = eye?.radius || 8; const seconds = F.test ? .4 : 1.15;
  const put = (p, v, yaw, state) => { player.pos.copy(p); player.vel.copy(v); if (yaw !== undefined) player.yaw = yaw; if ('puppet' in player) player.puppet = { pos: p, vel: v, yaw: player.yaw, state }; };
  const FALL = 2.5, PASS = 4.6, OUT = 7.4; const hero = V(), v = V();
  const film = {
    dur: 1e9, bars: true, skippable: false, handover: null,
    update(t, dt, c) {
      c.roll = 0; c.up.set(0, 1, 0);
      if (phase === 'fall') { // the last step, the slow top of the arc, then down
        const k = sat(t / .95), g = t < .95 ? 0 : t - .95; hero.lerpVectors(hero0, C, smoother(0, 1, k)); hero.y = mix(hero0.y, C.y, k) + Math.sin(k * Math.PI) * 2.6 - 24 * g * g; v.set(0, t < .5 ? 5 : -8 - 40 * g, 0); put(hero, v, undefined, 'fall');
        const b = smoother(0, 1.7, t), over = V(C.x + (cam0.x - C.x) * .16, C.y + R * .95 + 3.5, C.z + (cam0.z - C.z) * .16); c.pos.lerpVectors(cam0, over, b); c.pos.y -= 26 * Math.pow(Math.max(0, t - 1.45), 2); c.look.lerpVectors(look0, V(C.x, C.y - 6, C.z), smoother(0, 1.1, t)); c.fov = mix(fov0, 78, smoother(.7, FALL, t)); c.roll = 1.1 * smoother(1.1, FALL, t); wipe.set(3, 0, 0);
        if (t > FALL || c.pos.y < C.y + 1.1) { phase = 'pass'; T0 = t; pass = new Passage(engine, from, to); if (pilgrim.group) pilgrim.group.visible = false; engine.cut(); }
      } else if (phase === 'pass') {
        const k = t - T0; pass.u.uP.value.set(10 * k + 9.5 * k * k, k, .5 * Math.sin(k * .6) + 1.1 * smooth(0, PASS, k), pass.u.uP.value.w); const end = smooth(PASS - 1.15, PASS - .15, k); pass.u.uQ.value.set(smooth(0, .35, k) * (1 - end), .05 + .95 * Math.pow(k / PASS, 4.2), 1 - smooth(PASS - 1.4, PASS - .6, k), 0); wipe.set(mix(2.6, .085, Math.pow(end, .55)), end, end * .9);
        c.pos.copy(cam0); c.look.copy(look0); c.fov = 60;
        if (k > PASS) { phase = 'load'; pass.dispose(); pass = null; wipe.set(.085, 1, .9, 1); dir.veil.busy(true); dir.veil.black(1, F.test ? 0 : .25).then(async () => { try { await load(); } finally { done = true; } }); }
      } else if (phase === 'load') { wipe.set(.085, 1, .9, 1); if (done) { phase = 'out'; T0 = t + .15; const p = world.realm.spawn || [0, 0, 0], yaw = world.realm.yaw || 0, f = V(-Math.sin(yaw), 0, -Math.cos(yaw)), alt = world.realm.cine?.arriveHeight ?? 190, back = world.realm.cine?.arriveBack ?? 230; const g = world.groundAt(p[0], p[2]), land = V(p[0], Math.max(g, p[1]), p[2]); arrival = { f, yaw, a: land.clone().addScaledVector(f, -back).setY(land.y + alt), b: land.clone().addScaledVector(f, -18).setY(land.y + 7), land }; engine.cut(); dir.veil.black(0, F.test ? 0 : .5); dir.veil.busy(false); if (pilgrim.group) pilgrim.group.visible = true; audio.state?.('sleep'); } c.fov = 60; }
      else { // out of the sky
        const k = Math.max(0, t - T0), A = arrival, s = sat(k / OUT), e = 1 - Math.pow(1 - s, 1.7); hero.lerpVectors(A.a, A.b, e); hero.y = mix(A.a.y, A.b.y, Math.pow(s, .8)) + Math.sin(k * 1.1) * 1.2; v.copy(A.f).multiplyScalar(mix(46, 14, e)); v.y = -mix(24, 4, s); put(hero, v, A.yaw, k < 1.4 ? 'fall' : 'glide');
        const side = V(-A.f.z, 0, A.f.x), w = smoother(.5, 4.6, k); c.pos.copy(hero).addScaledVector(A.f, mix(-1.5, -6.5, w)).addScaledVector(side, 1.6 * swell(0, 2, 3, 6, k)); c.pos.y += mix(9, 1.9, w); c.look.copy(hero).addScaledVector(A.f, mix(6, 26, w)); c.look.y += mix(-16, .3, w); c.fov = mix(84, 60, smoother(0, 4.5, k)); c.roll = .12 * Math.sin(k * .8) * (1 - w);
        wipe.set(.085 + 3.4 * Math.pow(smooth(0, 1.35, k), 2.2), 1, 1 - smooth(.7, 1.3, k), 1 - smooth(0, .3, k)); if (k > 1.4) wipe.set(3, 0, 0); if (!film.said && k > 1.5) { film.said = true; ui.realmTitle(world.realm.name, world.realm.title); } if (!film.spoke && k > 4.2 && world.realm.id !== 'nox') { film.spoke = true; dir.say(world.realm.id.split(':')[0]); } if (!film.wide && k > OUT - 2.6) { film.wide = true; dir.veil.bars(false); film.handover = [t, t + 2.6]; film.dur = t + 2.6; rig.yaw = A.yaw; rig.snap?.(); }
      }
    },
    dispose() { pass?.dispose(); wipe.set(3, 0, 0); if ('puppet' in player) player.puppet = null; if (arrival) { player.pos.copy(hero); player.vel.copy(v); player.yaw = arrival.yaw; player.launch?.(hero, v, 'glide'); } if (pilgrim.group) pilgrim.group.visible = true; },
  }; void seconds; void swell; return film;
}

/** the wave runs to the horizon and the camera lets you see it; touch anything and it is yours again */
export function reveal(ctx, dir, { pos } = {}) {
  const own = ctx.world.realm.cine?.reveal?.(ctx, dir, { pos }); if (own) return own; // this world has its own way to show it
  const { player, world } = ctx, r = dir.rigCamera(), c0 = r.pos.clone(), t0 = r.target.clone(), fov = r.fov, out = new THREE.Vector3().subVectors(t0, c0).setY(0).normalize(), vista = world.realm.cine?.vista; if (vista) out.set(vista[0], 0, vista[1]).normalize(); const a0 = Math.atan2(c0.x - t0.x, c0.z - t0.z), a1 = Math.atan2(-out.x, -out.z); let da = (a1 - a0 + Math.PI * 3) % (Math.PI * 2) - Math.PI; void pos;
  return { dur: 11.5, soft: true, bars: true, handover: [9, 11.5], cues: [[8.6, () => dir.veil.bars(false)]], update(t, dt, c) { const k = smoother(0, 5.5, t), a = a0 + da * k + .16 * smooth(3, 11, t), d = mix(c0.distanceTo(t0), 21, k), h = mix(c0.y - t0.y, 6.5, k); c.look.set(player.pos.x, player.pos.y + 1.45, player.pos.z); c.pos.set(c.look.x + Math.sin(a) * d, c.look.y + h, c.look.z + Math.cos(a) * d); const g = world.groundAt(c.pos.x, c.pos.z, c.pos.y + 30) + .8; if (c.pos.y < g) c.pos.y = g; c.look.addScaledVector(out, 30 * k); c.look.y += mix(0, 9, smoother(2, 9, t)); c.fov = mix(fov, 66, k); c.roll = 0; c.up.set(0, 1, 0); } };
}
