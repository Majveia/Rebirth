// A bell on a string of light. The string comes down from the sky, so a waiting bell is a gold hairline you can see from the horizon:
// beads of light fall along it while it waits; when it is struck the string swings like a string, and the light climbs instead.
import * as THREE from 'three';
import { makeSurface, surfaceMesh, makeFX } from '../../core/surface.js';
import { lathe } from './shapes.js';
const OUTER = [[.5, 0], [.503, .018], [.492, .05], [.466, .085], [.47, .094], [.462, .104], [.438, .13], [.396, .2], [.352, .31], [.32, .43], [.298, .55], [.288, .635], [.296, .645], [.296, .662], [.286, .672], [.281, .705], [.289, .715], [.289, .728], [.278, .738], [.262, .775], [.228, .82], [.17, .853], [.1, .868], [.085, .872], [.078, .9], [.085, .93], [.06, .945], [0, .95]];
const INNER = [[0, .82], [.14, .81], [.215, .765], [.24, .7], [.25, .6], [.268, .45], [.3, .32], [.345, .2], [.395, .11], [.43, .05], [.455, .012], [.478, 0]];
const SKIN = /* glsl */`
  uniform vec4 uBell; uniform vec3 uHueB; // uBell: light 0..1, strike 0..1, seconds, skin
  float tube(float y, float at, float w){ return smoothstep(w, w*.4, abs(y-at)); }`;
const SURF = /* glsl */`
  vec3 L = vC.xyz; float y = L.y, r = length(L.xz), a = atan(L.z, L.x); bool in_ = vC.w > .5; int skin = int(uBell.w+.5); float lit = uBell.x, hit = uBell.y;
  float band = tube(y, .653, .016)+tube(y, .7215, .014)+tube(y, .094, .014)+smoothstep(.86, .875, y); band = saturate(band); vec3 gold = vec3(1.,.70,.31);
  // an engraved belt of signs between the two mouldings and a procession of arches around the waist
  float n = 24., k = floor(a/TAU*n), u = fract(a/TAU*n)-.5, v = (y-.688)/.030; float h = hash11(k+3.), sig = 1.; { vec2 q = vec2(u*1.7, v); float d = min(abs(length(q-vec2(0.,.0))-.55*step(.3,h)), abs(q.x-(h-.5)*.5)); d = min(d, max(abs(q.y-(hash11(k+9.)-.5)), abs(q.x)-.5)); sig = smoothstep(.13, .06, d)*step(abs(v), .92)*step(abs(q.x), .72); }
  float m = 12., ka = fract(a/TAU*m)-.5, wd = .36; float yy = (y-.17)/.40; float ar = smoothstep(.030, .012, abs(max(abs(ka)-wd*.9*sqrt(saturate((1.04-yy)*2.1)), -(yy-.02)*.3)))*step(0., yy)*step(yy, 1.05);
  float line = saturate(sig+ar*.8)*(in_ ? 0. : 1.); vec2 c = voroEdge(vec2(a*2.3+uBell.w*7., y*6.)); float crack = smoothstep(.022, .008, c.x)*step(.45, fbm(vec2(a*1.1, y*2.3)+uBell.w*3., 3)+.62)*(in_ ? 0. : 1.);
  if (skin == 0){ s.albedo = vec3(.012,.012,.015); s.rough = .13; s.model = M_CLEARCOAT; s.param = 0.; }
  else if (skin == 1){ float p = saturate(fbm(vec3(L*7.), 4)*1.3+.45-y*.3); s.albedo = mix(vec3(.42,.245,.105), vec3(.10,.23,.19), smoothstep(.45,.75,p)); s.metal = 1.-.8*smoothstep(.45,.75,p); s.rough = mix(.34, .78, smoothstep(.4,.75,p)); }
  else if (skin == 2){ float ri = .5+.5*cos(a*9.+y*4.); s.albedo = mix(vec3(.10,.055,.03), vec3(.22,.13,.06), ri); s.rough = .55-.15*ri; s.model = M_FOLIAGE; s.param = .5; }
  else if (skin == 3){ s.albedo = vec3(.78,.80,.86); s.rough = .12; s.model = M_CLEARCOAT; s.param = .55; s.param2 = .6; }
  else { s.albedo = vec3(.02); s.rough = .22+.2*vnoise(L*30.); s.metal = .9; }
  float g = max(band, max(line, crack)); s.albedo = mix(s.albedo, gold, g); s.metal = mix(s.metal, 1., g); s.rough = mix(s.rough, .19, g); if (g > .5) s.model = M_LIT;
  float asleep = .035; s.emissive = uHueB*(line*(asleep+1.4*lit+5.*hit)+crack*(asleep*2.+2.6*lit+9.*hit)+band*(.02+.25*lit+hit));
  if (in_){ s.albedo = mix(s.albedo, gold*.7, .8); s.metal = 1.; s.rough = .35; s.emissive += uHueB*(.02+2.2*lit+16.*hit)*smoothstep(.85, .05, y); s.ao = smoothstep(.9, 0., y)*.7+.3; }`;
