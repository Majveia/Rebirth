// What they do when they stand still. After a while standing becomes one of the pictures they were drawn from: the raven on the forearm, a flower that comes apart in the open palm
// and heals again, both hands on the planted sword, a small red moon over the claws, a black candle with a white flame. Here the pictures are chosen (`anim.vignette`, posed by anim.js) and
// the three small things are made; raven.js and sword.js do the other two.
//   update(dt, a, e, energy, show, player)   present(fresh)   hold(name | null | undefined): keep one picture · none · back to choosing by itself
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { makeSurface, surfaceMesh, makeFX } from '../core/surface.js';
import { B, ARM, HAND, unit } from './skeleton.js';
import { clamp, mix, ss, add, mix3, qrot } from './anim.js';
import { hero, HERO, VPARS } from './body.js';
import { INK } from './ink.js';
import { rng } from './sword.js';
import { SUNSEEN } from './hair.js';

const { sin, cos, exp, hypot, max, min, PI } = Math, TAU = PI * 2, UP = [0, 1, 0], mir = v => [-v[0], v[1], v[2]];
const PICTURES = [['raven', 21], ['petals', 27], ['planted', 17], ['moon', 20], ['candle', 22]], LOOP = 15.5; // seconds of each · how long the flower takes to fall and to heal
const PALM = add(add(ARM.w, HAND.h, .074), HAND.n, .018), CUP = add(add(ARM.w, HAND.h, .125), HAND.n, .045), TALL = .255, THICK = .0125;
/** a hand as a small thing in it feels it: palm, cup of the fingers, out of the palm, towards the thumb */
const hand = (a, left) => { const b = left ? B.handL : B.handR, m = left ? mir : v => v, Q = a.Q[b]; return { palm: a.at(b, m(PALM)), cup: a.at(b, m(CUP)), n: qrot(Q, m(HAND.n)), l: qrot(Q, m(HAND.l)), h: qrot(Q, m(HAND.h)) }; };
const attrs = (g, o) => { for (const k in o) g.setAttribute(k, new THREE.Float32BufferAttribute(o[k][0], o[k][1])); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g; };
const weave = (T, o, w, h) => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) { const a = o + i * (w + 1) + j, b = a + w + 1; T.push(a, a + 1, b, a + 1, b + 1, b); } };

