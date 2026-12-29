// The mirror world: everything above the water as the water sees it, already reborn and lit by the reborn sky.
// It is drawn with the main view's jitter and four samples per pixel; then it settles: a memory of its own, carried along with whatever it shows, turns those
// frames into one calm picture, finer than any of them and free of jitter. Water may bend that picture as it likes, there is nothing in it that could crumble.
// Light is kept as c/(1+max c) all the way, so one hot spark never outweighs its neighbours. Beside the colour: screen motion and distance, times coverage.
import * as THREE from 'three';
import { G } from '../core/globals.js';
import { rt, Pass, NEAREST } from '../core/fsq.js';
import { EnvPass } from './env.js';
import { Air } from './air.js';
import { airOf } from '../glsl/sky.js';
import { SHADOW_GLSL } from './shadows.js';

const R = new THREE.Matrix4(), S = new THREE.Matrix4(), VM = new THREE.Matrix4(), PM = new THREE.Matrix4(), TM = new THREE.Matrix4(), cam = new THREE.PerspectiveCamera(), C = new THREE.Vector4(), Q = new THREE.Vector4();
const swap = (a, b) => { let t = a.x; a.x = b.x; b.x = t; t = a.y; a.y = b.y; b.y = t; t = a.z; a.z = b.z; b.z = t; if (a.isVector4) { t = a.w; a.w = b.w; b.w = t; } };
const LAMPS = 8, CROWN = .5 /* of a tree's leaves are enough here: in full bloom it would be a cut-out, this way the sky shines through it */, OUT = 'layout(location=0) out vec4 o_;', POSE = 'lq = qrot(uRpq[i_], position)+uRpt[i_].xyz;';

const SETTLE = /* glsl */`layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; // the picture, a = coverage · how many samples stand behind it, and 1 / the distance of what it shows
uniform sampler2D tCur, tMot, tGlow, tHist, tCount; uniform vec4 uPadM; uniform vec2 uHow; // uHow: there is a past · how still the eye is
vec4 now(ivec2 p){ vec4 c = clamp(texelFetch(tCur, p, 0), 0., .9995), g = clamp(texelFetch(tGlow, p, 0), 0., 512.); if (max(max3(g.rgb), g.a) > 1e-4){ vec3 l = c.rgb/(1.-max3(c.rgb))+g.rgb; c = vec4(l/(1.+max3(l)), min(1., c.a+g.a)); } return c; }
vec4 H(float x, float y, vec2 S){ return textureLod(tHist, vec2(x, y)/S, 0.); }
float grey(vec4 c){ return dot(c.rgb, vec3(.25,.5,.25)); }
void main(){
  ivec2 n = textureSize(tCur, 0); vec2 S = vec2(textureSize(tHist, 0)), at = (vUV+uJitter*uPadM.xy)*vec2(n); ivec2 ic = ivec2(floor(at)); float up = S.x/float(n.x);
  vec4 v[9]; vec3 top = vec3(0); float near = 1e9; vec2 mo = vec2(0); // the three brightest of nine, and the motion of whatever is nearest
  for (int i=0;i<9;i++){ ivec2 q = clamp(ic+ivec2(i%3-1, i/3-1), ivec2(0), n-1); vec4 c = v[i] = now(q), k = texelFetch(tMot, q, 0); float x = max3(c.rgb); x /= 1.-min(x, .9995);
    if (x > top.x) top = vec3(x, top.xy); else if (x > top.y) top = vec3(top.x, x, top.y); else if (x > top.z) top.z = x; if (k.w > .05 && k.z < near*k.w){ near = k.z/k.w; mo = k.xy/k.w; } }
  if (top.x < 1e-5 && near > 1e8){ o0 = o1 = vec4(0); return; }
  // a line has three bright texels in this window, a spark has one: only sparks are held down
  float lim = max(3.*top.z, .8*top.y)+.04, kN = 2.3*up*up, wN = 0., wW = 0., wM = 0., hi = 0.; vec4 sN = vec4(0), sW = sN, m1 = sN, m2 = sN;
  for (int i=0;i<9;i++){ vec4 c = v[i]; float x = max3(c.rgb); x /= 1.-min(x, .9995); if (x > lim) c.rgb *= lim*(1.+x)/(x*(1.+lim)); vec2 d = vec2(ic+ivec2(i%3-1, i/3-1))+.5-at; float dd = dot(d, d), a = exp(-dd*kN), b = exp(-dd*1.7), m = exp(-dd*.45);
    sN += c*a; wN += a; sW += c*b; wW += b; m1 += c*m; m2 += c*c*m; wM += m; hi = max(hi, grey(c)); }
  m1 /= wM; vec4 sd = sqrt(max(m2/wM-m1*m1, vec4(0)));
  if (near > 1e8){ vec2 s = (vUV-uPadM.zw)/uPadM.xy; vec4 q = uPrevVP*vec4(uPrevCam+viewRay(s+uJitter)*1e4, 1.); mo = s-(q.xy/q.w*.5+.5); } // strings and sparks store no distance: they go with the sky
  vec2 pv = vUV-mo*uPadM.xy; float speed = length(mo*uPadM.xy*S), still = uHow.y*smoothstep(.5, .1, speed); vec2 was = textureLod(tCount, pv, 0.).xy; float iz = near > 1e8 ? 0. : 1./max(near, .01); bool lost = uHow.x < .5 || any(lessThan(pv, vec2(0))) || any(greaterThan(pv, vec2(1))) || was.y > iz*1.25+.004; // a foot stood in front of this a frame ago: what we remember is the foot
  vec2 p = pv*S, c = floor(p-.5)+.5, f = p-c, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w12 = w1+w2, t = c+w2/w12;
  vec4 M = H(t.x, t.y, S), U = H(t.x, c.y-1., S), D = H(t.x, c.y+2., S), L = H(c.x-1., t.y, S), R = H(c.x+2., t.y, S), w = vec4(w12.x*w0.y, w12.x*w3.y, w0.x*w12.y, w3.x*w12.y); float wm = w12.x*w12.y;
  vec4 h = (M*wm+U*w.x+D*w.y+L*w.z+R*w.w)/(wm+dot(w, vec4(1))), dv = h-m1, ra = abs(dv)/(sd*mix(1.2, 2.4, still)+.0015); float ma = max(max3(ra.rgb), ra.a); vec4 hc = ma > 1. ? m1+dv/ma : h;
  // a hairline this grid has just missed is still there, as long as something near it shines
  float g = grey(M), thin = max(max(min(g-grey(L), g-grey(R)), min(g-grey(U), g-grey(D))), max(min(grey(L), grey(R)), min(grey(U), grey(D)))-g); hc = mix(hc, h, smoothstep(.06, .25, thin/(g+.03))*mix(.6, .9, still)*smoothstep(.2, .5, hi/(g+1e-4)));
  float E0 = PI/kN, k = lost ? 0. : min(max(was.x, 0.)*(1.-.6*saturate(length(hc-h)*6.)), E0*mix(12., 48., still)), lack = 1.-saturate(k/(4.*E0)), e = mix(wN, E0, lack);
  o0 = clamp(mix(hc, mix(sN/max(wN, 1e-5), sW/wW, lack), e/(k+e)), 0., .9995); o1 = vec4(k+e, iz, 0., 0.); }`;

