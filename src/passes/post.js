// The last yard of light: eye adaptation, bloom, flares, film curve, and the panel (sRGB, Display-P3 or HDR).
// Everything before the film curve is scene light in linear P3; black stays black all the way down.
import { Pass, rt, NEAREST } from '../core/fsq.js';
import { G, F } from '../core/globals.js';
import * as THREE from 'three';

/**
 * exposure × auto (clamped autoMin..autoMax, aiming autoKey at mid-grey) · bloom = share of blinding light that scatters, bloomRadius = how much of it
 * each octave hands to the next · halation = red-orange film glow at hard edges · streak / ghosts / starburst = glass, only for blinding sources
 * contrast, saturation, toe (depth of black) · lift, gamma, gain · shadows, mids, highlights = split-tone wheels (multipliers) · vignette, grain, sharpen, chroma
 * clarity = local contrast · dof = aperture 0..1 in play, focus = metres (0: the hero), shutter = seconds it stays open (see lens.js)
 */
export const GRADE_DEFAULT = { exposure: 1, autoMin: .6, autoMax: 1.8, autoKey: .16, bloom: .07, bloomRadius: .6, halation: .35, streak: .3, ghosts: .25, starburst: .5, contrast: 1, saturation: 1, toe: 1, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], shadows: [1, 1, 1], mids: [1, 1, 1], highlights: [1, 1, 1], vignette: .22, grain: .3, sharpen: .5, chroma: 0, clarity: .14, dof: 0, focus: 0, shutter: 1 / 240 };

// ---- film. Most of it works on the brightest channel: the other two keep their place between it and the darkest one (so the hue holds) while the
// darkest rises, slowly: gold stays gold until it blinds. A share works per channel, as emulsion does, and bends dim fire through orange;
// that share fades where things get bright. A trace of dye crosstalk first, or pure primaries would never leave the gamut corner.
const LEAK = [[0, .018, .012], [.030, 0, .040], [.008, .015, 0]], IN = LEAK.map((r, i) => r.map((v, j) => i === j ? 1 - r[0] - r[1] - r[2] : v));
const mat = m => `mat3(${[0, 1, 2].flatMap(c => [0, 1, 2].map(r => m[r][c].toFixed(6))).join(',')})`;
export const DISPLAY_GLSL = /* glsl */`
// mid grey .18 → .19, slope 1.38, peak P (1 = SDR white), a shoulder that keeps climbing. Power toe: reaches zero, never lifts
vec4 filmCurve(vec4 x, float P){ vec4 y = pow(x, vec4(1.7)); return P*y/(y+.0542*(P/.19-1.)); }
vec3 film(vec3 c, float P, float toe){ c = c*c/(c+.0018*toe+1e-7); c = max(${mat(IN)}*c, vec3(1e-7)); float n = max3(c), k = n/sqrt(P); vec4 t = filmCurve(vec4(c, n), P); vec3 r = c/n; float m = min(r.x, min(r.y, r.z)), e = max(1.35/(1.+k/20.), mix(.78, .28, smoothstep(25., 150., k))), q = pow(m, e);
  r = pow(max(r-m, vec3(0))/max(1.-m, 1e-4), vec3(mix(1., .65, smoothstep(.3, 2.5, k)))); // only the middle channel feels this: orange climbs through gold, not through salmon
  return mix(t.w*(q+r*(1.-q)), t.rgb, mix(.4, .03, smoothstep(.15, 2.5, k))); }
vec3 oetf(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, vec3(1e-6)), vec3(1./2.4))-.055, step(vec3(.0031308), c)); }
// P3 light on an sRGB panel: only the outermost saturation is squeezed (distance from the brightest channel), hue and black untouched
vec3 toSRGB(vec3 c){ c = mat3(1.2249,-.0420,-.0197, -.2247,1.0419,-.0786, 0.,0.,1.0979)*c; float a = max3(c); if (a <= 0.) return vec3(0);
  const vec3 k = vec3(.1946,.4771,.2990); vec3 d = (a-c)/a, x = max(d-.86, vec3(0)); d = min(d, vec3(.86)) + x/pow(1.+pow(x/k, vec3(1.2)), vec3(1./1.2)); return max(a-d*a, vec3(0)); }
// over the panel's peak: keep the hue, let a little white in
vec3 fitPeak(vec3 c, float P){ float m = max3(c)/P; return m > 1. ? mix(c/m, vec3(P), (1.-1./m)*.35) : c; }
`;
// how much of a light scatters in the glass: nothing below mid tones, a visible glow around lamps and seams, less of what blinds anyway
const SCATTER = 'float scatter(float l){ return l*l/(l*l+1.4)*mix(1., .45, smoothstep(3., 25., l)); }\n';
const EXPO = 'uniform sampler2D tExp; uniform float uExposure; float expo(){ return uExposure*texelFetch(tExp, ivec2(0), 0).z; }\n';