function flower(q) {
  const n = q === 'low' ? 54 : 118, W = 2, H = q === 'low' ? 3 : 5, P = [], T = [], A = [], C = [], r = rng(77); for (let i = 0; i <= H; i++) for (let j = 0; j <= W; j++) P.push(j / W * 2 - 1, i / H, 0); weave(T, 0, W, H);
  for (let i = 0; i < n; i++) { const o = ((i + .5) / n) ** .86; A.push(o, i * 2.39996 + (r() - .5) * .35, r(), r()); C.push(r(), r(), r(), r()); }
  const g = new THREE.InstancedBufferGeometry(); attrs(g, { position: [P, 3], normal: [new Float32Array(P.length), 3], uv: [new Float32Array(P.length / 3 * 2), 2] }); g.setIndex(T); g.setAttribute('iA', new THREE.InstancedBufferAttribute(Float32Array.from(A), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(Float32Array.from(C), 4)); g.instanceCount = n; g.userData.tris = n * W * H * 2; return g;
}
// one petal. o 0 heart … 1 rim. It sits on its stem, lets go, rises in a slow spiral, and later finds its way back
const PETAL = /* glsl */`
void petal(vec2 e, vec3 at, vec4 t, out vec3 p, out vec3 n){ float o = iA.x, ph = iA.y, fall = 3.2+(1.-o)*4.6+iA.z*.9, back = ${(LOOP - .5).toFixed(2)}-(1.-iA.w*.5)*.8-o*2.6, s = max(min(t.x-fall, (back-t.x)*1.35), 0.);
  float L = mix(.026, .060, pow(o, .7))*(.86+.28*iC.x), a0 = mix(.06, 1.50, pow(o, 1.25))+(iC.y-.5)*.20, bend = mix(-1.05, .50, smoothstep(.35, 1., o))+(iC.z-.5)*.40, loose = smoothstep(0., .9, s); a0 = mix(a0, .9, loose*.6); bend = mix(bend, -1.1, loose); a0 += .05*sin(t.x*1.7+ph)*(1.-loose);
  float v = e.y, w = L*(.29+.11*iC.w)*mix(.30, 1., smoothstep(0., .35, v)), a1 = a0+bend*v, x = L*(cos(a0)-cos(a1))/bend, y = L*(sin(a1)-sin(a0))/bend; // an arc
  vec3 q = vec3(.003+.010*o+x, .022*(1.-o)+y, e.x*w), m = vec3(-cos(a1), sin(a1), 0.); q += m*e.x*e.x*w*.42; m = normalize(m-vec3(0., 0., e.x*.75)); float c = cos(ph), z = sin(ph); q = vec3(c*q.x-z*q.z, q.y, z*q.x+c*q.z); m = vec3(c*m.x-z*m.z, m.y, z*m.x+c*m.z);
  if (s > 0.){ vec3 k = normalize(iC.xyz-.5+1e-3); float g = s*(1.1+2.2*iC.w)*min(1., s), cg = cos(g), sg = sin(g); vec3 mid = vec3(c*.5, .3, z*.5)*L; q -= mid; q = q*cg+cross(k, q)*sg+k*dot(k, q)*(1.-cg); m = m*cg+cross(k, m)*sg+k*dot(k, m)*(1.-cg); q += mid; q *= 1.-smoothstep(3.6, 6., s);
    float an = ph+s*(.75+.5*iA.w), rr = (.022*s+.018*s*s*.6)*(.5+iA.z); q += vec3(cos(an)*rr, .035*s+.034*s*s*(.7+.6*iC.y), sin(an)*rr)+vec3(sin(s*1.9+ph), 0., cos(s*1.6+ph*2.))*.02*s+vec3(t.z, 0., t.w)*s*s*.010; }
  p = at+q*t.y; n = m; }
`;
function candle(q) {
  const W = q === 'low' ? 9 : 20, H = q === 'low' ? 14 : 30, P = [], N = [], U = [], T = [], runs = [[.4, .34, 1], [1.5, .16, .8], [2.6, .50, 1.1], [3.9, .24, .9], [5.1, .42, 1]]; // where wax ran down, how far, how much
  const rad = (an, h) => { let r = THICK * (1 - .03 * h) + .0006 * sin(an * 3 + h * 9); for (const [a, l, w] of runs) { let d = Math.abs(Math.atan2(sin(an - a), cos(an - a))) * THICK, e = h - (1 - l), k = e > 0 ? 1 : exp(-((e / .018) ** 2)); r += w * .0030 * exp(-((d / .0032) ** 2)) * k * (1 + .55 * exp(-(((e - .01) / .022) ** 2))); } return r; };
  for (let i = 0; i <= H + 2; i++) for (let j = 0; j <= W; j++) { const an = j / W * TAU, h = min(i / H, 1), k = i > H ? (i === H + 1 ? .72 : 0) : 1, r = rad(an, h) * k, y = h * TALL + (i > H ? (i === H + 1 ? -.0015 : -.0045) : (sin(an * 2 + 1) * .0022 + sin(an * 3) * .0012) * ss(.93, 1, h)), d = .02, dr = (rad(an + d, h) - rad(an - d, h)) / (2 * d); P.push(cos(an) * r, y, sin(an) * r); const n = i > H ? UP : unit([cos(an) + sin(an) * dr / max(r, .001), 0, sin(an) - cos(an) * dr / max(r, .001)]); N.push(...n); U.push(an, h); } weave(T, 0, W, H + 2);
  const o = P.length / 3; for (let i = 0; i <= 3; i++) for (let j = 0; j <= 4; j++) { const an = j / 4 * TAU, h = i / 3; P.push(cos(an) * .0011 + .0016 * h * h, TALL - .004 + .013 * h, sin(an) * .0011); N.push(cos(an), 0, sin(an)); U.push(an, 1.1 + h); } weave(T, o, 4, 3); return attrs(new THREE.BufferGeometry(), { position: [P, 3], normal: [N, 3], uv: [U, 2] }).setIndex(T.reverse()); // the other way round: a candle is seen from outside
}
const quad = () => attrs(new THREE.BufferGeometry(), { position: [[-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3], normal: [new Float32Array(12), 3], uv: [new Float32Array(8), 2] }).setIndex([0, 1, 2, 1, 3, 2]);

export class Keepsakes {
  constructor(engine) {
    const q = F.quality?.id || 'high'; Object.assign(this, { engine, group: new THREE.Group(), still: 0, name: null, k: 0, next: 0, left: 0, held: undefined, t: 0, bloom: 0, at: null, first: true, lamp: { pos: new THREE.Vector3(), color: new THREE.Color(), radius: 2.4, intensity: 0 }, s: { petals: 0, moon: 0, candle: 0 } }); this.group.name = 'keepsakes';
    const v4 = () => ({ value: new THREE.Vector4() }), v3 = () => ({ value: new THREE.Vector3() }), u = this.u = { ...hero, uAt: v3(), uAtP: v3(), uT: v4(), uTp: v4(), uUp: { value: new THREE.Vector3(0, 1, 0) }, uUpP: { value: new THREE.Vector3(0, 1, 0) }, uAirK: v3(), uK: v4() };
    const vp = `${VPARS}uniform vec3 uAt, uAtP, uUp, uUpP; uniform vec4 uT, uTp, uK; mat3 stand(vec3 y){ vec3 x = normalize(cross(y, vec3(.02, .1, 1.))), z = cross(x, y); return mat3(x, y, z); }`, add_ = (g, o, name) => { const m = surfaceMesh(g, makeSurface({ name, uniforms: u, vertexPars: vp, ...o }), { cull: false, name }); m.visible = false; this.group.add(m); return m; };
    // ---- petals: bone white, thin enough for light to come through, veined with ink
    this.petals = add_(flower(q), { doubleSided: true, attributes: 'in vec4 iA, iC;', alphaTest: true, varyings: 'vec3 vE; flat vec3 vI', vertexPars: vp + PETAL, vertex: 'vec3 n1; petal(position.xy, uAt, uT, P, N); petal(position.xy, uAtP, uTp, PP, n1); vE = vec3(position.xy, mix(.026, .060, pow(iA.x, .7))); vI = vec3(iA.x, iC.x, iA.y);', fragmentPars: HERO + INK + SUNSEEN, surface: /* glsl */`
      float u = vE.x, v = vE.y, L = vE.z, hw = L*.34*mix(.30, 1., smoothstep(0., .35, v)), shape = pow(saturate(sin(3.*pow(v, .70)+.10)), .75)*(.95+.05*sin(v*17.+vI.z)), end = 1.-.10*exp(-sq(u/.20))*vI.y; if (abs(u) > shape || v > end) discard;
      #ifndef SHADOW_FRAG
      // veins and edge are lines of ink
      float px = pxAt(vWP), vein = strokes(u*L*.34*(1.-.45*v)+vI.z*.013, v*L, .30+.45*(1.-v)+.35*(1.-lightness(vWP, s.N, 1.))), rim = min((shape-abs(u))*hw, (end-v)*L), near = saturate(1.6-px/.0024); vec3 alb = mix(vec3(.40, .30, .28), vec3(.62, .595, .55), smoothstep(0., .55, v))*mix(.86, 1.06, vI.y);
      alb *= 1.-.80*vein*saturate(1.3-px/.0016); alb *= mix(1., .08+.92*smoothstep(.15, 1.05, rim/max(px*.85, .00035)), near); float ao = mix(.38, 1., smoothstep(0., .6, v+vI.x*.35));
      { // paper-thin: light from behind comes through. Their white is kept from the deep gold of the ring
        vec3 H = uHalo.xyz-vWP; float d2 = dot(H, H), nl = dot(s.N, uSunDir), sky = lum(textureLod(tEnv, vec3(0., .35, -1.), 6.).rgb*uAmbient); H *= inversesqrt(d2+1e-5); vec3 E = (textureLod(tEnv, s.N, 5.).rgb*.75+textureLod(tEnv, -s.N, 5.).rgb*.35)*uAmbient*ao+uSunColor*sunSeen(vWP)*(saturate(nl)+.45*saturate(-nl))*mix(.5, 1., ao)+vec3(1., .82, .60)*uHalo.w*.16*(.45+.55*abs(dot(s.N, H)))/(.22+d2*4.5)+vec3(.55, .70, 1.)*.034/(1.+26.*sky);
        s.emissive = alb*E+rimLight(vWP, s.N, V, 20., .03, .4); s.albedo = vec3(0); s.model = M_UNLIT; s.param = 0.; s.ao = 1.; }
      #endif
    ` }, 'keepsake-petals');
    // ---- the red moon
    const ball = new THREE.SphereGeometry(1, q === 'low' ? 12 : 26, q === 'low' ? 8 : 16); ball.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.moon = add_(ball, { varyings: 'vec3 vB', shadow: false, vertex: 'vB = position; P = uAt+position*uK.x; PP = uAtP+position*uK.x; N = position;', fragmentPars: `${HERO}uniform vec4 uK;`, surface: /* glsl */`
      float day = saturate(lum(textureLod(tEnv, vec3(0., .35, -1.), 6.).rgb*uAmbient)*5.); vec3 b = normalize(vB); b.xz = rot2(uTime*.05)*b.xz; float sea = smoothstep(.40, .62, fbm(b*2.1+4., 4)), pock = 0.; for (int i = 0; i < 2; i++){ float f = i == 0 ? 5. : 11.; vec3 c = floor(b*f), d = b*f-c-.5-(hash33(c)-.5)*.5; float r = length(d); pock += (smoothstep(.36, .28, r)*-.10+smoothstep(.10, .0, abs(r-.33))*.16)*step(.45, hash13(c+3.)); } float nv = saturate(dot(s.N, V));
      s.model = M_UNLIT; s.param = 0.; s.albedo = vec3(0); s.emissive = mix(vec3(1., .060, .090), vec3(1., .17, .18), saturate(sea*.8+pock))*(1.+.55*nv)*(.62+.40*sea+pock)*uK.y*mix(.42, 1., day)+vec3(1., .20, .24)*pow(1.-nv, 2.)*.9*uK.y;
    ` }, 'keepsake-moon');
    // ---- the black candle: it is drawn upwards out of the fist, then it burns
    this.candle = add_(candle(q), { varyings: 'vec3 vB; vec2 vW', vertex: 'vec3 b = vec3(position.x, position.y-.070, position.z); P = uAt+stand(uUp)*b; PP = uAtP+stand(uUpP)*b; N = stand(uUp)*normal; vB = position; vW = uv;', alphaTest: true, fragmentPars: `${HERO}uniform vec4 uK;`, surface: /* glsl */`
      float h = vB.y/${TALL}, cut = uK.z*1.12; if (h > cut) discard; float lit = uK.w*exp(-(1.-min(h, 1.))*${TALL}/.030), wick = step(1.05, vW.y); s.albedo = mix(vec3(.0052, .0047, .0054), vec3(.008), wick); s.rough = mix(.56, .9, wick)+.12*vnoise(vB*260.); s.metal = .85; s.emissive += vec3(1., .36, .13)*lit*lit*.10+vec3(1., .72, .44)*pow(lit, 9.)*.20*(1.-wick)+vec3(1., .42, .10)*wick*uK.w*smoothstep(1.7, 2.1, vW.y)*3.+LIGHT*exp(-(cut-h)*60.)*(1.-step(1.1, cut))*4.+rimLight(vWP, s.N, V, 40., .05, .28);
    ` }, 'keepsake-candle');
    // ---- light one can almost touch
    const sprite = (name, o) => { const m = new THREE.Mesh(quad(), makeFX({ name, uniforms: u, ...o })); m.name = name; m.frustumCulled = false; m.visible = false; engine.fx.add(m); return m; };
    this.glow = sprite('keepsake-glow', { varyings: 'vec2 vQ', vertexPars: 'uniform vec3 uAt; uniform vec4 uK;', vertex: 'vec2 q = vec2(position.x, position.y*2.-1.); vQ = q; vec3 v = normalize(uCam-uAt), r = normalize(cross(vec3(0., 1., 0.), v)), y = cross(v, r); P = uAt+v*uK.x*1.05+(r*q.x+y*q.y)*uK.x*9.;', fragmentPars: 'uniform vec4 uK;', fragment: 'float r = length(vQ)*9.; if (r > 9.) discard; float a = (exp(-max(r-1., 0.)*2.6)*.16*step(.98, r)+exp(-r*.75)*.022)*mix(.6, 1., saturate(lum(textureLod(tEnv, vec3(0., .35, -1.), 6.).rgb*uAmbient)*5.)); o = vec4(vec3(1., .16, .20)*a*uK.y*(1.-smoothstep(6., 9., r)), 0.); o.a = saturate(lum(o.rgb))*.25;' });
    this.flame = sprite('keepsake-flame', { varyings: 'vec2 vQ', vertexPars: 'uniform vec3 uAt, uUp, uAirK; uniform vec4 uK; uniform vec4 uT;', vertex: `vec2 q = vec2(position.x, position.y*1.9-.42); vQ = q; vec3 w = uAt+uUp*${(TALL - .070 + .004).toFixed(4)}, v = normalize(uCam-w), r = normalize(cross(vec3(0., 1., 0.), v)); float y = max(q.y, 0.); P = w+v*.006+r*q.x*.040+vec3(0., 1., 0.)*q.y*.062+(uAirK*.012+r*.006*sin(uTime*6.1+y*3.))*y*y*uK.w;`, fragmentPars: 'uniform vec4 uK;', fragment: /* glsl */`
      float x = vQ.x*.040, y = vQ.y*.062, n = vnoise(vec2(uTime*7., 1.))*.5+vnoise(vec2(uTime*2.3, 9.))*.5, H = .044*(.86+.28*n)*uK.w, t = y/max(H, 1e-4), w = .0074*sqrt(saturate(t*1.6+.10))*pow(saturate(1.-t), .62)*1.35, d = abs(x)-w, in_ = smoothstep(.0011, -.0016, d)*step(-.05, t)*step(t, 1.);
      vec3 body = mix(vec3(1., .86, .66), vec3(1., .97, .90), smoothstep(.12, .5, t))*mix(.55, 1., smoothstep(.02, .32, t+abs(x)/.02)); float r = length(vec2(x, y-.017)); o = vec4(body*in_*7.5+vec3(.16, .28, 1.)*in_*exp(-t*16.)*1.2+vec3(1., .74, .46)*(exp(-r/.0085)*.75+exp(-r/.021)*.16)*uK.w*(1.-smoothstep(.030, .044, r)), 0.); o *= smoothstep(1., .82, abs(vQ.x)); o.a = saturate(lum(o.rgb)*.25)*.45;` });
    this.tris = this.petals.geometry.userData.tris;
  }
  hold(name) { this.held = name; }
  /** which picture, and how far into it. Any step, any call ends it at once */
  choose(dt, a, show, player) {
    const v = hypot(a.vel.x, a.vel.y, a.vel.z), tc = G.uCall.value.w, quiet = show > .99 && !F.director?.active && v < .25 && player.grounded !== false && !(tc >= 0 && tc < 4.5) && a.w.idle > .85; this.still = quiet ? this.still + dt : 0;
    if (!quiet && this.held === undefined && this.name) { this.k = max(0, this.k - dt * 3.4); if (this.k <= 0) this.name = null; this.left = 0; }
    else if (this.held !== undefined) { if (this.name !== this.held) { this.k -= dt * 1.4; if (this.k <= 0 || !this.name) { this.name = this.held; this.k = 0; this.t = 0; } } else if (this.name) this.k = min(1, this.k + dt * .85); }
    else if (this.still > 1.5) { if (this.name && this.left > 0) { this.k = min(1, this.k + dt * .85); this.left -= dt; } else if (this.name) { this.k -= dt * .8; if (this.k <= 0) this.name = null; } else { const first = this.still < 4, i = first ? 0 : (this.next = this.next % (PICTURES.length - 1) + 1); [this.name, this.left] = PICTURES[i]; this.k = 0; this.t = 0; } } // the bird always comes first
    this.k = clamp(this.k); a.vignette = this.name ? { name: this.name, k: ss(0, 1, this.k) } : null;
  }
  update(dt, a, e, energy, show, player) {
    this.choose(dt, a, show, player); this.t += dt; const { u, s, name, t } = this, org = a.org, want = n => ss(.55, 1, a.pic ? a.pic[n] || 0 : name === n ? this.k : 0), near = (k, v, up, dn) => s[k] += clamp(v - s[k], -dt * dn, dt * up);
    let at = null, tilt = UP; const L = hand(a, true), R = hand(a, false), open = h => ss(.35, .75, h.n[1]);
    // the pose decides where a thing appears, and whether it does: no open hand, no flower
    { const h = L.n[1] > R.n[1] ? L : R; near('petals', want('petals') * open(h), .8, 1.6); if (s.petals > .001) at = add(add(h.palm, h.n, .016), UP, .062 + .006 * sin(t * 1.1)); }
    { const h = R.n[1] > .3 || R.n[1] > L.n[1] ? R : L; near('moon', want('moon') * open(h), .7, 1.8); if (s.moon > .001) at = add(h.cup, UP, .098 + .010 * sin(t * .9) - .06 * (1 - ss(0, 1, s.moon))); }
    { const h = L.l[1] > R.l[1] ? L : R; near('candle', want('candle') * ss(.45, .8, h.l[1]), .9, 1.8); if (s.candle > .001) { at = h.palm; tilt = unit(mix3(h.l, UP, .55)); } }
    this.group.visible = !!at; this.petals.visible = s.petals > .001; this.moon.visible = s.moon > .001; this.candle.visible = s.candle > .001; const lamp = this.lamp, list = this.engine.lights; let I = 0;
    if (!at) this.at = null; else { this.at = this.at && !this.candle.visible ? mix3(this.at, at, 1 - exp(-dt * 9)) : at; this.tilt = tilt; const w = e.wind, now = G.uTime.value, flick = .80 + .14 * sin(now * 11.3) * sin(now * 4.1) + .10 * sin(now * 23.1); this.air = this.air ? mix3(this.air, w, 1 - exp(-dt * 5)) : w.slice(); this.bloom = (this.bloom + dt) % LOOP; if (s.petals < .02) this.bloom = 0;
      const fire = ss(.80, 1, s.candle), W = [this.at[0] + org.x, this.at[1] + org.y, this.at[2] + org.z]; u.uK.value.set(.034 * ss(0, 1, s.moon) * (1 + .25 * sin(PI * s.moon)), 1.7 * ss(.1, 1, s.moon), ss(0, .8, s.candle), fire); u.uAirK.value.set(clamp(this.air[0], -4, 4), 0, clamp(this.air[2], -4, 4));
      if (s.moon > .01) { I = .15 * s.moon; lamp.color.setRGB(1, .13, .15); lamp.radius = .78; lamp.pos.set(...W); } else if (fire > .01) { I = .17 * fire * flick; lamp.color.setRGB(1, .80, .56); lamp.radius = 4.2; lamp.pos.set(W[0] + tilt[0] * (TALL - .05), W[1] + tilt[1] * (TALL - .05) + .02, W[2] + tilt[2] * (TALL - .05)); }
      this.world = W; }
    this.glow.visible = this.moon.visible; this.flame.visible = u.uK.value.w > .01 && this.candle.visible; lamp.intensity = I; const i = list.indexOf(lamp); if (I > .004 && i < 0) list.push(lamp); else if (I <= .004 && i >= 0) list.splice(i, 1);
  }
  present(fresh) {
    if (!this.group.visible || !this.world) { this.first = true; return; } const { u, s, world: W, tilt, air } = this, first = fresh || this.first;
    u.uAtP.value.copy(u.uAt.value); u.uTp.value.copy(u.uT.value); u.uUpP.value.copy(u.uUp.value); u.uAt.value.set(...W); u.uUp.value.set(...tilt); u.uT.value.set(this.bloom, ss(0, 1, s.petals), clamp(air[0], -5, 5), clamp(air[2], -5, 5)); if (first) { u.uAtP.value.copy(u.uAt.value); u.uTp.value.copy(u.uT.value); u.uUpP.value.copy(u.uUp.value); } this.first = false;
  }
}
