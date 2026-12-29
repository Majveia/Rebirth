// The clockwork beneath the glass: five sleeping worlds on hairline orbits around the star that never went out.
// Drawn analytically (true perspective, true phases: every world is lit by the star), so its lines stay one pixel sharp at any resolution.
import * as THREE from 'three';
import { makeFX } from '../core/surface.js';
export const WORLD_IDS = ['aurum', 'sylva', 'caelum', 'vesper', 'omega'];

export const SKINS = /* glsl */`
float ridge(vec3 p, int o){ return 1.-abs(fbm(p, o))*2.; }
// colour of ground by daylight in rgb, light it makes by itself in glow
vec3 skin(int id, vec3 n, float t, float fw, out vec3 glow, out vec3 air){ // fw: radians a pixel covers
  if (id == 0){ float w = fbm(n*2.2, 4), d = sin((n.y*7.+w*7.)*3.+fbm(n*7., 3)*2.); d = 1.-abs(d); float cr = pow(saturate(ridge(n*3.1+4., 5)), 22.); glow = vec3(1.,.42,.06)*cr*1.6; air = vec3(1.,.40,.22); return mix(vec3(.42,.12,.035), vec3(1.,.58,.20), d*d*.8+.2*w)*(1.+.5*fbm(n*22., 3)); }
  if (id == 1){ float l = fbm(n*2.6+7., 5), v = pow(saturate(ridge(n*4.3+fbm(n*3., 3), 5)), 16.); glow = mix(vec3(.04,1.,.42), vec3(.45,.10,1.), saturate(fbm(n*1.7+2., 3)*1.6+.4))*v*1.8; air = vec3(.12,.95,.62); return l > .02 ? mix(vec3(.02,.20,.07), vec3(.16,.42,.10), saturate(l*3.))*(1.+.7*fbm(n*24., 3)) : vec3(.004,.05,.07); }
  if (id == 2){ vec3 p = n*vec3(1.6,3.2,1.6); for (int i = 0; i < 4; i++) p += .42*sin(p.yzx*1.9+vec3(0,1.7,3.1)+t*.02*float(i+1)); float c = fbm(p*1.7, 5), s = smoothstep(-.35, .55, c); glow = vec3(.55,.72,1.)*pow(saturate(vnoise(n*7.+floor(t*3.1))), 30.)*step(.72, fract(sin(floor(t*3.1)*12.9)*43.7))*5.; air = vec3(1.,.46,.40); return mix(vec3(.12,.16,.34), vec3(1.,.80,.72), s*s)+vec3(.35,.07,.05)*(1.-s)*s*2.; }
  if (id == 3){ float land = smoothstep(-.14, .20, fbm(n*2.1+3., 4)), main = pow(saturate(ridge(n*3.2+1.7, 4)), 24.), side = pow(saturate(ridge(n*8.5+5.2, 3)), 15.)*smoothstep(.16, .04, fw), town = pow(saturate(vnoise(n*44.)), 9.)*smoothstep(.030, .008, fw); // a city seen from orbit: arteries, streets, and only from near by single lights
    vec3 tone = mix(vec3(1.,.07,.50), vec3(.03,.62,1.), smoothstep(-.10, .10, fbm(n*1.6+9., 3))); tone = mix(tone, vec3(1.,.56,.18), .85*smoothstep(.08, .24, fbm(n*2.7+21., 3))); glow = tone*land*(main*2.2+side*1.0+town*3.+.06); air = vec3(.62,.10,1.); return vec3(.008,.008,.016); }
  glow = vec3(0); air = vec3(1.,.72,.42); return vec3(0); }
`;
const FRAG = below => /* glsl */`
  vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 rd = viewRay(uv); float lz = linZ(uv), vis = 1.;
  ${below ? `if (rd.y > -.0005 || uCam.y < uWaterY) discard; float tw = (uCam.y-uWaterY)/-rd.y; if (lz < tw*dot(rd, uCamFwd)-.05) discard; vec2 wp = (uCam+rd*tw).xz;
  vec2 wob = vec2(gnoise(wp*.11+uTime*.09), gnoise(wp.yx*.13-uTime*.07))*uCalm*.16*(.6+.4*saturate(1.-tw*.004)); rd.y = -rd.y; rd = normalize(rd+uCamRight*wob.x+uCamUp*wob.y); vis = smoothstep(.0, .05, rd.y);` : 'if (lz < 9e4) discard; vis = smoothstep(-.01, .05, rd.y);'}
  vec3 S = uDir*3000., c = vec3(0); float a = 0., px = 2.*uProjInfo.y*uRes.w, t = uClock;
  // orbits: hairlines engraved like a watch dial
  float dn = dot(rd, uAxis), tp = dot(S, uAxis)/dn; if (tp > 0. && uLines > 0.){ vec3 p = rd*tp-S; float rho = length(p), foot = px*tp/max(abs(dn), .06); vec3 e1 = normalize(cross(uAxis, vec3(0,0,1))), e2 = cross(uAxis, e1); float ph = atan(dot(p, e2), dot(p, e1));
    for (int i = 0; i < 5; i++){ float R = uW[i].x, d = abs(rho-R), w = max(foot*.6, .7); float l = w*w/(d*d+w*w); l *= l; float lead = fract((ph-uW[i].y)/TAU); // brightest just behind its world
      float N = 180.+60.*float(i), tick = abs(fract(ph*N/TAU)-.5)*TAU*R/N, tl = R*.012+(mod(floor(ph*N/TAU), 5.) < .5 ? R*.014 : 0.); float tk = smoothstep(foot*1.1, foot*.2, tick)*step(R, rho)*step(rho, R+tl)*saturate(2.2-foot/(TAU*R/N)*4.);
      c += vec3(1.,.56,.18)*(l*(.16+1.5*exp(-(1.-lead)*5.))+tk*.22)*uLines*(.35+.65*uW[i].w)*min(1., .8/foot*2.+.35)*smoothstep(.02, .10, abs(dn)); } } // seen from the side an orbit is only a line across the sky: there it is not drawn
  // worlds
  for (int i = 0; i < 5; i++){ vec4 W = uW[i]; vec3 e1 = normalize(cross(uAxis, vec3(0,0,1))), e2 = cross(uAxis, e1); vec3 C = S+(e1*cos(W.y)+e2*sin(W.y))*W.x; float r = W.z, b0 = dot(C, rd); if (b0 < 0.) continue; float b = sqrt(max(0., dot(C, C)-b0*b0)), foot = px*b0; if (b > r*7.) continue; vec3 L = normalize(S-C);
    float edge = saturate((r-b)/foot+.5), wk = W.w; vec3 glow, air, near = rd*b0-C; 
    if (i == 4){ // the door: a hole in the light
      vec3 dnrm = normalize(uAxis+vec3(.15,.55,0.)); float hn = dot(rd, dnrm), td = dot(C, dnrm)/hn; vec3 dp = rd*td-C; float dr = length(dp)/r; float sw = fbm(vec3(dp/r*rot3y(1.6*t*.12/pow(max(dr, 1.), 1.5)))*vec3(2.2,1.,2.2), 4); float disk = smoothstep(1.5, 1.75, dr)*smoothstep(4.2, 1.9, dr)*(.55+1.1*sw)*(td > 0. ? 1. : 0.); float front = td < b0 ? 1. : 1.-edge;
      float dop = 1.+.75*dot(normalize(cross(dnrm, dp)), uCamRight); float ring = exp(-pow2((b/r-1.09)/.035))+.35*exp(-pow2((b/r-1.32)/.12)); a = max(a, edge); c *= 1.-edge; c += (vec3(1.,.80,.55)*ring*2.6+mix(vec3(1.,.34,.07), vec3(1.,.86,.66), saturate(1.8-dr*.5))*disk*dop*front*1.5)*(.12+.88*wk); continue; }
    if (edge > 0.){ float th = sqrt(max(0., r*r-b*b)); vec3 N = normalize(near-rd*th); vec3 n = N; n.xz = rot2(t*.035+float(i)*2.)*n.xz; n.xy = rot2(.35)*n.xy; vec3 alb = skin(i, n, t, foot/r, glow, air); float nl = dot(N, L), day = smoothstep(-.10, .55, nl)*saturate(nl+.12), nv = saturate(-dot(N, rd));
      vec3 col = alb*day*vec3(1.,.88,.70)*2.1*(.05+.95*wk)+glow*(1.-smoothstep(-.05,.35,nl)*.85)*(.10+1.3*wk)*(.8+.4*uPulse); col = mix(col, air*(.18+1.6*smoothstep(-.3, .5, nl)), pow(1.-nv, 3.2)*.75*(.25+.75*wk)); c = mix(c, col, edge); a = max(a, edge); }
    else skin(i, vec3(0,1,0), t, .1, glow, air);
    float h = max(b-r, 0.)/r, lit = smoothstep(-.75, .8, dot(normalize(near), L)); c += air*(exp(-h*16.)*.62+exp(-h*3.2)*.05)*lit*(1.-edge)*(.14+.86*wk)*(1.+.8*uPulse); }
  o = vec4(c*uGain*vis, max(a*uGain*vis, .001)); o.a = saturate(o.a);`;

