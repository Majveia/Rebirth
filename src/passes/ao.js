// Half-res horizon AO + one bounce of screen-space indirect light (visibility bitmask), temporally accumulated.
// Output tAO: rgb = indirect radiance (already multiplied by nothing), a = ambient visibility.
import { Pass, rt } from '../core/fsq.js';
import { G } from '../core/globals.js';

export class AOPass {
  constructor(engine) {
    this.engine = engine; this.uTex = { gB: { value: null }, tPrev: { value: null }, tHist: { value: null }, tRaw: { value: null }, gD: { value: null }, uHalf: { value: G.uRes.value.clone() } };
    this.trace = new Pass('ao-trace', { uniforms: this.uTex, frag: /* glsl */`
      uniform sampler2D gB, tPrev, gD; uniform vec4 uHalf;
      uint bits(float a, float b){ int s = int(clamp(floor(a*32.), 0., 32.)), n = int(clamp(ceil((b-a)*32.), 0., 32.)); if (n <= 0) return 0u; uint m = n >= 32 ? 0xFFFFFFFFu : ((1u<<uint(n))-1u); return s >= 32 ? 0u : m<<uint(s); }
      float cnt(uint v){ v = v-((v>>1u)&0x55555555u); v = (v&0x33333333u)+((v>>2u)&0x33333333u); return float(((v+(v>>4u)&0xF0F0F0Fu)*0x1010101u)>>24u); }
      vec3 vpos(vec2 uv, float z){ vec2 n = (uv-uJitter)*2.-1.; return vec3(n.x*uProjInfo.x*z, n.y*uProjInfo.y*z, -z); }
      void main(){
        float z = linZ(vUV); if (z > 9e4){ o = vec4(0,0,0,1); return; }
        vec3 wn = octD(textureLod(gB, vUV, 0.).xy); vec3 N = normalize(vec3(dot(wn,uCamRight), dot(wn,uCamUp), -dot(wn,uCamFwd)));
        vec3 P = vpos(vUV, z)*(1.-.0015); vec3 V = normalize(-P); vec4 bn = blueT(ivec2(gl_FragCoord.xy));
        float rad = clamp(1.6 + z*.045, 1.6, 26.); float px = clamp(rad/(z*uProjInfo.y*2.), .004, .22);
        vec3 gi = vec3(0); float vis = 0.; const int SL = 2, ST = 5;
        for (int s=0; s<SL; s++){ float phi = (float(s)+bn.x)*PI/float(SL); vec2 dir = vec2(cos(phi), sin(phi)); vec3 sd = vec3(dir, 0.); vec3 sn = normalize(cross(sd, V)); vec3 T = cross(V, sn); vec3 pn = N - sn*dot(N, sn); float pl = length(pn); pn /= max(pl, 1e-4);
          float nang = sign(dot(pn, T))*acos(clamp(dot(pn, V), -1., 1.)); uint mask = 0u;
          for (int side=0; side<2; side++){ float sg = side==0 ? 1. : -1.;
            for (int i=0; i<ST; i++){ float t = (float(i)+bn.y+.15)/float(ST); t *= t; vec2 uv = vUV + sg*dir*vec2(uProjInfo.y/uProjInfo.x, 1.)*(px*t + 1.5*uHalf.w); if (any(lessThan(uv, vec2(0))) || any(greaterThan(uv, vec2(1)))) break;
              float sz = linZ(uv); vec3 S = vpos(uv, sz); vec3 d = S-P; float dl = length(d); if (dl > rad*1.6 || sz > 9e4) continue; vec3 df = d/dl; vec3 back = normalize(d - V*(.35+z*.012));
              float hf = acos(clamp(dot(df, V), -1., 1.))*sg, hb = acos(clamp(dot(back, V), -1., 1.))*sg; float a = saturate((hf-nang+PI*.5)/PI), b = saturate((hb-nang+PI*.5)/PI); if (a > b){ float q=a; a=b; b=q; }
              uint m = bits(a, b) & ~mask; if (m != 0u){ vec3 Ns = octD(textureLod(gB, uv, 0.).xy); vec3 nv = vec3(dot(Ns,uCamRight), dot(Ns,uCamUp), -dot(Ns,uCamFwd)); vec2 vel = textureLod(gD, uv, 0.).xy;
                vec3 L = min(textureLod(tPrev, uv-vel, 1.).rgb, vec3(24.)); gi += L*(cnt(m)/32.)*saturate(dot(N, df))*step(0., dot(nv, -df)+.1); mask |= m; } } }
          vis += (1.-cnt(mask)/32.); }
        o = vec4(gi/float(SL)*2., vis/float(SL)); }` });
    this.temporal = new Pass('ao-temporal', { uniforms: this.uTex, frag: /* glsl */`
      uniform sampler2D tRaw, tHist, gD; uniform vec4 uHalf;
      void main(){ float z = linZ(vUV); vec4 c = vec4(0), m1 = vec4(0), m2 = vec4(0); float w = 0.;
        for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec2 u = vUV+vec2(x,y)*uHalf.zw; vec4 t = textureLod(tRaw, u, 0.); float k = exp(-abs(linZ(u)-z)/(z*.02+.02)); c += t*k; w += k; m1 += t; m2 += t*t; }
        c /= max(w, 1e-3); m1 /= 9.; m2 = sqrt(max(m2/9.-m1*m1, 0.));
        vec2 pv = vUV - uJitter + uJitterWas - textureLod(gD, vUV, 0.).xy; vec4 h = textureLod(tHist, pv, 0.); bool bad = any(lessThan(pv, vec2(0))) || any(greaterThan(pv, vec2(1)));
        h = clamp(h, m1-m2*1.6-.02, m1+m2*1.6+.02); o = bad || uFrame < 2. ? c : mix(h, c, .1); }` });
  }
  resize(w, h) { this.a?.dispose(); this.b?.dispose(); this.raw?.dispose(); const W = Math.ceil(w / 2), H = Math.ceil(h / 2); this.raw = rt(W, H); this.a = rt(W, H); this.b = rt(W, H); this.uTex.uHalf.value.set(W, H, 1 / W, 1 / H); }
  render(t) {
    const r = this.engine.renderer, u = this.uTex; u.gB.value = t.gbuf.textures[1]; u.gD.value = t.gbuf.textures[3]; u.tPrev.value = t.prevColor.texture;
    this.trace.render(r, this.raw); u.tRaw.value = this.raw.texture; u.tHist.value = this.b.texture; this.temporal.render(r, this.a);
    this.texture = this.a.texture; [this.a, this.b] = [this.b, this.a];
  }
}