export class PostPass {
  constructor(engine) {
    this.engine = engine; const V4 = (...a) => ({ value: new THREE.Vector4(...a) }), V3 = (...a) => ({ value: new THREE.Vector3(...a) }), T = () => ({ value: null });
    const u = this.u = { tScene: T(), tSrc: T(), tBloom: T(), tHal: T(), tWide: T(), tFlare: T(), tStreak: T(), tGhost: T(), tExp: T(), tExpPrev: T(), uTexel: V4(), uFirst: { value: 0 }, uWeight: V4(1, 1), uStep: V4(),
      uExposure: { value: 1 }, uAuto: V4(.6, 1.8, .16, 0), uBloomK: V4(.07, .35, 0, 1), uFlareK: V4(0, 0, 0, 0), uSun: V4(0, 0, 0, 0), uToneK: V4(1, 1, 1, 0), uLift: V3(), uGamma: V3(1, 1, 1), uGain: V3(1, 1, 1), uShadows: V3(1, 1, 1), uMids: V3(1, 1, 1), uHighs: V3(1, 1, 1),
      uLens: V4(.22, .3, .5, 0), uFade: V4(0, 0, 0, 0), uP3: { value: 0 }, uHDR: V4(0, 1, 0, 0), uBars: { value: 0 } };
    // rgb: light above a soft knee around display white (mid tones never fog the picture); a: mean log2 luminance, for the meter
    this.down = new Pass('bloom-down', { uniforms: u, frag: /* glsl */`uniform sampler2D tSrc; uniform vec4 uTexel; uniform float uFirst; ${EXPO}${SCATTER}
      vec4 S(vec2 d){ return textureLod(tSrc, vUV+d*uTexel.zw, 0.); }
      vec4 B(vec2 d, float E, inout float lg){ vec3 c = min(S(d).rgb, vec3(500.)); float l = max3(c)*E; lg += log2(max(lum(c), 1e-5)); float k = scatter(l), w = 1./(1.+l*k*.6); return vec4(c*k*w, w); }
      void main(){ if (uFirst > .5){ float E = expo(), lg = 0.; vec4 s = B(vec2(-1,1),E,lg)+B(vec2(1,1),E,lg)+B(vec2(-1,-1),E,lg)+B(vec2(1,-1),E,lg); float lc = lg*.25; s = s*2.+B(vec2(-2,0),E,lg)+B(vec2(2,0),E,lg)+B(vec2(0,-2),E,lg)+B(vec2(0,2),E,lg); o = vec4(max(s.rgb/s.a, vec3(0)), lc); return; }
        o = S(vec2(0))*.125 + (S(vec2(-1,1))+S(vec2(1,1))+S(vec2(-1,-1))+S(vec2(1,-1)))*.125 + (S(vec2(-2,2))+S(vec2(2,2))+S(vec2(-2,-2))+S(vec2(2,-2)))*.03125 + (S(vec2(0,2))+S(vec2(-2,0))+S(vec2(2,0))+S(vec2(0,-2)))*.0625; }` });
    this.up = new Pass('bloom-up', { uniforms: u, blend: 'fog', frag: /* glsl */`uniform sampler2D tSrc; uniform vec4 uTexel; uniform vec4 uWeight; vec3 S(vec2 d){ return textureLod(tSrc, vUV+d*uTexel.zw, 0.).rgb; }
      void main(){ o = vec4((S(vec2(0))*.25 + (S(vec2(1,0))+S(vec2(-1,0))+S(vec2(0,1))+S(vec2(0,-1)))*.125 + (S(vec2(1,1))+S(vec2(-1,1))+S(vec2(1,-1))+S(vec2(-1,-1)))*.0625)*uWeight.y, uWeight.x); }` });
    // the eye: centre-weighted, blind to black and to small blazes, goes 85 % of the way (day stays bright, dusk stays dusk), a critically damped spring with a dead zone. x = EV, y = EV/s, z = multiplier
    this.meter = new Pass('meter', { uniforms: u, frag: /* glsl */`uniform sampler2D tSrc, tExpPrev; uniform vec4 uAuto;
      void main(){ float m = 0., hot = 0., t = 0.; for (int k=0;k<2;k++){ float s = 0., w = 0., h = 0.; for (int y=0;y<9;y++) for (int x=0;x<16;x++){ vec2 q = (vec2(x,y)+.5)/vec2(16,9), c = q-vec2(.5,.47); float l = textureLod(tSrc, q, 0.).a, a = exp(-dot(c,c)*5.)*(.03+smoothstep(-10., -4.5, l)); if (k == 1){ h += a*max(l+t-.7, 0.); w += a*(1.-0.); float r = max(l-m-1., 0.); a *= exp(-r*r*.35); s += (l-m)*a; } else { s += l*a; w += a; } } if (k == 0){ m = s/max(w, 1e-4); t = clamp((log2(uAuto.z)-m)*.85, log2(uAuto.x), log2(uAuto.y)); } else { m += s/max(w, 1e-4); hot = h/max(w, 1e-4); } }
        t = clamp((log2(uAuto.z)-m)*.85-hot*.45, log2(uAuto.x), log2(uAuto.y)); vec4 p = texelFetch(tExpPrev, ivec2(0), 0); if (uAuto.w > .5){ o = vec4(t, 0., exp2(t), m); return; }
        float dt = min(uDt, .05), e = t-p.x; e = sign(e)*max(abs(e)-.12, 0.); float w = e < 0. ? 2.2 : 1.2, v = p.y+(w*w*e-2.*w*p.y)*dt, x = p.x+v*dt; o = vec4(x, v, exp2(x), m); }` });
    // anamorphic streak: three widening passes. ghosts and the sun's nine-blade star. Only light that would hurt gets here
    this.streak = new Pass('streak', { uniforms: u, frag: /* glsl */`uniform sampler2D tSrc; uniform vec4 uStep; ${EXPO}
      void main(){ vec3 s = vec3(0); float E = expo(); for (int i=-3;i<=3;i++){ vec3 c = textureLod(tSrc, vUV+vec2(float(i)*uStep.x, 0.), 0.).rgb; if (uStep.y > .5) c *= smoothstep(5., 24., max3(c)*E); s += c*pow(uStep.z, abs(float(i)))*(1.-sq(float(i)/3.6)); } /* it must end in nothing: a streak with an edge is a box */ o = vec4(s*uStep.w, 1.); }` });
    this.flare = new Pass('flare', { uniforms: u, frag: /* glsl */`uniform sampler2D tStreak, tGhost, tSrc; uniform vec4 uFlareK, uSun; ${EXPO}
      void main(){ float E = expo(); vec3 c = textureLod(tStreak, vUV, 0.).rgb; c = mix(vec3(lum(c))*vec3(.25,.55,1.6), c, .45)*uFlareK.x*.10; vec2 p = vUV-.5; const vec4 S[4] = vec4[4](vec4(-.42,.9,.55,.22), vec4(.62,.3,.8,.55), vec4(-1.35,.95,.45,.7), vec4(1.75,.35,.55,1.));
        if (uFlareK.y > 0.) for (int i=0;i<4;i++){ vec2 q = -p*S[i].x; vec3 g; for (int k=0;k<3;k++) g[k] = textureLod(tGhost, .5+q*(1.+float(k-1)*.018), 0.)[k]; g *= smoothstep(4., 18., max3(g)*E)*smoothstep(.62, .15, length(q)); c += g*S[i].yzw*uFlareK.y*.012; }
        if (uSun.z > 0. && uFlareK.z > 0.){ vec3 sc = textureLod(tSrc, uSun.xy, 0.).rgb; float vis = smoothstep(6., 30., max3(sc)*E); if (vis > 0.){ vec2 d = (vUV-uSun.xy)*vec2(uOutRes.x*uOutRes.w, 1.); float r = length(d), a = atan(d.y, d.x); // 9 blades → 18 spikes of uneven length, dispersing outwards
          float id = floor(a/TAU*18.+.5), h = .4+.6*hash11(mod(id, 18.)+40.), off = r*sin(a-id*TAU/18.); vec3 rr = r/vec3(1.10,1.,.88); float w = .0016+r*.004; vec3 st = exp(-off*off/(w*w))*h*exp(-rr*9./h)/(1.+rr*60.); c += sc*min(1., 60./max(max3(sc), 1.))*vis*uFlareK.z*(st*.12 + .010*exp(-rr*7.)); } }
        o = vec4(max(c, vec3(0)), 1.); }` });
    this.final = new Pass('final', { uniforms: u, frag: /* glsl */`${EXPO}${SCATTER}${DISPLAY_GLSL}
      uniform sampler2D tScene, tBloom, tHal, tWide, tFlare; uniform float uP3, uBars; uniform vec4 uBloomK, uToneK, uLens, uFade, uHDR; uniform vec3 uLift, uGamma, uGain, uShadows, uMids, uHighs;
      vec3 S(vec2 uv){ return max(textureLod(tScene, uv, 0.).rgb, vec3(0)); }
      void main(){
        vec2 c2 = vUV-.5, px = uOutRes.zw; float r2 = dot(c2, c2), E = expo(); vec3 c = S(vUV);
        if (uLens.w > 0.){ vec2 ca = c2*r2*r2*uLens.w*.03; c.r = S(vUV+ca).r; c.b = S(vUV-ca).b; }
        // sharpen luminance only, in a compressed range, with a lobe that can never overshoot its neighbours; quiet in deep shadow
        if (uLens.z > 0.){ vec4 n = vec4(lum(S(vUV+vec2(0,px.y))), lum(S(vUV-vec2(0,px.y))), lum(S(vUV+vec2(px.x,0))), lum(S(vUV-vec2(px.x,0))))*E; n /= 1.+n; float l0 = lum(c)*E, l = l0/(1.+l0), mn = min(min(n.x,n.y),min(n.z,n.w)), mx = max(max(n.x,n.y),max(n.z,n.w)), sm = dot(n, vec4(1));
          float lobe = max(-.19, max(-min(mn, l)/(4.*mx+1e-4), (1.-max(mx, l))/(4.*mn-4.))); lobe *= uLens.z*smoothstep(.002, .03, mx)*(1.-.5*saturate(abs(sm*.25-l)/max(max(mx,l)-min(mn,l), 1e-3))); float q = max((lobe*sm+l)/(4.*lobe+1.), 0.); q = min(q, .999); c *= l > 1e-5 ? clamp(q/(1.-q)/l0, .4, 2.5) : 1.; }
        // local contrast: away from the mean of the neighbourhood, but not across hard edges (no halos) and not in the dark (no noise)
        vec4 hl = textureLod(tHal, vUV, 0.); if (uToneK.w > 0.){ float b0 = mix(hl.a, textureLod(tWide, vUV, 0.).a, .6), d = clamp(log2(max(lum(c), 1e-6))-b0, -4., 4.); c *= exp2(uToneK.w*d/(1.+d*d*.7)*smoothstep(-8., -4., b0+log2(E))); }
        // scatter: what blooms leaves the source, so energy is kept
        float kn = scatter(max3(c)*E); vec3 b = textureLod(tBloom, vUV, 0.).rgb; b = max(mix(vec3(lum(b)), b, 1.22), vec3(0)); c = c*(1.-uBloomK.x*kn) + b*uBloomK.x;
        vec3 h = hl.rgb*uBloomK.w; c += vec3(1.,.20,.03)*max(dot(h, vec3(.55,.35,.10))-lum(c)*.8, 0.)*uBloomK.y*.045; if (uBloomK.z > 0.) c += textureLod(tFlare, vUV, 0.).rgb;
        c *= E*(1.-uLens.x*smoothstep(.12, .62, r2)*1.4);
        // grade in scene light
        c = c*uGain + uLift*.02; float L = max(lum(c), 1e-6), ev = log2(L/.18), wS = 1.-smoothstep(-4., -.4, ev), wH = smoothstep(.4, 4., ev); c *= uShadows*wS + uHighs*wH + uMids*(1.-wS-wH); L = lum(c); c = max(mix(vec3(L), c, uToneK.y), vec3(0)); if (uToneK.x != 1.) c = pow(c/.18, vec3(uToneK.x))*.18; if (uGamma != vec3(1)) c = pow(c, 1./uGamma);
        float P = uHDR.x > .5 ? uHDR.y : 1.; c = film(c, P, uToneK.z); c = mix(c, uFade.rgb, uFade.a); c *= step(uBars*.5, vUV.y)*step(vUV.y, 1.-uBars*.5);
        if (uP3 < .5) c = toSRGB(c); c = fitPeak(c, P); vec3 g = oetf(c); if (uHDR.x > .5){ o = vec4(g, 1.); return; }
        vec4 bn = blueT(ivec2(gl_FragCoord.xy)); float gl = lum(g); g += (bn.x+bn.y-1.)*uLens.y*.016*smoothstep(.03, .3, gl)*(1.-.65*gl); // grain lives in the mids
        vec3 u1 = bn.xyz*.996-.498; g += mix(u1, bn.xyz+bn.wxy-1., smoothstep(vec3(.4/255.), vec3(1.6/255.), g))/255.; o = vec4(g, 1.); }` }); // blue-noise dither, true to the mean: triangular, and rectangular in the last step before black, so that zero stays zero
    const st = { type: THREE.FloatType, ...NEAREST }; this.e0 = rt(1, 1, st); this.e1 = rt(1, 1, st); u.tExp.value = this.e1.texture; this.first = true;
  }
  /** ?hdr, a screen that says it can, and a browser that has the calls: a float canvas with room above white. Anything missing or refused: nothing changes */
  extend(W, H) {
    const gl = this.engine.gl, c = this.engine.canvas; if (this.wide === undefined) { try { this.wide = !F.test && /[?&]hdr\b/.test(location.search) && matchMedia('(dynamic-range: high)').matches && 'drawingBufferStorage' in gl && ('drawingBufferToneMapping' in gl || 'configureHighDynamicRange' in c); } catch { this.wide = false; } } if (!this.wide) return;
    try { while (gl.getError()) { /* not ours */ } gl.drawingBufferStorage(gl.RGBA16F, W, H); if (gl.getError()) throw 0; if ('drawingBufferToneMapping' in gl) gl.drawingBufferToneMapping({ mode: 'extended' }); else c.configureHighDynamicRange({ mode: 'extended' }); this.u.uHDR.value.set(1, 4, 0, 0); } // highlights up to 4 × paper white
    catch { this.wide = false; this.u.uHDR.value.set(0, 1, 0, 0); try { gl.drawingBufferStorage(gl.RGBA8, W, H); } catch { /* it never left */ } }
  }
  resize(W, H) {
    this.extend(W, H); this.mips?.forEach(m => m.dispose()); this.mips = []; let w = W >> 1, h = H >> 1; for (let i = 0; i < 9 && Math.min(w, h) > 4; i++) { this.mips.push(rt(w, h)); w >>= 1; h >>= 1; }
    [this.s0, this.s1, this.fl].forEach(t => t?.dispose()); w = Math.max(2, W >> 2); h = Math.max(2, H >> 2); this.s0 = rt(w, h); this.s1 = rt(w, h); this.fl = rt(w, h); this.meterAt = Math.max(0, this.mips.findLastIndex(m => m.height >= 16)); this.H = H; this.first = true;
  }
  setGrade(g) {
    const u = this.u; u.uExposure.value = g.exposure; u.uAuto.value.set(g.autoMin, g.autoMax, g.autoKey, u.uAuto.value.w); u.uBloomK.value.set(g.bloom * 1.9, g.halation, 0, 1); this.falloff = Math.min(.9, g.bloomRadius); u.uToneK.value.set(g.contrast, g.saturation, g.toe, g.clarity ?? 0);
    const lite = this.lite = this.engine.quality.id === 'low'; u.uFlareK.value.set(lite ? 0 : g.streak ?? 0, lite ? 0 : g.ghosts ?? 0, g.starburst ?? 0, 0); for (const [k, v] of [['uLift', g.lift], ['uGamma', g.gamma], ['uGain', g.gain], ['uShadows', g.shadows], ['uMids', g.mids], ['uHighs', g.highlights]]) if (v) u[k].value.fromArray(v); u.uLens.value.set(g.vignette, g.grain, g.sharpen, g.chroma);
  }
  render(scene, target) {
    const r = this.engine.renderer, u = this.u, M = this.mips, step = (t, s) => u.uTexel.value.set(s.width, s.height, 1 / s.width, 1 / s.height); u.tExp.value = this.e1.texture; let src = scene;
    if (this.first) { u.uExposure.value = Math.max(u.uExposure.value, .01); } // the very first pyramid is judged with the previous exposure; the meter settles it below
    const pyramid = () => { src = scene; for (let i = 0; i < M.length; i++) { u.tSrc.value = src.texture; step(M[i], src); u.uFirst.value = i ? 0 : 1; this.down.render(r, M[i]); src = M[i]; } };
    const meter = () => { u.tSrc.value = M[this.meterAt].texture; u.tExpPrev.value = this.e1.texture; u.uAuto.value.w = this.first ? 1 : 0; this.meter.render(r, this.e0); u.tExp.value = this.e0.texture; [this.e0, this.e1] = [this.e1, this.e0]; G.tExpo.value = this.e1.texture; G.uExpoK.value = u.uExposure.value; };
    pyramid(); meter(); if (this.first) { this.first = false; pyramid(); }
    // flares read the pyramid before it is folded back up
    const k = u.uFlareK.value, sun = this.sun(), on = k.x > 0 || k.y > 0 || (k.z > 0 && sun); u.uBloomK.value.z = on ? 1 : 0;
    if (on) {
      if (k.x > 0) { let a = M[1]; for (let i = 0; i < 3; i++) { u.tSrc.value = a.texture; u.uStep.value.set(4 ** i / this.s0.width, i ? 0 : 1, [.96, .9, .74][i], [.24, .29, .40][i]); const d = i & 1 ? this.s1 : this.s0; this.streak.render(r, d); a = d; } u.tStreak.value = a.texture; } else u.tStreak.value = this.engine.white;
      u.tGhost.value = M[Math.min(3, M.length - 1)].texture; u.tSrc.value = M[0].texture; this.flare.render(r, this.fl); u.tFlare.value = this.fl.texture;
    }
    // octave weights: flat up to .3 % of the picture height, then each octave hands `falloff` of its light to the next
    const f = this.falloff, top = this.lite ? 1 : 0, W = M.map((m, i) => i < top ? 0 : Math.min(1, f ** Math.log2(2 ** (i + 1) / (this.H * .0032)))), S = W.reduce((a, b) => a + b, 0), hal = Math.min(M.length - 1, Math.max(1, Math.round(Math.log2(this.H * .0062)) - 1)); let Sh = 0; for (let i = hal; i < M.length; i++) Sh += W[i];
    for (let i = M.length - 1; i > top; i--) { u.tSrc.value = M[i].texture; step(0, M[i]); u.uWeight.value.set(W[i - 1], i === M.length - 1 ? W[i] : 1, 0, 0); this.up.render(r, M[i - 1]); }
    u.uBloomK.value.x /= S; u.uBloomK.value.w = 1 / Sh; u.tHal.value = M[hal].texture; u.tWide.value = M[Math.min(M.length - 1, hal + 3)].texture; u.tScene.value = scene.texture; u.tBloom.value = M[top].texture; this.final.render(r, target);
  }
  /** where the sun stands on screen, if it does */
  sun() { const s = this.u.uSun.value, e = G.uVP.value.elements, d = G.uSunDir.value, c = G.uCam.value, x = c.x + d.x * 1e4, y = c.y + d.y * 1e4, z = c.z + d.z * 1e4, w = e[3] * x + e[7] * y + e[11] * z + e[15]; if (w <= 0) { s.z = 0; return false; } s.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w * .5 + .5; s.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * .5 + .5; s.z = s.x > -.05 && s.x < 1.05 && s.y > -.05 && s.y < 1.05 ? 1 : 0; return s.z > 0; }
}