export class MirrorPass {
  constructor(engine) {
    this.engine = engine; this.enabled = false; this.pad = new THREE.Vector4(1, 1, 0, 0); this.life = 1; this.scale = .6; this.sharp = false; this.target = null; this.past = null; this.fresh = true; this.poses = new Set(); this.rigs = new WeakMap(); this.list = []; this.hidden = []; this.save = { vpj: new THREE.Matrix4(), vp: new THREE.Matrix4(), pvp: new THREE.Matrix4(), res: new THREE.Vector4() };
    this.look = { sunDir: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Vector3(), ambient: new THREE.Vector3(1, 1, 1), fogColor: new THREE.Vector3(1, 1, 1), fog: new THREE.Vector4(), fogSun: new THREE.Vector4() };
    const env = G.tEnv.value, sh = G.tSH.value; this.env = new EnvPass(engine, 128); G.tEnv.value = env; G.tSH.value = sh; // its constructor claims the globals
    const air = G.tAir.value; this.air = new Air(engine); this.airPass = this.air.pass; G.tAir.value = air; this.airK = new THREE.Vector4(0, 1, 1, 0); this.tAir = { value: air }; this.uAir = { value: G.uAir.value }; // and the air of the reborn world: without it a computed sky stays the dead one, even in the water
    this.far = new THREE.DataTexture(new Float32Array([1e5, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); this.far.needsUpdate = true;
    this.lamps = { uMLp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uMLc: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) } }; this.frame = 0;
    const T = () => ({ value: null }), gl = engine.gl; this.settle = new Pass('mirror-settle', { out: false, uniforms: { tCur: T(), tMot: T(), tGlow: T(), tHist: T(), tCount: T(), uPadM: { value: this.pad }, uHow: { value: new THREE.Vector2() } }, frag: SETTLE });
    this.most = 0; try { this.most = Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || [])); } catch { /* this machine cannot: the memory alone has to do it */ }
    // engine.prewarm() reads every field of every pass before it collects materials: patch the mirror shaders at that moment, so they compile once
    Object.defineProperty(this, 'armed', { enumerable: true, get: () => { engine.scene?.traverse(o => { const m = o.userData.surf?.mirrorMaterial; if (m) this.arm(m); }); return null; } });
  }
  /** sharp: one texel per internal pixel (black glass); otherwise the tier decides */
  setRealm(realm, { life = 1, sharp = false } = {}) {
    this.life = life; const k = realm.look(life), L = this.look; L.sunDir.fromArray(k.sunDir).normalize(); L.sunColor.fromArray(k.sunColor); L.ambient.fromArray(k.ambient || [1, 1, 1]); L.fogColor.fromArray(k.fogColor || [1, 1, 1]); L.fog.fromArray(k.fog || [.0003, .01, 0, 1]); L.fogSun.fromArray(k.fogSun || [1, 1, 1, .76]);
    this.env.setRealm(realm); this.air.set(airOf(realm)); if (sharp !== this.sharp) { this.sharp = sharp; if (this.engine.w) this.resize(this.engine.w, this.engine.h); }
  }
  resize(w, h) {
    if (this.target) { this.glow.depthTexture = this.target.depthTexture = null; this.target.dispose(); this.glow.dispose(); this.depth.dispose(); this.past?.forEach(t => t.dispose()); this.past = null; } const e = this.engine, tier = e.quality, q = tier.mirror ?? .6, k = this.scale = this.sharp ? Math.min(1, q * 1.7) : q;
    // the picture is a little wider than the screen, by whole texels: waves near the border still find something to reflect, and calm water stays texel on pixel
    const iw = Math.max(2, Math.round(w * k)), ih = Math.max(2, Math.round(h * k)), px = Math.ceil(iw * .022), py = Math.ceil(ih * .035), W = iw + 2 * px, H = Math.ceil((ih + 2 * py) / 16) * 16; this.pad.set(iw / W, ih / H, px / W, py / H);
    const depth = this.depth = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.target = rt(W, H, { count: 2, depthBuffer: true, depthTexture: depth, samples: Math.min(W * H > 3.5e6 ? 2 : 4, tier.mirrorAA || 0, this.most) }); Object.assign(this.target.textures[1], NEAREST); // [0] light, a = coverage · [1] motion.xy, distance, all times coverage. At 4K four samples would take 400 MB: there two and the memory do
    this.glow = rt(W, H, { depthBuffer: true, depthTexture: depth }); // things that only add light: one sample, no motion
    // what the water looks at: never finer than the screen, or it would be work for nobody
    const up = tier.mirrorFine ? Math.min(tier.mirrorFine, Math.max(1, e.W / iw)) : 0; if (up) this.past = [0, 1].map(() => { const t = rt(W * up, H * up, { count: 2 }); t.textures[1].format = THREE.RGFormat; return t; }); this.fresh = true;
    e.renderer.initRenderTarget(this.target); e.renderer.initRenderTarget(this.glow);
  }
  /** the picture the water looks at. Without a past (low tier) it still carries this frame's jitter */
  get picture() { return (this.past ? this.past[0] : this.target).textures[0]; }
  /** the same picture for materials that take their textures before this frame's mirror is drawn: it will be written there */
  get coming() { return (this.past ? this.past[1] : this.target)?.textures[0] || null; }
  /** mirror materials come from surface.js with colour only: add motion + distance, cast shadows, the nearest lamps, and highlights that do not sparkle */
  arm(m) {
    if (m.userData.armed) return; m.userData.armed = true; const U = Object.assign(m.uniforms, this.lamps); let v = m.vertexShader, rest = v;
    if (U.uRmq && v.includes(POSE)) { // a rig has a pose of its own in the mirror, and it runs there: remember that one too, or the writing on it smears
      let p = this.rigs.get(U.uRmq); const n = U.uRmq.value.length; if (!p) this.rigs.set(U.uRmq, p = { q: U.uRmq, t: U.uRmt, pq: { value: U.uRmq.value.map(x => x.clone()) }, pt: { value: U.uRmt.value.map(x => x.clone()) } });
      U.uRmqP = p.pq; U.uRmtP = p.pt; m.userData.pose = p; v = v.replace(POSE, 'lq = qrot(uRmqP[i_], position)+uRmtP[i_].xyz;').replace('uniform vec4 uRq[', `uniform vec4 uRmqP[${n}], uRmtP[${n}], uRq[`); rest = v.replace(/\{ int i_ = .*?\}/, '');
    }
    // whatever else stands healed in the mirror knows its last pose only in the broken world. Taken for motion, that gap would send every filter after a ghost: here it stands still
    if (rest.includes('uMirrorPass > .5')) v = v.replace('vPrevClip = uPrevVP*vec4(PP, 1.)', 'vPrevClip = uPrevVP*vec4(P, 1.)'); if (v !== m.vertexShader) { m.vertexShader = v; m.needsUpdate = true; }
    if (m.fragmentShader.includes('oV_')) return; const lit = m.fragmentShader;
    m.fragmentShader = lit.replace(OUT, `${OUT} layout(location=1) out vec4 oV_; uniform vec4 uMLp[${LAMPS}], uMLc[${LAMPS}];\n${m.fragmentShader.includes('sunShadowFast') ? '' : SHADOW_GLSL}`)
      .replace('sh = terrainSun(P)*shaftTint(P);', 'sh = terrainSun(P)*shaftTint(P)*sunShadowFast(P+N*.35+uSunDir*.25);')
      .replace(/Surface s = evalSurface\(V\);\s*o_ = vec4\((applyFog\(.*?\)), 1\.\); \}/, (_, c) => `Surface s = evalSurface(V); vec3 nx_ = dFdx(s.N), ny_ = dFdy(s.N); s.rough = clamp(sqrt(sqrt(saturate(pow(max(s.rough, .02), 4.)+min(.18, .25*(dot(nx_, nx_)+dot(ny_, ny_)))))), .03, 1.);\n  vec3 c_ = min(max(${c}, vec3(0)), vec3(6e4)); o_ = vec4(c_/(1.+max3(c_)), 1.); }`)
      .replace('return c + s.emissive; }', `for (int i=0;i<${LAMPS};i++){ if (uMLc[i].w < .5) break; vec3 l = uMLp[i].xyz-P; float q2 = dot(l,l), r2 = uMLp[i].w*uMLp[i].w; if (q2 < r2) c += (kd+f0*.3)*uMLc[i].rgb*saturate(dot(N,l)*inversesqrt(q2+1e-5))*sq(saturate(1.-sq(q2/r2)))/(q2+.04); }\n  return c + s.emissive; }`)
      .replace('void main(){ if (vWP.y', 'void main(){ oV_ = vec4((vClip.xy/vClip.w-vPrevClip.xy/vPrevClip.w)*.5, distance(uCam, vWP), 1.); if (vWP.y'); m.needsUpdate = true; if (!m.fragmentShader.includes('vec3 c_ =')) console.warn('mirror:', m.name, 'does not write folded light');
  }
  _look() { const L = this.look; swap(G.uSunDir.value, L.sunDir); swap(G.uSunColor.value, L.sunColor); swap(G.uAmbient.value, L.ambient); swap(G.uFogColor.value, L.fogColor); swap(G.uFog.value, L.fog); swap(G.uFogSun.value, L.fogSun); }
  /** cube of the sky the water remembers (prefiltered like tEnv) */
  get sky() { return G.uLifeSky.value > .995 && this.life > .995 ? this.engine.passes.env.pre.texture : this.env.pre.texture; }
  get sh() { return this.sky === this.env.pre.texture ? this.env.sh.texture : this.engine.passes.env.sh.texture; }
  render() {
    if (!this.enabled) return; const e = this.engine, r = e.renderer, y = G.uWaterY.value, s = this.save, list = this.list, hidden = this.hidden, own = this.sky === this.env.pre.texture, g = this.pad; list.length = hidden.length = 0;
    const life = G.uLifeOverride.value, env = G.tEnv.value, sh = G.tSH.value, dep = G.tDepth.value, air = G.tAir.value, airK = G.uAir.value; this._look(); G.uLifeOverride.value = Math.max(life, this.life);
    if (own && this.air.of) { G.uAir.value = this.airK; this.air.update(); G.tAir.value = this.air.table.texture; } this.tAir.value = G.tAir.value; this.uAir.value = G.uAir.value;
    if (own) { if (this.env.dirty || this.frame++ % 6 === 0) this.env.render(); G.tEnv.value = this.env.pre.texture; G.tSH.value = this.env.sh.texture; }
    e.scene.traverseVisible(o => { if (!o.isMesh) return; if (o.userData.mirror) list.push(o); else hidden.push(o); }); e.fx.traverseVisible(o => { if (o.userData.mirror === false) hidden.push(o); });
    for (const o of hidden) o.visible = false; this.poses.clear(); for (const o of list) { const m = o.userData.surf.mirrorMaterial; this.arm(m); if (m.userData.pose) this.poses.add(m.userData.pose); o.userData._mat = o.material; o.material = m; if (o.name === 'crown') { const g = o.geometry; o.userData._n = g.instanceCount; g.instanceCount = g.instanceCount * CROWN | 0; } }
    const L = e.lights, near = L.length > LAMPS ? [...L].sort((a, b) => a.pos.distanceToSquared(e.camera.position) - b.pos.distanceToSquared(e.camera.position)) : L; for (let i = 0; i < LAMPS; i++) { const l = near[i], c = this.lamps.uMLc.value[i]; if (l && l.intensity > 0) { this.lamps.uMLp.value[i].set(l.pos.x, l.pos.y, l.pos.z, l.radius); c.set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, 1); } else c.w = 0; }
    // the camera, reflected. Everything that builds rays or billboards from the camera basis sees the mirrored one
    s.vpj.copy(G.uVPJ.value); s.vp.copy(G.uVP.value); s.pvp.copy(G.uPrevVP.value); s.res.copy(G.uRes.value); R.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1); S.makeScale(g.x, g.y, 1); S.elements[12] = g.x + 2 * g.z - 1; S.elements[13] = g.y + 2 * g.w - 1; const flip = () => { for (const k of ['uCamFwd', 'uCamRight', 'uCamUp']) G[k].value.y *= -1; G.uCam.value.y = 2 * y - G.uCam.value.y; G.uPrevCam.value.y = 2 * y - G.uPrevCam.value.y; };
    G.uVP.value.multiply(R); G.uPrevVP.value.multiply(R); cam.copy(e.camera, false); cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false; cam.matrixWorld.multiplyMatrices(R, e.camera.matrixWorld); VM.multiplyMatrices(e.camera.matrixWorldInverse, R); cam.matrixWorldInverse.copy(VM); cam.projectionMatrix.multiplyMatrices(S, e.camera.projectionMatrix);
    // near plane = the water itself, so nothing from below leaks in, whatever its material. Only valid while the reflected eye is under water
    PM.copy(e.camera.projectionMatrix); PM.elements[8] -= G.uJitter.value.x * 2; PM.elements[9] -= G.uJitter.value.y * 2; PM.premultiply(S); if (G.uCam.value.y > y + .02) { const p = PM.elements; C.set(0, 1, 0, .03 - y).applyMatrix4(TM.copy(cam.matrixWorld).transpose()); Q.set((Math.sign(C.x) + p[8]) / p[0], (Math.sign(C.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); C.multiplyScalar(2 / C.dot(Q)); p[2] = C.x; p[6] = C.y; p[10] = C.z + 1; p[14] = C.w; }
    G.uVPJ.value.multiplyMatrices(PM, VM); flip(); G.uMirrorPass.value = 1; G.uRes.value.set(this.target.width, this.target.height, 1 / this.target.width, 1 / this.target.height); G.tDepth.value = this.far;
    r.setRenderTarget(this.target); r.setClearColor(0, 0); r.clear(true, true, false); r.render(e.scene, cam); if (this.past) { r.setRenderTarget(this.glow); r.clear(true, false, false); r.render(e.fx, cam); }
    flip(); G.uVPJ.value.copy(s.vpj); G.uVP.value.copy(s.vp); G.uPrevVP.value.copy(s.pvp); G.uRes.value.copy(s.res); G.uMirrorPass.value = 0; G.uLifeOverride.value = life; G.tEnv.value = env; G.tSH.value = sh; G.tDepth.value = dep; G.tAir.value = air; G.uAir.value = airK; this._look();
    for (const o of list) { o.material = o.userData._mat; if (o.userData._n) { o.geometry.instanceCount = o.userData._n; o.userData._n = 0; } } for (const o of hidden) o.visible = true;
    for (const p of this.poses) for (let i = 0; i < p.q.value.length; i++) { p.pq.value[i].copy(p.q.value[i]); p.pt.value[i].copy(p.t.value[i]); }
    if (this.past) { const u = this.settle.uniforms, [a, b] = this.past; [u.tCur.value, u.tMot.value] = this.target.textures; u.tGlow.value = this.glow.texture; [u.tHist.value, u.tCount.value] = a.textures; u.uHow.value.set(this.fresh || e.passes.taa.u.uReset.value ? 0 : 1, e.still); this.settle.render(r, b); this.past.reverse(); this.fresh = false; }
  }
}
