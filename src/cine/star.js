// The last star: a sun drawn like a sounding string. Threads of light weave a rosette around a burning core. When the song ends the threads
// come to rest on each other, one perfect ring, and the ring goes out. In the reflection it never stopped.
import * as THREE from 'three';
import { makeFX } from '../core/surface.js';
import { F } from '../core/globals.js';

const FRAG = below => /* glsl */`
  vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 rd = viewRay(uv); float lz = linZ(uv);
  ${below ? `if (rd.y > -.0005 || uCam.y < uWaterY) discard; float tw = (uCam.y-uWaterY)/-rd.y; if (lz < tw*dot(rd, uCamFwd)-.05) discard;
  float bend = uCalm*(.6+.4*saturate(1.-tw*.004)); vec2 wob = (vec2(gnoise((uCam.xz+rd.xz*tw)*.11+uTime*.09), gnoise((uCam.zx+rd.zx*tw)*.13-uTime*.07)))*bend;` : 'if (lz < 9e4) discard; vec2 wob = vec2(0);'}
  vec2 q = vQ + wob; float r = length(q), th = atan(q.y, q.x), t = uClock, B = uStar.y, heat = uStar.z, px = 2.*uProjInfo.y*uRes.w/uStar.x; vec3 c = vec3(0);
  vec3 cold = vec3(1.,.13,.012), warm = vec3(1.,.50,.12), hot = vec3(1.,.86,.62); vec3 body = heat < .5 ? mix(cold, warm, heat*2.) : mix(warm, hot, heat*2.-1.);
  float far = pow2(1.-smoothstep(1.2, 3.1, r)*.999); far = r < 1.2 ? 1. : far; float s1 = sin(2.*th+t*.07);
  if (px < .12) { // threads (skipped while the star is only a point)
    for (int i = 0; i < THREADS; i++){
      float f = (float(i)+.5)/float(THREADS), band = floor(f*3.), g = fract(f*3.), ph = g*TAU, a, k1, k2, a1, a2, o1, o2;
      if (band < .5){ a = .02+.03*g; k1 = 24.; k2 = 8.; a1 = .085; a2 = .03; o1 = ph+t*.13; o2 = -ph+t*.21; }
      else if (band < 1.5){ a = .33+.08*g; k1 = 9.; k2 = 27.; a1 = .20; a2 = .035; o1 = -ph*2.-t*.11; o2 = ph*3.+t*.23; }
      else { a = .78+.50*g; k1 = 6.; k2 = 15.; a1 = .34+.18*s1; a2 = .09; o1 = ph+t*.05; o2 = -ph*2.+t*.17; }
      float ring = sin(uString.x*t+ph*5.+k1*th)*uString.y*(.3+band*.5); // the string itself, still sounding: it moves with the voice
      float R = 1.+B*(a + a1*sin(k1*th+o1) + a2*sin(k2*th+o2) + ring); float dR = B*(a1*k1*cos(k1*th+o1) + a2*k2*cos(k2*th+o2));
      float d = abs(r-R)/sqrt(1.+dR*dR/(R*R)); float w = max(px*.55, .0009); float line = w*w/(d*d+w*w); line *= line;
      float over = .5+.5*cos(k1*th+o1+1.2+band), bead = pow(.5+.5*cos(th-t*(.30+.5*g)*(band == 1. ? -1. : 1.)+ph*7.), 40.); // weave: passes over and under itself; light runs along it
      float e = (mix(1., .30+.9*over*over, B)*(.95-.18*band)+4.5*bead*B); vec3 tint = mix(body, mix(warm, cold, .25+.75*g), saturate(band*.46+f*.25)*step(.02, B)); tint = mix(tint, hot, bead*.6*B);
      c += tint*e*(line*min(1.2, .0010/w*2.4+.30) + .00042/(d+.018));
    }
    c *= uStar2.x*48./float(THREADS)*mix(.22, .62, B);
    vec2 cs = vec2(cos(th), sin(th)); float rc = .25, k = rc/max(r, rc); if (k < 1. && r < 1.05){ // corona: hair of the sun, combed by its field
      float n = gnoise(cs*9.+vec2(r*1.1, -t*.04))*.55+gnoise(cs*31.-vec2(r*2.3, t*.05))*.35+gnoise(cs*83.+r*3.1)*.22; float st = pow(saturate(.52+.62*n), 3.2); float reach = 3.1-1.5*gnoise(cs*2.6+t*.02);
      c += mix(body, hot, k*k)*uStar2.w*(st*pow(k, reach)*3.4+pow(k, 7.)*1.3)*(1.-smoothstep(.80, 1.05, r)); }
    if (r < rc+px*2.){ vec2 s = q/rc; float z = sqrt(max(0., 1.-dot(s, s))); vec3 n = vec3(s, z); n.xz = rot2(t*.05)*n.xz; float g1 = fbm(n*4.2+vec3(0,t*.04,0), 4), g2 = 1.-abs(fbm(n*13.+g1*2.-vec3(t*.05), 3))*2.6, spot = smoothstep(.02, -.30, fbm(n*2.3+9., 3)); float lum = (.42+.75*g2*g2)*(1.+g1)*(1.-.75*spot)*(.35+.65*pow(z, .5)); lum += .55*pow(1.-z, 3.);
      c = mix(c, mix(mix(body, warm, .45), hot, saturate(lum*.75))*lum*3.6*uStar2.w, saturate((rc-r)/(px*1.3)+.5)); }
    c += body*uStar2.w*(.010/(r*r+.10)+.006*exp(-r*1.1))*far;
  }
  float p2 = dot(vQ, vQ)*uStar.x*uStar.x/pow2(2.*uProjInfo.y*uRes.w); float tw2 = 1.+uStar2.z*(gnoise(vec2(uTime*7.1, 3.))*.6+gnoise(vec2(uTime*17.3, 9.))*.35); c += body*uStar2.y*tw2*(exp(-p2*.9)*24. + .55/(1.+p2*.9));
  c += vec3(.012,.018,.075)*uGhost.x*exp(-pow2((length(vQ-uGhost.yz)-1.)*14.)); // what the eye keeps after the light has gone
  o = vec4(c*uStar.w*far, uReact*min(1., dot(c, vec3(1))));`;

