// The Eye: a twelve-bladed iris of black porcelain and gold set in the ground. Closed, it is an engraved dial. When a world is reborn it turns like
// an escapement, twelve ticks, and opens onto a well of rings with the next world hanging at the bottom.
import * as THREE from 'three';
import { G, F } from '../core/globals.js';
import { makeSurface, surfaceMesh, makeFX } from '../core/surface.js';
import { SKINS, WORLD_IDS } from './orrery.js';
import { sat, smoother } from './tracks.js';

const IRIS = /* glsl */`
  vec2 q = (vWP.xz-uEye.xz)/uEye.w; float r = length(q), px = max(length(fwidth(q))*.7, 1e-5), beta = uIris.x, d[12]; if (r > 1.004) discard;
  for (int i = 0; i < 12; i++){ float f = float(i)/12.*TAU+uIris.y*.0; vec2 c = vec2(cos(f), sin(f))-vec2(cos(f+beta), sin(f+beta)); d[i] = length(q-c)-1.; }
  int top = -1; for (int i = 0; i < 12; i++) if (d[i] > 0. && d[(i+11)%12] <= 0.){ top = i; break; }
  if (top >= 0){ // a blade
    float f = float(top)/12.*TAU; vec2 c = vec2(cos(f), sin(f))-vec2(cos(f+beta), sin(f+beta)), n2 = normalize(q-c); float e = d[top], s1 = atan(dot(n2, vec2(-sin(f), cos(f))), dot(n2, vec2(cos(f), sin(f)))), under = -d[(top+11)%12];
    float w = max(.0042, px*1.1); vec3 T = vec3(n2.x, 0., n2.y); s.N = normalize(vec3(0,1,0)+T*(.055+.03*sin(e*9.))-T*1.1*smoothstep(w*2.2, 0., e)); s.albedo = vec3(.011,.011,.014); s.rough = .17+.10*fbm(vec3(q*7., 2.), 3); s.model = M_CLEARCOAT; s.param = 1.;
    float a = s1*uEye.w*6., g = smoothstep(w*1.5, w*.6, e), hair = max(.0011, px*.75); // gold edge, hairline, minute ticks, a running vine of dots
    float tk = abs(fract(s1*96./TAU*3.)-.5)*TAU/288., five = step(mod(floor(s1*96./TAU*3.), 5.), .5); g = max(g, smoothstep(hair, hair*.4, abs(e-.026))); g = max(g, smoothstep(hair, hair*.4, tk)*step(.026, e)*step(e, .040+.016*five)*saturate(.0035/px));
    float vine = .115+.030*sin(s1*18.)+.010*sin(s1*41.+f); g = max(g, smoothstep(hair, hair*.4, abs(e-vine)*.8)); vec2 dot2 = vec2(fract(s1*36./TAU)-.5, 0.)*TAU/36.; g = max(g, smoothstep(.0042+px, .0042-px, length(vec2(dot2.x, e-.115-.030*sin((floor(s1*36./TAU)+.5)*TAU/36.*18.)*-1.))));
    vec3 ve = voroEdge(vec3(q*5., 1.).xy*3.+f*3.).xyy; float crack = smoothstep(max(.006, px*8.), 0., ve.x)*smoothstep(.1,.5,fbm(vec3(q*2., f), 3)+.15); g = max(g, crack*.9);
    s.albedo = mix(s.albedo, vec3(1.,.72,.33), g); s.metal = g; s.rough = mix(s.rough, .20, g); s.ao = mix(.22, 1., smoothstep(0., .075, under))*mix(.7, 1., smoothstep(1.,.93,r));
    float run = pow(.5+.5*cos(s1*3.-uIris.y*1.7+f*2.), 24.); s.emissive = vec3(1.,.52,.13)*g*(.03+uIris.z*(.55+3.*run)); return; }
  // through the aperture: a well of engraved rings, and at its bottom the next world
  vec3 rd = -V, p = vec3(q.x, 0., q.y), c = vec3(0); float A = max(dot(rd.xz, rd.xz), 1e-6), B = dot(p.xz, rd.xz), t = (-B+sqrt(max(B*B-A*(dot(p.xz,p.xz)-.985*.985), 0.)))/A, y = -t*rd.y, H = 2.2; vec3 glow, air; int id = int(uIris.w+.5), sid = min(id, 4); skin(sid, vec3(0,1,0), uIris.y, .1, glow, air); if (id > 4) air = .5+.5*cos(vec3(0,2.1,4.2)+uIris.y*.3);
  if (y < H){ vec3 hp = p+rd*t; float an = atan(hp.z, hp.x), fy = fwidth(y)+1e-4, k = y/H, band = floor(y*7.), w = max(.012, fy); float line = smoothstep(w, w*.3, abs(fract(y*7.)-.5)/7.), rot = uIris.y*(mod(band,2.) < .5 ? .11 : -.07)*(1.+band*.1), n = 72.+24.*mod(band,3.), cell = abs(fract(an/TAU*n+rot*n/TAU)-.5)/n*TAU, fa = fwidth(hp.x)+fwidth(hp.z); float tick = smoothstep(.006+fa, .002, cell)*step(fract(y*7.), .5)*step(.18, fract(y*7.))*saturate(.03/fa);
    c = vec3(.004,.004,.006)+air*pow(k, 2.6)*.16+vec3(1.,.58,.18)*(line*(.25+1.4*pow(.5+.5*sin(an*2.+uIris.y*2.+band), 6.))+tick*.45)*(.35+k)+air*exp(-(H-y)*5.)*.28; }
  else { vec3 o = p+vec3(0,H+3.8,0); float R = 1.62, b = dot(o, rd), h = b*b-dot(o,o)+R*R; vec3 L = normalize(vec3(.80,.34,-.45)); { vec3 g = rd*46., ic = floor(g); float hs = hash13(ic); c = vec3(.9,.95,1.)*step(.93, hs)*exp(-dot(fract(g)-.5, fract(g)-.5)*90.)*hs; }
    if (h > 0.){ vec3 n = normalize(o+rd*(-b-sqrt(h))), m = n; m.xz = rot2(uIris.y*.03)*m.xz; vec3 al = skin(sid, m, uIris.y, length(fwidth(m))*.7, glow, air); float nl = dot(n, L), nv = saturate(-dot(n, rd)); c = al*smoothstep(-.1,.6,nl)*(saturate(nl)+.03)*1.5+glow*(1.-.8*smoothstep(0.,.4,nl))+air*pow(1.-nv, 3.)*(.4+1.5*smoothstep(-.3,.5,nl)); if (id == 4) c = vec3(0); }
    float im = sqrt(max(dot(o,o)-b*b, 0.)); { vec3 cl = normalize(o-rd*b); c += air*exp(-max(im-R, 0.)*7.)*(h > 0. ? .03 : .75*smoothstep(-.7,.9,dot(cl, L))); } if (id == 4) c += vec3(1.,.72,.42)*(exp(-abs(im-R*1.06)*42.)*5.+.5*exp(-abs(im-R*1.3)*7.)); }
  float rim = smoothstep(.05, 0., -max(max(max(d[0],d[1]),max(d[2],d[3])),max(max(d[4],d[5]),max(max(d[6],d[7]),max(max(d[8],d[9]),max(d[10],d[11])))))); s.model = M_UNLIT; s.albedo = vec3(0); s.emissive = c*(1.-.75*rim)*(.6+.8*uIris.z);`;

