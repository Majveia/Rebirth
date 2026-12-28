// Temporal super-resolution. Every frame sees the world through a coarse grid that is shifted by less than a texel; this pass puts each sample where it
// truly belongs and lets them add up, at output size, to a picture finer than any single frame.
//   motion (inner size)  the nearest motion in 3×3, how surely this spot was hidden or left a frame ago, own depth as 1/z (below zero: the mirror sea). The lens reads it too.
//                         Beside it, a diary of the light: its mean, how much it usually wobbles from grid to grid, and whether it has truly changed
//   resolve (output size) history lives in a tonemapped space, so a star of 500 weighs no more than white; its alpha counts the samples behind a pixel
import { Pass, rt } from '../core/fsq.js';
import { G } from '../core/globals.js';
import * as THREE from 'three';
export class TAAPass {
  constructor(engine) {
    const T = () => ({ value: null }); this.engine = engine; this.u = { tCur: T(), tHist: T(), gD: T(), tMo: T(), tPrev: T(), tStat: T(), uOld: { value: new THREE.Vector4() }, uReset: { value: 1 }, uStill: { value: 0 } };
    this.motion = new Pass('taa-motion', { uniforms: this.u, out: false, frag: /* glsl */`layout(location=0) out vec4 o; layout(location=1) out vec4 oS; uniform sampler2D gD, tPrev, tCur, tStat; uniform vec4 uOld; // uOld: last frame's jitter in texels, z = tPrev is of use
      float light(vec2 d){ vec3 c = clamp(textureLod(tCur, vUV+d*uRes.zw, 0.).rgb, vec3(0), vec3(6e4)); return dot(c, vec3(.25,.5,.25))/(1.+max3(c)); }
      void main(){
        ivec2 c = ivec2(gl_FragCoord.xy), mx = ivec2(uRes.xy)-1, at = c; float own = texelFetch(tDepth, c, 0).x, z = own;
        for (int i=0;i<9;i++) if (i != 4){ ivec2 q = clamp(c+ivec2(i%3-1, i/3-1), ivec2(0), mx); float d = texelFetch(tDepth, q, 0).x; if (d < z){ z = d; at = q; } }
        vec2 uv = vUV-uJitter, vel; if (z > 9e4){ vec4 q = uPrevVP*vec4(uPrevCam+viewRay(vUV)*1e4, 1.); vel = q.w > 1. ? uv-(q.xy/q.w*.5+.5) : vec2(9.); } else vel = texelFetch(gD, at, 0).xy; vel = clamp(vel, vec2(-9.), vec2(9.)); // what lay beside or behind the old view has no place in it. One division by nothing here would eat a hole into the picture that never closes
        float gone = 0.; if (uOld.z > .5){ // even the farthest of four old depths stood in front of us: we were hidden. what stood here moved otherwise: it has left
          float ez = z > 9e4 ? 1e5 : (uPrevVP*vec4(worldFrom(vUV, z), 1.)).w, far = 0., tol = .03+1.5*distance(uCam, uPrevCam)/ez; vec2 pm = vec2(0); ivec2 b = ivec2(floor((uv-vel)*uRes.xy+uOld.xy-.5));
          for (int i=0;i<4;i++){ vec4 m = texelFetch(tPrev, clamp(b+ivec2(i&1, i>>1), ivec2(0), mx), 0); far = max(far, 1./max(abs(m.w), 1e-5)); pm += m.xy*.25; }
          gone = max(smoothstep(tol, tol*2.+.04, 1.-far/ez), .5*smoothstep(.6, 2.5, length((pm-vel)*uOutRes.xy))); }
        o = vec4(vel, gone, (abs(texelFetch(gD, c, 0).w-6.) < .5 ? -1. : 1.)/clamp(own, .02, 1e5));
        float l = .25*(light(vec2(.5))+light(vec2(-.5))+light(vec2(.5,-.5))+light(vec2(-.5,.5))), news = 0., left = smoothstep(.12, .45, gone); vec2 S = vec2(l, .15*l+.01), at0 = vUV-vel;
        if (uOld.z > .5 && all(greaterThan(at0, vec2(0))) && all(lessThan(at0, vec2(1)))){ vec4 s = texelFetch(tStat, ivec2(at0*uRes.xy), 0); float d = abs(l-s.x); news = smoothstep(3., 6., d/(s.y+.003+.02*s.x)); S = mix(vec2(mix(s.x, l, mix(.12, 1., news)), mix(s.y, d, .1-.07*news)), S, gone); news = max(news, s.z*.75); left = max(left, s.w*.84); } // news is no wobble, and stays news for a few frames. So does the place something has just left: a line remembered there is a trail, not a wire
        oS = vec4(S, news, left); }` });
    this.pass = new Pass('taa', { uniforms: this.u, out: false, frag: /* glsl */`layout(location=0) out vec4 oCol; layout(location=1) out vec4 oHis;
      uniform sampler2D tCur, tHist, tMo, tStat; uniform float uReset, uStill;
      vec3 toY(vec3 c){ return vec3(dot(c, vec3(.25,.5,.25)), dot(c, vec3(.5,0.,-.5)), dot(c, vec3(-.25,.5,-.25))); }
      vec3 toR(vec3 c){ return max(vec3(c.x+c.y-c.z, c.x+c.z, c.x-c.y-c.z), vec3(0)); }
      vec3 tm(vec3 c){ return c/(1.+max3(c)); } vec3 itm(vec3 c){ return c/max(1.-max3(c), 4e-4); } vec4 H(float x, float y){ return textureLod(tHist, vec2(x, y)*uOutRes.zw, 0.); }
      void main(){
        vec2 ip = vUV*uRes.xy, jp = uJitter*uRes.xy; ivec2 ic = ivec2(floor(ip+jp)), mx = ivec2(uRes.xy)-1; // the texel whose true sample lies nearest
        vec4 mo = texelFetch(tMo, clamp(ic, ivec2(0), mx), 0); vec2 mv = mo.xy, pv = vUV-mv; float gone = textureLod(tMo, vUV+uJitter, 0.).z, speed = length(mv*uOutRes.xy); bool lost = uReset > .5 || any(lessThan(pv, vec2(0))) || any(greaterThan(pv, vec2(1)));
        // what we knew: Catmull-Rom in five taps, which also tell whether something thin runs through here
        vec2 p = pv*uOutRes.xy, c = floor(p-.5)+.5, f = p-c, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w12 = w1+w2, t = c+w2/w12;
        vec4 M = H(t.x, t.y), U = H(t.x, c.y-1.), D = H(t.x, c.y+2.), L = H(c.x-1., t.y), R = H(c.x+2., t.y); vec4 w = vec4(w12.x*w0.y, w12.x*w3.y, w0.x*w12.y, w3.x*w12.y); float wm = w12.x*w12.y;
        vec3 h = (M.xyz*wm+U.xyz*w.x+D.xyz*w.y+L.xyz*w.z+R.xyz*w.w)/(wm+dot(w, vec4(1)));
        // what this frame says: nine samples, weighed by their distance to this very pixel. narrow: detail. wide: a smooth picture out of one frame alone
        float kS = sq(uOutRes.x*uRes.z)*mix(2.7, 3.7, uStill), kW = 2., wS = 0., wW = 0., wM = 0., react = 0., hi = 0.; vec3 sS = vec3(0), sW = sS, m1 = sS, m2 = sS;
        for (int i=0;i<9;i++){ ivec2 q = ic+ivec2(i%3-1, i/3-1); vec4 s = texelFetch(tCur, clamp(q, ivec2(0), mx), 0); vec3 y = toY(tm(clamp(s.rgb, vec3(0), vec3(6e4)))); vec2 d = vec2(q)+.5-jp-ip; float dd = dot(d, d), a = exp(-dd*kS), b = exp(-dd*kW), m = exp(-dd*.45);
          sS += y*a; wS += a; sW += y*b; wW += b; react += saturate(s.a)*b; m1 += y*m; m2 += y*y*m; wM += m; hi = max(hi, y.x); }
        react = smoothstep(.12, .7, react/wW-(mo.w < 0. ? .22 : 0.)); m1 /= wM; vec3 sd = sqrt(max(m2/wM-m1*m1, vec3(0))), yW = sW/wW; // the mirror sea (w < 0) brings its own motion: what it declares itself does not count, lights above it do
        vec4 diary = textureLod(tStat, vUV, 0.); float live = max(react, diary.z), wobble = smoothstep(.004, .02, diary.y)*smoothstep(.05, .2, diary.y/(sd.x+.02)), calm = uStill*(1.-live)*saturate(1.-2.5*gone)*smoothstep(.6, .1, speed);
        // memory must fit the colours around it now, unless it is a hairline this frame's grid may just have missed
        vec3 dv = h-m1; float ma = max3(abs(dv)/(sd*mix(mix(1.2, 2.6, uStill), .85, max(live, diary.w))+.001)); vec3 hc = ma > 1. ? m1+dv/ma : h;
        // where the light only wobbles with the grid and nothing moves, give in over a few frames, not at once, and do not forget how much we have seen
        hc = mix(hc, h, calm*mix(.45, .93, wobble));
        float thin = max(max(min(M.x-L.x, M.x-R.x), min(M.x-U.x, M.x-D.x)), max(min(L.x, R.x), min(U.x, D.x))-M.x); thin = smoothstep(.08, .3, thin/(M.x+.02))*saturate(1.-2.5*gone)*(1.-max(live, saturate(diary.w*1.6)))*mix(.85, .97, uStill)*(M.x > m1.x ? mix(.8, 1., smoothstep(.3, .6, hi/M.x)) : 1.); hc = mix(hc, h, thin);
        // samples count as evidence; one frame brings E0 on average. With little behind us, or where light changes, glows and flies, trust the wide kernel: no dots, no blocks
        float E0 = PI/kS, n = lost ? 0. : max(M.a, 0.)*(1.-gone)*(1.-.6*(1.-calm*mix(.4, .97, wobble))*saturate(length(hc-h)*8.)), wide = max(live, 1.-saturate(n/(5.*E0))), e = mix(wS, E0, wide), cap = E0*mix(mix(mix(12., 7., saturate(speed*.05)), 96., uStill), 1.3, live);
        n = min(n, cap); if (lost || !(abs(hc.x)+abs(hc.y)+abs(hc.z) < 9.)){ hc = yW; n = 0.; } if (!(n < 1e4)) n = 0.; vec3 r = mix(hc, mix(sS/max(wS, 1e-6), yW, wide), e/(n+e)); if (any(isnan(r)) || any(isinf(r))){ r = vec3(0.); e = 0.; n = 0.; } oHis = vec4(r, min(n+e, cap)); oCol = vec4(itm(toR(r)), 1.); }` });
  }
  /** b: the newest picture in linear light, for everyone. h: two memories that share it as their first attachment */
  resize(W, H) { this.b?.dispose(); this.h?.forEach(t => t.dispose()); const b = this.b = rt(W, H); this.h = [0, 1].map(() => { const t = rt(W, H, { count: 2 }); t.textures[0].dispose(); t.textures[0] = b.texture; return t; }); this.u.uReset.value = 1; }
  render(t) {
    const e = this.engine, r = e.renderer, u = this.u, w = t.lin.width, h = t.lin.height, old = u.uOld.value;
    if (this.m?.[0].width !== w || this.m[0].height !== h) { this.m?.forEach(x => x.dispose()); this.m = [0, 1].map(() => rt(w, h, { count: 2 })); old.z = 0; if (!e.passes.post.first) u.uReset.value = 0; } // only the inner size changed: what we know stays true
    if (u.uReset.value) old.z = 0; const [m, m0] = this.m; u.tCur.value = t.hdr.texture; u.gD.value = t.gbuf.textures[3]; u.tPrev.value = m0.textures[0]; u.tStat.value = m0.textures[1]; this.motion.render(r, m);
    u.tMo.value = m.textures[0]; u.tStat.value = m.textures[1]; u.tHist.value = this.h[1].textures[1]; this.pass.render(r, this.h[0]); this.h.reverse(); this.m.reverse(); this.moves = m; u.uReset.value = 0; old.set(G.uJitter.value.x * w, G.uJitter.value.y * h, 1, 0); return this.b;
  }
}