export class Orrery {
  constructor(fx, { below = true } = {}) {
    const W = [[930, .55, 118], [1330, 3.72, 176], [1840, 2.42, 262], [2330, 5.72, 205], [2860, 4.52, 84]]; this.base = W;
    this.u = { uDir: { value: new THREE.Vector3(0, .5877, -.809) }, uAxis: { value: new THREE.Vector3(.25, .92, .30).normalize() }, uClock: { value: 0 }, uCalm: { value: .03 }, uLines: { value: 0 }, uGain: { value: 0 }, uPulse: { value: 0 }, uW: { value: W.map(w => new THREE.Vector4(w[0], w[1], w[2], 0)) } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), makeFX({ name: below ? 'orrery-below' : 'orrery', blend: 'over', depthTest: false, uniforms: this.u, vertex: 'P = uCam+uCamFwd+uCamRight*position.x*uProjInfo.x*1.02+uCamUp*position.y*uProjInfo.y*1.02;', fragment: FRAG(below),
      fragmentPars: `uniform vec3 uDir, uAxis; uniform float uClock, uCalm, uLines, uGain, uPulse; uniform vec4 uW[5]; float pow2(float x){ return x*x; } mat3 rot3y(float a){ float c = cos(a), s = sin(a); return mat3(c,0,-s, 0,1,0, s,0,c); }\n${SKINS}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -6; this.fx = fx; fx.add(this.mesh); this.time = 0; this.speed = 1;
  }
  wake(i, v) { this.u.uW.value[i].w = v; }
  update(dt) { this.time += dt * this.speed; this.u.uClock.value = this.time; this.base.forEach((w, i) => { this.u.uW.value[i].y = w[1] + this.time * .55 / Math.sqrt(w[0]); }); this.mesh.visible = this.u.uGain.value > 1e-3; }
  /** direction (from the camera, in the sky) of a world, for looking at it and choosing it */
  dirOf(i, out = new THREE.Vector3()) { const w = this.u.uW.value[i], ax = this.u.uAxis.value, e1 = new THREE.Vector3().crossVectors(ax, new THREE.Vector3(0, 0, 1)).normalize(), e2 = new THREE.Vector3().crossVectors(ax, e1); return out.copy(this.u.uDir.value).multiplyScalar(3000).addScaledVector(e1, Math.cos(w.y) * w.x).addScaledVector(e2, Math.sin(w.y) * w.x).normalize(); }
  dispose() { this.fx.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
