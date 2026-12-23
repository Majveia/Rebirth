// A black hole that really bends light. Every pixel near it follows its photon backwards through Schwarzschild's metric, through the disk as often as it crosses it.
import * as THREE from 'three';
import { Pass, rt } from '../../core/fsq.js';
import { G } from '../../core/globals.js';
import { HOLE, RS } from './road.js';
export class Hole {
  constructor(engine, realm) {
    this.engine = engine; this.time = 0; this.u = { tSrc: { value: null }, uHole: { value: new THREE.Vector4(HOLE.x, HOLE.y, HOLE.z, RS) }, uDiskN: { value: new THREE.Vector3(.235, 1, .12).normalize() }, uBand: { value: [0, 0, 0, 0, 0] }, uClock: { value: 0 }, uHeat: { value: 1 } };
    this.pass = new Pass('hole', { uniforms: { ...(realm.skyUniforms || {}), ...this.u }, frag: /* glsl */`${realm.skyGLSL}
      uniform sampler2D tSrc; uniform vec4 uHole; uniform vec3 uDiskN; uniform float uBand[5], uClock, uHeat;
      const float FAR = 13.5;
      vec3 band(int i){ return i == 0 ? vec3(.45,.62,1.) : i == 1 ? vec3(1.,.52,.14) : i == 2 ? vec3(.10,1.,.45) : i == 3 ? vec3(1.,.50,.46) : vec3(1.,.08,.62); }
      // light and opacity of the disk at p (in units of the horizon radius). v = direction the photon is being followed
      vec4 disk(vec3 p, vec3 v){
        float R = length(p); if (R < 2.35 || R > 9.2) return vec4(0); vec3 e1 = normalize(cross(uDiskN, vec3(0,0,1))), e2 = cross(uDiskN, e1); float ph = atan(dot(p,e2), dot(p,e1)), om = 1.35*pow(R, -1.5), lr = log(R);
        float P = 26., a = fract(uClock/P), b = fract(a+.5), wa = 1.-abs(2.*a-1.); vec4 d = vec4(0); float n = 0., f = 0.; // two overlapping generations of gas, so the shear never winds up
        for (int k = 0; k < 2; k++){ float q = ph-om*(k == 0 ? a : b)*P*1.9, w = k == 0 ? wa : 1.-wa; vec3 c = vec3(cos(q), sin(q), 0.)*2.1; float n1 = textureLod(tNoise3, vec3(c.xy*.23, lr*1.7+float(k)*.4), 0.).x, n2 = textureLod(tNoise3, vec3(c.xy*.9, lr*6.1+float(k)*.7), 0.).y, n3 = textureLod(tNoise3, vec3(c.xy*.55, lr*23.), 0.).x; n += w*(n1*.5+n2*.5); f += w*n3; }
        float lane = smoothstep(.30,.70, n), fil = pow(saturate(1.-abs(f-.5)*3.4), 3.); float edge = smoothstep(2.35, 2.9, R)*smoothstep(9.2, 5.6, R); float dens = edge*(.10+.95*lane+.55*fil);
        float T = pow(2.6/R, .75); vec3 c = mix(vec3(.75,.07,.02), vec3(1.,.42,.10), smoothstep(.36,.62,T)); c = mix(c, vec3(1.,.86,.66), smoothstep(.62,.98,T)); c *= (.10+2.1*pow(T, 3.4))*(.10+1.9*lane*lane+1.5*fil*T);
        for (int i = 0; i < 5; i++){ float Ri = 7.9-1.12*float(i), g = exp(-pow((R-Ri)/.36, 2.)); c = mix(c, band(i)*(1.6+4.2*fil+1.4*lane)*(1.2+T), g*uBand[i]*.86); dens = mix(dens, max(dens, .75), g*uBand[i]); }
        vec3 tan_ = normalize(cross(uDiskN, p)); float be = sqrt(.5/R)*.92, mu = dot(tan_, v), dop = sqrt(1.-be*be)/(1.+be*mu), gr = sqrt(max(1.-1./R, .02)); float k = dop*gr; c *= pow(k, 3.3)*2.0; c = mix(c, c*vec3(1.25,.62,.32), saturate((1.-k)*.9)); c = mix(c, vec3(dot(c, vec3(.33)))*vec3(.92,.97,1.12), saturate((k-1.)*.75));
        return vec4(c*dens*uHeat, saturate(dens*.92)); }
      void main(){
        vec4 src = texture(tSrc, vUV); vec3 rd = viewRay(vUV), O = (uCam-uHole.xyz)/uHole.w; float b0 = -dot(O, rd), lz = texture(tDepth, vUV).x/uHole.w, q2 = dot(O,O)-b0*b0; o = src; float r0 = length(O);
        if (q2 > FAR*FAR || (r0 > FAR && b0 < 0.)) return; float zc = max(b0, 0.)*dot(rd, uCamFwd); float tin = r0 > FAR ? b0-sqrt(FAR*FAR-q2) : 0.; if (lz < max(zc, .2)) { return; } // something stands in front of it
        vec3 x = O+rd*tin, v = rd; float h2 = dot(cross(x, v), cross(x, v)); vec3 C = vec3(0); float T = 1.; bool cap = false; vec3 glow = vec3(0); float jit = .85+.3*hash12(gl_FragCoord.xy);
        for (int i = 0; i < 110; i++){
          float r = length(x); if (r < 1.005){ cap = true; break; } if (r > FAR && dot(x, v) > 0.) break; float dt = clamp(.085*r*jit, .02, 1.6); if (r < 2.2) dt *= .55; float win = 1.-smoothstep(.55*FAR, FAR*.98, r);
          vec3 a0 = -1.5*h2*x/(r*r*r*r*r)*win; vec3 y = x+v*dt+.5*a0*dt*dt; float r1 = length(y); vec3 a1 = -1.5*h2*y/(r1*r1*r1*r1*r1)*win; v += .5*(a0+a1)*dt;
          float s0 = dot(x, uDiskN), s1 = dot(y, uDiskN); if (s0*s1 < 0.){ vec3 p = mix(x, y, s0/(s0-s1)); vec4 d = disk(p, normalize(v)); C += T*d.rgb; T *= 1.-d.a; }
          float hh = abs(s1); glow += T*vec3(1.,.40,.12)*dt*exp(-hh*2.6)*smoothstep(1.6,3.,r1)*exp(-r1*.55)*.012*uHeat; x = y; if (T < .01) break; }
        vec3 bg = vec3(0); if (!cap){ v = normalize(v); float bent = 1.-dot(v, rd); bg = skyColor(v, max(uLifeSky, uLifeOverride), 1.); vec4 cp = uVP*vec4(uCam+v*2e4, 1.); if (cp.w > 0.){ vec2 u = cp.xy/cp.w*.5+.5, e = smoothstep(vec2(0), vec2(.05), u)*smoothstep(vec2(1), vec2(.95), u); float z = texture(tDepth, u).x; float ok = z < 9e4 ? step(zc*uHole.w, z) : 1.-smoothstep(.02, .16, bent); if (e.x*e.y > 0.) bg = mix(bg, texture(tSrc, u).rgb, e.x*e.y*ok); } if (bent < 2e-6 && T > .999) bg = src.rgb; }
        float rim = smoothstep(FAR*FAR, FAR*FAR*.80, q2); if (r0 < FAR) rim = 1.; vec3 res = C+glow+T*bg; o = vec4(mix(src.rgb, res, rim), src.a); }` });
    this.hook = (e, out) => { const W = e.W, H = e.H; if (!this.rt || this.rt.width !== W || this.rt.height !== H) { this.rt?.dispose(); this.rt = rt(W, H); } this.u.tSrc.value = out.texture || out; this.pass.render(e.renderer, this.rt); return out.texture ? this.rt : this.rt.texture; }; engine.hooks.post.push(this.hook);
  }
  update(dt) { this.time += dt; this.u.uClock.value = this.time; }
  dispose() { const a = this.engine.hooks.post, i = a.indexOf(this.hook); if (i >= 0) a.splice(i, 1); this.rt?.dispose(); this.pass.dispose(); }
}
void G;
