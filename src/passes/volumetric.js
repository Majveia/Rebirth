// Light made visible: mist lit by the sun through cascades and land (half resolution, accumulated over time), and beams of light in closed form at full resolution.
// Every crossing from light into shadow along a ray is found by bisection, so shafts have real edges instead of noise. Black stays black: mist never invents light.
//   realm.shaftGLSL = 'vec3 shaftTint(vec3 P){ … }'   tint of the sun at P: stained glass, leaves, cloud shadow
//   engine.passes.volumetric.beams = [{ from: Vector3, to: Vector3, radius, spread, color: [r, g, b] }, …]   lasers (spread 0) and lamp cones (radius grows by spread per metre). color = radiance seen from the side
import * as THREE from 'three';
import { Pass, rt } from '../core/fsq.js';
import { SHADOW_GLSL } from './shadows.js';
import { FOG, SH_EVAL } from '../glsl/common.js';
import { GI_GLSL, GI_UNIFORMS } from './gi.js';
import { room, ROOM_GLSL } from '../core/room.js';

const MAX_BEAMS = 16, D = new THREE.Vector3(), MIST = /* glsl */`
uniform vec4 uMist, uShaft, uHalf;
float mist(vec3 p){ float h = exp(-max(p.y-uMist.z, 0.)*uMist.y); if (h < .004) return 0.; vec3 w = vec3(uWind.x, .05, uWind.y)*uTime*uWind.z; float n = textureLod(tNoise3, (p+w*1.4)*.011, 0.).x*.65 + textureLod(tNoise3, (p+w*2.2)*.037+.3, 0.).y*.35; return uMist.x*h*mix(1., smoothstep(.25, .8, n)*2.2, uMist.w); }`;

