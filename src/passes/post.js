// Bloom pyramid, eye adaptation, film-grade tone mapping tuned for QD-OLED, output in Display-P3 when the panel has it.
import { Pass, rt } from '../core/fsq.js';
import { G } from '../core/globals.js';
import * as THREE from 'three';

export const GRADE_DEFAULT = { exposure: 1, autoMin: .6, autoMax: 1.8, autoKey: .16, bloom: .07, bloomRadius: .72, halation: .35, streak: .0, contrast: 1.0, saturation: 1.06, toe: 1.0, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], vignette: .22, grain: .35, sharpen: .35, chroma: .25 };

export class PostPass {
  constructor(engine) {
    this.engine = engine; const u = this.u = {
      tScene: { value: null }, tSrc: { value: null }, tBloom: { value: null }, tExp: { value: null }, tExpPrev: { value: null }, uTexel: { value: new THREE.Vector4() }, uFirst: { value: 0 }, uRadius: { value: .7 },
      uExposure: { value: 1 }, uAuto: { value: new THREE.Vector4(.6, 1.8, .16, 0) }, uBloomK: { value: new THREE.Vector4(.07, .35, 0, 0) }, uToneK: { value: new THREE.Vector4(1, 1.06, 1, 0) },
      uLift: { value: new THREE.Vector3() }, uGamma: { value: new THREE.Vector3(1, 1, 1) }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uLens: { value: new THREE.Vector4(.22, .35, .35, .25) }, uFade: { value: new THREE.Vector4(0, 0, 0, 0) }, uP3: { value: 0 }, uHDR: { value: new THREE.Vector4(0, 1, 0, 0) }, uBars: { value: 0 },
    };
    this.down = new Pass('bloom-down', { uniforms: u, frag: /* glsl */`uniform sampler2D tSrc; uniform vec4 uTexel; uniform float uFirst;
      vec3 S(vec2 d){ return min(textureLod(tSrc, vUV+d*uTexel.zw, 0.).rgb, vec3(300.)); } vec4 K(vec3 a, vec3 b, vec3 c, vec3 d){ vec3 m = (a+b+c+d)*.25; float w = uFirst > .5 ? 1./(1.+max3(m)*.35) : 1.; return vec4(m*w, w); }
      void main(){ vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2)),j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1));
        vec4 s = K(j,k,l,m)*.5 + (K(a,b,d,e)+K(b,c,e,f)+K(d,e,g,h)+K(e,f,h,i))*.125; o = vec4(max(s.rgb/s.a, vec3(0)), 1.); }` });
    this.up = new Pass('bloom-up', { uniforms: u, blend: 'over', frag: /* glsl */`uniform sampler2D tSrc; uniform vec4 uTexel; uniform float uRadius;
      void main(){ vec3 s = vec3(0); for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) s += textureLod(tSrc, vUV+vec2(x,y)*uTexel.zw, 0.).rgb*float((2-abs(x))*(2-abs(y))); o = vec4(s/16.*uRadius, uRadius); }` });
    this.expo = new Pass('exposure', { uniforms: u, frag: /* glsl */`uniform sampler2D tSrc, tExpPrev; uniform vec4 uAuto;
      void main(){ float s = 0., w = 0.; for (int y=0;y<12;y++) for (int x=0;x<16;x++){ vec2 q = (vec2(x,y)+.5)/vec2(16,12); float k = exp(-dot(q-.5,q-.5)*5.); float l = lum(textureLod(tSrc, q, 0.).rgb); s += log2(max(l, 1e-4))*k; w += k; }
        float L = exp2(s/w); float t = clamp(uAuto.z/max(L, 1e-4), uAuto.x, uAuto.y); float p = texelFetch(tExpPrev, ivec2(0), 0).x; o = vec4(uAuto.w > .5 || !(p > 0.) ? t : mix(p, t, 1.-exp(-uDt*(t < p ? 2.6 : 1.1)))); }` });
    this.final = new Pass('final', { uniforms: u, frag: /* glsl */`
      uniform sampler2D tScene, tBloom, tExp; uniform float uExposure, uP3, uBars; uniform vec4 uBloomK, uToneK, uLens, uFade, uHDR; uniform vec3 uLift, uGamma, uGain;
      // Uchimura curve: linear mids, true black, soft shoulder
      vec3 gt(vec3 x, float P){ float a=1., m=.22, l=.4, c=1.28; float l0=(P-m)*l/a, S0=m+l0, S1=m+a*l0, C2=a*P/(P-S1), CP=-C2/P; vec3 w0=1.-smoothstep(vec3(0),vec3(m),x), w2=step(vec3(m+l0),x), w1=1.-w0-w2; vec3 T=m*pow(max(x/m,vec3(0)),vec3(c)), SS=P-(P-S1)*exp(CP*(x-S0)), LL=m+a*(x-m); return T*w0+LL*w1+SS*w2; }
      vec3 oetf(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, vec3(0)), vec3(1./2.4))-.055, step(vec3(.0031308), c)); }
      vec3 scene(vec2 uv){ return max(textureLod(tScene, uv, 0.).rgb, vec3(0)); }
      void main(){
        vec2 c2 = vUV-.5; float r2 = dot(c2, c2); vec2 ca = c2*r2*uLens.w*.012; vec3 c = vec3(scene(vUV+ca).r, scene(vUV).g, scene(vUV-ca).b);
        // contrast-adaptive sharpen, in range-compressed space so highlights never ring
        vec2 px = uOutRes.zw; vec3 n = scene(vUV+vec2(0,px.y)), s = scene(vUV-vec2(0,px.y)), e = scene(vUV+vec2(px.x,0)), w = scene(vUV-vec2(px.x,0)); vec3 mn = min(c, min(min(n,s),min(e,w))), mx = max(c, max(max(n,s),max(e,w))); vec3 am = sqrt(saturate(min(mn, 1./(1.+mx))/(max(mx, 1e-4)))); vec3 k = -am*mix(.125, .2, uLens.z)*uLens.z*2.; c = clamp((c+(n+s+e+w)*k)/(1.+4.*k), mn*.9, mx*1.1);
        vec3 b = textureLod(tBloom, vUV, 0.).rgb; c = mix(c, b, uBloomK.x); float bl = lum(b); c += vec3(1., .24, .05)*max(bl-lum(c)*.6, 0.)*uBloomK.x*uBloomK.y*1.6; // halation: light scattering back through film
        c *= uExposure*texelFetch(tExp, ivec2(0), 0).x; c *= 1.-uLens.x*smoothstep(.12, .62, r2)*1.4;
        c = c*uGain + uLift*.02; float L = lum(c); c = max(mix(vec3(L), c, uToneK.y), vec3(0)); c = pow(max(c/.18, vec3(0)), vec3(uToneK.x))*.18; c = pow(c, 1./uGamma);
        float P = uHDR.x > .5 ? uHDR.y : 1.; vec3 a = gt(c, P); float l0 = max(lum(c), 1e-5); vec3 q = c*(gt(vec3(l0), P).x/l0); float over = max3(q)/P; q = over > 1. ? mix(q/over, vec3(P), saturate((over-1.)*.22)) : q; c = mix(a, q, .42); // hue-true and film-true, blended
        c = mix(c, uFade.rgb, uFade.a); float bar = step(uBars*.5, vUV.y)*step(vUV.y, 1.-uBars*.5); c *= bar;
        if (uP3 < .5) { c = mat3(1.2249,-.0420,-.0197, -.2247,1.0419,-.0786, 0.,0.,1.0979)*c; float m = min3(c); if (m < 0.){ float y = lum(c); c = mix(vec3(y), c, y/(y-m)); } } // working space is Display-P3
        vec3 g = oetf(c); vec4 bn = blueT(ivec2(gl_FragCoord.xy)); float gl = lum(g); g += (bn.x+bn.y-1.)*(uLens.y*.018*smoothstep(0., .25, gl)*(1.-.6*gl) + 1./255.*step(.0004, gl)); o = vec4(g, 1.); }` });
    this.e0 = rt(1, 1); this.e1 = rt(1, 1);
  }
  resize(W, H) { this.mips?.forEach(m => m.dispose()); this.mips = []; let w = W >> 1, h = H >> 1; for (let i = 0; i < 8 && Math.min(w, h) > 4; i++) { this.mips.push(rt(w, h)); w >>= 1; h >>= 1; } this.first = true; }
  setGrade(g) { const u = this.u; u.uExposure.value = g.exposure; u.uAuto.value.set(g.autoMin, g.autoMax, g.autoKey, u.uAuto.value.w); u.uBloomK.value.set(g.bloom, g.halation, g.streak, 0); u.uRadius.value = g.bloomRadius; u.uToneK.value.set(g.contrast, g.saturation, g.toe, 0); u.uLift.value.fromArray(g.lift); u.uGamma.value.fromArray(g.gamma); u.uGain.value.fromArray(g.gain); u.uLens.value.set(g.vignette, g.grain, g.sharpen, g.chroma); }
  render(scene, target) {
    const r = this.engine.renderer, u = this.u, M = this.mips; let src = scene;
    for (let i = 0; i < M.length; i++) { u.tSrc.value = src.texture; u.uTexel.value.set(src.width, src.height, 1 / src.width, 1 / src.height); u.uFirst.value = i === 0 ? 1 : 0; this.down.render(r, M[i]); src = M[i]; }
    u.tSrc.value = M[Math.max(0, M.length - 3)].texture; u.tExpPrev.value = this.e1.texture; u.uAuto.value.w = this.first ? 1 : 0; this.first = false; this.expo.render(r, this.e0); u.tExp.value = this.e0.texture;[this.e0, this.e1] = [this.e1, this.e0];
    for (let i = M.length - 1; i > 0; i--) { u.tSrc.value = M[i].texture; u.uTexel.value.set(0, 0, 1 / M[i].width, 1 / M[i].height); this.up.render(r, M[i - 1]); }
    u.tScene.value = scene.texture; u.tBloom.value = M[0].texture; this.final.render(r, target);
  }
}
