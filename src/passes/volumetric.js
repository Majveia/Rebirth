// Half-res volumetric light: mist lit through cascades + land shadow, temporally reprojected, depth-aware composite.
import { Pass, rt } from '../core/fsq.js';
import { G } from '../core/globals.js';
import { SHADOW_GLSL } from './shadows.js';
import { SH_EVAL, FOG } from '../glsl/common.js';
import * as THREE from 'three';
export class VolumetricPass {
  constructor(engine) {
    this.engine = engine; this.steps = 20;
    // uMist: density, falloff, base height, noise amount. uShaft: rgb gain, w = max distance
    this.u = { uMist: { value: new THREE.Vector4(.004, .06, 0, .6) }, uShaft: { value: new THREE.Vector4(1, 1, 1, 220) }, tCur: { value: null }, tHist: { value: null }, uHalf: { value: new THREE.Vector4() } };
    this.trace = new Pass('vol-trace', { uniforms: this.u, defines: { STEPS: this.steps }, frag: `${SHADOW_GLSL}${SH_EVAL}${FOG}
      uniform vec4 uMist, uShaft, uHalf;
      float mist(vec3 p){ float h = exp(-max(p.y-uMist.z, 0.)*uMist.y); if (h < .004) return 0.; vec3 w = vec3(uWind.x, .05, uWind.y)*uTime*uWind.z; float n = textureLod(tNoise3, (p+w*1.4)*.011, 0.).x*.65 + textureLod(tNoise3, (p+w*2.2)*.037+.3, 0.).y*.35; return uMist.x*h*mix(1., smoothstep(.25, .8, n)*2.2, uMist.w); }
      void main(){ float z = min(linZW(vUV), 1e5); vec3 rd = viewRay(vUV); float zs = z/max(dot(rd, uCamFwd), .05); float maxT = min(zs, uShaft.w); float n = blueT(ivec2(gl_FragCoord.xy)).z;
        vec3 L = vec3(0); float T = 1.; float ph = hg(dot(rd, uSunDir), uFogSun.w)*.7+hg(dot(rd, uSunDir), -.2)*.3; vec3 amb = textureLod(tEnv, vec3(0,1,0), 5.).rgb*uAmbient; float pt = 0.;
        for (int i=0;i<STEPS;i++){ float k = (float(i)+n)/float(STEPS); float t = maxT*k*k; float dt = max(t-pt, 1e-3); pt = t; vec3 p = uCam+rd*t; float d = mist(p); if (d < 1e-6) continue;
          float s = sunShadowFast(p)*terrainSun(p); vec3 e = uShaft.rgb*uSunColor*s*ph*4. + amb*.35; vec3 le = uPlayer+vec3(0,1.2,0)-p; e += uEmber.rgb*uEmber.w*.12/(.6+dot(le,le)); e += uEmber.rgb*callAt(p)*.8;
          float a = exp(-d*dt); L += T*(1.-a)*e; T *= a; if (T < .01) break; }
        o = vec4(L, T); }` });
    this.temporal = new Pass('vol-temporal', { uniforms: this.u, frag: /* glsl */`uniform sampler2D tCur, tHist; uniform vec4 uHalf;
      void main(){ vec4 c = textureLod(tCur, vUV, 0.), a = c, b = c, m = c; for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec4 s = textureLod(tCur, vUV+vec2(x,y)*uHalf.zw, 0.); a = min(a, s); b = max(b, s); m += s; } m /= 10.;
        vec3 P = worldFrom(vUV, min(linZW(vUV), 120.)); vec4 q = uPrevVP*vec4(P, 1.); vec2 pv = q.xy/q.w*.5+.5; bool bad = any(lessThan(pv, vec2(0)))||any(greaterThan(pv, vec2(1)))||uFrame<2.; vec4 h = clamp(textureLod(tHist, pv, 0.), a, b); o = bad ? m : mix(h, m, .08); }` });
    this.comp = new Pass('vol-comp', { uniforms: this.u, blend: 'fog', frag: /* glsl */`uniform sampler2D tCur; uniform vec4 uHalf;
      void main(){ float z = linZW(vUV); vec2 f = vUV*uHalf.xy-.5; ivec2 b = ivec2(floor(f)); vec2 r = fract(f); vec4 s = vec4(0); float W = 0.;
        for (int i=0;i<4;i++){ ivec2 q = clamp(b+ivec2(i&1,i>>1), ivec2(0), ivec2(uHalf.xy)-1); float w = ((i&1)==1?r.x:1.-r.x)*((i>>1)==1?r.y:1.-r.y)+.001; w *= 1./(1.+abs(linZW((vec2(q)+.5)*uHalf.zw)-z)*.6/(1.+z*.05)); s += texelFetch(tCur, q, 0)*w; W += w; } o = s/W; }` });
  }
  resize(w, h) { this.raw?.dispose(); this.a?.dispose(); this.b?.dispose(); const W = Math.ceil(w / 2), H = Math.ceil(h / 2); this.raw = rt(W, H); this.a = rt(W, H); this.b = rt(W, H); this.u.uHalf.value.set(W, H, 1 / W, 1 / H); }
  render(t) { if (!(this.u.uMist.value.x > 0)) return; const r = this.engine.renderer, u = this.u; this.trace.render(r, this.raw); u.tCur.value = this.raw.texture; u.tHist.value = this.b.texture; this.temporal.render(r, this.a); u.tCur.value = this.a.texture; this.comp.render(r, t.hdr);[this.a, this.b] = [this.b, this.a]; }
}