let SHARED = null; const geo = () => SHARED ||= { bell: lathe(OUTER, 96), core: lathe(INNER, 64), yoke: new THREE.TorusGeometry(.075, .014, 12, 40), rod: new THREE.CylinderGeometry(.008, .012, .74, 10), clap: new THREE.SphereGeometry(.062, 24, 16) };
const _e = new THREE.Euler();
export class Bell {
  /** pos = the middle of the bell (what you ring). size = its height in metres. skin 0 porcelain, 1 bronze, 2 seed pod, 3 cloud glass, 4 street */
  constructor({ engine, scene, fx, pos, size = 2.6, skin = 0, hue = [1, .55, .17], string = 1100, mirror = true, light = 14 }) {
    Object.assign(this, { engine, size, light }); this.pos = pos.clone(); this.top = pos.y + size * .52; this.t = 1e3; this.lit = 0; this.phase = pos.x * .37 + pos.z * .11; const h = new THREE.Vector3(...hue);
    this.u = { uBell: { value: new THREE.Vector4(0, 0, 0, skin) }, uHueB: { value: h } }; 
    this.surfIn = makeSurface({ name: 'bell-in' + skin, uniforms: this.u, doubleSided: true, vertex: 'vC = vec4(position, 1.);', fragmentPars: SKIN, surface: SURF }); this.group = new THREE.Group(); this.group.position.set(pos.x, this.top, pos.z); scene.add(this.group); const G_ = geo();
    this.surfOut = makeSurface({ name: 'bell-out' + skin, uniforms: this.u, vertex: 'vC = vec4(position, 0.);', fragmentPars: SKIN, surface: SURF });
    const add = (g, s, y, k = 1) => { const m = surfaceMesh(g, s, { dynamic: true, mirror }); m.scale.setScalar(size * k); m.position.y = y * size; this.group.add(m); return m; }; add(G_.bell, this.surfOut, -.985); add(G_.core, this.surfIn, -.985); const y = add(G_.yoke, this.surfOut, -.01); y.position.y = -.02 * size;
    this.tongue = new THREE.Group(); this.tongue.position.y = -.2 * size; this.group.add(this.tongue); for (const [g, yy] of [[G_.rod, -.37], [G_.clap, -.72]]) { const m = surfaceMesh(g, this.surfIn, { dynamic: true, mirror }); m.scale.setScalar(size); m.position.y = yy * size; this.tongue.add(m); }
    // the string
    const N = 160, sp = new Float32Array((N + 1) * 6), uv = new Float32Array((N + 1) * 4), ix = []; for (let i = 0; i <= N; i++) { const k = i / N, hh = string * k * k * k + 0; sp.set([-1, hh, 0, 1, hh, 0], i * 6); uv.set([0, k, 1, k], i * 4); if (i < N) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(sp.length), 3)); sg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); sg.setIndex(ix);
    this.hush = { value: 1 }; this.uS = { ...this.u, uHush: this.hush, uTop: { value: new THREE.Vector4(pos.x, this.top - .02 * size, pos.z, string) } };
    this.string = new THREE.Mesh(sg, makeFX({ name: 'bell-string', uniforms: this.uS, varyings: 'float vH; float vQ; float vPx', vertexPars: 'uniform vec4 uBell, uTop;', vertex: /* glsl */`
      float hh = position.y, t = uBell.z; vec3 c = uTop.xyz+vec3(0., hh, 0.); float e = exp(-t*.55), x = min(hh/38., 1e3); float w1 = 0.; for (int n = 1; n <= 4; n++) w1 += sin(float(n)*x)*cos(t*(17.+2.*float(n))*float(n)*.5)*exp(-t*.5*float(n))/float(n); w1 *= .55*smoothstep(0., 9., hh)*smoothstep(420., 60., hh);
      vec3 V = normalize(uCam-c), side = normalize(cross(vec3(0.,1.,0.), V)); float d = length(uCam-c), px = 2.*uProjInfo.y*uOutRes.w*d; float w = max(.011+.10*uBell.y*e, px*.75); vPx = min(1., .014/(px*.75)+.42); c += side*w1; vH = hh; vQ = position.x; P = c+side*position.x*w*2.4;`,
      fragmentPars: 'uniform vec4 uBell, uTop; uniform vec3 uHueB; uniform float uHush;', fragment: /* glsl */`
      float q = exp(-vQ*vQ*5.8)*smoothstep(1., .8, abs(vQ)); float lit = uBell.x, fall = fract((vH+uTime*46.)/190.), rise = fract((vH-uBell.z*170.)/260.); float bead = mix(pow(fall, 26.), pow(1.-rise, 14.)*1.6, step(.5, lit)); // light comes down to a bell that waits, and goes up from one that rang
      float far = exp(-vH/(uTop.w*.30))*smoothstep(uTop.w, uTop.w*.6, vH); float front = exp(-sq((vH-uBell.z*340.)/(30.+uBell.z*60.)))*step(uBell.z, 6.); float I = uHush*mix(1., .14, uLifeBase)*(.16+.10*sin(uTime*1.3+vH*.02)+1.5*bead*(1.-uLifeBase)+.55*lit+9.*uBell.y*exp(-vH/60.)+7.*front)*far; vec3 c = mix(uHueB, vec3(1.,.93,.80), saturate(I*.25)); o = vec4(c*q*I*vPx*1.5, .3*q*uHush);` }));
    this.string.frustumCulled = false; fx.add(this.string); this.l = { pos: this.pos.clone(), color: new THREE.Color(...hue), radius: 26, intensity: 1.2 }; this.l.pos.y -= size * .4; engine.lights.push(this.l);
  }
  ring() { this.t = 0; this.rung = true; }
  update(dt, t) {
    this.t += dt; this.lit += ((this.rung ? 1 : 0) - this.lit) * Math.min(1, dt * 2.5); const s = this.rung ? Math.exp(-this.t * 1.5) : 0, v = this.u.uBell.value; v.x = this.lit; v.y = s; v.z = this.t;
    const sw = (this.rung ? .42 * Math.exp(-this.t * .32) * Math.sin(this.t * 2.6 + .15) : 0), w = .022 * Math.sin(t * .7 + this.phase) + .012 * Math.sin(t * 1.31 + this.phase * 2); const h = this.swing; this.group.quaternion.setFromEuler(_e.set(sw + w - (h ? h.z : 0), 0, .5 * sw * .3 + .015 * Math.sin(t * .9 + this.phase) + (h ? h.x : 0))); this.tongue.quaternion.setFromEuler(_e.set(-sw * 1.5 - w * 2 + (h ? h.z * 1.3 : 0), 0, w - (h ? h.x * 1.3 : 0))); this.l.intensity = 1.2 + this.light * this.lit * (.8 + .2 * Math.sin(t * 2.1 + this.phase)) + 60 * s;
  }
  /** hang it on something that walks: v = where the middle of the bell is now. It swings the way a weight on a rope swings */
  hang(v, dt) {
    const h = this.swing ||= { p: v.clone(), v: new THREE.Vector3(), x: 0, z: 0, vx: 0, vz: 0 }; if (dt > 0) { const ax = Math.max(-9, Math.min(9, ((v.x - h.p.x) / dt - h.v.x) / Math.max(dt, .008))), az = Math.max(-9, Math.min(9, ((v.z - h.p.z) / dt - h.v.z) / Math.max(dt, .008))); h.v.set((v.x - h.p.x) / dt, 0, (v.z - h.p.z) / dt); h.vx += (-h.x * 5.2 - h.vx * .55 - ax * .34) * dt; h.vz += (-h.z * 5.2 - h.vz * .55 - az * .34) * dt; h.x = Math.max(-.6, Math.min(.6, h.x + h.vx * dt)); h.z = Math.max(-.6, Math.min(.6, h.z + h.vz * dt)); }
    h.p.copy(v); this.pos.copy(v); this.top = v.y + this.size * .52; this.group.position.set(v.x, this.top, v.z); this.uS.uTop.value.set(v.x, this.top - .02 * this.size, v.z, this.uS.uTop.value.w); this.l.pos.set(v.x, v.y - this.size * .4, v.z);
  }
  /** what the story needs to know */
  spec(extra = {}) { return { pos: this.pos, reach: 24, onRing: () => this.ring(), ...extra }; }
  dispose() { this.surfOut.dispose(); this.surfIn.dispose(); this.string.material.dispose(); }
}
