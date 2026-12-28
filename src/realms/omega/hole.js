// A black hole that really bends light. Every pixel near it follows its photon backwards through Schwarzschild's metric, through the disk as often as it crosses it.
import * as THREE from 'three';
import { Pass, rt } from '../../core/fsq.js'; // drawn into the jittered low-res picture, so TSR cleans its edges like any other edge
import { G } from '../../core/globals.js';
import { HOLE, RS } from './road.js';
export class Hole {
  constructor(engine, realm) {
    this.engine = engine; this.time = 0; this.u = { tSrc: { value: null }, uHole: { value: new THREE.Vector4(HOLE.x, HOLE.y, HOLE.z, RS) }, uDiskN: { value: new THREE.Vector3(.235, 1, .12).normalize() }, uBand: { value: [0, 0, 0, 0, 0] }, uOne: { value: 0 }, uClock: { value: 0 }, uHeat: { value: 1 } };
    this.pass = new Pass('hole', { uniforms: { ...(realm.skyUniforms || {}), ...this.u }, frag: /* glsl */`${realm.skyGLSL}
      uniform sampler2D tSrc; uniform vec4 uHole; uniform vec3 uDiskN; uniform float uBand[5], uClock, uHeat, uOne;
      const float FAR = 13.5;
      vec3 band(int i){ return i == 0 ? vec3(.45,.62,1.) : i == 1 ? vec3(1.,.52,.14) : i == 2 ? vec3(.10,1.,.45) : i == 3 ? vec3(1.,.50,.46) : vec3(1.,.08,.62); }
      // light and opacity of the disk at p (in units of the horizon radius). v = direction the photon is being followed
      vec4 disk(vec3 p, vec3 v){
        float R = length(p); if (R < 2.35 || R > 9.2) return vec4(0); vec3 e1 = normalize(cross(uDiskN, vec3(0,0,1))), e2 = cross(uDiskN, e1); float ph = atan(dot(p,e2), dot(p,e1)), om = 1.35*pow(R, -1.5), lr = log(R);
        float P = 26., a = fract(uClock/P), b = fract(a+.5), wa = 1.-abs(2.*a-1.); vec4 d = vec4(0); float n = 0., f = 0.; // two overlapping generations of gas, so the shear never winds up
        for (int k = 0; k < 2; k++){ float q = ph-om*(k == 0 ? a : b)*P*1.9, w = k == 0 ? wa : 1.-wa; vec3 c = vec3(cos(q), sin(q), 0.)*2.1; float n1 = textureLod(tNoise3, vec3(c.xy*.23, lr*1.7+float(k)*.4), 0.).x, n2 = textureLod(tNoise3, vec3(c.xy*.9, lr*6.1+float(k)*.7), 0.).y, n3 = textureLod(tNoise3, vec3(c.xy*.55, lr*23.), 0.).x; n += w*(n1*.5+n2*.5); f += w*n3; }
        float lane = smoothstep(.30,.70, n), fil = pow(saturate(1.-abs(f-.5)*3.4), 3.); float mu = dot(normalize(cross(uDiskN, p)), v), edge = smoothstep(2.35, 2.9, R)*sq(smoothstep(9.2, 4.0, R))*mix(1., exp(-.58*max(R-2.7, 0.)), mu*mu); /* where the gaze runs along the orbit the gas thins out evenly: the disc draws itself out into nothing */ float dens = edge*(.10+.95*lane+.55*fil);
        float T = pow(2.6/R, .75); vec3 c = mix(vec3(.75,.07,.02), vec3(1.,.42,.10), smoothstep(.36,.62,T)); c = mix(c, vec3(1.,.86,.66), smoothstep(.62,.98,T)); c *= (.10+2.1*pow(T, 3.4))*(.10+1.9*lane*lane+1.5*fil*T);
        // every rose that rings gives the disk one thin thread of its world's colour; when all five are one, the threads become white light
        for (int i = 0; i < 5; i++){ float Ri = 7.6-.98*float(i), g = exp(-pow((R-Ri)/(.055+.05*n), 2.)), h = exp(-pow((R-Ri)/.42, 2.)); c += band(i)*uBand[i]*(1.-uOne)*(g*(2.2+5.*fil)+h*.10); dens = max(dens, g*uBand[i]*.8*(1.-uOne)); }
        if (uOne > 0.){ float x = (R-2.35)/6.85; vec3 white = mix(vec3(1.,.97,.93), vec3(1.,.80,.52), smoothstep(.10, 1., x)); vec3 film = .5+.5*cos(TAU*(vec3(0.,.33,.67)+x*9.+n*.9)); c = mix(c, white*mix(vec3(1.), film, .05+.07*lane)*(.35+2.6*pow(T, 2.4))*(.35+1.5*lane+1.7*fil), uOne*.92); dens = mix(dens, max(dens, edge*(.35+.65*lane)), uOne); }
        float be = sqrt(.5/R)*.92, dop = sqrt(1.-be*be)/(1.+be*mu), gr = sqrt(max(1.-1./R, .02)); float k = dop*gr; c *= pow(k, mix(3.3, 1.2, smoothstep(3.2, 7.4, R)))*2.0; c = mix(c, c*vec3(1.25,.62,.32), saturate((1.-k)*.9)); c = mix(c, vec3(dot(c, vec3(.33)))*vec3(.92,.97,1.12), saturate((k-1.)*.75));
        return vec4(c*dens*uHeat, saturate(dens*.92)); }
      void main(){
        vec4 src = texture(tSrc, vUV); vec3 rd = viewRay(vUV), O = (uCam-uHole.xyz)/uHole.w; float b0 = -dot(O, rd), lz = texture(tDepth, vUV).x/uHole.w, q2 = dot(O,O)-b0*b0; o = src; float r0 = length(O);
        if (q2 > FAR*FAR || (r0 > FAR && b0 < 0.)) return; float zc = max(b0, 0.)*dot(rd, uCamFwd); float tin = r0 > FAR ? b0-sqrt(FAR*FAR-q2) : 0.; bool solid = lz*uHole.w < 9e4, hit = false; if (lz < tin*dot(rd, uCamFwd)) return; // something stands in front of it
        vec3 x = O+rd*tin, v = rd; float h2 = dot(cross(x, v), cross(x, v)); vec3 C = vec3(0); float T = 1.; bool cap = false; vec3 glow = vec3(0); float jit = .85+.3*hash12(gl_FragCoord.xy);
        for (int i = 0; i < 110; i++){
          float r = length(x); if (r < 1.005){ cap = true; break; } if (r > FAR && dot(x, v) > 0.) break; float dt = clamp(.085*r*jit, .02, 1.6); if (r < 2.2) dt *= .55; float win = 1.-smoothstep(.55*FAR, FAR*.98, r);
          vec3 a0 = -1.5*h2*x/(r*r*r*r*r)*win; vec3 y = x+v*dt+.5*a0*dt*dt; float r1 = length(y); vec3 a1 = -1.5*h2*y/(r1*r1*r1*r1*r1)*win; v += .5*(a0+a1)*dt;
          float s0 = dot(x, uDiskN), s1 = dot(y, uDiskN); if (s0*s1 < 0.){ vec3 p = mix(x, y, s0/(s0-s1)); vec4 d = disk(p, normalize(v)); C += T*d.rgb; T *= 1.-d.a; }
          if (solid && dot(y-O, uCamFwd) > lz){ hit = true; x = y; break; } /* the photon came from a wall, not from the sky */ float hh = abs(s1); glow += T*vec3(1.,.40,.12)*dt*exp(-hh*2.6)*smoothstep(1.6,3.,r1)*exp(-r1*.55)*.012*uHeat; x = y; if (T < .01) break; }
        vec3 bg = vec3(0); if (hit){ bg = src.rgb; vec4 cp = uVP*vec4(uHole.xyz+x*uHole.w, 1.); vec2 u = cp.xy/max(cp.w, 1e-3)*.5+.5; float z = texture(tDepth, u).x/uHole.w; if (cp.w > 0. && min(min(u.x, u.y), min(1.-u.x, 1.-u.y)) > 0.) bg = mix(bg, texture(tSrc, u).rgb, smoothstep(2.5, 6., lz)*smoothstep(.30, .12, abs(z-lz)/lz)); }
        else if (!cap){ v = normalize(v); float bent = 1.-dot(v, rd); bg = skyColor(v, max(uLifeSky, uLifeOverride), 1.); vec4 cp = uVP*vec4(uCam+v*2e4, 1.); if (cp.w > 0.){ vec2 u = cp.xy/cp.w*.5+.5, e = smoothstep(vec2(0), vec2(.05), u)*smoothstep(vec2(1), vec2(.95), u); float z = texture(tDepth, u).x; float ok = z < 9e4 ? step(zc*uHole.w, z) : 1.-smoothstep(.02, .16, bent); if (e.x*e.y > 0.) bg = mix(bg, texture(tSrc, u).rgb, e.x*e.y*ok); } if (bent < 2e-6 && T > .999) bg = src.rgb; }
        float rim = smoothstep(FAR*FAR, FAR*FAR*.80, q2); if (r0 < FAR) rim = 1.; vec3 res = C+glow+T*bg; o = vec4(mix(src.rgb, res, rim), src.a); }` });
    this.copy = new Pass('hole-src', { frag: 'uniform sampler2D tS; void main(){ o = texelFetch(tS, ivec2(gl_FragCoord.xy), 0); }', uniforms: { tS: { value: null } } });
    this.hook = (e, t) => { const { width: W, height: H } = t.hdr; if (!this.rt || this.rt.width !== W || this.rt.height !== H) { this.rt?.dispose(); this.rt = rt(W, H); } this.copy.uniforms.tS.value = t.hdr.texture; this.copy.render(e.renderer, this.rt); this.u.tSrc.value = this.rt.texture; this.pass.render(e.renderer, t.hdr); }; engine.hooks.deep.push(this.hook);
  }
  update(dt) { this.time += dt; this.u.uClock.value = this.time; }
  dispose() { const a = this.engine.hooks.deep, i = a.indexOf(this.hook); if (i >= 0) a.splice(i, 1); this.rt?.dispose(); this.pass.dispose(); this.copy.dispose(); }
}
void G;
