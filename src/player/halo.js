// The halo: a sun drawn by hand. A disc of pale gold rubbed into the paper, a thin ring, and around it hundreds of short strokes that are for ever drawn anew, densest at the rim.
// As in an icon it always faces whoever looks, and always stands behind the head: black hair and raised sleeves cut into it.
// How much of it is lit tells how much light is left: it sets like a sun. When they call, it bursts.
import * as THREE from 'three';
import { makeSurface, surfaceMesh, makeFX } from '../core/surface.js';
import { B } from './skeleton.js';
import { sub, clamp } from './anim.js';
import { hero, HERO, VPARS } from './body.js';
const TAU = Math.PI * 2, RAD = .250, STROKES = 620, BACK = .150;
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const PLACE = `${VPARS}uniform vec4 uHQ, uHQp, uHS; uniform vec3 uHP, uHPp;`;
const PASTEL = /* glsl */`vec3 pastel(float h){ return h < .45 ? vec3(1., .64, .20) : h < .80 ? vec3(1., .73, .33) : vec3(1., .88, .62); }\n`; // one gold, from three sticks
export class Halo {
  constructor(engine) {
    this.engine = engine; this.q = [0, 0, 0, 1];
    this.u = { ...hero, uHQ: { value: new THREE.Vector4(0, 0, 0, 1) }, uHQp: { value: new THREE.Vector4(0, 0, 0, 1) }, uHP: { value: new THREE.Vector3() }, uHPp: { value: new THREE.Vector3() }, uHS: { value: new THREE.Vector4(1, 0, 1, 1) } }; // uHS: scale, swelling, lit part, drawn part
    const surf = makeSurface({ name: 'halo', uniforms: this.u, attributes: 'in vec4 aS;', varyings: 'vec4 vA; vec3 vT', shadow: false, doubleSided: true, fragmentPars: `${HERO}${PASTEL}uniform vec4 uHS;`, vertexPars: PLACE + PASTEL,
      // aS: angle 0..1, seed, part (0 ring, 1 stroke), layer. a stroke lives two or three seconds, is put down in one move and then drawn again a little beside itself
      vertex: /* glsl */`float px = distance(uCam, uOrg+uHP)*uProjInfo.y*2.*uRes.w, a = aS.x*6.2831853; vec3 l, n = vec3(0., 0., 1.); vA = vec4(aS.x > .5 ? 1.-aS.x : aS.x, 1., uv.x, 0.); vT = vec3(1.);
        if (aS.z < .5){ vec2 d = vec2(sin(a), cos(a)); float R = max(.0011, px*.50); n = vec3(d*cos(position.x), sin(position.x)); l = vec3(d*${RAD}, 0.)*uHS.x+n*R; vA.w = 2.; }
        else { float T = uTime*mix(.30, .52, fract(aS.y*7.3))*(1.+1.4*uHS.y)+aS.y*13., life = fract(T), step_ = floor(life*22.)/22.; vec2 h = hash22(vec2(aS.y*4096., floor(T))), g = hash22(vec2(aS.y*4096.+7., floor(T)+31.)); a += (h.x-.5)*.10; vec2 d = vec2(sin(a), cos(a));
          float near = pow(g.x, 3.6), r = ${RAD}+(g.y < .10 ? -.004-.020*near : .006+mix(.080, .30, uHS.y)*near)*mix(1., .6, step(.5, aS.w)*step(aS.w, 1.5)), len = mix(.018, .066, h.y)*(1.-.40*near)*(1.+1.1*uHS.y), tilt = aS.w < .5 ? (h.x-.5)*.35 : aS.w < 1.5 ? 1.5708+(h.x-.5)*.3 : (h.x < .5 ? .62 : -.62); // rays, short arcs, and strokes laid across both
          float grow = smoothstep(0., .13, step_), fade = 1.-smoothstep(.72, 1., step_), w = max(mix(.0010, .0026, fract(aS.y*31.7))*fade, px*.55*step(.02, fade)); vec2 e = rot2(tilt)*d, c = d*r+e*(uv.y-.5)*len*grow, q = vec2(-e.y, e.x)*(uv.x-.5)*2.*w*(1.-.55*abs(uv.y-.5)*2.);
          l = vec3((c+q)*uHS.x, (fract(aS.y*17.)-.5)*.014); vA.y = fade*grow*mix(.5, 1., g.x > .5 ? 1. : g.x+.5)*(1.-.62*near); vA.z = uv.y*len*900.; vA.w = 1.; vT = pastel(fract(aS.y*53.+floor(T)*.37)); if (fade*grow < .02) l = vec3(0.); }
        P = uOrg+uHP+qr(uHQ, l); PP = uOrgPrev+uHPp+qr(uHQp, l); N = qr(uHQ, n);`,
      surface: 'float a = vA.x*2., lit = smoothstep(uHS.z+.012, uHS.z-.012, a); if (a > uHS.w*1.02) discard; s.model = M_UNLIT; s.albedo = vec3(0); vec3 c = vA.w > 1.5 ? mix(LIGHT, vec3(1., .92, .78), .35)*2.2 : vT*mix(.70, 1.9, vA.y); s.emissive = mix(c*vec3(.10, .085, .075), c*(.70+.45*uGlow.y+1.1*uHS.y), lit) + LIGHT*9.*exp(-sq((a-uHS.w)*30.))*step(uHS.w, .995);' });
    const P = [], S = [], U = [], T = [], N = [];
    const ring = 160, side = 5; for (let i = 0; i <= ring; i++) for (let k = 0; k <= side; k++) { P.push(k / side * TAU, 0, 0); N.push(0, 0, 1); S.push(i / ring, 0, 0, 0); U.push(0, 0); if (i < ring && k < side) { const a = i * (side + 1) + k, c = a + side + 1; T.push(a, c, a + 1, a + 1, c, c + 1); } }
    for (let i = 0; i < STROKES; i++) { const o = P.length / 3, a = (i * .61803398875) % 1, seed = (i * .7548776662 + .11) % 1; for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(0, 0, 0); N.push(0, 0, 1); S.push(a, seed, 1, i % 7 < 4 ? 0 : i % 7 < 5 ? 1 : 2); U.push(x, y); } T.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 4)); g.setIndex(T); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
    this.mesh = surfaceMesh(g, surf, { cull: false, name: 'halo' }); this.p = null; this.v = [0, 0, 0]; this.swell = 0; this.lit = 1;
    // the disc: pastel rubbed into the paper behind the ring
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), makeFX({ name: 'sun', blend: 'over', uniforms: this.u, vertexPars: PLACE, vertex: 'vUV = position.xy; P = uOrg+uHP+qr(uHQ, vec3(position.xy*.74*uHS.x, .012));', fragmentPars: `uniform vec4 uHS;
      float rub(vec2 q, float n, float seed){ float x = q.x*n, i = floor(x), f = abs(x-i-.5)*2., w = .30+.5*vnoise(vec2(q.y*9.+i*7.3, i*3.1+seed)); return (1.-smoothstep(w-.25, w+.25, f))*smoothstep(.25, .62, vnoise(vec2(q.y*16.+i*2.7, i*1.9+seed*3.))); }`,
      fragment: /* glsl */`float r = length(vUV)*.74, a = atan(vUV.x, vUV.y), k = uHS.y, T = floor(uTime*7.)*.61, e = (r-${RAD})/mix(.026, .055, k), w = length(vec2(dFdx(r), dFdy(r)))+1e-5; if (r > .735) discard;
        float ray = max(rub(vec2(a/6.2831853, r), 170., T), rub(vec2(a/6.2831853+r*.55, r), 120., T+3.)*.8), across = rub(vec2(r*1.9, a*.5+.5*vnoise(vec2(a*3., 1.))), 60., T+7.), chalk = max(ray, across*.7);
        // the disc: laid down flat with the side of the stick, in long strokes that all lean the same way
        vec2 q = mat2(.94, .34, -.34, .94)*vUV; float in_ = smoothstep(${RAD}+w, ${RAD}-w, r), rr = r/${RAD}, sc = max(rub(vec2(a/6.2831853, r*.5), 210., 2.), .8*rub(vec2(a/6.2831853+.013, r*.55), 131., 9.)), lay = sc*smoothstep(.22, .62, rr+.25*(vnoise(vec2(a*9., 4.))-.5)), set_ = smoothstep(-.05, .05, vUV.y*${(.74 / .25).toFixed(3)}-cos(3.14159*min(uHS.z, 1.))+.012*sin(vUV.x*60.));
        float day = max(lum(textureLod(tEnv, vec3(0., 1., 0.), 6.).rgb*uAmbient), lum(uSunColor)*.36), noon = .85*smoothstep(.55, 1.1, day); vec3 sun = mix(mix(mix(vec3(1., .90, .70), vec3(1., .70, .32), smoothstep(.15, 1., rr)), mix(vec3(1., .97, .86), vec3(1., .86, .56), smoothstep(.3, 1., rr)), lay), mix(mix(vec3(1., .80, .46), vec3(.98, .50, .10), smoothstep(.10, .95, rr)), mix(vec3(1., .90, .64), vec3(1., .63, .22), smoothstep(.25, 1., rr)), lay), noon)*mix(1.05, .92, smoothstep(.2, 1., rr)) /* in full light it has to be gold, or it would bleach */*(.44+min(day*.85, 1.15)); /* by day a sun has to be a sun; but the whitest thing of all is the face before it */ sun *= mix(.07, 1., set_); float disc = in_*(1.-k);
        // the burst
        float body = k*(1.-smoothstep(.34, .66, r+.05*vnoise(vec2(a*14., T)))); vec3 c = mix(vec3(1., .46, .13), vec3(1., .74, .34), smoothstep(.05, .30, r))*(.75+.55*chalk)*mix(1., .8, smoothstep(.3, .6, r)); c = mix(c, vec3(1., .88, .60), chalk*.35);
        float glow = exp(-abs(e))*mix(.055*(1.-in_), .55, k)+k*(1.-smoothstep(.10, .60, r))*.30, al = saturate(body*(.30+.65*chalk));
        o = vec4((sun*disc*.94+c*(al*1.25+glow*(.35+chalk)*1.1)*(.35+.65*uHS.z))*uHS.w, (disc*.94+al*.85*(1.-disc))*uHS.w);` })); this.disc.frustumCulled = false; this.disc.renderOrder = 3; this.disc.name = 'sun'; engine?.fx?.add(this.disc);
  }
  update(dt, a, energy, draw, shown = true) {
    const to = a.at(B.head, [0, 1.742, .004]); if (!this.p || !(Math.hypot(...sub(to, this.p)) < 1)) { this.p = to.slice(); this.v = [0, 0, 0]; }
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, w = TAU * 5.5; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { this.v[k] += (w * w * (to[k] - this.p[k]) - 1.3 * w * this.v[k] - clamp(a.acc.getComponent(k), -30, 30) * .9) * h; this.p[k] += this.v[k] * h; }
    const want = clamp(a.call * 1.15); this.swell += (want - this.swell) * (1 - Math.exp(-dt * (want > this.swell ? 9 : 2.2))); this.lit += (energy - this.lit) * (1 - Math.exp(-dt * 6)); this.mesh.visible = draw > .003; this.disc.visible = shown && draw > .003;
    this.u.uHS.value.set(1 + .16 * this.swell, this.swell, this.lit, draw); this.org = a.org; const o = this.place(); hero.uHalo.value.set(a.org.x + o[0], a.org.y + o[1], a.org.z + o[2], draw * (.30 + .70 * this.lit) * (.8 + .5 * Math.max(a.seam - .6, 0)));
  }
  /** where it stands and how it is turned for the eye that looks now */
  place() {
    const e = this.engine?.camera?.matrixWorld.elements, p = this.p; if (!e) return p; let n = [e[12] - this.org.x - p[0], e[13] - this.org.y - p[1], e[14] - this.org.z - p[2]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    let x = [e[0], e[1], e[2]]; const d = x[0] * n[0] + x[1] * n[1] + x[2] * n[2]; x = x.map((v, i) => v - n[i] * d); const m = Math.hypot(...x) || 1; x = x.map(v => v / m); const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
    const q = _q.setFromRotationMatrix(_m.set(x[0], y[0], n[0], 0, x[1], y[1], n[1], 0, x[2], y[2], n[2], 0, 0, 0, 0, 1)); this.q = [q.x, q.y, q.z, q.w]; return p.map((v, i) => v - n[i] * (BACK * this.u.uHS.value.x + .46 * this.swell)); // when it bursts it steps back, behind both raised arms
  }
  present(fresh) { const { uHQ, uHQp, uHP, uHPp } = this.u; if (!this.p) return; const at = this.place(); uHQp.value.copy(uHQ.value); uHPp.value.copy(uHP.value); uHQ.value.set(...this.q); uHP.value.set(...at); if (fresh) { uHQp.value.copy(uHQ.value); uHPp.value.copy(uHP.value); } }
}