export class VolumetricPass {
  constructor(engine) {
    this.engine = engine; this.beams = []; const list = () => ({ value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector4()) });
    // uMist: density, falloff, base height, noise amount. uShaft: rgb gain, w = max distance
    this.u = { uMist: { value: new THREE.Vector4(.004, .06, 0, .6) }, uShaft: { value: new THREE.Vector4(1, 1, 1, 220) }, tCur: { value: null }, tHist: { value: null }, uHalf: { value: new THREE.Vector4() }, uBeamA: list(), uBeamB: list(), uBeamC: list(), uBeams: { value: 0 } };
    this.setRealm({});
    this.temporal = new Pass('vol-temporal', { uniforms: this.u, frag: /* glsl */`uniform sampler2D tCur, tHist; uniform vec4 uHalf;
      void main(){ vec4 c = textureLod(tCur, vUV, 0.), m = c, v = c*c; for (int i=1;i<9;i++){ vec4 s = textureLod(tCur, vUV+(vec2(i%3, i/3)-1.+vec2(i==4, 0))*uHalf.zw, 0.); m += s; v += s*s; } m /= 9.; v = sqrt(max(v/9.-m*m, 0.));
        vec3 P = worldFrom(vUV, min(linZW(vUV), 120.)); vec4 q = uPrevVP*vec4(P, 1.); vec2 pv = q.xy/q.w*.5+.5+uJitterWas; bool bad = q.w < .01||any(lessThan(pv, vec2(0)))||any(greaterThan(pv, vec2(1)))||uFrame<2.; o = bad ? m : mix(clamp(textureLod(tHist, pv, 0.), m-v*1.25, m+v*1.25), c, .09); }` });
    this.comp = new Pass('vol-comp', { uniforms: this.u, blend: 'fog', frag: /* glsl */`uniform sampler2D tCur; uniform vec4 uHalf;
      void main(){ float z = linZW(vUV); vec2 f = vUV*uHalf.xy-.5; ivec2 b = ivec2(floor(f)); vec2 r = fract(f); vec4 s = vec4(0); float W = 0.;
        for (int i=0;i<4;i++){ ivec2 q = clamp(b+ivec2(i&1,i>>1), ivec2(0), ivec2(uHalf.xy)-1); float w = ((i&1)==1?r.x:1.-r.x)*((i>>1)==1?r.y:1.-r.y)+.001; w /= 1.+sq((min(linZW((vec2(q)+.5)*uHalf.zw), 3e4)-min(z, 3e4))/(.3+min(z, 3e4)*.03)); s += texelFetch(tCur, q, 0)*w; W += w; } o = s/W; }` });
    this.beam = new Pass('beams', { uniforms: this.u, blend: 'add', frag: /* glsl */`uniform vec4 uBeamA[${MAX_BEAMS}], uBeamB[${MAX_BEAMS}], uBeamC[${MAX_BEAMS}]; uniform float uBeams;
      void main(){ vec3 rd = viewRay(vUV), s = vec3(0); float T = linZW(vUV)/max(dot(rd, uCamFwd), .05), n = ign(gl_FragCoord.xy)-.5;
        for (int i=0;i<int(uBeams);i++){ vec3 a = uBeamA[i].xyz, d = uBeamB[i].xyz, w = uCam-a; float b = dot(rd, d), e = dot(w, rd), f = dot(w, d), k = max(1.-b*b, 2e-3), q = clamp((f-b*e)/k, 0., uBeamB[i].w), t = clamp(dot(a+d*q-uCam, rd), 0., T); q = clamp(dot(uCam+rd*t-a, d), 0., uBeamB[i].w);
          vec3 p = uCam+rd*t; float r = uBeamA[i].w+q*uBeamC[i].w, x = length(p-a-d*q)/r; if (x > 3.) continue; float hot = uBeamC[i].w > 0. ? 0. : exp(-x*x*9.)*1.6;   // a laser has a white-hot heart
          float air = .45+1.1*textureLod(tNoise3, (p+vec3(uWind.x, .1, uWind.y)*uTime*2.)*.045, 0.).x; s += (uBeamC[i].rgb*exp(-x*x*1.6)+hot*lum(uBeamC[i].rgb))*air*(uBeamA[i].w/r)*min(1./sqrt(k), 6.)*smoothstep(0., r*1.5+.01, T-t+r); }
        o = vec4(s*(1.+n*.02), 0.); }` });
  }
  setRealm(realm) {
    this.realm = realm; this.steps = this.engine.quality?.vol || 20; this.trace?.dispose();
    this.trace = new Pass('vol-trace', { uniforms: { ...this.u, ...(realm.skyUniforms || {}), ...room.uniforms, ...GI_UNIFORMS }, defines: { STEPS: this.steps }, frag: `${SHADOW_GLSL}${SH_EVAL}${GI_GLSL}${FOG}${MIST}${ROOM_GLSL()}
      void main(){ float z = min(linZW(vUV), 1e5); vec3 rd = viewRay(vUV); vec4 bn = blueT(ivec2(gl_FragCoord.xy)); vec3 dice = bn.xyw; float n = bn.z, maxT = min(z/max(dot(rd, uCamFwd), .05), uShaft.w), mu = dot(rd, uSunDir), ph = (hg(mu, uFogSun.w)*.7+hg(mu, -.2)*.3)*4.;
        vec3 amb = textureLod(tEnv, vec3(0,1,0), 5.).rgb*uAmbient, L = vec3(0); amb *= .3*(1.-exp(-6.*lum(amb))); float wear = mix(.5, .12, lifeAt(uCam)), T = 1., t0 = 0., s0 = sunShadowFast(uCam);
        for (int i=0;i<STEPS;i++){ float k = (float(i)+n)/float(STEPS), t1 = maxT*k*k; vec3 p1 = uCam+rd*t1; float s1 = sunShadowFast(p1), f = s1, dt = t1-t0;
          if (s0 != s1){ float a = t0, b = t1; for (int j=0;j<4;j++){ float m = .5*(a+b); if (sunShadowFast(uCam+rd*m) == s0) a = m; else b = m; } f = mix(s1, s0, (.5*(a+b)-t0)/max(dt, 1e-3)); }   // the share of this stretch that lies in light
          vec3 p = uCam+rd*.5*(t0+t1); float d = mist(p); t0 = t1; s0 = s1; if (d < 1e-6) continue;
          vec3 e = roomAir(amb, p), le = uPlayer+vec3(0,1.2,0)-p; if (f > 0.) e += uShaft.rgb*uSunColor*(f*terrainSun(p)*ph)*shaftTint(p); e += uEmber.rgb*(uEmber.w*.12/(.6+dot(le,le)) + callAt(p)*.8);
        #ifdef ROOM_IRR
          if (uGIvol.w > .5) e += giMist(p, fract(dice+float(i)*vec3(.618, .755, .570)))*wear; // between walls the probes hold what glows and what the mirror throws up: the mist over the water wears it. Where all is awake the rooms' own air is bright enough
        #endif
          float a = exp(-d*dt); L += T*(1.-a)*e; T *= a; if (T < .01) break; }
        o = vec4(L, T); }` });
  }
  resize(w, h) { this.raw?.dispose(); this.a?.dispose(); this.b?.dispose(); const W = Math.ceil(w / 2), H = Math.ceil(h / 2); this.raw = rt(W, H); this.a = rt(W, H); this.b = rt(W, H); this.u.uHalf.value.set(W, H, 1 / W, 1 / H); }
  render(t) {
    const r = this.engine.renderer, u = this.u;
    if (u.uMist.value.x > 0) { if (this.engine.quality.vol && this.engine.quality.vol !== this.steps) this.setRealm(this.realm); this.trace.render(r, this.raw); u.tCur.value = this.raw.texture; u.tHist.value = this.b.texture; this.temporal.render(r, this.a); u.tCur.value = this.a.texture; this.comp.render(r, t.hdr);[this.a, this.b] = [this.b, this.a]; }
    const n = Math.min(this.beams.length, MAX_BEAMS); if (!n) return; u.uBeams.value = n;
    for (let i = 0; i < n; i++) { const b = this.beams[i], len = D.subVectors(b.to, b.from).length(); u.uBeamA.value[i].set(b.from.x, b.from.y, b.from.z, b.radius); D.divideScalar(len || 1); u.uBeamB.value[i].set(D.x, D.y, D.z, len); u.uBeamC.value[i].set(...b.color, b.spread || 0); }
    this.beam.render(r, t.hdr);
  }
}