export class Eye {
  constructor(world, { pos, radius = 9, to = 'aurum' }) {
    this.world = world; this.pos = pos; this.radius = radius; this.open = 0; this.t = 0; this.want = 0; const i = WORLD_IDS.indexOf(String(to).split(':')[0]); this.k = 0;
    this.u = { uEye: { value: new THREE.Vector4(pos.x, pos.y, pos.z, radius) }, uIris: { value: new THREE.Vector4(Math.PI / 3, 0, .15, i < 0 ? 5 : i) } }; const pars = 'uniform vec4 uEye, uIris;';
    this.iris = makeSurface({ name: 'eye', uniforms: this.u, fragmentPars: pars + SKINS, surface: IRIS, shadow: false, mirror: false });
    const disc = surfaceMesh(new THREE.CircleGeometry(radius * 1.003, 96).rotateX(-Math.PI / 2), this.iris, { shadow: false, mirror: false }); disc.position.copy(pos); disc.position.y += .10;
    const prof = [[1, .0], [1, .055], [1.012, .068], [1.03, .068], [1.036, .056], [1.05, .056], [1.056, .082], [1.10, .092], [1.145, .082], [1.151, .046], [1.17, .040], [1.20, .012], [1.215, -.06]].map(([x, y]) => new THREE.Vector2(x * radius, y * Math.min(radius, 9)));
    this.frame = makeSurface({ name: 'eye-frame', uniforms: this.u, fragmentPars: pars, surface: `vec2 q = vWP.xz-uEye.xz; float r = length(q)/uEye.w, a = atan(q.y, q.x), px = max(fwidth(r), 1e-5), w = max(.0016, px), pa = fwidth(a) > 1. ? .01 : fwidth(a); s.albedo = vec3(.013,.013,.016); s.rough = .16; s.model = M_CLEARCOAT; s.param = 1.; float n = 240., cell = abs(fract(a/TAU*n)-.5)/n*TAU, k = mod(floor(a/TAU*n), 20.) < .5 ? 1. : 0.;
      float g = smoothstep(w, w*.4, abs(r-1.064)); g = max(g, smoothstep(w, w*.4, abs(r-1.137))); g = max(g, smoothstep(.0030+pa, .0012, cell)*step(1.072, r)*step(r, 1.092+.036*k)*saturate(.012/pa)); g = max(g, step(1.036, r)*step(r, 1.05)); vec2 st = vec2((fract(a/TAU*12.)-.5)*TAU/12., r-1.10); g = max(g, smoothstep(.0125+px, .0125-px, length(st))-smoothstep(.0085+px, .0085-px, length(st))*.0);
      s.albedo = mix(s.albedo, vec3(1.,.72,.33), g); s.metal = g; s.rough = mix(s.rough, .22+.1*vnoise(vWP*9.), g); float lit = smoothstep(.02, 0., fract(a/TAU+.25)-uIris.z); s.emissive = vec3(1.,.52,.13)*g*(.10+uIris.z*1.6*lit*(.6+1.6*pow(.5+.5*cos(a*2.-uIris.y*.9), 12.))); s.ao = mix(.5, 1., smoothstep(1.0, 1.05, r));` });
    const frame = surfaceMesh(new THREE.LatheGeometry(prof, 256), this.frame, {}); frame.position.copy(pos); this.meshes = [disc, frame]; this.meshes.forEach(m => world.root.add(m));
    this.beamU = { uEye: this.u.uEye, uBeam: { value: new THREE.Vector4(0, 0, 0, 0) } }; const g = new THREE.PlaneGeometry(1, 1); this.beam = new THREE.Mesh(g, makeFX({ name: 'eye-beam', uniforms: this.beamU, vertexPars: pars.replace(', uIris', '') + 'uniform vec4 uBeam;', fragmentPars: 'uniform vec4 uBeam, uEye;', varyings: 'vec2 vQ; float vH',
      vertex: 'float H = 900.; vec3 b = uEye.xyz; float h = (position.y+.5); h *= h; vec3 r = normalize(cross(vec3(0,1,0), b-uCam)); float d = distance(uCam.xz, b.xz), w = max(uEye.w*1.3, d*uProjInfo.y*uRes.w*12.); vQ = vec2(position.x*2.*w, h*H); vH = d; P = b+vec3(0,h*H,0)+r*position.x*2.*w;',
      fragment: 'float px = max(vH*uProjInfo.y*uRes.w*2., .001), x = abs(vQ.x), w = max(.035, px*.8); float core = exp(-x*x/(w*w))*min(1., .035/px*3.+.25), halo = exp(-x/(uEye.w*.22))*.035+exp(-x*x/(uEye.w*uEye.w*.5))*.02; float run = .75+.25*sin(vQ.y*.11-uTime*5.)+1.4*pow(.5+.5*sin(vQ.y*.021-uTime*2.1), 40.); o = vec4(vec3(1.,.70,.36)*(core*2.6*run+halo)*uBeam.x*exp(-vQ.y*.0034)*softFade(1.5), .15*core*uBeam.x);' }));
    this.beam.frustumCulled = false; this.beam.visible = false; world.fxRoot.add(this.beam); this.light = { pos: new THREE.Vector3(pos.x, pos.y + 1.2, pos.z), color: new THREE.Color(1, .62, .3), radius: radius * 4, intensity: 0 }; world.engine.lights.push(this.light);
  }
  /** begin to turn: twelve ticks of an escapement, five seconds */
  awaken() { this.want = 1; this.k = 0; }
  update(dt) {
    this.t += dt; if (this.want && this.k < 1) { this.k = Math.min(1, this.k + dt / 5.2); const n = this.k * 12, i = Math.floor(n), f = n - i, s = f < .42 ? 0 : sat((f - .42) / .30), e = 1 + Math.exp(-s * 5) * -Math.cos(s * 9); this.open = this.k >= 1 ? 1 : (i + (f < .42 ? 0 : e)) / 12; if (i !== this.tick) { this.tick = i; F.audio?.play('tick', { pos: this.pos, n: i }); } }
    const o = Math.min(1.02, this.open); this.u.uIris.value.set(Math.PI / 3 * (1 - o * .93), this.t, .12 + .88 * smoother(0, 1, this.k), this.u.uIris.value.w); this.beamU.uBeam.value.x = smoother(.55, 1, this.k); this.beam.visible = this.beamU.uBeam.value.x > .001; this.light.intensity = this.k * 14;
  }
  dispose() { this.iris.dispose(); this.frame.dispose(); this.beam.material.dispose(); }
}
