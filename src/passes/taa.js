// Temporal super-resolution: jittered low-res frames → stable native-resolution image. Alpha of the history = samples accumulated.
import { Pass, rt } from '../core/fsq.js';
import { G } from '../core/globals.js';
import * as THREE from 'three';
export class TAAPass {
  constructor(engine) {
    this.engine = engine; this.u = { tCur: { value: null }, tHist: { value: null }, gD: { value: null }, uReset: { value: 1 }, uStill: { value: 0 }, uPrevFwd: { value: new THREE.Vector3() } };
    this.pass = new Pass('taa', { uniforms: this.u, frag: /* glsl */`
      uniform sampler2D tCur, tHist, gD; uniform float uReset, uStill;
      vec3 toY(vec3 c){ return vec3(dot(c, vec3(.25,.5,.25)), dot(c, vec3(.5,0.,-.5)), dot(c, vec3(-.25,.5,-.25))); }
      vec3 toR(vec3 c){ return max(vec3(c.x+c.y-c.z, c.x+c.z, c.x-c.y-c.z), vec3(0)); }
      vec3 tm(vec3 c){ return c/(1.+max3(c)); } vec3 itm(vec3 c){ return c/max(1.-max3(c), 1e-3); }
      vec4 histCR(vec2 uv){ vec2 res = uOutRes.xy, p = uv*res, c = floor(p-.5)+.5, f = p-c; vec2 w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w12 = w1+w2, t0 = (c-1.)/res, t3 = (c+2.)/res, t12 = (c+w2/w12)/res;
        vec4 s = textureLod(tHist, vec2(t12.x,t0.y), 0.)*w12.x*w0.y + textureLod(tHist, vec2(t0.x,t12.y), 0.)*w0.x*w12.y + textureLod(tHist, t12, 0.)*w12.x*w12.y + textureLod(tHist, vec2(t3.x,t12.y), 0.)*w3.x*w12.y + textureLod(tHist, vec2(t12.x,t3.y), 0.)*w12.x*w3.y;
        float w = w12.x*w0.y + w0.x*w12.y + w12.x*w12.y + w3.x*w12.y + w12.x*w3.y; return s/w; }
      void main(){
        vec2 ip = vUV*uRes.xy; ivec2 ic = ivec2(floor(ip)), mx = ivec2(uRes.xy)-1; vec2 jp = uJitter*uRes.xy;
        float zc = 1e9; ivec2 zp = ic; for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ ivec2 q = clamp(ic+ivec2(x,y), ivec2(0), mx); float d = texelFetch(tDepth, q, 0).x; if (d < zc){ zc = d; zp = q; } }
        vec2 vel; if (zc > 9e4){ vec3 rd = viewRay(vUV+uJitter); vec4 q = uPrevVP*vec4(uPrevCam+rd*1e4, 1.); vel = vUV-(q.xy/q.w*.5+.5); } else vel = texelFetch(gD, zp, 0).xy;
        if (uWaterY > -9e3){ vec3 rd = viewRay(vUV+uJitter); float t = (uWaterY-uCam.y)/(abs(rd.y) < 1e-5 ? 1e-5 : rd.y); if (t > 0. && t < 2e4 && t*dot(rd, uCamFwd) < zc){ vec4 q = uPrevVP*vec4(uCam+rd*t, 1.); vel = vUV-(q.xy/q.w*.5+.5); } }
        vec3 sum = vec3(0), m1 = vec3(0), m2 = vec3(0), mn = vec3(1e9), mxx = vec3(-1e9); float ws = 0., wm = 0., react = 0.; float k = 2.3*max(1., min(uOutRes.x/uRes.x, 2.));
        for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ ivec2 q = clamp(ic+ivec2(x,y), ivec2(0), mx); vec4 s = texelFetch(tCur, q, 0); vec3 c = toY(tm(max(s.rgb, vec3(0)))); react = max(react, s.a); vec2 d = (vec2(q)+.5-jp)-ip; float w = exp(-dot(d,d)*k); sum += c*w; ws += w; wm = max(wm, w); m1 += c; m2 += c*c; mn = min(mn, c); mxx = max(mxx, c); }
        vec3 cur = sum/max(ws, 1e-4); cur = clamp(cur, mn, mxx); m1 /= 9.; vec3 sd = sqrt(max(m2/9.-m1*m1, 0.));
        vec2 pv = vUV-vel; float speed = length(vel*uOutRes.xy); bool bad = uReset > .5 || any(lessThan(pv, vec2(0))) || any(greaterThan(pv, vec2(1)));
        if (bad){ o = vec4(itm(toR(cur)), max(wm, .15)); return; }
        vec4 H = histCR(pv); vec3 h = toY(tm(max(H.rgb, vec3(0)))); float gm = mix(1.1, 2.2, uStill)*mix(1., .75, saturate(react)); vec3 lo = max(m1-sd*gm-.002, mix(mn, m1-sd*3., uStill)), hi = min(m1+sd*gm+.002, mix(mxx, m1+sd*3., uStill)); vec3 hc = clamp(h, lo, hi);
        float cl = saturate(length(hc-h)*7.); float n = max(H.a, 0.)*mix(1., .35, cl); float cap = mix(mix(14., 7., saturate(speed*.05)), 48., uStill)*mix(1., .35, saturate(react)); n = min(n, cap); float w = max(wm, .05); n += w; float a = w/n;
        float lw = 1./(1.+cur.x*1.5), lh = 1./(1.+hc.x*1.5); vec3 r = (cur*a*lw+hc*(1.-a)*lh)/(a*lw+(1.-a)*lh); o = vec4(itm(toR(r)), n); }` });
  }
  resize(W, H) { this.a?.dispose(); this.b?.dispose(); this.a = rt(W, H); this.b = rt(W, H); this.u.uReset.value = 1; }
  render(t) { const r = this.engine.renderer, u = this.u; u.tCur.value = t.hdr.texture; u.gD.value = t.gbuf.textures[3]; u.tHist.value = this.b.texture; this.pass.render(r, this.a); u.uReset.value = 0; this.out = this.a;[this.a, this.b] = [this.b, this.a]; return this.out; }
}