export class Star {
  /** below: the reflection of the star, seen through the glass */
  constructor(fx, { below = false } = {}) {
    this.dir = new THREE.Vector3(0, .5877, -.809); this.u = { uDir: { value: this.dir }, uClock: { value: 0 }, uCalm: { value: .03 }, uReact: { value: .3 },
      uStar: { value: new THREE.Vector4(.001, 0, .6, 0) }, // ring radius (tangent units), rosette 0..1, heat 0..1, gain
      uStar2: { value: new THREE.Vector4(1, 1, 1, 1) },    // threads, point, trembling, core
      uString: { value: new THREE.Vector2(30, 0) }, uGhost: { value: new THREE.Vector3() } };
    const low = F.quality?.id === 'low'; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), makeFX({ name: below ? 'star-below' : 'star', uniforms: this.u, defines: { THREADS: low ? 27 : 54 }, depthTest: false,
      varyings: 'vec2 vQ', vertexPars: 'uniform vec3 uDir; uniform vec4 uStar;', fragmentPars: 'uniform vec4 uStar, uStar2; uniform vec2 uString; uniform vec3 uGhost; uniform float uClock, uCalm, uReact; float pow2(float x){ return x*x; }',
      vertex: `vec3 D = uDir${below ? '*vec3(1,-1,1)' : ''}, rr = normalize(cross(D, vec3(0,1,0))), uu = cross(rr, D)${below ? '*-1.' : ''}; float ext = max(uStar.x*3.1, 24.*2.*uProjInfo.y*uRes.w); vQ = position.xy*ext/uStar.x; P = uCam+(D+(rr*position.x+uu*position.y)*ext)*900.;`, fragment: FRAG(below) }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; fx.add(this.mesh); this.fx = fx; this.time = 0; this.speed = 1;
  }
  set gain(v) { this.u.uStar.value.w = v; this.mesh.visible = v > 1e-4 || this.u.uGhost.value.x > 0; }
  set({ radius, bloom, heat, threads, point, tremble, core, string }) { const a = this.u.uStar.value, b = this.u.uStar2.value; if (radius !== undefined) a.x = Math.max(radius, 1e-4); if (bloom !== undefined) a.y = bloom; if (heat !== undefined) a.z = heat; if (threads !== undefined) b.x = threads; if (point !== undefined) b.y = point; if (tremble !== undefined) b.z = tremble; if (core !== undefined) b.w = core; if (string !== undefined) this.u.uString.value.y = string; }
  update(dt) { this.time += dt * this.speed; this.u.uClock.value = this.time; }
  dispose() { this.fx.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
